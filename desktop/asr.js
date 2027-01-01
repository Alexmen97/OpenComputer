'use strict';

// Offline dictation: the model on this computer, its one explicit download, and the words it writes for the composer.
// The engine runs in a utility process of its own (desktop/asr-worker.js); here live the state every window sees,
// the checks on the model files, the language preference and the queue of transcriptions.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { app, BrowserWindow, ipcMain, net, shell, systemPreferences, utilityProcess } = require('electron');
const { MODEL, supported } = require('./asr-model');
const Lang = require('./lang');

const IDLE = 120000;
const SPACE_MARGIN = 48 * 1024 * 1024;
const root = () => path.join(app.getPath('userData'), 'asr');
const modelDir = () => path.join(root(), 'models', MODEL.id);
const settingsFile = () => path.join(root(), 'settings.json');
const fileOf = name => path.join(modelDir(), ...name.split('/'));

let state = { phase: 'absent', error: '', got: 0, total: MODEL.bytes, busy: 0, verifiedAt: 0 };
let language = '';
let taking = null, checking = null, removing = null;
let child = null, childReady = null, idle = 0, busyJobs = 0;
// One microphone session for the whole app, whichever window owns it (main or quick chat). Only the window that holds
// the claim may open the microphone or send audio; the others are told that a dictation is going on, with no chat name.
let owner = null;
let waits = new Map(), number = 0;
let initialized = false;

const supportedPlatform = supported();
const supportedSet = new Set(MODEL.languages);

function readLanguage() {
 if (language) return language;
 try {
  const saved = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')).language;
  if (typeof saved === 'string' && (saved === 'auto' || supportedSet.has(saved))) language = saved;
 } catch {}
 if (!language) language = supportedSet.has(Lang.lang) ? Lang.lang : 'auto';
 return language;
}

async function saveLanguage(next) {
 language = next;
 await fs.promises.mkdir(root(), { recursive: true });
 await fs.promises.writeFile(settingsFile(), JSON.stringify({ language: next }), 'utf8');
}

function snapshot() {
 return {
  supported: supportedPlatform,
  platform: process.platform,
  arch: process.arch,
  model: {
   id: MODEL.id, name: MODEL.name, engine: MODEL.engine, version: MODEL.version,
   source: MODEL.source, license: MODEL.license, bytes: MODEL.bytes,
   files: MODEL.files.map(file => ({ name: file.name, size: file.size, sum: file.sum })),
  },
  languages: MODEL.languages,
  language: readLanguage(),
  phase: state.phase, error: state.error, got: state.got, total: state.total,
  busy: busyJobs, installedBytes: state.phase === 'ready' ? MODEL.bytes : 0,
  verifiedAt: state.verifiedAt,
 };
}

function tell(patch = {}) {
 state = { ...state, ...patch };
 const snap = snapshot();
 for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send('asr:state', snap);
}

function hashFile(file) {
 return new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256');
  const input = fs.createReadStream(file);
  input.on('error', reject);
  input.on('data', chunk => hash.update(chunk));
  input.on('end', () => resolve(hash.digest('hex')));
 });
}

async function statSize(file) {
 try { return (await fs.promises.stat(file)).size; } catch { return -1; }
}

async function allSizesMatch() {
 for (const file of MODEL.files) if (await statSize(fileOf(file.name)) !== file.size) return false;
 return true;
}

async function verifyAll() {
 for (const file of MODEL.files) {
  const full = fileOf(file.name);
  if (await statSize(full) !== file.size) return false;
  let sum = '';
  try { sum = await hashFile(full); } catch { return false; }
  if (sum !== file.sum) return false;
 }
 return true;
}

// At startup: the model that was left ready is checked again before it is offered (a damaged or swapped file is not
// used). A missing or partial model is simply absent; the user downloads it when they want dictation.
async function inspect() {
 if (!supportedPlatform) { tell({ phase: 'unsupported' }); return; }
 if (state.phase === 'downloading' || state.phase === 'verifying' || state.phase === 'removing') return;
 if (!(await allSizesMatch())) { tell({ phase: 'absent', error: '', got: 0 }); return; }
 tell({ phase: 'verifying', error: '', got: MODEL.bytes });
 const ok = await verifyAll().catch(() => false);
 if (state.phase !== 'verifying') return;
 if (ok) tell({ phase: 'ready', error: '', got: MODEL.bytes, verifiedAt: Date.now() });
 else {
  await fs.promises.rm(modelDir(), { recursive: true, force: true, maxRetries: 3, retryDelay: 120 }).catch(() => {});
  tell({ phase: 'error', error: 'invalid', got: 0 });
 }
}

