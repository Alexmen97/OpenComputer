'use strict';
// The dust of a fused answer (gather.js) on the real page: its layer and canvas are there while it draws, and are gone when
// the flight ends; under reduced motion the flight is skipped (Gather.able() is false) and the final answer is untouched.
// Run: npm run test:gather-ui
const { app, shell } = require('electron'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..'), output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'og-gather-')), report = { checks: [], failed: [], errors: [] };
let finished = false;
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
for (const name of ['profile', 'session']) fs.mkdirSync(path.join(output, name), { recursive: true });
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session')); shell.writeShortcutLink = () => true;
fs.writeFileSync(path.join(output, 'profile', 'size.json'), JSON.stringify({ choice: 1 }));
function finish(error) { if (finished) return; finished = true; if (error) report.error = String(error.stack || error).slice(0, 700); console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, error: report.error || null })); app.exit(error || report.failed.length ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish);
setTimeout(() => finish(Error('Gather check timeout')), 60000);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let main = () => null;
const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { main = host.window; return setup(host); };
app.on('browser-window-created', (_event, win) => win.webContents.on('console-message', event => { if (event.level === 'error' && !/ERR_|40[0-9]/.test(event.message)) report.errors.push(event.message); }));
require(path.join(root, 'desktop/main.js'));
app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = main(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1200, 860); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(name + ' ' + JSON.stringify(value)); };
 for (let k = 0; k < 300 && !await js("typeof settings!=='undefined'&&!document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 await wait(300);
 const drawing = await js(`(()=>{
  const holder=document.createElement('div');holder.id='gather-test';holder.style.cssText='position:fixed;left:20px;top:20px;width:640px;height:420px;';
  const thread=document.createElement('div');thread.className='thread';thread.style.cssText='position:absolute;inset:0;';
  const stage=document.createElement('div');stage.className='multi-card-status';stage.textContent='Thinking';stage.style.cssText='color:rgb(255,255,255);';
  holder.append(thread);document.body.append(holder);
  const g=window.__g=new window.Gather({thread,stage,cards:[],marks:[],front:()=>null});
  const layer=document.querySelector('.gather-layer'),canvas=layer?.querySelector('canvas');
  const out={able:window.Gather.able(),layer:!!layer,canvas:!!canvas,aria:layer?.getAttribute('aria-hidden')||'',state:g.state,hidden:canvas?canvas.getAttribute('aria-hidden'):null};
  g.done();return out;
 })()`);
 check('Normal motion: the dust layer is drawn on a hidden canvas', [drawing.able, drawing.layer, drawing.canvas, drawing.aria, drawing.state], [true, true, true, 'true', 'gather']);
 const done = await (async () => { for (let k = 0; k < 80; k++) { const s = await js("[!document.querySelector('.gather-layer'),window.__g.state]"); if (s[0]) return s; await wait(100); } return await js("[!document.querySelector('.gather-layer'),window.__g.state]"); })();
 check('When the flight ends the canvas is taken away', done, [true, 'gone']);
 // Reduced motion: the flight is skipped, so multi-chat never creates the canvas and leaves the answer in place.
 wc.debugger.attach('1.3');
 await wc.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }).catch(() => {});
 await wait(150);
 check('Reduced motion: no dust flight is started', await js("[Gather.able(),document.querySelectorAll('.gather-layer').length]"), [false, 0]);
 await js("document.getElementById('gather-test')?.remove();0");
 check('No errors', report.errors, []); assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
