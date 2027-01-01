'use strict';
// VIS-170-06: an empty mini chat at its minimum size (280 x 340 CSS px) must not show its welcome guide cut through by
// the taller composer while the dictation bar is open. The guide steps aside while dictating and returns afterwards.
// Needs the real model + sample so the microphone really starts listening:
//   OPENCOMPUTER_ASR_MODEL_DIR=... OPENCOMPUTER_ASR_AUDIO=... electron tests/mini-welcome-ui.cjs
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const modelSource = process.env.OPENCOMPUTER_ASR_MODEL_DIR, audio = process.env.OPENCOMPUTER_ASR_AUDIO;
if (!modelSource || !audio || !fs.existsSync(path.join(modelSource, 'onnx', 'encoder_model_quantized.onnx')) || !fs.existsSync(audio)) {
 console.log(JSON.stringify({ skipped: 'set OPENCOMPUTER_ASR_MODEL_DIR and OPENCOMPUTER_ASR_AUDIO to run the mini welcome check' })); app.exit(0);
}
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170-mini-welcome-'));
for (const name of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, name), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('use-file-for-fake-audio-capture', audio);
fs.cpSync(modelSource, path.join(output, 'profile', 'asr', 'models', 'whisper-small-q8'), { recursive: true });
fs.writeFileSync(path.join(output, 'profile', 'asr', 'settings.json'), JSON.stringify({ language: 'it' }));
const report = { checks: [], failed: [], errors: [], geometry: {} }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, geometry: report.geometry, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('mini welcome check timeout')), 60000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let mainWindow = () => null; const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { mainWindow = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
const work = path.join(output, 'lavoro'); fs.mkdirSync(work, { recursive: true });
const store = path.join(output, 'profile', 'store'); fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
const id = 'minichatvuota', t0 = 1767200000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work, name: 'Laboratorio', collapsed: false }], home: { collapsed: false }, chats: [{ id, title: 'Chat vuota', folder: work, created: t0, updated: t0, pinned: false, named: true }] }));
fs.writeFileSync(path.join(store, 'chats', `${id}.json`), JSON.stringify({ version: 1, messages: [], tokens: 0 }));
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1280, 860); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const until = async (code, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await js(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(120); } };
 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof Dictation!=='undefined' && typeof MiniChat!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 check('model ready in the isolated profile', await until("Dictation.state && Dictation.state.phase === 'ready'", 15000), true);
 await js(`chat.open(${JSON.stringify(id)}).then(()=>0)`); await wait(500);
 await js(`localStorage.setItem('opencomputer.mini.frame.${id}', JSON.stringify({w:280,h:340,ox:0,oy:0}));0`);
 await js("MiniChat.open({settings, source: chat, library});0"); await wait(900);
 check('the empty mini chat is open at 280 x 340', await js("(()=>{const m=[...MiniChat.visible].at(-1);const r=m.dialog.getBoundingClientRect(),e=m.dialog.querySelector('.mini-empty'),p=e.querySelector('p');return [m.open,m.main.classList.contains('is-empty'),Math.round(r.width),Math.round(r.height),e.getBoundingClientRect().height>0,getComputedStyle(e).visibility]})()"), [true, true, 280, 340, true, 'visible']);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.dialog.querySelector('.composer-dictate').click();return 0})()");
 const active = await until("(()=>{const m=[...MiniChat.visible].at(-1);return m?.dictation?.state === 'active' && !!m.dialog.querySelector('.dictation-bar')})()", 9000);
 check('dictation bar opens in the mini chat', active, true);
 await wait(600);
 const geo = await js("(()=>{const m=[...MiniChat.visible].at(-1),d=m.dialog;const e=d.querySelector('.mini-empty'),p=e.querySelector('p'),c=m.composer,bar=d.querySelector('.dictation-bar');const er=e.getBoundingClientRect(),pr=p.getBoundingClientRect(),cr=c.getBoundingClientRect(),br=bar.getBoundingClientRect(),es=getComputedStyle(e);return{dialog:d.getBoundingClientRect().toJSON(),empty:{top:er.top,bottom:er.bottom,height:er.height,visibility:es.visibility,opacity:es.opacity},text:{top:pr.top,bottom:pr.bottom},composer:{top:cr.top,bottom:cr.bottom},bar:{top:br.top,bottom:br.bottom,height:br.height},overlap:Math.min(pr.bottom,cr.bottom)-Math.max(pr.top,cr.top)}})()");
 report.geometry = geo;
 const hidden = geo.empty.visibility === 'hidden' || parseFloat(geo.empty.opacity) === 0;
 const clear = geo.text.bottom <= geo.composer.top + 0.5 || geo.text.top >= geo.composer.bottom - 0.5;
 check('the welcome guide is hidden or clear of the taller composer while the dictation bar is open', hidden || clear, true);
 check('the dictation bar and its commands stay visible and usable in the compact mini', await js("(()=>{const d=[...MiniChat.visible].at(-1).dialog,b=d.querySelector('.dictation-bar');return b.getBoundingClientRect().height>0 && [...b.querySelectorAll('.dictation-action')].every(x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom<=d.getBoundingClientRect().bottom+0.5})})()"), true);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.dictation.cancel();return 0})()"); await wait(350);
 check('after cancelling, the empty mini chat shows its welcome guide again', await js("(()=>{const m=[...MiniChat.visible].at(-1),e=m.dialog.querySelector('.mini-empty'),es=getComputedStyle(e);return [es.visibility,es.opacity,m.dialog.querySelector('.dictation-bar')?.dataset?.state||'gone']})()").then(v => [v[0], v[1], v[2]]), ['visible', '1', 'transient']);
 await wait(1900);
 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
