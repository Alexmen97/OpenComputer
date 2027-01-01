'use strict';

// "File prodotti": the files chats record as made by their agent, plus the user's attachments for the chat's own view.
// Nothing is scanned at large: the only places read are the app's chat store (a chat that is not protected) and the
// exact paths those messages name. The list carries no local paths to the page: every action goes through an opaque
// id and is authorized again against the index and the chat's state at the moment it is used. A chat with a password
// never enters the collection, not even while it is open; its own view is allowed only while its key is present.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const Core = require('./produced-core');
const Tools = require('./tools');
const Pictures = require('./pictures');

const CHAT_KEY = /^chats\/([a-z0-9-]+)$/;
let hooks = null;
let dirty = true;
let building = null;
let all = [], byId = new Map();
let announced = 0;
// References of the own view of a protected chat that is open: kept in memory only, while the chat's key is here.
const ephemeral = new Map();

function setup(options) {
 hooks = options;
 const guard = work => async (event, ...args) => hooks.fromApp(event) ? work(event, ...args) : null;
 ipcMain.handle('files:list', guard((event, request) => list(request || {})));
 ipcMain.handle('files:preview', guard((event, id) => preview(id)));
 ipcMain.handle('files:launch', guard((event, id) => launch(id)));
 ipcMain.handle('files:reveal', guard((event, id) => reveal(id)));
 ipcMain.handle('files:locate', guard((event, id) => locate(id)));
 hooks.onStore?.(key => written(key));
 purgeProtected().catch(() => {});
}

function changed() {
 clearTimeout(announced);
 announced = setTimeout(() => {
  for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send('files:changed');
 }, 60);
 announced.unref?.();
}

function written(key) {
 if (!hooks) return;
 if (key === 'index' || key === 'index.json' || CHAT_KEY.test(key) || /^mini\/[a-z0-9-]+$/.test(key) || /^produced\/[a-z0-9-]+$/.test(key)) {
  dirty = true;
  if (key === 'index') purgeProtected().catch(() => {});
  changed();
 }
}

// A protected chat leaves nothing of its files in the global store: any record commands left for it is removed at once.
async function purgeProtected() {
 let index = null;
 try { index = await hooks.store.read('index'); } catch { return; }
 if (!index || !Array.isArray(index.chats)) return;
 for (const chat of index.chats) {
  if (!chat?.id || !chat.lock) continue;
  try { if (await hooks.store.read(`produced/${chat.id}`)) await hooks.store.remove(`produced/${chat.id}`); } catch {}
 }
}

function chatCwd(chat) {
 if (!chat) return '';
 if (typeof chat.space === 'string' && chat.space) return path.join(Tools.CHATS, chat.space);
 return typeof chat.folder === 'string' ? chat.folder : '';
}

