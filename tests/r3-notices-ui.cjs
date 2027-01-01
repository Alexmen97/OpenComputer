'use strict';
// QA-170-09: the dictation notices (missing-model guide and microphone-denied warning) stay until the user closes them,
// retries, starts a dictation or changes chat. They must not vanish on typing, data refreshes, the end of a turn or a
// generic composer sync. The r2 fix for the denied warning is kept. Needs the local model to reach the denied state:
//   OPENCOMPUTER_ASR_MODEL_DIR=... electron tests/r3-notices-ui.cjs
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const modelSource = process.env.OPENCOMPUTER_ASR_MODEL_DIR;
if (!modelSource || !fs.existsSync(path.join(modelSource, 'onnx', 'encoder_model_quantized.onnx'))) {
 console.log(JSON.stringify({ skipped: 'set OPENCOMPUTER_ASR_MODEL_DIR to run the notice check' })); app.exit(0);
}
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170r3-notices-'));
for (const n of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, n), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('no-sandbox');
fs.cpSync(modelSource, path.join(output, 'profile', 'asr', 'models', 'whisper-small-q8'), { recursive: true });
fs.writeFileSync(path.join(output, 'profile', 'asr', 'settings.json'), JSON.stringify({ language: 'it' }));
const report = { checks: [], failed: [], errors: [], output }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('notice check timeout')), 60000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let mainWindow = () => null; const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { mainWindow = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
const work = path.join(output, 'lavoro'); fs.mkdirSync(work, { recursive: true });
const store = path.join(output, 'profile', 'store'); fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
const a = 'noticechata', b = 'noticechatb', t0 = 1767200000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work, name: 'Laboratorio', collapsed: false }], home: { collapsed: false }, chats: [
 { id: a, title: 'Prima chat', folder: work, created: t0, updated: t0 + 2000, pinned: false, named: true },
 { id: b, title: 'Seconda chat', folder: work, created: t0, updated: t0 + 1000, pinned: false, named: true },
] }));
for (const id of [a, b]) fs.writeFileSync(path.join(store, 'chats', `${id}.json`), JSON.stringify({ version: 1, messages: [{ role: 'user', text: 'Ciao', content: 'Ciao', attachments: [], at: t0 }], tokens: 0 }));
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1280, 860); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const until = async (code, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await js(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(120); } };
 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof Dictation!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 check('model ready in the isolated profile', await until("Dictation.state && Dictation.state.phase === 'ready'", 15000), true);
 await js(`(()=>{const m={id:'openai:gpt-4o',provider:'openai',api:'gpt-4o',name:'GPT-4o',context:128000,efforts:['low','medium','high'],defaultEffort:'medium',thinking:'levels',tools:true,vision:true};settings.keys.openai='synthetic-fixture';settings.catalog.openai=[m];settings.models=[m];settings.model=m.id;settings.settled=true;settings.tell();return 0})()`);
 await until("!document.querySelector('.main .connect-card')", 5000);
 await js("window.workspaceMode?.apply('ghost',{animate:false});0"); await wait(200);
 await js(`chat.open(${JSON.stringify(a)}).then(()=>0)`); await wait(700);
 const bar = () => js("(()=>{const b=document.querySelector('.main .dictation-bar');if(!b)return null;return{text:b.querySelector('.dictation-text').textContent,actions:[...b.querySelectorAll('.dictation-action')].map(x=>x.textContent),state:composerDictation.state,notice:composerDictation.notice}})()");

 // ---- 1. Microphone denied: stays through typing, syncs, data updates and the end of a turn
 await js("(()=>{window.__realGum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:()=>Promise.reject(Object.assign(new Error('denied'),{name:'NotAllowedError'}))});return 0})()");
 await js("document.querySelector('.main .composer-dictate').click();0");
 const denied = await until("composerDictation.state === 'notice' && composerDictation.notice === 'denied'", 5000);
 const deniedBar = await bar();
 check('denied microphone shows its warning with the actions', [denied, deniedBar?.text, deniedBar?.actions], [true, 'Consenti a OpenComputer di usare il microfono nelle impostazioni di sistema.', ['Impostazioni microfono', 'Riprova', 'Chiudi']]);
 // A generic sync (what typing, a data refresh or the end of a turn calls), then real typing in the field.
 await js("syncComposer();syncAll();0"); await wait(300);
 check('denied warning survives a composer/data sync', (await bar())?.text, deniedBar?.text);
 await js("(()=>{const i=document.querySelector('.main .composer-input');i.value='Bozza scritta con avviso aperto';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()"); await wait(400);
 check('denied warning survives typing in the field', [await bar().then(x => x?.text), await js("document.querySelector('.main .composer-input').value")], [deniedBar?.text, 'Bozza scritta con avviso aperto']);
 await js("library.update('noticechata',{updated:Date.now()});0"); await wait(900);
 check('denied warning survives a data update over time', (await bar())?.text, deniedBar?.text);
 // Retry with the same denial: the notice is shown again, still there.
 await js("document.querySelector('.main .dictation-bar [data-action=\"retry\"]').click();0"); await wait(800);
 check('Retry runs again and the denied warning is still shown', [await js("composerDictation.state"), (await bar())?.text], ['notice', deniedBar?.text]);
 // Close action: only this closes the warning.
 await js("document.querySelector('.main .dictation-bar [data-action=\"close\"]').click();0"); await wait(250);
 check('Close dismisses the denied warning', await bar(), null);
 await js("Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:window.__realGum});0");
 await js("(()=>{const i=document.querySelector('.main .composer-input');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()"); await wait(150);

 // ---- 2. Missing model: remove it from Settings, then the microphone shows the guide
 await js("settings.open(); settings.page('composer');0"); await wait(400);
 await js("document.querySelector('[data-part=\"dictation\"] [data-role=\"actions\"] [data-action=\"remove\"]').click();0"); await wait(200);
 await js("document.querySelector('[data-role=\"confirm-remove\"]').click();0"); await wait(900);
 check('model removed for the guide state', await until("Dictation.state && Dictation.state.phase === 'absent'", 5000), true);
 await js("settings.dialog.close();0"); await wait(300);
 await js("document.querySelector('.main .composer-dictate').click();0");
 const missing = await until("composerDictation.state === 'notice' && composerDictation.notice === 'model-missing'", 5000);
 const missingBar = await bar();
 check('missing model shows the guide with Open settings and Close', [missing, missingBar?.text, missingBar?.actions], [true, 'Scarica il modello per dettare offline.', ['Apri impostazioni', 'Chiudi']]);
 await js("syncComposer();syncAll();library.update('noticechata',{updated:Date.now()});0"); await wait(1300);
 check('guide survives syncs and data updates over time', (await bar())?.text, missingBar?.text);
 await js("(()=>{const i=document.querySelector('.main .composer-input');i.value='Scrivo mentre manca il modello';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()"); await wait(400);
 check('guide survives typing in the field', (await bar())?.text, missingBar?.text);
 // Open settings action closes the guide and lands on the dictation section
 await js("document.querySelector('.main .dictation-bar [data-action=\"settings\"]').click();0"); await wait(500);
 check('Open settings closes the guide and lands on Composer with the dictation title focused', await js("[settings.dialog.open, settings.current, document.activeElement?.id, !!document.querySelector('.main .dictation-bar')]"), [true, 'composer', 'settings-dictation-title', false]);
 await js("settings.dialog.close();0"); await wait(300);
 // Changing chat closes the guide (open it again first)
 await js("document.querySelector('.main .composer-dictate').click();0"); await until("composerDictation.state === 'notice'", 4000);
 check('guide shown again before changing chat', (await bar())?.text, missingBar?.text);
 await js(`chat.open(${JSON.stringify(b)}).then(()=>0)`); await wait(600);
 check('changing chat closes the guide', await bar(), null);

 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
