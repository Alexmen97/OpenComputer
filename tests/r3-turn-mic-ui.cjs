'use strict';
// QA-170-08 / VIS-170-08: while an agent turn is working, Stop ("Ferma") and "Invia un suggerimento" must never cover
// the microphone in any of the four composers. The microphone sits left of the real button border with a 4 px gap in
// every state, below 300 px of field the suggestion collapses to the plain 34 px arrow keeping its accessible name, a
// real click at the centre of the microphone starts dictation without stopping the turn, Stop stays clickable, and the
// focus ring is whole. Needs the real local model and sample:
//   OPENCOMPUTER_ASR_MODEL_DIR=... OPENCOMPUTER_ASR_AUDIO=... electron tests/r3-turn-mic-ui.cjs
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const modelSource = process.env.OPENCOMPUTER_ASR_MODEL_DIR, audio = process.env.OPENCOMPUTER_ASR_AUDIO;
if (!modelSource || !audio || !fs.existsSync(path.join(modelSource, 'onnx', 'encoder_model_quantized.onnx')) || !fs.existsSync(audio)) {
 console.log(JSON.stringify({ skipped: 'set OPENCOMPUTER_ASR_MODEL_DIR and OPENCOMPUTER_ASR_AUDIO to run the turn microphone check' })); app.exit(0);
}
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170r3-turn-'));
for (const n of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, n), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('use-file-for-fake-audio-capture', audio);
fs.cpSync(modelSource, path.join(output, 'profile', 'asr', 'models', 'whisper-small-q8'), { recursive: true });
fs.writeFileSync(path.join(output, 'profile', 'asr', 'settings.json'), JSON.stringify({ language: 'it' }));
const report = { checks: [], failed: [], errors: [], geometry: {}, output }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('turn mic check timeout')), 180000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let mainWindow = () => null; const update = require(path.join(root, 'desktop/update.js')), quicks = require(path.join(root, 'desktop/quick.js')), setup = update.setup; update.setup = host => { mainWindow = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
const work1 = path.join(output, 'uno'), work2 = path.join(output, 'due'); fs.mkdirSync(work1, { recursive: true }); fs.mkdirSync(work2, { recursive: true });
const store = path.join(output, 'profile', 'store'); fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
const a = 'turnchata', b = 'turnchatb', t0 = 1767200000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work1, name: 'Uno', collapsed: false }, { path: work2, name: 'Due', collapsed: false }], home: { collapsed: false }, chats: [
 { id: a, title: 'Chat principale', folder: work1, created: t0, updated: t0 + 2000, pinned: false, named: true },
 { id: b, title: 'Chat divisa', folder: work2, created: t0, updated: t0 + 1000, pinned: false, named: true },
] }));
for (const id of [a, b]) fs.writeFileSync(path.join(store, 'chats', `${id}.json`), JSON.stringify({ version: 1, messages: [{ role: 'user', text: 'Ciao', content: 'Ciao', attachments: [], at: t0 }], tokens: 0 }));
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1360, 900); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 wc.debugger.attach('1.3'); await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const untilOn = async (exec, code, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await exec(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(120); } };
 const until = (code, ms) => untilOn(js, code, ms);
 const clickAt = async (webContents, x, y) => { await webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); await wait(200); };
 const fakeModel = `(()=>{const m={id:'openai:gpt-4o',provider:'openai',api:'gpt-4o',name:'GPT-4o',context:128000,efforts:['low','medium','high'],defaultEffort:'medium',thinking:'levels',tools:true,vision:true};settings.keys.openai='synthetic-fixture';settings.catalog.openai=[m];settings.models=[m];settings.model=m.id;settings.settled=true;settings.tell();return 0})()`;
 const fakeTurn = '({controller:new AbortController(),multi:false,queue:[],approvals:new Set()})';
 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof Dictation!=='undefined' && typeof MiniChat!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 check('model ready in the isolated profile', await until("Dictation.state && Dictation.state.phase === 'ready'", 15000), true);
 await js(fakeModel); await until("!document.querySelector('.main .connect-card')", 5000);
 await js("window.workspaceMode?.apply('ghost',{animate:false});0"); await wait(200);
 await js(`chat.open(${JSON.stringify(a)}).then(()=>0)`); await wait(700);
 await js('window.__stops=[];0');

 const layoutAndState = (exec, c) => exec(`(()=>{const comp=${c.composer},send=${c.send},mic=${c.mic};const sr=send.button.getBoundingClientRect(),mr=mic.getBoundingClientRect(),cr=comp.getBoundingClientRect();const h=document.elementFromPoint(mr.left+mr.width/2,mr.top+mr.height/2);return{send:[sr.left,sr.top,sr.right,sr.bottom,sr.width],mic:[mr.left,mr.top,mr.right,mr.bottom,mr.width],gap:sr.left-mr.right,composer:[cr.left,cr.right,cr.width],insideComposer:mr.left>=cr.left-0.5&&sr.right<=cr.right+0.5&&mr.right<=sr.left+0.5,micCenterOwn:!!h&&(h===mic||mic.contains(h)||h.closest?.('.composer-dictate')===mic),micHit:h?h.tagName+'.'+String(h.className?.baseVal??h.className):'',compact:send.hasAttribute('suggest-compact'),caption:send.getAttribute('caption'),stop:send.hasAttribute('stop'),suspended:send.hasAttribute('suspended'),disabled:send.button.disabled,width:sr.width,label:send.button.getAttribute('aria-label')}})()`);
 const focusAndState = (exec, c) => exec(`(()=>{const mic=${c.mic},send=${c.send};mic.focus({focusVisible:true});const sr=send.button.getBoundingClientRect(),mr=mic.getBoundingClientRect(),s=getComputedStyle(mic);return{focusVisible:mic.matches(':focus-visible'),shadow:s.boxShadow,outline:s.outlineStyle,active:document.activeElement===mic,gap:sr.left-mr.right,micVisible:mr.width>0&&mr.height>0,centerHit:(()=>{const h=document.elementFromPoint(mr.left+mr.width/2,mr.top+mr.height/2);return !!h&&(h===mic||mic.contains(h)||h.closest?.('.composer-dictate')===mic)})()}})()`);

 // One composer, two states of the field (empty -> Stop, text -> Send suggestion), each with its own fresh working turn.
 const runCase = async ({ name, exec, webContents, composer, send, mic, stateExpr, inputExpr, cancelExpr, setupTurn, clearTurn, turnExpr, stopsName, expectedCompactText }) => {
  const words = { end: await exec("I18n.t('composer.end')"), stop: await exec("I18n.t('composer.stop')"), suggest: await exec("I18n.t('composer.suggest')"), suspended: await exec("I18n.t('dictation.sendSuspended')") };
  for (const withText of [false, true]) {
   const tag = `${name}/${withText ? 'text' : 'empty'}`;
   await exec(`(()=>{const i=${inputExpr};i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()`);
   await setupTurn(); await wait(350);
   if (withText) { await exec(`(()=>{const i=${inputExpr};i.value='Bozza di prova';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()`); }
   await wait(700); // let the wide spring settle
   const before = await layoutAndState(exec, { composer, send, mic });
   report.geometry[`${tag}/before`] = before;
   if (!withText) {
    check(`${tag}: Stop pill is present, enabled and not suspended`, [before.stop, before.suspended, before.disabled, before.label.includes(words.end), before.label.includes(words.stop)], [true, false, false, true, true]);
    check(`${tag}: microphone is 4 px left of the real Stop border and reachable at its centre`, [Math.abs(before.gap - 4) <= 0.8, before.micCenterOwn, before.insideComposer, before.mic[3] - before.mic[1] > 0], [true, true, true, true]);
   } else {
    const wantWidth = expectedCompactText ? 34 : 189;
    check(`${tag}: suggestion is ${expectedCompactText ? 'the compact 34 px arrow' : 'the wide caption'} with its accessible name`, [before.caption === (expectedCompactText ? null : words.suggest), Math.abs(before.width - wantWidth) <= 1.2, before.compact, before.label.includes(words.suggest)], [true, true, expectedCompactText, true]);
    check(`${tag}: microphone is 4 px left of the real suggestion border and reachable at its centre`, [Math.abs(before.gap - 4) <= 0.8, before.micCenterOwn, before.insideComposer], [true, true, true]);
   }
   const focus = await focusAndState(exec, { composer, send, mic });
   check(`${tag}: microphone focus ring is visible and whole`, [focus.focusVisible, focus.shadow !== 'none' || focus.outline !== 'none', focus.active, focus.micVisible, focus.centerHit, focus.gap >= 3.2], [true, true, true, true, true, true]);
   await exec('window.__stops=[];0');
   const micCX = before.mic[0] + before.mic[4] / 2, micCY = (before.mic[1] + before.mic[3]) / 2;
   await clickAt(webContents, micCX, micCY);
   const active = await untilOn(exec, `${stateExpr} === 'active'`, 9000);
   check(`${tag}: real click at the centre of the microphone starts dictation and the turn continues`, [active, await exec(`window.__stops.includes(${JSON.stringify(stopsName)})`), await exec(`!!(${turnExpr})`)], [true, false, true]);
   await wait(550);
   const during = await layoutAndState(exec, { composer, send, mic });
   report.geometry[`${tag}/during`] = during;
   check(`${tag}: while listening the microphone stays 4 px left of the button and uncovered`, [Math.abs(during.gap - 4) <= 0.8, during.micCenterOwn, during.insideComposer], [true, true, true]);
   if (!withText) {
    check(`${tag}: Stop stays available (enabled, labelled Stop) while dictation is open`, [during.stop, during.suspended, during.disabled, during.label.includes(words.end)], [true, false, false, true]);
    const sx = during.send[0] + during.send[4] / 2, sy = (during.send[1] + during.send[3]) / 2;
    await clickAt(webContents, sx, sy); await wait(300);
    check(`${tag}: Stop is clickable and stops the turn`, await exec(`window.__stops.includes(${JSON.stringify(stopsName)})`), true);
   } else {
    check(`${tag}: suspended suggestion stays disabled, dimmed, named and never covers the microphone`, [during.suspended, during.disabled, during.label.includes(words.suggest), during.label.includes(words.suspended), Math.abs(during.width - before.width) <= 1.2], [true, true, true, true, true]);
   }
   await exec(cancelExpr); await wait(250);
   await clearTurn();
  }
  await exec(`(()=>{const i=${inputExpr};i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()`);
 };

 // ---- 1. Main chat
 const setupMain = () => js(`(()=>{chat.stop=()=>{window.__stops.push('main');chat.active.turn=null;syncComposer();};chat.active.turn=${fakeTurn};syncComposer();return 0})()`);
 await runCase({ name: 'main', exec: js, webContents: wc, composer: "document.querySelector('.main .composer')", send: 'composerSend', mic: "document.querySelector('.main .composer-dictate')", stateExpr: 'composerDictation.state', inputExpr: "document.querySelector('.main .composer-input')", cancelExpr: 'composerDictation.cancel({silent:true})', setupTurn: setupMain, clearTurn: () => js("(()=>{chat.active.turn=null;syncComposer();return 0})()"), turnExpr: 'chat.active.turn', stopsName: 'main', expectedCompactText: false });

 // ---- 2. Split pane
 await js(`splitView.open(${JSON.stringify(b)}).then(()=>0)`); await wait(1100);
 check('split view open for the turn microphone check', await js("splitView.opened && splitView.pane.chat.activeId==='turnchatb'"), true);
 const setupSplit = () => js(`(()=>{const c=splitView.pane.chat;c.stop=()=>{window.__stops.push('split');c.active.turn=null;splitView.pane.sync();};c.active.turn=${fakeTurn};splitView.pane.sync();return 0})()`);
 await runCase({ name: 'split', exec: js, webContents: wc, composer: 'splitView.pane.composer', send: 'splitView.pane.sendButton', mic: "splitView.pane.main.querySelector('.composer-dictate')", stateExpr: 'splitView.pane.dictation.state', inputExpr: 'splitView.pane.input', cancelExpr: 'splitView.pane.dictation.cancel({silent:true})', setupTurn: setupSplit, clearTurn: () => js("(()=>{splitView.pane.chat.active.turn=null;splitView.pane.sync();return 0})()"), turnExpr: 'splitView.pane.chat.active.turn', stopsName: 'split', expectedCompactText: false });

 // ---- 3. Mini chat at its 280 x 340 minimum
 await js(`localStorage.setItem('opencomputer.mini.frame.${a}', JSON.stringify({w:280,h:340,ox:0,oy:0}));0`);
 await js("MiniChat.open({settings, source: chat, library});0"); await wait(900);
 check('mini chat open at its minimum for the turn microphone check', await js("(()=>{const m=[...MiniChat.visible].at(-1);const r=m.dialog.getBoundingClientRect();return m.open && Math.round(r.width)===280 && Math.round(r.height)===340})()"), true);
 const setupMini = () => js(`(()=>{const m=[...MiniChat.visible].at(-1),c=m.chat;c.stop=()=>{window.__stops.push('mini');c.active.turn=null;m.sync();};c.active.turn=${fakeTurn};m.sync();return 0})()`);
 await runCase({ name: 'mini', exec: js, webContents: wc, composer: '[...MiniChat.visible].at(-1).composer', send: '[...MiniChat.visible].at(-1).send', mic: "[...MiniChat.visible].at(-1).dialog.querySelector('.composer-dictate')", stateExpr: '[...MiniChat.visible].at(-1).dictation.state', inputExpr: '[...MiniChat.visible].at(-1).input', cancelExpr: '[...MiniChat.visible].at(-1).dictation.cancel({silent:true})', setupTurn: setupMini, clearTurn: () => js("(()=>{const m=[...MiniChat.visible].at(-1);m.chat.active.turn=null;m.sync();return 0})()"), turnExpr: '[...MiniChat.visible].at(-1).chat.active.turn', stopsName: 'mini', expectedCompactText: true });
 await js("[...MiniChat.visible].at(-1)?.close();0"); await wait(500);

 // ---- 4. Quick chat window (340 px wide, field below 300 px -> compact suggestion)
 quicks.show();
 let qw = null; for (let k = 0; k < 200; k++) { qw = quicks.window; if (qw && !qw.isDestroyed() && !qw.webContents.isLoading() && qw.isVisible()) break; await wait(50); }
 const qjs = code => qw.webContents.executeJavaScript(code);
 for (let k = 0; k < 300 && !await qjs("typeof quickChat!=='undefined' && typeof settings!=='undefined' && quickChat.open").catch(() => false); k++) await wait(50);
 await wait(500); await qjs(fakeModel); await wait(400);
 qw.webContents.debugger.attach('1.3'); await qw.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
 await qjs('window.__stops=[];0');
 const setupQuick = () => qjs(`(()=>{const c=quickChat.chat;c.stop=()=>{window.__stops.push('quick');c.active.turn=null;quickChat.sync();};c.active.turn=${fakeTurn};quickChat.sync();return 0})()`);
 await runCase({ name: 'quick', exec: qjs, webContents: qw.webContents, composer: 'quickChat.composer', send: 'quickChat.send', mic: "document.querySelector('.composer-dictate')", stateExpr: 'quickChat.dictation.state', inputExpr: 'quickChat.input', cancelExpr: 'quickChat.dictation.cancel({silent:true})', setupTurn: setupQuick, clearTurn: () => qjs("(()=>{quickChat.chat.active.turn=null;quickChat.sync();return 0})()"), turnExpr: 'quickChat.chat.active.turn', stopsName: 'quick', expectedCompactText: true });

 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
