'use strict';
// QA-170-06: while the microphone is listening, Insert must become available as soon as audio has been captured, with
// no pause in between, and a real mouse click at its centre must transcribe and add the words to that composer's
// draft. Runs the same path in the four composers (main, split pane, mini chat, quick window) with the real local
// model, Chromium's synthetic microphone playing the Italian sample and an isolated profile.
//   OPENCOMPUTER_ASR_MODEL_DIR=... OPENCOMPUTER_ASR_AUDIO=... electron tests/dictation-live-insert-ui.cjs
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const modelSource = process.env.OPENCOMPUTER_ASR_MODEL_DIR, audio = process.env.OPENCOMPUTER_ASR_AUDIO;
if (!modelSource || !audio || !fs.existsSync(path.join(modelSource, 'onnx', 'encoder_model_quantized.onnx')) || !fs.existsSync(audio)) {
 console.log(JSON.stringify({ skipped: 'set OPENCOMPUTER_ASR_MODEL_DIR and OPENCOMPUTER_ASR_AUDIO to run the live insert check' })); app.exit(0);
}
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170-live-insert-'));
for (const name of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, name), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('use-file-for-fake-audio-capture', audio);
fs.cpSync(modelSource, path.join(output, 'profile', 'asr', 'models', 'whisper-small-q8'), { recursive: true });
fs.writeFileSync(path.join(output, 'profile', 'asr', 'settings.json'), JSON.stringify({ language: 'it' }));
const report = { checks: [], failed: [], errors: [], timings: [] }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, timings: report.timings, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('live insert check timeout')), 260000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let mainWindow = () => null; const update = require(path.join(root, 'desktop/update.js')), quicks = require(path.join(root, 'desktop/quick.js')), setup = update.setup; update.setup = host => { mainWindow = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
const work1 = path.join(output, 'uno'), work2 = path.join(output, 'due'); fs.mkdirSync(work1, { recursive: true }); fs.mkdirSync(work2, { recursive: true });
const store = path.join(output, 'profile', 'store'); fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
const a = 'liveinserta', b = 'liveinsertb', t0 = 1767200000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work1, name: 'Uno', collapsed: false }, { path: work2, name: 'Due', collapsed: false }], home: { collapsed: false }, chats: [
 { id: a, title: 'Chat principale', folder: work1, created: t0, updated: t0 + 2000, pinned: false, named: true },
 { id: b, title: 'Chat divisa', folder: work2, created: t0, updated: t0 + 1000, pinned: false, named: true },
] }));
for (const id of [a, b]) fs.writeFileSync(path.join(store, 'chats', `${id}.json`), JSON.stringify({ version: 1, messages: [{ role: 'user', text: 'Ciao', content: 'Ciao', attachments: [], at: t0 }], tokens: 0 }));
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1360, 900); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const untilOn = async (exec, code, ms = 25000) => { const end = Date.now() + ms; for (;;) { const v = await exec(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(120); } };
 const until = (code, ms) => untilOn(js, code, ms);
 const fakeModel = `(()=>{const m={id:'openai:gpt-4o',provider:'openai',api:'gpt-4o',name:'GPT-4o',context:128000,efforts:['low','medium','high'],defaultEffort:'medium',thinking:'levels',tools:true,vision:true};settings.keys.openai='synthetic-fixture';settings.catalog.openai=[m];settings.models=[m];settings.model=m.id;settings.settled=true;settings.tell();return 0})()`;
 // Real mouse click at the centre of a control (CSS pixels, as returned by getBoundingClientRect).
 const realClickAt = async (webContents, cssX, cssY) => { const zoom = webContents.getZoomFactor(), x = Math.round(cssX * zoom), y = Math.round(cssY * zoom); webContents.sendInputEvent({ type: 'mouseMove', x, y }); webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 }); await wait(250); };
 const centre = (exec, scope) => exec(`(()=>{const b=${scope}.querySelector('.dictation-bar [data-action="insert"]');if(!b)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return{x,y,w:r.width,h:r.height,own:!!h&&(h===b||b.contains(h)),hit:h?h.tagName+'.'+h.className:''}})()`);
 const insertState = (exec, scope) => exec(`(()=>{const c=${scope};const b=c.querySelector('.dictation-bar [data-action="insert"]');if(!b)return null;return{aria:b.getAttribute('aria-disabled'),cls:b.classList.contains('is-disabled'),title:b.getAttribute('title'),desc:b.getAttribute('aria-description')}})()`);
 const sendState = (exec, expr) => exec(`(()=>{const s=${expr};return{suspended:s.hasAttribute('suspended'),disabled:s.hasAttribute('disabled'),inner:s.button.disabled,label:s.button.getAttribute('aria-label'),reason:I18n.t('dictation.sendSuspended')}})()`);

 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof Dictation!=='undefined' && typeof splitView!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 check('model ready in the isolated profile', await until("Dictation.state && Dictation.state.phase === 'ready'", 15000), true);
 await js(fakeModel); await until("!document.querySelector('.main .connect-card')", 5000);
 await js("window.workspaceMode?.apply('ghost',{animate:false});0"); await wait(200);
 await js(`chat.open(${JSON.stringify(a)}).then(()=>0)`); await wait(700);

 // Shared sequence for one composer: set a draft, start the microphone, wait for Insert to turn on while still
 // listening (no pause), let more audio arrive, click the centre of Insert with a real mouse event, wait for the
 // insertion and assert the text is in that composer's own draft.
 const runComposer = async ({ name, exec, wcForClick, scope, inputExpr, start, stateExpr, noticeExpr, draft, checkSendExpr }) => {
  await exec(`(()=>{const i=${inputExpr};i.value=${JSON.stringify(draft)};i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()`); await wait(150);
  await start();
  const active = await untilOn(exec, `${stateExpr} === 'active'`, 9000);
  check(`${name}: dictation starts`, active, true);
  const t0 = Date.now();
  // Insert must turn on by itself as soon as audio exists, with the session still active and never paused.
  const live = await untilOn(exec, `(()=>{const c=${scope};const b=c.querySelector('.dictation-bar [data-action="insert"]');return (${stateExpr}==='active' && b && b.getAttribute('aria-disabled')!=='true')?true:false})()`, 6000);
  report.timings.push({ name, enabledAfterMs: Date.now() - t0 });
  check(`${name}: Insert becomes available while listening, no pause`, live, true);
  const st = await insertState(exec, scope);
  check(`${name}: enabled Insert has no disabled semantics or old reason`, [st?.aria, st?.cls, st?.title, st?.desc], [null, false, null, null]);
  if (checkSendExpr) { const ss = await sendState(exec, checkSendExpr); check(`${name}: Send is suspended and explains it while recording`, [ss.suspended, ss.disabled, ss.inner, ss.label.includes(ss.reason)], [true, true, true, true]); }
  // Let enough speech arrive for a real transcription, still without any pause.
  const left = 4800 - (Date.now() - t0); if (left > 0) await wait(left);
  check(`${name}: still listening before the click`, await exec(stateExpr), 'active');
  const c = await centre(exec, scope);
  check(`${name}: the centre of Insert belongs to Insert`, [!!c, c?.own, c?.w > 0, c?.h > 0], [true, true, true, true]);
  report.timings.push({ name, click: { x: Math.round(c.x), y: Math.round(c.y), hit: c.hit } });
  await realClickAt(wcForClick, c.x, c.y);
  const processing = await untilOn(exec, `['processing','transient'].includes(${stateExpr})`, 4000);
  check(`${name}: real click at the coordinates starts the transcription`, processing, true);
  const done = await untilOn(exec, `${stateExpr} === 'transient' && ${noticeExpr} === 'inserted'`, 32000);
  await wait(250);
  const draftNow = await exec(inputExpr + '.value');
  report.timings.push({ name, transcribedAfterClickMs: Date.now() - t0, text: draftNow.slice(draft.length).trim().slice(0, 120) });
  check(`${name}: the transcription is added to this composer's draft, without sending`, [done, draftNow.startsWith(draft + ' '), /dettatur/i.test(draftNow), /computer/i.test(draftNow)], [true, true, true, true]);
  await wait(1900);
 };

 await runComposer({ name: 'main', exec: js, wcForClick: wc, scope: 'document.querySelector(".main .composer")', inputExpr: "document.querySelector('.main .composer-input')", start: () => js("document.querySelector('.main .composer-dictate').click();0"), stateExpr: 'composerDictation.state', noticeExpr: 'composerDictation.notice', draft: 'Bozza principale', checkSendExpr: 'composerSend' });

 // Split view: the second pane gets its own real click and its own insert.
 await js(`splitView.open(${JSON.stringify(b)}).then(()=>0)`); await wait(1200);
 check('split view is open with the second chat in the pane', await js("splitView.opened && splitView.pane.chat.activeId==='liveinsertb'"), true);
 await runComposer({ name: 'split', exec: js, wcForClick: wc, scope: 'splitView.pane.composer', inputExpr: 'splitView.pane.input', start: () => js("splitView.pane.composer.querySelector('.composer-dictate').click();0"), stateExpr: 'splitView.pane.dictation.state', noticeExpr: 'splitView.pane.dictation.notice', draft: 'Bozza divisa', checkSendExpr: 'splitView.pane.sendButton' });

 // Mini chat on the main chat.
 await js(`chat.open(${JSON.stringify(a)}).then(()=>0)`); await wait(500);
 await js("MiniChat.open({settings, source: chat, library});0"); await wait(900);
 check('mini chat is open', await js("MiniChat.visible.size > 0"), true);
 await runComposer({ name: 'mini', exec: js, wcForClick: wc, scope: '[...MiniChat.visible].at(-1).dialog', inputExpr: '[...MiniChat.visible].at(-1).input', start: () => js("[...MiniChat.visible].at(-1).dialog.querySelector('.composer-dictate').click();0"), stateExpr: '[...MiniChat.visible].at(-1).dictation.state', noticeExpr: '[...MiniChat.visible].at(-1).dictation.notice', draft: 'Bozza mini', checkSendExpr: '[...MiniChat.visible].at(-1).send' });
 await js("[...MiniChat.visible].at(-1)?.close();0"); await wait(500);

 // Quick chat window.
 quicks.show();
 let qw = null; for (let k = 0; k < 200; k++) { qw = quicks.window; if (qw && !qw.isDestroyed() && !qw.webContents.isLoading() && qw.isVisible()) break; await wait(50); }
 const qjs = code => qw.webContents.executeJavaScript(code);
 for (let k = 0; k < 300 && !await qjs("typeof quickChat!=='undefined' && typeof settings!=='undefined' && quickChat.open").catch(() => false); k++) await wait(50);
 await wait(500); await qjs(fakeModel); await wait(400);
 await runComposer({ name: 'quick', exec: qjs, wcForClick: qw.webContents, scope: 'quickChat.composer', inputExpr: 'quickChat.input', start: () => qjs("document.querySelector('.composer-dictate').click();0"), stateExpr: 'quickChat.dictation.state', noticeExpr: 'quickChat.dictation.notice', draft: 'Bozza rapida', checkSendExpr: 'quickChat.send' });

 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
