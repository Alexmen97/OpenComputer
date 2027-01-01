'use strict';
// Offline dictation in the other three composers — split view, mini chat and the quick chat window — with the real
// engine, synthetic voice and an isolated profile. Also checks that closing the mini chat or hiding the quick window
// releases the microphone and that the one session of the app is shared between windows.
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const modelSource = process.env.OPENCOMPUTER_ASR_MODEL_DIR, audio = process.env.OPENCOMPUTER_ASR_AUDIO;
if (!modelSource || !audio || !fs.existsSync(path.join(modelSource, 'onnx', 'encoder_model_quantized.onnx')) || !fs.existsSync(audio)) {
 console.log(JSON.stringify({ skipped: 'set OPENCOMPUTER_ASR_MODEL_DIR and OPENCOMPUTER_ASR_AUDIO' })); app.exit(0);
}
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170-composers-'));
for (const name of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, name), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('use-file-for-fake-audio-capture', audio);
fs.cpSync(modelSource, path.join(output, 'profile', 'asr', 'models', 'whisper-small-q8'), { recursive: true });
fs.writeFileSync(path.join(output, 'profile', 'asr', 'settings.json'), JSON.stringify({ language: 'it' }));
const report = { checks: [], failed: [], errors: [] }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('composers check timeout')), 110000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let main = () => null; const update = require(path.join(root, 'desktop/update.js')), quicks = require(path.join(root, 'desktop/quick.js')), setup = update.setup; update.setup = host => { main = host.window; return setup(host); };
const cdpErrors = new Set();
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
// Two synthetic chats with their own folders (the workspace folders are temporary); no key or provider is real.
const work1 = path.join(output, 'uno'), work2 = path.join(output, 'due'); fs.mkdirSync(work1, { recursive: true }); fs.mkdirSync(work2, { recursive: true });
const store = path.join(output, 'profile', 'store'); fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
const a = 'composerchata', b = 'composerchatb', t0 = 1767100000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work1, name: 'Uno', collapsed: false }, { path: work2, name: 'Due', collapsed: false }], home: { collapsed: false }, chats: [
 { id: a, title: 'Chat principale', folder: work1, created: t0, updated: t0 + 2000, pinned: false, named: true },
 { id: b, title: 'Chat divisa', folder: work2, created: t0, updated: t0 + 1000, pinned: false, named: true },
] }));
for (const id of [a, b]) {
 const file = path.join(store, 'chats', `${id}.json`); if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ version: 1, messages: [{ role: 'user', text: 'Ciao', content: 'Ciao', attachments: [], at: t0 }], tokens: 0 }));
}
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = main(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1360, 900); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 wc.debugger.attach('1.3'); await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
 const keyOn = async (wc, key, modifiers = 0) => {
  const base = { key, code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, modifiers };
  await wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: '\r', unmodifiedText: '\r' });
  await wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
 };
 const SHIFT = 8;
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const untilOn = async (exec, code, ms = 25000) => { const end = Date.now() + ms; for (;;) { const v = await exec(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(150); } };
 const until = (code, ms) => untilOn(js, code, ms);
 const fakeModel = `(()=>{const m={id:'openai:gpt-4o',provider:'openai',api:'gpt-4o',name:'GPT-4o',context:128000,efforts:['low','medium','high'],defaultEffort:'medium',thinking:'levels',tools:true,vision:true};settings.keys.openai='synthetic-fixture';settings.catalog.openai=[m];settings.models=[m];settings.model=m.id;settings.settled=true;settings.tell();return 0})()`;
 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof Dictation!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 await until("Dictation.state && Dictation.state.phase === 'ready'", 15000);
 await js(fakeModel); await until("!document.querySelector('.main .connect-card')", 5000);
 await js("window.workspaceMode?.apply('ghost',{animate:false});0"); await wait(200);
 await js(`chat.open(${JSON.stringify(a)}).then(()=>0)`); await wait(600);

 // ---- Split view: the second pane has its own microphone and dictation writes only its own draft
 await js(`splitView.open(${JSON.stringify(b)}).then(()=>0)`); await wait(1100);
 check('split pane has its own microphone button next to Send', await js("!!splitView.pane?.composer.querySelector('.composer-dictate') && splitView.pane.composer.querySelector('.composer-tools') !== undefined"), true);
 await js("(()=>{const i=document.querySelector('.main .composer-input');i.value='Bozza principale';i.dispatchEvent(new Event('input',{bubbles:true}));const j=splitView.pane.input;j.value='Bozza divisa';j.dispatchEvent(new Event('input',{bubbles:true}));return 0})()");
 await js("splitView.pane.composer.querySelector('.composer-dictate').click();0");
 const splitActive = await until("splitView.pane.dictation?.state === 'active'", 9000);
 check('dictation starts in the split composer', splitActive, true);
 check('the main composer shows the shared session in another chat', await js("document.querySelector('.main .composer-dictate').getAttribute('aria-label')"), 'Dettatura in corso in un’altra chat');
 await wait(3100);
 check('split: Insert is enabled while listening without a pause', await js("(()=>{const b=splitView.pane.composer.querySelector('.dictation-bar [data-action=\"insert\"]');return [splitView.pane.dictation.state,b.getAttribute('aria-disabled'),b.classList.contains('is-disabled')]})()"), ['active', null, false]);
 check('split: Send is suspended and semantically disabled during dictation', await js("(()=>{const s=splitView.pane.sendButton;return [s.hasAttribute('suspended'),s.hasAttribute('disabled'),s.button.disabled,s.button.getAttribute('aria-label').includes(I18n.t('dictation.sendSuspended'))]})()"), [true, true, true, true]);
 await js("(()=>{const i=splitView.pane.input;i.focus();i.setSelectionRange(i.value.length,i.value.length);return 0})()");
 await keyOn(wc, 'Enter', SHIFT); await wait(180);
 const splitShift = await js("(()=>{const i=splitView.pane.input;return {value:i.value,busy:splitView.pane.chat.busy}})()");
 check('split: Shift+Enter adds a line break during dictation', [splitShift.value, splitShift.busy], ['Bozza divisa\n', false]);
 await keyOn(wc, 'Enter', 0); await wait(180);
 check('split: plain Enter does not send during dictation', await js("(()=>{const i=splitView.pane.input;return {value:i.value,busy:splitView.pane.chat.busy}})()"), { value: 'Bozza divisa\n', busy: false });
 await js("(()=>{const i=splitView.pane.input;i.value='Bozza divisa';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()"); await wait(100);
 await js("splitView.pane.composer.querySelector('.dictation-bar [data-action=\"toggle\"]').click();0"); await wait(250);
 check('split: Send stays suspended in pause', await js("(()=>{const s=splitView.pane.sendButton;return [s.hasAttribute('suspended'),s.hasAttribute('disabled'),s.button.getAttribute('aria-label').includes(I18n.t('dictation.sendSuspended'))]})()"), [true, true, true]);
 await js("splitView.pane.composer.querySelector('.dictation-bar [data-action=\"insert\"]').click();0");
 const splitDone = await until("splitView.pane.dictation?.state === 'transient' && splitView.pane.dictation.notice === 'inserted'", 25000);
 check('split dictation inserts into the split draft, not the main one', [splitDone, await js("splitView.pane.input.value.startsWith('Bozza divisa ')"), await js("document.querySelector('.main .composer-input').value")], [true, true, 'Bozza principale']);
 await wait(1900);

 // ---- Mini chat: its own microphone; closing it releases the microphone and discards the session
 await js("MiniChat.open({settings, source: chat, library});0"); await wait(800);
 check('mini chat has its own microphone button before Send', await js("(()=>{const m=[...MiniChat.visible].at(-1);const b=m?.dialog.querySelector('.composer-dictate');return !!b && b.nextElementSibling?.classList.contains('composer-send')})()"), true);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.input.value='Bozza mini';m.input.dispatchEvent(new Event('input',{bubbles:true}));m.dialog.querySelector('.composer-dictate').click();return 0})()");
 const miniActive = await until("(()=>{const m=[...MiniChat.visible].at(-1);return m?.dictation?.state === 'active'})()", 9000);
 check('dictation starts in the mini chat', miniActive, true);
 await wait(900);
 check('mini: Insert is enabled while listening without a pause', await js("(()=>{const m=[...MiniChat.visible].at(-1);const b=m.dialog.querySelector('.dictation-bar [data-action=\"insert\"]');return [m.dictation.state,b.getAttribute('aria-disabled'),b.classList.contains('is-disabled')]})()"), ['active', null, false]);
 check('mini: Send is suspended and semantically disabled during dictation', await js("(()=>{const m=[...MiniChat.visible].at(-1),s=m.send;return [s.hasAttribute('suspended'),s.hasAttribute('disabled'),s.button.disabled,s.button.getAttribute('aria-label').includes(I18n.t('dictation.sendSuspended'))]})()"), [true, true, true, true]);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.input.focus();m.input.setSelectionRange(m.input.value.length,m.input.value.length);return 0})()");
 await keyOn(wc, 'Enter', SHIFT); await wait(180);
 check('mini: Shift+Enter adds a line break during dictation', await js("(()=>{const m=[...MiniChat.visible].at(-1);return [m.input.value,m.chat.busy]})()"), ['Bozza mini\n', false]);
 await keyOn(wc, 'Enter', 0); await wait(180);
 check('mini: plain Enter does not send during dictation', await js("(()=>{const m=[...MiniChat.visible].at(-1);return [m.input.value,m.chat.busy]})()"), ['Bozza mini\n', false]);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.input.value='Bozza mini';m.input.dispatchEvent(new Event('input',{bubbles:true}));return 0})()"); await wait(100);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.close();return 0})()"); await wait(500);
 check('closing the mini chat lets the microphone go and frees the session', await js("window.opencomputer.dictation.status()"), { busy: false });
 await js("[...MiniChat.visible].at(-1)?.destroy?.();0"); await wait(200);

 // ---- Quick chat window: dictation in its composer, and hiding the window releases the session
 quicks.show();
 let qw = null; for (let k = 0; k < 200; k++) { qw = quicks.window; if (qw && !qw.isDestroyed() && !qw.webContents.isLoading() && qw.isVisible()) break; await wait(50); }
 const qjs = code => qw.webContents.executeJavaScript(code);
 const untilQ = (code, ms) => untilOn(qjs, code, ms);
 for (let k = 0; k < 300 && !await qjs("typeof quickChat!=='undefined' && typeof settings!=='undefined' && quickChat.open").catch(() => false); k++) await wait(50);
 await wait(600);
 await qjs(fakeModel); await wait(400);
 check('quick chat has its own microphone button next to Send', await qjs("(()=>{const b=quickChat.composer.querySelector('.composer-dictate');return !!b && b.nextElementSibling?.classList.contains('composer-send')})()"), true);
 // While the main window is dictating, the quick microphone says another chat is using it (no chat name).
 await js("document.querySelector('.main .composer-dictate').click();0");
 await until("composerDictation.state === 'active'", 9000);
 await wait(350);
 check('quick window shows the shared session from the main window without names', await qjs("document.querySelector('.composer-dictate').getAttribute('aria-label')"), 'Dettatura in corso in un’altra chat');
 await qjs("document.querySelector('.composer-dictate').click();0"); await wait(200);
 check('quick microphone explains the busy reason when pressed', await qjs("document.querySelector('.dictation-text')?.textContent"), 'Dettatura in corso in un’altra chat');
 await js("document.querySelector('.main .dictation-bar [data-action=\"cancel\"]').click();0"); await wait(400);
 // Quick window dictates and inserts into its own draft.
 await qjs("(()=>{const i=quickChat.input;i.value='Bozza rapida';i.dispatchEvent(new Event('input',{bubbles:true}));i.focus();return 0})()");
 await qw.webContents.debugger.attach('1.3'); await qw.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
 await qjs("document.querySelector('.composer-dictate').click();0");
 const quickActive = await untilQ("quickChat.dictation?.state === 'active'", 9000);
 check('dictation starts in the quick chat window', quickActive, true);
 await wait(3100);
 check('quick: Insert is enabled while listening without a pause', await qjs("(()=>{const b=document.querySelector('.dictation-bar [data-action=\"insert\"]');return [quickChat.dictation.state,b.getAttribute('aria-disabled'),b.classList.contains('is-disabled')]})()"), ['active', null, false]);
 check('quick: Send is suspended and semantically disabled during dictation', await qjs("(()=>{const s=quickChat.send;return [s.hasAttribute('suspended'),s.hasAttribute('disabled'),s.button.disabled,s.button.getAttribute('aria-label').includes(I18n.t('dictation.sendSuspended'))]})()"), [true, true, true, true]);
 await qjs("(()=>{const i=quickChat.input;i.focus();i.setSelectionRange(i.value.length,i.value.length);return 0})()");
 await keyOn(qw.webContents, 'Enter', SHIFT); await wait(180);
 check('quick: Shift+Enter adds a line break during dictation', await qjs("(()=>{const i=quickChat.input;return [i.value,quickChat.chat.busy]})()"), ['Bozza rapida\n', false]);
 await keyOn(qw.webContents, 'Enter', 0); await wait(180);
 check('quick: plain Enter does not send during dictation', await qjs("(()=>{const i=quickChat.input;return [i.value,quickChat.chat.busy]})()"), ['Bozza rapida\n', false]);
 await qjs("(()=>{const i=quickChat.input;i.value='Bozza rapida';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()"); await wait(100);
 await qjs("document.querySelector('.dictation-bar [data-action=\"toggle\"]').click();0"); await wait(250);
 check('quick: Send stays suspended in pause', await qjs("(()=>{const s=quickChat.send;return [s.hasAttribute('suspended'),s.hasAttribute('disabled'),s.button.getAttribute('aria-label').includes(I18n.t('dictation.sendSuspended'))]})()"), [true, true, true]);
 await qjs("document.querySelector('.dictation-bar [data-action=\"insert\"]').click();0");
 const quickDone = await untilQ("quickChat.dictation?.state === 'transient' && quickChat.dictation.notice === 'inserted'", 25000);
 check('quick chat inserts into its own draft', [quickDone, await qjs("quickChat.input.value.startsWith('Bozza rapida ')")], [true, true]);
 await wait(1900);
 // Start again and hide the quick window: the microphone closes and the session is freed.
 await qjs("document.querySelector('.composer-dictate').click();0");
 await untilQ("quickChat.dictation?.state === 'active'", 9000);
 await qjs("window.opencomputer.quickChat.hide();0"); await wait(700);
 check('hiding the quick chat stops its dictation and frees the microphone', [await qjs("quickChat.dictation?.state"), await js("window.opencomputer.dictation.status()")], ['idle', { busy: false }]);
 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