function inside(root, file, platform = process.platform) {
 const relative = path.relative(platform === 'linux' ? root : root.toLowerCase(), platform === 'linux' ? file : file.toLowerCase());
 return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

// Paths the app never serves through the collection: its own profile and the parts of ~/OpenComputer that are not chats.
function privatePath(full) {
 const profile = path.resolve(app.getPath('userData'));
 if (inside(profile, full)) return true;
 const home = os.homedir();
 if (inside(path.join(home, 'OpenComputer'), full) && !inside(path.join(home, 'OpenComputer', 'Chats'), full)) return true;
 return false;
}

function publicItem(item, stat, chat) {
 const st = stat?.stat || stat;
 const available = !!st?.isFile();
 return {
  id: item.id, chatId: item.chatId, chatTitle: chat?.lock ? '' : String(chat?.title || ''),
  anchor: item.anchor, origin: item.origin, via: item.via || '', tool: item.tool || '',
  name: item.name, ext: Core.extOf(item.name), category: Core.categoryOf(item.name),
  at: Number(item.at) || 0, size: available ? Number(st.size) : (item.size ?? null), available,
  preview: Core.previewKind(item.name) || 'none', open: Core.openKind(item.name) || 'none',
  jumpable: !!item.jumpable,
 };
}

// Which chat of the index owns a path under Chats: a chat's own folder is the only place among them it may come from.
function ownChatPath(item, chat, full) {
 const chatsRoot = path.resolve(Tools.CHATS);
 if (!inside(chatsRoot, full)) return true;
 if (typeof chat?.space !== 'string' || !chat.space) return false;
 const relative = path.relative(chatsRoot, full);
 if (relative.startsWith('..') || path.isAbsolute(relative)) return false;
 return relative.split(path.sep)[0] === chat.space;
}

async function statFile(item, chat) {
 if (!item.file || !path.isAbsolute(item.file)) return null;
 try {
  const full = path.resolve(item.file);
  if (privatePath(full)) return null;
  if (!ownChatPath(item, chat, full)) return null;
  const lstat = await fs.promises.lstat(full);
  if (!lstat.isFile() || lstat.isSymbolicLink()) return null;
  // A directory that is itself a link (as /tmp on macOS) is fine; the file at the end may not be a link.
  const real = await fs.promises.realpath(full);
  if (privatePath(real)) return null;
  if (!ownChatPath(item, chat, real)) return null;
  if (path.basename(real) !== path.basename(full)) return null;
  return { full: real, stat: lstat };
 } catch {
  return null;
 }
}

function commandRefs(chatId) {
 return hooks.store.read(`produced/${chatId}`).then(data => Array.isArray(data?.refs) ? data.refs : []).catch(() => []);
}

async function chatItems(chat, { withAttachments = true } = {}) {
 const cwd = chatCwd(chat);
 const collected = [], frames = [];
 if (withAttachments) {
  for (const [kind, source] of [['chats', 'chats'], ['mini', 'mini']]) {
   const data = await hooks.store.read(`${kind}/${chat.id}`).catch(() => null);
   if (!data || data.sealed || !Array.isArray(data.messages)) continue;
   const parsed = Core.parseMessages({ chatId: chat.id, messages: data.messages, cwd, source });
   collected.push(...parsed.refs);
   frames.push(...parsed.frames);
  }
 } else {
  // A global listing never needs a chat's attachments; tool calls still come from its messages.
  for (const [kind, source] of [['chats', 'chats'], ['mini', 'mini']]) {
   const data = await hooks.store.read(`${kind}/${chat.id}`).catch(() => null);
   if (!data || data.sealed || !Array.isArray(data.messages)) continue;
   const parsed = Core.parseMessages({ chatId: chat.id, messages: data.messages, cwd, source });
   collected.push(...parsed.refs.filter(ref => ref.origin !== 'attachment'));
   frames.push(...parsed.frames);
  }
 }
 for (const frame of frames) {
  let names = [];
  try { if (!privatePath(frame.folder)) names = await fs.promises.readdir(frame.folder); } catch {}
  for (const name of Core.pickFrames(names, frame)) {
   collected.push({ chatId: chat.id, anchor: frame.anchor, origin: 'generated', tool: frame.tool, name, file: path.join(frame.folder, name), size: null, at: frame.at, source: frame.source });
  }
 }
 for (const ref of await commandRefs(chat.id)) {
  if (typeof ref?.file !== 'string' || !ref.anchor) continue;
  collected.push({ chatId: chat.id, anchor: ref.anchor, origin: 'generated', via: 'command', tool: ref.tool || 'command', name: Core.cleanName(ref.name || ref.file), file: ref.file, size: null, at: Number(ref.at) || 0, source: 'command' });
 }
 const unique = new Map();
 for (const ref of collected) {
  if (!ref.name) continue;
  const id = Core.refId({ chatId: chat.id, anchor: ref.anchor, origin: ref.origin, name: ref.name, file: ref.file || ref.name });
  if (!unique.has(id)) unique.set(id, { ...ref, id });
 }
 return [...unique.values()];
}

async function rebuild() {
 if (building) return building;
 dirty = false;
 building = (async () => {
  let index = null;
  try { index = await hooks.store.read('index'); } catch { index = null; }
  const chats = Array.isArray(index?.chats) ? index.chats.filter(chat => chat?.id && typeof chat.folder === 'string') : [];
  const items = [], map = new Map();
  for (const chat of chats) {
   if (chat.lock) continue; // Protected chats never enter the collection, open or locked.
   let refs = [];
   try { refs = await chatItems(chat, { withAttachments: false }); } catch { refs = []; }
   let messages = null;
   const readMessages = async () => {
    if (messages) return messages;
    messages = [];
    for (const kind of ['chats', 'mini']) {
     const data = await hooks.store.read(`${kind}/${chat.id}`).catch(() => null);
     if (data && !data.sealed && Array.isArray(data.messages)) messages.push(...data.messages);
    }
    return messages;
   };
   for (const ref of refs) {
    const stat = await statFile(ref, chat);
    const list = await readMessages();
    const jumpable = ref.source === 'command' ? Core.findAnchor(list, ref.anchor) >= 0 : true;
    const item = { ...ref, jumpable: ref.origin === 'attachment' || ref.source !== 'command' ? true : jumpable, chatTitle: chat.title || '', chat };
    items.push({ item, stat, chat });
    map.set(item.id, { item, chat });
   }
  }
  all = items;
  byId = map;
 })();
 try { await building; } finally { building = null; }
}

async function ready(force = false) {
 if (force) dirty = true;
 while (dirty || building) {
  if (building) { await building; continue; }
  await rebuild();
 }
}

function sortItems(list) {
 return list.sort((a, b) => (b.at - a.at) || String(a.name || '').localeCompare(String(b.name || '')) || String(a.id).localeCompare(String(b.id)));
}

function filterItems(list, { query = '', category = 'all' } = {}) {
 const cat = Core.CATEGORIES.includes(category) ? category : 'all';
 return list.filter(item => (cat === 'all' || Core.categoryOf(item.name) === cat) && Core.matches({ name: item.name, chatTitle: item.chatTitle ?? item.chat?.title ?? '' }, query));
}

async function list(request) {
 await ready();
 const { query = '', category = 'all', chatId = '' } = request || {};
 if (chatId) {
  let index = null;
  try { index = await hooks.store.read('index'); } catch {}
  const chat = Array.isArray(index?.chats) ? index.chats.find(one => one?.id === chatId) : null;
  if (!chat) return { ok: true, locked: false, items: [], title: '' };
  if (chat.lock && !Pictures.unlocked(chatId)) { ephemeral.delete(chatId); return { ok: false, reason: 'locked', items: [] }; }
  let source;
  if (chat.lock) {
   // The page holds the decrypted messages while the chat is open; they are read here for this view only and never kept.
   const refs = [];
   if (Array.isArray(request.messages)) {
    const cwd = chatCwd(chat);
    for (const [kind, sourceKind] of [['main', 'chats'], ['mini', 'mini']]) {
     const messages = kind === 'main' ? request.messages : [];
     const parsed = Core.parseMessages({ chatId, messages, cwd, source: sourceKind });
     refs.push(...parsed.refs);
     for (const frame of parsed.frames) {
      let names = []; try { if (!privatePath(frame.folder)) names = await fs.promises.readdir(frame.folder); } catch {}
      for (const name of Core.pickFrames(names, frame)) refs.push({ chatId, anchor: frame.anchor, origin: 'generated', tool: frame.tool, name, file: path.join(frame.folder, name), size: null, at: frame.at, source: sourceKind });
     }
    }
    if (Array.isArray(request.miniMessages)) {
     const parsed = Core.parseMessages({ chatId, messages: request.miniMessages, cwd, source: 'mini' });
     refs.push(...parsed.refs);
     for (const frame of parsed.frames) {
      let names = []; try { if (!privatePath(frame.folder)) names = await fs.promises.readdir(frame.folder); } catch {}
      for (const name of Core.pickFrames(names, frame)) refs.push({ chatId, anchor: frame.anchor, origin: 'generated', tool: frame.tool, name, file: path.join(frame.folder, name), size: null, at: frame.at, source: 'mini' });
     }
    }
    const unique = new Map();
    for (const ref of refs) { const id = Core.refId({ chatId, anchor: ref.anchor, origin: ref.origin, name: ref.name, file: ref.file || ref.name }); if (!unique.has(id)) unique.set(id, { ...ref, id, source: ref.source || 'chats' }); }
    ephemeral.set(chatId, [...unique.values()]);
   }
   source = ephemeral.get(chatId) || [];
  } else source = await chatItems(chat, { withAttachments: true });
  const entries = [];
  for (const ref of source) {
   const stat = await statFile(ref, chat);
   let jumpable = true;
   if (ref.source === 'command') {
    const messages = [];
    for (const kind of ['chats', 'mini']) {
     const data = await hooks.store.read(`${kind}/${chatId}`).catch(() => null);
     if (data && !data.sealed && Array.isArray(data.messages)) messages.push(...data.messages);
    }
    jumpable = Core.findAnchor(messages, ref.anchor) >= 0;
   }
   entries.push({ ref: { ...ref, jumpable }, stat, chat });
  }
  const chosen = filterItems(entries.map(entry => ({ ...entry.ref, chatTitle: chat.lock ? '' : chat.title || '', _entry: entry })), { query, category });
  return { ok: true, locked: false, title: chat.lock ? '' : chat.title || '', items: sortItems(chosen).map(item => publicItem(item, item._entry.stat, chat)) };
 }
 const filtered = filterItems(all.map(entry => ({ ...entry.item, chatTitle: entry.chat.lock ? '' : entry.chat.title || '', _entry: entry })), { query, category });
 const out = [];
 for (const item of sortItems(filtered)) {
  const entry = item._entry;
  const stat = await statFile(entry.item, entry.chat);
  out.push(publicItem(entry.item, stat, entry.chat));
 }
 return { ok: true, items: out };
}

// The item as it stands now, checked again against the index, the chat's messages and the file on disk.
async function fresh(id) {
 if (typeof id !== 'string' || !id) return { reason: 'unavailable' };
 await ready();
 const known = byId.get(id);
 if (!known) {
  // The own view of a protected chat that is open: its items exist only while its key does, and never in the global list.
  let index = null;
  try { index = await hooks.store.read('index'); } catch {}
  for (const chat of Array.isArray(index?.chats) ? index.chats : []) {
   if (!chat?.id || !chat.lock || !Pictures.unlocked(chat.id)) continue;
   const ref = (ephemeral.get(chat.id) || []).find(one => one.id === id);
   if (ref) return finish(ref, chat);
  }
  return { reason: 'unavailable' };
 }
 let index = null;
 try { index = await hooks.store.read('index'); } catch {}
 const chat = Array.isArray(index?.chats) ? index.chats.find(one => one?.id === known.chat.id) : null;
 if (!chat) return { reason: 'unavailable', chatId: known.chat.id };
 if (chat.lock && !Pictures.unlocked(chat.id)) return { reason: 'locked', chatId: chat.id };
 // Re-read this chat from its own record: a file reference that is no longer in its messages is gone.
 const refs = await chatItems(chat, { withAttachments: true });
 const ref = refs.find(one => one.id === id);
 if (!ref) {
  // A protected chat's open view reads its own references from the transient copy of the open view.
  if (!chat.lock || !Pictures.unlocked(chat.id)) return { reason: chat.lock ? 'locked' : 'unavailable', chatId: chat.id };
  const again = (ephemeral.get(chat.id) || []).find(one => one.id === id);
  if (!again) return { reason: 'unavailable', chatId: chat.id };
  return finish(again, chat);
 }
 return finish(ref, chat);
}

async function finish(ref, chat) {
 let jumpable = true;
 if (ref.source === 'command') {
  const messages = [];
  for (const kind of ['chats', 'mini']) {
   const data = await hooks.store.read(`${kind}/${chat.id}`).catch(() => null);
   if (data && !data.sealed && Array.isArray(data.messages)) messages.push(...data.messages);
  }
  jumpable = Core.findAnchor(messages, ref.anchor) >= 0;
 }
 const item = { ...ref, jumpable };
 const found = await statFile(item, chat);
 return { item, chat, found };
}

function publicFrom(checked) {
 return publicItem(checked.item, checked.found?.stat, checked.chat);
}

// PNG, JPEG and WebP: the format is read from the bytes; anything else is not shown as a picture.
function imageInfo(buffer) {
 const b = buffer;
 if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
  return { mime: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
 }
 if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
  let at = 2;
  while (at + 4 <= b.length) {
   if (b[at] !== 0xff) { at++; continue; }
   let marker = b[at + 1];
   while (marker === 0xff && at + 2 < b.length) { at++; marker = b[at + 1]; }
   if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { at += 2; continue; }
   if (marker === 0xd9 || marker === 0xda) break;
   if (at + 4 > b.length) break;
   const size = b.readUInt16BE(at + 2);
   if (size < 2) break;
   if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
    if (at + 9 > b.length) break;
    return { mime: 'image/jpeg', height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7) };
   }
   at += 2 + size;
  }
  return null;
 }
 if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X' && b.length >= 30) return { mime: 'image/webp', width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (kind === 'VP8L' && b.length >= 25 && b[20] === 0x2f) { const bits = b.readUInt32LE(21); return { mime: 'image/webp', width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) }; }
  if (kind === 'VP8 ' && b.length >= 30 && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return { mime: 'image/webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
 }
 return null;
}

