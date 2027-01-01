'use strict';
// QA-170-07 / VIS-170-07: closing or changing the split view must never freeze the renderer. Every gesture below is
// followed by a page round-trip with a short timeout: on r2 the observer in split-view.js rewrote `hidden` on the
// element it watches and the page froze for ever. Covers: right-pane X, sidebar pair X, opening a third chat, Agent ->
// Chat with split open, "Open beside" on a new Chat-mode chat, right chat becoming empty and right chat protected,
// with repeated close/reopen cycles. Run: electron tests/r3-split-close-ui.cjs
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170r3-split-'));
for (const n of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, n), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('no-sandbox');
const report = { checks: [], failed: [], errors: [], output }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('split close test timeout (renderer frozen?)')), 60000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let mainWindow = () => null; const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { mainWindow = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
const work = path.join(output, 'lavoro'); fs.mkdirSync(work, { recursive: true });
const store = path.join(output, 'profile', 'store'); fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
const ids = ['leftchat', 'rightchat', 'thirdchat'], t0 = 1767200000000;
fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [{ path: work, name: 'Laboratorio', collapsed: false }], home: { collapsed: false }, chats: ids.map((id, i) => ({ id, title: ['Chat sinistra', 'Chat destra', 'Terza chat'][i], folder: work, created: t0, updated: t0 + 3000 - i * 1000, pinned: false, named: true })) }));
for (const id of ids) fs.writeFileSync(path.join(store, 'chats', `${id}.json`), JSON.stringify({ version: 1, messages: [{ role: 'user', text: 'Ciao da ' + id, content: 'Ciao da ' + id, attachments: [], at: t0 }], tokens: 0 }));
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1400, 900); win.show(); win.focus(); const wc = win.webContents, jsRaw = code => wc.executeJavaScript(code);
 // Any call that does not come back within a few seconds means the renderer is frozen: fail fast instead of hanging.
 const js = (code, ms = 3500) => Promise.race([jsRaw(code), new Promise((_, reject) => setTimeout(() => reject(new Error('renderer not responding: ' + String(code).slice(0, 120))), ms))]);
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const until = async (code, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await js(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(120); } };
 wc.debugger.attach('1.3'); await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
 const clickAt = async (cssX, cssY) => { await wc.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cssX, y: cssY }); await wc.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mousePressed', x: cssX, y: cssY, button: 'left', clickCount: 1 }); await wc.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cssX, y: cssY, button: 'left', clickCount: 1 }); await wait(300); };
 const clickSel = async (sel, dx = 0.5) => { const p = await js(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left+r.width*${dx},y:r.top+r.height/2,w:r.width,h:r.height,hit:(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest(${JSON.stringify(sel)}))===el}})()`); if (!p || !p.w) throw new Error('control not visible: ' + sel); await clickAt(p.x, p.y); return p; };
 const alive = async label => { const v = await js('1+1'); check(`after ${label}: interface answers`, v, 2); };
 for (let k = 0; k < 300 && !await jsRaw("typeof chat!=='undefined' && typeof splitView!=='undefined' && typeof workspaceMode!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 await js(`(()=>{const m={id:'openai:gpt-4o',provider:'openai',api:'gpt-4o',name:'GPT-4o',context:128000,efforts:['low','medium','high'],defaultEffort:'medium',thinking:'levels',tools:true,vision:true};settings.keys.openai='synthetic-fixture';settings.catalog.openai=[m];settings.models=[m];settings.model=m.id;settings.settled=true;settings.tell();return 0})()`);
 await until("!document.querySelector('.main .connect-card')", 5000);
 await js("window.workspaceMode.apply('ghost',{animate:false});0"); await wait(250);
 await js(`chat.open('leftchat').then(()=>0)`); await wait(700);
 const ensureSidebar = async () => { if (await js("app.classList.contains('is-sidebar-collapsed')")) { await js("document.querySelector('.main .sidebar-toggle').button.click();0"); await until("!app.classList.contains('is-sidebar-collapsed')", 3000); await wait(450); await js('1+1'); } };
 const openSplit = async id => { await js(`splitView.open(${JSON.stringify(id)}).then(()=>0)`); const ok = await until("splitView.opened", 6000); if (!ok) throw new Error('split did not open'); await wait(350); await js('1+1'); };

 // 1. X of the right pane, three close/reopen cycles (real mouse clicks)
 for (let cycle = 1; cycle <= 3; cycle++) {
  await ensureSidebar(); await openSplit('rightchat');
  check(`cycle ${cycle}: split is open on the right chat`, await js("splitView.opened && splitView.pane.chat.activeId==='rightchat'"), true);
  await clickSel('.split-close');
  const closed = await until("!splitView.opened", 3000);
  check(`cycle ${cycle}: X of the right pane closes the split`, closed, true);
  await alive(`right-pane X cycle ${cycle}`);
  check(`cycle ${cycle}: left chat stays on screen`, await js("chat.activeId"), 'leftchat');
 }

 // 2. X of the "Split View" group in the sidebar, twice
 for (let cycle = 1; cycle <= 2; cycle++) {
  await openSplit('rightchat'); await ensureSidebar();
  const pair = await until("!!document.querySelector('.chat-pair-close')", 4000);
  check(`pair cycle ${cycle}: sidebar shows the split group with its X`, pair, true);
  await clickSel('.chat-pair-close');
  const closed = await until("!splitView.opened", 3000);
  check(`pair cycle ${cycle}: X of the sidebar group closes the split`, closed, true);
  await alive(`sidebar pair X cycle ${cycle}`);
 }

 // 3. Opening a third chat from the sidebar while the split is open
 await openSplit('rightchat'); await ensureSidebar();
 await js("(()=>{const r=chatList.rows.get('thirdchat')?.row;r?.scrollIntoView({block:'center'});return 0})()"); await wait(250);
 await clickSel('.chat-row[data-id="thirdchat"]', 0.35);
 await until("chat.activeId==='thirdchat'", 4000);
 check('third chat opens from the sidebar and the split closes', [await js("chat.activeId"), await js("!splitView.opened")], ['thirdchat', true]);
 await alive('third chat from the sidebar');

 // 4. Agent -> Chat with the split open (real click on the workspace tab)
 await js(`chat.open('leftchat').then(()=>0)`); await wait(500); await openSplit('rightchat'); await ensureSidebar();
 const tab = await js(`(()=>{const t=document.querySelector('.workspace-tab[data-mode="chat"]');if(!t)return null;const r=t.getBoundingClientRect();return {w:r.width,h:r.height,x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 check('Chat workspace tab is visible for the mode switch', !!tab && tab.w > 0 && tab.h > 0, true);
 await clickAt(tab.x, tab.y);
 await until("document.documentElement.dataset.workspace==='chat'", 4000);
 await wait(250);
 check('Agent to Chat with the split open leaves the app on Chat and responsive', await js("document.documentElement.dataset.workspace"), 'chat');
 await alive('Agent to Chat with split open');
 const back = await js(`(()=>{const t=document.querySelector('.workspace-tab[data-mode="ghost"]');if(!t)return null;const r=t.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width}})()`);
 await clickAt(back.x, back.y); await until("document.documentElement.dataset.workspace==='ghost'", 4000); await wait(250); await alive('back to Agent');

 // 5. Chat mode, new chat, "Open beside": the right pane is a draft without a record, so its capsule has no tools
 await js("window.workspaceMode.apply('chat',{animate:false});0"); await wait(300);
 await js("splitView.close({forget:true,animate:false});chat.newChat();0"); await wait(500);
 await js("splitView.openBeside().then(()=>0)");
 const draftSplit = await until("splitView.opened", 5000);
 check('Chat mode: Open beside on a new chat opens the draft pane', draftSplit, true);
 await alive('Open beside on a new chat in Chat mode');
 if (draftSplit) { await clickSel('.split-close'); await until("!splitView.opened", 3000); await alive('closing the draft pane'); }
 await js("window.workspaceMode.apply('ghost',{animate:false});0"); await wait(300);

 // 6. Right chat becomes empty (cleared) while split is open
 await ensureSidebar(); await js(`chat.open('leftchat').then(()=>0)`); await wait(500); await openSplit('rightchat');
 await js("splitView.pane.chat.newChat(); splitView.pane.sync();0"); await wait(600);
 await alive('right chat becomes empty');
 check('right chat emptied: the split stays usable', await js("splitView.opened"), true);
 await clickSel('.split-close'); await until("!splitView.opened", 3000); await alive('closing after the right chat became empty');

 // 7. Right chat becomes protected while split is open: its files and notes disappear, capsule becomes empty
 await ensureSidebar(); await js(`chat.open('leftchat').then(()=>0)`); await wait(400); await openSplit('rightchat');
 await js("splitView.pane.chat.active.locked=true;1"); await wait(150);
 await js("splitView.pane.filesPanel.sync();1"); await wait(150);
 await js("splitView.pane.notepad.sync();1"); await wait(300);
 await alive('right chat becomes protected');
 check('right chat protected: empty capsule is hidden without freezing', await js("[splitView.pane.miniTool.hidden,getComputedStyle(splitView.pane.miniTool).display]"), [true, 'none']);
 await clickSel('.split-close'); await until("!splitView.opened", 3000); await alive('closing after the right chat became protected');

 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