async function freeSpace() {
 try {
  const info = await fs.promises.statfs(modelDir());
  return Number(info.bavail) * Number(info.bsize);
 } catch {
  try { const info = await fs.promises.statfs(app.getPath('userData')); return Number(info.bavail) * Number(info.bsize); } catch { return Infinity; }
 }
}

async function download() {
 const cancel = taking = new AbortController();
 await fs.promises.mkdir(modelDir(), { recursive: true });
 let completed = 0;
 const need = MODEL.bytes;
 if (await freeSpace() < need + SPACE_MARGIN) {
  const error = new Error('Not enough space'); error.code = 'space'; throw error;
 }
 tell({ phase: 'downloading', error: '', got: 0, total: need });
 let told = 0;
 for (const file of MODEL.files) {
  if (cancel.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
  const full = fileOf(file.name), part = `${full}.part`;
  await fs.promises.mkdir(path.dirname(full), { recursive: true });
  // Already the right file from an interrupted preparation: its sum decides, not its name.
  if (await statSize(full) === file.size && await hashFile(full).catch(() => '') === file.sum) {
   completed += file.size;
   tell({ got: completed });
   continue;
  }
  await fs.promises.rm(full, { force: true });
  let at = await statSize(part);
  if (at > file.size) { await fs.promises.rm(part, { force: true }); at = -1; }
  if (at < 0) at = 0;
  if (at < file.size) {
   let answer;
   try {
    answer = await net.fetch(MODEL.source.base + file.name, {
     signal: cancel.signal,
     headers: at ? { Range: `bytes=${at}-` } : {},
    });
   } catch (error) {
    if (cancel.signal.aborted || error?.name === 'AbortError') throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    throw Object.assign(new Error(`Network unavailable: ${error.message}`), { code: 'network' });
   }
   if (!answer.ok) throw Object.assign(new Error(`The model file could not be downloaded (${answer.status})`), { code: 'network' });
   if (at && answer.status !== 206) at = 0;
   let out;
   try {
    out = await fs.promises.open(part, at ? 'a' : 'w');
   } catch (error) {
    throw Object.assign(error, { code: error.code === 'ENOSPC' ? 'space' : 'local' });
   }
   let written = at;
   try {
    for await (const chunk of answer.body) {
     if (cancel.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
     try { await out.write(chunk); } catch (error) { throw Object.assign(error, { code: error.code === 'ENOSPC' ? 'space' : 'local' }); }
     written += chunk.length;
     if (written > file.size) break;
     if (Date.now() - told > 150) { told = Date.now(); tell({ got: completed + Math.min(written, file.size) }); }
    }
   } catch (error) {
    if (error?.name === 'AbortError' || cancel.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    if (error?.code === 'space') throw error;
    if (error?.code === 'local') throw error;
    throw Object.assign(new Error(`The download was interrupted: ${error.message}`), { code: 'network' });
   } finally {
    await out.close().catch(() => {});
   }
   if (cancel.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
   if (await statSize(part) !== file.size) {
    await fs.promises.rm(part, { force: true }).catch(() => {});
    throw Object.assign(new Error('The model came incomplete'), { code: 'invalid' });
   }
  }
  // What was downloaded is checked before it takes the file's own name, so a half or swapped file is never used.
  const sum = await hashFile(part).catch(() => '');
  if (sum !== file.sum) {
   await fs.promises.rm(part, { force: true }).catch(() => {});
   throw Object.assign(new Error('The model came damaged'), { code: 'invalid' });
  }
  await fs.promises.rename(part, full);
  completed += file.size;
  tell({ got: completed });
 }
 tell({ phase: 'verifying', got: need });
 const ok = await verifyAll().catch(() => false);
 if (!ok) throw Object.assign(new Error('The model is not valid'), { code: 'invalid' });
 if (cancel.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
}

async function prepare() {
 if (!supportedPlatform) return snapshot();
 if (state.phase === 'ready' || state.phase === 'downloading' || state.phase === 'verifying' || state.phase === 'removing') return snapshot();
 if (taking) return snapshot();
 // An invalid model is downloaded from scratch: retrying leaves nothing of the damaged copy in the way.
 if (state.phase === 'error') await fs.promises.rm(modelDir(), { recursive: true, force: true, maxRetries: 3, retryDelay: 120 }).catch(() => {});
 try {
  await download();
  if (taking?.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
  tell({ phase: 'ready', error: '', got: MODEL.bytes, verifiedAt: Date.now() });
 } catch (error) {
  if (error?.name === 'AbortError' || taking?.signal.aborted) tell({ phase: 'absent', error: '', got: 0 });
  else if (error?.code === 'space') tell({ phase: 'error', error: 'space', got: 0 });
  else if (error?.code === 'invalid') tell({ phase: 'error', error: 'invalid', got: 0 });
  else if (error?.code === 'local') tell({ phase: 'error', error: 'space', got: 0 });
  else tell({ phase: 'error', error: 'network', got: 0 });
 } finally {
  taking = null;
 }
 return snapshot();
}

function cancelPrepare() {
 if (taking) taking.abort();
 return snapshot();
}

async function remove() {
 if (busyJobs > 0 || waits.size > 0) return { ok: false, reason: 'busy', state: snapshot() };
 if (taking) return { ok: false, reason: 'downloading', state: snapshot() };
 if (state.phase === 'removing') return { ok: false, reason: 'busy', state: snapshot() };
 removing = (async () => {
  tell({ phase: 'removing', error: '' });
  stopWorker();
  try {
   await fs.promises.rm(modelDir(), { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
   tell({ phase: 'absent', error: '', got: 0, verifiedAt: 0 });
   return { ok: true, state: snapshot() };
  } catch {
   tell({ phase: 'error', error: 'remove', got: 0 });
   return { ok: false, reason: 'remove', state: snapshot() };
  } finally { removing = null; }
 })();
 return removing;
}

// ---- The worker

function stopWorker() {
 clearTimeout(idle);
 const old = child;
 child = childReady = null;
 for (const { reject } of waits.values()) reject(Object.assign(new Error('The engine was stopped'), { code: 'stopped' }));
 waits = new Map();
 try { old?.kill(); } catch {}
}

function rest() {
 clearTimeout(idle);
 idle = setTimeout(() => { if (!waits.size) stopWorker(); else rest(); }, IDLE);
 idle.unref?.();
}

function ask(name, args = {}, transfer = []) {
 return new Promise((resolve, reject) => {
  if (!child) { reject(new Error('The engine is not running')); return; }
  const id = ++number;
  waits.set(id, { resolve, reject });
  child.postMessage({ id, name, args }, transfer);
 });
}

function startWorker() {
 return childReady ||= (async () => {
  await fs.promises.mkdir(root(), { recursive: true });
  const own = child = utilityProcess.fork(path.join(__dirname, 'asr-worker.js'), [], { serviceName: 'OpenComputer Dictation', stdio: 'ignore' });
  own.once('spawn', () => { try { os.setPriority(own.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {} });
  own.on('message', data => {
   const wait = waits.get(data.id);
   waits.delete(data.id);
   if (data.error) {
    const error = new Error(data.error.message || 'engine');
    if (data.error.code) error.code = data.error.code;
    wait?.reject(error);
   } else wait?.resolve(data.result);
   rest();
  });
  own.on('exit', () => { if (child === own) { const pending = [...waits.values()]; child = childReady = null; for (const { reject } of pending) reject(new Error('The engine stopped')); waits = new Map(); } });
  await ask('start', { dir: modelDir() });
  rest();
 })().catch(error => { stopWorker(); throw error; });
}

let queue = Promise.resolve();
function transcribe(pcm, requested) {
 const job = queue.then(async () => {
  if (!supportedPlatform) throw Object.assign(new Error('Offline dictation is not available on this device'), { code: 'unsupported' });
  if (state.phase !== 'ready') throw Object.assign(new Error('The speech model is not ready'), { code: 'model' });
  busyJobs++;
  tell({});
  try {
   await startWorker();
   const sample = pcm instanceof Float32Array ? pcm : new Float32Array(pcm);
   const copy = new Float32Array(sample);
   const result = await ask('transcribe', { pcm: copy, language: requested || readLanguage() });
   return result;
  } catch (error) {
   if (error?.code !== 'model' && error?.code !== 'unsupported') error.code = error.code || 'engine';
   throw error;
  } finally {
   busyJobs = Math.max(0, busyJobs - 1);
   tell({});
  }
 });
 queue = job.catch(() => {});
 return job;
}

function openMicSettings() {
 try {
  if (process.platform === 'darwin') { shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'); return true; }
  if (process.platform === 'win32') { shell.openExternal('ms-settings:privacy-microphone'); return true; }
 } catch {}
 return false;
}

function register(fromApp) {
 const guard = work => async (event, ...args) => fromApp(event) ? work(...args) : null;
 ipcMain.handle('asr:state', guard(async () => { if (!initialized) { initialized = true; inspect().catch(() => {}); } return snapshot(); }));
 ipcMain.handle('asr:prepare', guard(() => prepare()));
 ipcMain.handle('asr:cancel', guard(() => cancelPrepare()));
 ipcMain.handle('asr:remove', guard(() => remove()));
 ipcMain.handle('asr:set-language', guard(async next => {
  if (typeof next !== 'string' || !(next === 'auto' || supportedSet.has(next))) return { ok: false, state: snapshot() };
  await saveLanguage(next);
  tell({});
  return { ok: true, state: snapshot() };
 }));
 ipcMain.handle('asr:open-mic-settings', guard(() => openMicSettings()));
 // macOS answers for the microphone itself; elsewhere the system's own prompt comes with the request to open it.
 ipcMain.handle('asr:mic-access', guard(async () => {
  // A test run with Chromium's synthetic microphone has no system prompt to answer.
  if (app.commandLine.hasSwitch('use-fake-device-for-media-stream')) return 'granted';
  if (process.platform !== 'darwin') return 'unknown';
  try {
   const status = systemPreferences.getMediaAccessStatus('microphone');
   if (status === 'not-determined') return await systemPreferences.askForMediaAccess('microphone') ? 'granted' : 'denied';
   return status;
  } catch { return 'unknown'; }
 }));
 ipcMain.handle('asr:transcribe', guard(async request => {
  try {
   const result = await transcribe(request?.pcm, request?.language);
   return { ok: true, ...result };
  } catch (error) {
   return { ok: false, error: error?.code || 'engine', message: String(error?.message || error) };
  }
 }));
 ipcMain.handle('asr:warm', guard(async () => { if (state.phase === 'ready') startWorker().then(() => ask('warm')).catch(() => {}); return true; }));
 const ownerTell = () => { for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send('dictation:owner', { busy: !!owner }); };
 ipcMain.handle('dictation:claim', async (event, token) => {
  if (!fromApp(event)) return { ok: false, busy: true };
  const id = String(token || '');
  if (!id) return { ok: false, busy: true };
  if (owner && owner.token !== id && owner.sender !== event.sender.id) return { ok: false, busy: true };
  owner = { token: id, sender: event.sender.id };
  ownerTell();
  return { ok: true };
 });
 ipcMain.handle('dictation:release', async (event, token) => {
  if (!fromApp(event)) return { ok: false };
  if (owner && owner.token === String(token || '') && owner.sender === event.sender.id) { owner = null; ownerTell(); }
  return { ok: true };
 });
 ipcMain.handle('dictation:status', guard(async () => ({ busy: !!owner })));
 app.on('web-contents-created', (_event, contents) => {
  contents.once('destroyed', () => { if (owner && owner.sender === contents.id) { owner = null; ownerTell(); } });
 });
 app.on('will-quit', stopWorker);
 // Check once the app is ready, so a model left on disk is known before the first composer asks.
 app.whenReady().then(() => { if (!initialized) { initialized = true; inspect().catch(() => {}); } });
}

module.exports = { register, snapshot, MODEL };