function decodePrefix(buffer) {
 const decoder = new TextDecoder('utf-8', { fatal: true });
 for (let cut = 0; cut <= 3 && cut < buffer.length; cut++) {
  try { return decoder.decode(buffer.subarray(0, buffer.length - cut)); } catch {}
 }
 return null;
}

async function preview(id) {
 const checked = await fresh(id);
 if (checked.reason) return { ok: false, reason: checked.reason };
 const base = { ok: true, item: publicFrom(checked) };
 const found = checked.found;
 if (!found) return { ...base, item: { ...base.item, available: false, size: checked.item.size ?? null }, preview: { kind: 'missing' } };
 const name = checked.item.name, kind = Core.previewKind(name);
 if (!kind) return { ...base, preview: { kind: 'none' } };
 if (found.stat.size === 0) return { ...base, preview: { kind: 'empty' } };
 if (kind === 'image') {
  if (found.stat.size > Core.IMAGE_MAX.bytes) return { ...base, preview: { kind: 'too-big' } };
  let buffer;
  try { buffer = await fs.promises.readFile(found.full); } catch { return { ok: false, reason: 'missing', item: { ...base.item, available: false } }; }
  const info = imageInfo(buffer);
  if (!info || !info.width || !info.height) return { ...base, preview: { kind: 'none' } };
  if (info.width * info.height > Core.IMAGE_MAX.pixels) return { ...base, preview: { kind: 'too-big' } };
  return { ...base, preview: { kind: 'image', mime: info.mime, width: info.width, height: info.height, size: buffer.length, dataUrl: `data:${info.mime};base64,${buffer.toString('base64')}` } };
 }
 // Text: a bounded prefix, read as UTF-8; bytes that are not text are not shown.
 let handle;
 try {
  handle = await fs.promises.open(found.full, 'r');
  const length = Math.min(found.stat.size, Core.PREVIEW_MAX.bytes);
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, 0);
  const slice = buffer.subarray(0, bytesRead);
  if (slice.includes(0)) return { ...base, preview: { kind: 'none' } };
  const text = decodePrefix(slice);
  if (text === null) return { ...base, preview: { kind: 'none' } };
  let partial = found.stat.size > Core.PREVIEW_MAX.bytes;
  let shown = text.replace(/\r\n?/g, '\n');
  const lines = shown.split('\n');
  if (lines.length > Core.PREVIEW_MAX.lines) { shown = lines.slice(0, Core.PREVIEW_MAX.lines).join('\n'); partial = true; }
  return { ...base, preview: { kind: 'text', text: shown, partial, lines: Math.min(lines.length, Core.PREVIEW_MAX.lines), size: found.stat.size } };
 } catch {
  return { ok: false, reason: 'missing', item: { ...base.item, available: false } };
 } finally {
  await handle?.close().catch(() => {});
 }
}

