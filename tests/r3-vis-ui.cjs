'use strict';
// Small visual/geometry fixes of r3:
//  VIS-170-09: red dot while listening, pause sign in pause, no empty slot in the other states.
//  VIS-170-10: mini 280 x 340 keeps its three dictation commands on one row even in pause and a long draft scrolls
//              inside the field without pushing the microphone or Send out of the mini.
//  VIS-170-11: "File prodotti" in the sidebar aligns with Skill and has the same colour and size.
// Needs the real local model and sample:
//   OPENCOMPUTER_ASR_MODEL_DIR=... OPENCOMPUTER_ASR_AUDIO=... electron tests/r3-vis-ui.cjs
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const modelSource = process.env.OPENCOMPUTER_ASR_MODEL_DIR, audio = process.env.OPENCOMPUTER_ASR_AUDIO;
if (!modelSource || !audio || !fs.existsSync(path.join(modelSource, 'onnx', 'encoder_model_quantized.onnx')) || !fs.existsSync(audio)) {
 console.log(JSON.stringify({ skipped: 'set OPENCOMPUTER_ASR_MODEL_DIR and OPENCOMPUTER_ASR_AUDIO to run the visual check' })); app.exit(0);
}
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170r3-vis-'));
for (const n of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, n), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('use-file-for-fake-audio-capture', audio);
fs.cpSync(modelSource, path.join(output, 'profile', 'asr', 'models', 'whisper-small-q8'), { recursive: true });
fs.writeFileSync(path.join(output, 'profile', 'asr', 'settings.json'), JSON.stringify({ language: 'it' }));
const report = { checks: [], failed: [], errors: [], geometry: {}, output }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('visual check timeout')), 90000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let mainWindow = () => null; const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { mainWindow = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
const work = path.join(output, 'lavoro'); fs.mkdirSync(work, { recursive: true });
const store = path.join(output, 'profile', 'store'); fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
const id = 'vischat', t0 = 1767200000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work, name: 'Laboratorio', collapsed: false }], home: { collapsed: false }, chats: [{ id, title: 'Chat sonda', folder: work, created: t0, updated: t0, pinned: false, named: true }] }));
fs.writeFileSync(path.join(store, 'chats', `${id}.json`), JSON.stringify({ version: 1, messages: [{ role: 'user', text: 'Ciao', content: 'Ciao', attachments: [], at: t0 }], tokens: 0 }));
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1280, 860); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const until = async (code, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await js(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(120); } };
 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof Dictation!=='undefined' && typeof MiniChat!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 check('model ready in the isolated profile', await until("Dictation.state && Dictation.state.phase === 'ready'", 15000), true);
 await js(`(()=>{const m={id:'openai:gpt-4o',provider:'openai',api:'gpt-4o',name:'GPT-4o',context:128000,efforts:['low','medium','high'],defaultEffort:'medium',thinking:'levels',tools:true,vision:true};settings.keys.openai='synthetic-fixture';settings.catalog.openai=[m];settings.models=[m];settings.model=m.id;settings.settled=true;settings.tell();return 0})()`);
 await until("!document.querySelector('.main .connect-card')", 5000);
 await js("window.workspaceMode?.apply('ghost',{animate:false});0"); await wait(300);
 await js(`chat.open(${JSON.stringify(id)}).then(()=>0)`); await wait(800);

 // ---- VIS-170-11: File prodotti aligned and coloured like Skill
 const nav = await js(`(()=>{const f=document.querySelector('.files-nav-button'),other=document.querySelector('.chats-folder.is-skills .chats-folder-name')||document.querySelector('.chats-folder-name');if(!f||!other)return{missing:true};const fr=f.getBoundingClientRect(),fo=f.querySelector('span').getBoundingClientRect(),or=other.getBoundingClientRect(),fs=getComputedStyle(f),os=getComputedStyle(other);return{filesTextLeft:fo.left,otherTextLeft:or.left,filesColor:fs.color,otherColor:os.color,filesFont:fs.fontSize,otherFont:os.fontSize,filesRow:fr.height,otherRow:other.closest('.chats-folder-head').getBoundingClientRect().height}})()`);
 report.geometry.nav = nav;
 check('File prodotti text aligns with Skill (48 px) and shares its colour and size', [Math.abs(nav.filesTextLeft - nav.otherTextLeft) <= 0.5, nav.filesColor === nav.otherColor, nav.filesFont === nav.otherFont, Math.abs(nav.filesRow - nav.otherRow) <= 0.5], [true, true, true, true]);

 // ---- VIS-170-09: state sign in the dictation bar (main composer)
 const mark = () => js("(()=>{const b=document.querySelector('.main .dictation-bar');if(!b)return null;const m=b.querySelector('.dictation-mark'),t=b.querySelector('.dictation-text'),s=b.querySelector('.dictation-status');const r=m.getBoundingClientRect(),tr=t.getBoundingClientRect(),sr=s.getBoundingClientRect();return{state:b.dataset.state,html:m.innerHTML,markW:r.width,markH:r.height,display:getComputedStyle(m).display,color:getComputedStyle(m).color,textGap:tr.left-sr.left,signText:b.querySelector('.dictation-text').textContent}})()");
 await js("document.querySelector('.main .composer-dictate').click();0");
 await until("composerDictation.state === 'active'", 9000); await wait(700);
 const activeMark = await mark(); report.geometry.activeMark = activeMark;
 check('listening shows the red dot before the words', [activeMark?.state, /<circle/.test(activeMark?.html || ''), activeMark?.markW > 0, activeMark?.markH > 0, activeMark?.display !== 'none', activeMark?.signText], ['active', true, true, true, true, 'In ascolto']);
 await js("document.querySelector('.main .dictation-bar [data-action=\"toggle\"]').click();0"); await wait(500);
 const pausedMark = await mark(); report.geometry.pausedMark = pausedMark;
 check('pause shows the pause sign before the words', [pausedMark?.state, /<rect/.test(pausedMark?.html || ''), pausedMark?.markW > 0, pausedMark?.markH > 0, pausedMark?.display !== 'none', pausedMark?.signText], ['paused', true, true, true, true, 'In pausa']);
 await js("composerDictation.cancel({silent:false});0"); await wait(350);
 const transientMark = await mark(); report.geometry.transientMark = transientMark;
 check('in the other states there is no sign and no empty slot before the words', [transientMark?.state, transientMark?.html, transientMark?.markW, transientMark?.display, transientMark?.textGap <= 0.5], ['transient', '', 0, 'none', true]);
 await wait(1800);

 // ---- VIS-170-10: mini 280 x 340, three commands on one row and long drafts scrolling inside the field
 await js(`localStorage.setItem('opencomputer.mini.frame.${id}', JSON.stringify({w:280,h:340,ox:0,oy:0}));0`);
 await js("MiniChat.open({settings, source: chat, library});0"); await wait(900);
 const miniGeo = () => js("(()=>{const m=[...MiniChat.visible].at(-1),d=m.dialog.getBoundingClientRect(),b=m.dialog.querySelector('.dictation-bar');if(!b)return{open:m.open};const br=b.getBoundingClientRect(),acts=[...b.querySelectorAll('.dictation-action')].map(a=>{const r=a.getBoundingClientRect();return{label:a.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom}});const c=m.composer.getBoundingClientRect(),mic=m.dialog.querySelector('.composer-dictate').getBoundingClientRect(),send=m.send.button.getBoundingClientRect(),i=m.input;return{dialog:[d.left,d.top,d.right,d.bottom],bar:[br.left,br.top,br.right,br.bottom,br.height],actions:acts,composer:[c.left,c.top,c.right,c.bottom],mic:[mic.left,mic.top,mic.right,mic.bottom],send:[send.left,send.top,send.right,send.bottom],input:[i.clientHeight,i.scrollHeight],dialogOpen:m.open}})()");
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.dialog.querySelector('.composer-dictate').click();return 0})()");
 await until("(()=>{const m=[...MiniChat.visible].at(-1);return m?.dictation?.state === 'active'})()", 9000); await wait(700);
 let g = await miniGeo(); report.geometry.miniActive = g;
 check('mini listening: bar is one status row and one command row with all three buttons', [g.actions.length === 3, g.actions.map(a => a.label).join('|') === 'Pausa|Annulla|Inserisci', Math.max(...g.actions.map(a => a.top)) - Math.min(...g.actions.map(a => a.top)) <= 1, g.bar[4] < 85], [true, true, true, true]);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.dialog.querySelector('.dictation-bar [data-action=\"toggle\"]').click();return 0})()"); await wait(500);
 g = await miniGeo(); report.geometry.miniPaused = g;
 check('mini pause: all three commands stay on one row and the bar keeps the same height', [g.actions.length === 3, g.actions.map(a => a.label).join('|') === 'Riprendi|Annulla|Inserisci', Math.max(...g.actions.map(a => a.top)) - Math.min(...g.actions.map(a => a.top)) <= 1, g.bar[4] < 85, g.actions.every(a => a.right <= g.dialog[2] + 0.5 && a.left >= g.dialog[0] - 0.5), g.bar[3] <= g.dialog[3] + 0.5], [true, true, true, true, true, true]);
 // Long draft: eight lines while paused, then while listening again
 const longDraft = Array.from({ length: 8 }, (_, i) => 'Riga numero ' + (i + 1) + ' della bozza lunga').join('\n');
 await js(`(()=>{const m=[...MiniChat.visible].at(-1);m.input.value=${JSON.stringify(longDraft)};m.input.dispatchEvent(new Event('input',{bubbles:true}));return 0})()`); await wait(500);
 g = await miniGeo(); report.geometry.miniPausedLong = g;
 check('mini pause with 8 lines: the field scrolls and microphone/Send/commands stay inside the mini', [g.input[1] > g.input[0], g.mic[1] >= g.dialog[1] - 0.5 && g.mic[3] <= g.dialog[3] + 0.5 && g.send[1] >= g.dialog[1] - 0.5 && g.send[3] <= g.dialog[3] + 0.5, g.mic[0] >= g.composer[0] - 0.5 && g.send[2] <= g.composer[2] + 0.5, g.bar[1] >= g.dialog[1] - 0.5 && g.bar[3] <= g.composer[3] + 0.5, g.actions.every(a => a.bottom <= g.dialog[3] + 0.5)], [true, true, true, true, true]);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.dialog.querySelector('.dictation-bar [data-action=\"toggle\"]').click();return 0})()");
 await until("(()=>{const m=[...MiniChat.visible].at(-1);return m?.dictation?.state === 'active'})()", 5000); await wait(800);
 g = await miniGeo(); report.geometry.miniActiveLong = g;
 check('mini listening with 8 lines: the field scrolls and microphone/Send/commands stay inside the mini', [g.input[1] > g.input[0], g.mic[1] >= g.dialog[1] - 0.5 && g.mic[3] <= g.dialog[3] + 0.5 && g.send[1] >= g.dialog[1] - 0.5 && g.send[3] <= g.dialog[3] + 0.5, g.mic[0] >= g.composer[0] - 0.5 && g.send[2] <= g.composer[2] + 0.5, g.bar[1] >= g.dialog[1] - 0.5 && g.bar[3] <= g.composer[3] + 0.5, g.actions.every(a => a.bottom <= g.dialog[3] + 0.5)], [true, true, true, true, true]);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.dictation.cancel({silent:true});m.close();return 0})()"); await wait(300);

 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
