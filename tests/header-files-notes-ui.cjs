'use strict';
// Chat header hit test for QA-170-01 / VIS-170-01: in Agent mode the centre of File della chat belongs to File
// della chat and the centre of Note belongs to Note, with visible focus, in the main chat and in split view, with the
// sidebar open or closed, in a narrow window and at 200% zoom. A real mouse click at the centre of each control opens
// its own surface. Run: electron tests/header-files-notes-ui.cjs
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170-header-'));
for (const name of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, name), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('no-sandbox');
const report = { checks: [], failed: [], errors: [], states: [] }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('header hit test timeout')), 90000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let mainWindow = () => null; const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { mainWindow = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));

// Synthetic profile: two saved chats, each with one message and a note (so both Note and File della chat show), and
// one generated file each so the local file view has content.
const work = path.join(output, 'lavoro'); fs.mkdirSync(work, { recursive: true });
fs.writeFileSync(path.join(work, 'costi-laboratorio.csv'), 'Voce,Importo\nCarta,12\n');
fs.writeFileSync(path.join(work, 'scheda-materiali.txt'), 'Materiali per il laboratorio\nCarta\n');
const store = path.join(output, 'profile', 'store');
fs.mkdirSync(path.join(store, 'chats'), { recursive: true }); fs.mkdirSync(path.join(store, 'notes'), { recursive: true });
const a = 'headerchata', b = 'headerchatb', t0 = 1767200000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work, name: 'Laboratorio', collapsed: false }], home: { collapsed: false }, chats: [
 { id: a, title: 'Laboratorio di carta', folder: work, created: t0, updated: t0 + 2000, pinned: false, named: true },
 { id: b, title: 'Schede e materiali', folder: work, created: t0, updated: t0 + 1000, pinned: false, named: true },
] }));
for (const [id, file] of [[a, 'costi-laboratorio.csv'], [b, 'scheda-materiali.txt']]) {
 fs.writeFileSync(path.join(store, 'chats', `${id}.json`), JSON.stringify({ version: 1, messages: [{ role: 'user', text: 'Ciao', content: 'Ciao', attachments: [], at: t0 }, { role: 'assistant', content: 'Fatto', at: t0 + 1000, steps: [{ role: 'assistant', content: '', tool_calls: [{ id: 'w1', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: file, content: 'x' }) } }] }, { role: 'tool', tool_call_id: 'w1', content: `Created ${path.join(work, file)} (1 lines)` }] }], tokens: 0 }));
 fs.writeFileSync(path.join(store, 'notes', `${id}.json`), JSON.stringify({ version: 1, items: [{ id: 'n1', text: 'Promemoria sintetico', done: false, at: t0, by: 'user', reminded: 0 }], next: 2 }));
}
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1280, 840); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const until = async (code, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await js(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(100); } };
 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof notepad!=='undefined' && typeof splitView!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 await js("window.workspaceMode?.apply('ghost',{animate:false});0"); await wait(200);
 await js(`chat.open(${JSON.stringify(a)}).then(()=>0)`); await wait(700);

 // Centre of the control in CSS pixels, what Chromium finds there, and whether it belongs to that same control.
 const hit = (sel, scope = 'main') => js(`(()=>{const el=${scope}.querySelector(${JSON.stringify(sel)});if(!el)return{missing:true};const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return{sel:${JSON.stringify(sel)},x,y,w:r.width,h:r.height,own:!!h&&(h===el||el.contains(h)),hit:h?h.tagName.toLowerCase()+'.'+String(h.className?.baseVal??h.className):'',inside:!!h&&!!h.closest(${JSON.stringify(sel)}),visible:r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'}})()`);
 const mouseClick = async (cssX, cssY) => { const zoom = wc.getZoomFactor(); const x = Math.round(cssX * zoom), y = Math.round(cssY * zoom); wc.sendInputEvent({ type: 'mouseMove', x, y }); wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 }); await wait(350); };
 const closeFiles = async pane => { await js(pane === 'pane' ? "splitView.pane.filesPanel?.close?.({focus:false});0" : "mainFilesPanel?.close?.({focus:false});0"); await wait(150); };
 const closeNotes = async pane => { await js(pane === 'pane' ? "splitView.pane.notepad?.close?.({instant:true});0" : "notepad?.close?.({instant:true});0"); await wait(200); };
 // Focus ring: keyboard focus reaches the control and its computed focus style is not none (and the capsule clips nothing).
 const focusRing = (sel, scope = 'main') => js(`(()=>{const el=${scope}.querySelector(${JSON.stringify(sel)});if(!el)return{ok:false,missing:true};el.focus({focusVisible:true});const s=getComputedStyle(el),ring=getComputedStyle(el,'::after');const shadow=s.boxShadow||'none';const cap=el.closest('.top-tools')?.getBoundingClientRect();const r=el.getBoundingClientRect();return{ok:el.matches(':focus-visible')&&(shadow!=='none'||ring.boxShadow!=='none'||s.outlineStyle!=='none'),focusVisible:el.matches(':focus-visible'),shadow,outline:s.outlineStyle,insideCapsule:!cap||(r.left>=cap.left-0.5&&r.right<=cap.right+0.5&&r.top>=cap.top-0.5&&r.bottom<=cap.bottom+0.5)}})()`);

 // 1. Main chat, Agent mode, sidebar open
 check('main chat shows both File della chat and Note', [await js("!document.querySelector('.main .chat-files-button').hidden"), await js("!document.querySelector('.main .notes-toggle').hidden")], [true, true]);
 for (const [name, sel] of [['File della chat', '.chat-files-button'], ['Note', '.notes-toggle']]) {
  const h = await hit(sel); report.states.push({ case: 'main/sidebar-open', ...h });
  check(`main, sidebar open: centre belongs to ${name}`, [h.own, h.inside, h.visible, h.w > 0, h.h > 0], [true, true, true, true, true]);
 }
 let h = await hit('.chat-files-button');
 await mouseClick(h.x, h.y);
 check('main: a real click at the centre of File della chat opens File della chat, not Note', [await js("!!main.querySelector('.chat-files-panel')"), await js("notepad.state")], [true, 'closed']);
 await closeFiles('main');
 h = await hit('.notes-toggle'); await mouseClick(h.x, h.y);
 check('main: a real click at the centre of Note opens Note', [await js("notepad.state"), await js("!!main.querySelector('.chat-files-panel')")], ['open', false]);
 await closeNotes('main');
 for (const sel of ['.chat-files-button', '.notes-toggle']) { const f = await focusRing(sel); report.states.push({ case: 'focus', sel, ...f }); check(`focus visible and unclipped: ${sel}`, [f.ok, f.insideCapsule], [true, true]); }
 await js("document.activeElement?.blur?.();0");

 // 2. Sidebar closed
 if (!await js("app.classList.contains('is-sidebar-collapsed')")) { await js("document.querySelector('.main .sidebar-toggle').button.click();0"); await wait(450); }
 check('sidebar is closed for the collapsed-sidebar case', await js("app.classList.contains('is-sidebar-collapsed')"), true);
 for (const [name, sel] of [['File della chat', '.chat-files-button'], ['Note', '.notes-toggle']]) {
  const x = await hit(sel); report.states.push({ case: 'main/sidebar-closed', ...x });
  check(`main, sidebar closed: centre belongs to ${name}`, [x.own, x.inside, x.visible], [true, true, true]);
 }
 h = await hit('.chat-files-button'); await mouseClick(h.x, h.y);
 check('main, sidebar closed: centre of File della chat opens its panel', await js("!!main.querySelector('.chat-files-panel')"), true);
 await closeFiles('main');

 // 3. Narrow window (640 x 700)
 win.setContentSize(640, 700); await wait(500);
 if (!await js("app.classList.contains('is-sidebar-collapsed')")) { await js("document.querySelector('.main .sidebar-toggle').button.click();0"); await wait(350); }
 for (const [name, sel] of [['File della chat', '.chat-files-button'], ['Note', '.notes-toggle']]) {
  const x = await hit(sel); report.states.push({ case: 'main/narrow', ...x });
  check(`narrow window: centre belongs to ${name}`, [x.own, x.inside, x.visible, x.x > 0 && x.x < 640 && x.y > 0 && x.y < 700], [true, true, true, true]);
 }
 h = await hit('.chat-files-button'); await mouseClick(h.x, h.y);
 check('narrow window: centre of File della chat opens its panel', await js("!!main.querySelector('.chat-files-panel')"), true);
 await closeFiles('main');

 // 4. 200% zoom through the app's own size control
 win.setContentSize(1280, 840); await wait(500);
 if (await js("app.classList.contains('is-sidebar-collapsed')")) { await js("document.querySelector('.main .sidebar-toggle').button.click();0"); await wait(350); }
 await js("window.opencomputer.size.set(2)"); await wait(900);
 const zoomNow = await js("window.opencomputer.size.get().then(s=>s.zoom)");
 check('the app size control really set 200% zoom', Math.abs(zoomNow - 2) < 0.001, true);
 for (const [name, sel] of [['File della chat', '.chat-files-button'], ['Note', '.notes-toggle']]) {
  const x = await hit(sel); report.states.push({ case: 'main/zoom200', ...x });
  check(`200% zoom: centre belongs to ${name}`, [x.own, x.inside, x.visible, x.w > 0, x.h > 0], [true, true, true, true, true]);
 }
 h = await hit('.chat-files-button'); await mouseClick(h.x, h.y);
 check('200% zoom: real click at the centre of File della chat opens its panel', await js("!!main.querySelector('.chat-files-panel')"), true);
 await closeFiles('main');
 const fr = await focusRing('.chat-files-button'); check('200% zoom: focus ring visible on File della chat', fr.ok, true);
 await js("document.activeElement?.blur?.();0"); await js("window.opencomputer.size.set(1)"); await wait(800);

 // 5. Split view: both panes carry their own File della chat and Note
 win.setContentSize(1400, 900); await wait(400);
 await js(`splitView.open(${JSON.stringify(b)}).then(()=>0)`); await wait(1300);
 check('split view is open with two saved chats', await js("splitView.opened && chat.activeId==='headerchata' && splitView.pane.chat.activeId==='headerchatb'"), true);
 for (const pane of ['main', 'pane']) {
  const p = pane === 'pane' ? 'splitView.pane.main' : 'main';
  const np = pane === 'pane' ? 'splitView.pane.notepad' : 'notepad';
  check(`${pane}: File della chat and Note are shown in split view`, [await js(`!${p}.querySelector('.chat-files-button').hidden`), await js(`!${p}.querySelector('.notes-toggle').hidden`)], [true, true]);
  for (const [name, sel] of [['File della chat', '.chat-files-button'], ['Note', '.notes-toggle']]) {
   const x = await hit(sel, p); report.states.push({ case: `split/${pane}`, ...x });
   check(`split ${pane}: centre belongs to ${name}`, [x.own, x.inside, x.visible, x.w > 0, x.h > 0], [true, true, true, true, true]);
  }
  h = await hit('.chat-files-button', p); await mouseClick(h.x, h.y);
  check(`split ${pane}: real click at the centre of File della chat opens that pane's panel`, [await js(`!!${p}.querySelector('.chat-files-panel')`), await js(`${np}.state`)], [true, 'closed']);
  await closeFiles(pane);
  h = await hit('.notes-toggle', p); await mouseClick(h.x, h.y);
  check(`split ${pane}: real click at the centre of Note opens that pane's notes`, [await js(`${np}.state`), await js(`!!${p}.querySelector('.chat-files-panel')`)], ['open', false]);
  await closeNotes(pane);
  for (const sel of ['.chat-files-button', '.notes-toggle']) { const f = await focusRing(sel, p); report.states.push({ case: 'split-focus', sel, ...f }); check(`split ${pane}: focus visible: ${sel}`, f.ok, true); }
  await js("document.activeElement?.blur?.();0");
 }
 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