async function launch(id) {
 const checked = await fresh(id);
 if (checked.reason) return { ok: false, reason: checked.reason };
 if (!checked.found) return { ok: false, reason: 'missing' };
 // Only ordinary files whose kind is on the allow-list are handed to the desktop: never a program, script or shortcut.
 if (Core.openKind(checked.item.name) !== 'system') return { ok: false, reason: 'blocked' };
 try {
  const error = await shell.openPath(checked.found.full);
  return error ? { ok: false, reason: 'open-failed' } : { ok: true };
 } catch {
  return { ok: false, reason: 'open-failed' };
 }
}

async function reveal(id) {
 const checked = await fresh(id);
 if (checked.reason) return { ok: false, reason: checked.reason };
 if (!checked.found) return { ok: false, reason: 'missing' };
 try {
  shell.showItemInFolder(checked.found.full);
  return { ok: true };
 } catch {
  return { ok: false, reason: 'reveal-failed' };
 }
}

async function locate(id) {
 const checked = await fresh(id);
 if (checked.reason) return { ok: false, reason: checked.reason };
 const messages = [];
 for (const kind of ['chats', 'mini']) {
  const data = await hooks.store.read(`${kind}/${checked.chat.id}`).catch(() => null);
  if (data && !data.sealed && Array.isArray(data.messages)) messages.push({ kind, messages: data.messages });
 }
 let at = -1, inKind = '';
 for (const group of messages) {
  const index = Core.findAnchor(group.messages, checked.item.anchor);
  if (index >= 0) { at = index; inKind = group.kind; break; }
 }
 return { ok: true, item: publicFrom(checked), messageExists: at >= 0, source: inKind, chatId: checked.chat.id, anchor: checked.item.anchor, locked: !!checked.chat.lock };
}

// ---- What commands made: recorded when the app sees the folder change around them

function isShell(name) { return name === 'run_zsh' || name === 'run_bash' || name === 'run_powershell'; }

async function noteCommand({ chatId, callId, tool, cwd, files, at = Date.now() }) {
 if (!chatId || !callId || !Array.isArray(files) || !files.length) return;
 let index = null;
 try { index = await hooks.store.read('index'); } catch {}
 const chat = Array.isArray(index?.chats) ? index.chats.find(one => one?.id === chatId) : null;
 if (!chat || chat.lock) return; // Never keep command provenance for a protected chat.
 const key = `produced/${chatId}`, data = await hooks.store.read(key).catch(() => null);
 const refs = Array.isArray(data?.refs) ? data.refs.slice() : [];
 const anchor = `t:${callId}`;
 for (const relative of files.slice(0, 200)) {
  const full = path.resolve(cwd, relative);
  if (privatePath(full)) continue;
  try {
   const stat = await fs.promises.lstat(full);
   if (!stat.isFile() || stat.isSymbolicLink()) continue;
   const name = path.basename(full);
   if (refs.some(ref => ref.anchor === anchor && Core.pathKey(ref.file) === Core.pathKey(full))) continue;
   refs.push({ anchor, origin: 'generated', via: 'command', tool, name, file: full, at });
  } catch {}
 }
 if (refs.length > 600) refs.splice(0, refs.length - 600);
 await hooks.store.write(key, { version: 1, refs });
 dirty = true;
 changed();
}

// A shell or command tool in a chat whose folder can be watched: before and after, what the command added or changed.
async function observeTool({ id, name, args, cwd, meta, run }) {
 if (!isShell(name) || !meta?.chat || !meta?.call || typeof cwd !== 'string' || !path.isAbsolute(cwd)) return run();
 const token = await Tools.mark(cwd).catch(() => '');
 const result = await run();
 try {
  if (token && result?.code !== undefined && !result?.cancelled) {
   const changes = await Tools.changes(token).catch(() => null);
   if (changes) {
    const files = [...new Set([...(changes.added || []), ...(changes.touched || [])])];
    await noteCommand({ chatId: String(meta.chat), callId: String(meta.call), tool: name, cwd, files }).catch(() => {});
   }
  }
 } catch {}
 return result;
}

// Locking a protected chat lets go of its transient references at once (desktop/main.js, pictures:lock).
function chatLocked(chatId) {
 const id = String(chatId || '');
 if (ephemeral.delete(id)) changed();
}

async function chatRemoved(chatId) {
 await hooks.store.remove(`produced/${chatId}`).catch(() => {});
 dirty = true;
 changed();
}

module.exports = {
 setup, written, changed, list, preview, launch, reveal, locate, observeTool, noteCommand, chatRemoved, chatLocked, changedSoon: changed,
 _internal: { imageInfo, privatePath, ownChatPath, chatItems },
};
