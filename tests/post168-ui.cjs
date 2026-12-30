'use strict';
// QA-168-03 and QA-168-02 on the real desktop application with an isolated profile and a temporary HOME.
// No real account, key or user folder is used: the only model is a loopback server and all files live in output.
const { app, shell } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto'), zlib = require('node:zlib'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const realHome = os.homedir();
const output = process.env.OUT ? path.resolve(process.env.OUT) : fs.mkdtempSync(path.join(os.tmpdir(), 'og-post168-'));
const home = path.join(output, 'home'), profile = path.join(output, 'profile'), session = path.join(output, 'session'), workspace = path.join(output, 'workspace');
for (const dir of [home, profile, session, workspace, path.join(output, 'appData')]) fs.mkdirSync(dir, { recursive: true });
process.env.HOME = home;
fs.writeFileSync(path.join(profile, 'size.json'), JSON.stringify({ choice: 1 }));
const workDir = path.join(workspace, 'spazio di lavoro'), workSub = path.join(workDir, 'allegati');
fs.mkdirSync(workSub, { recursive: true });
fs.writeFileSync(path.join(workSub, 'prova con spazi.txt'), '1\nCONTENUTO FILE SINTETICO QA');
fs.mkdirSync(path.join(profile, 'store'), { recursive: true });
fs.writeFileSync(path.join(profile, 'store', 'segreti.txt'), 'SEGRETO PROFILO');
try { fs.symlinkSync(profile, path.join(workspace, 'link-profilo'), process.platform === 'win32' ? 'junction' : 'dir'); } catch {}
const chatHome = path.join(home, 'OpenComputer', 'Chats');
fs.mkdirSync(path.join(chatHome, 'Mio'), { recursive: true });
fs.mkdirSync(path.join(chatHome, 'Altro'), { recursive: true });
fs.writeFileSync(path.join(chatHome, 'Altro', 'nota.txt'), 'SEGRETO ALTRA CHAT');

app.commandLine.appendSwitch('use-mock-keychain');
app.setName('OpenComputer Post168 check');
app.setPath('userData', profile);
app.setPath('sessionData', session);
shell.writeShortcutLink = () => true;
delete process.env.OPENCOMPUTER_UPDATE_AS;
process.stdout?.on('error', () => {}); process.stderr?.on('error', () => {});
const report = { output, checks: [], errors: [], screenshots: [], warningStates: [], requests: [] };
const stage = text => { try { fs.appendFileSync(path.join(output, 'stage.log'), new Date().toISOString() + ' ' + text + '\n'); } catch {} };
let finished = false;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (name, pass) => { assert.ok(pass, name); report.checks.push(name); console.log('ok  ' + name); };
const sha = data => crypto.createHash('sha256').update(data).digest('hex');

function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const t = Buffer.from(type), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); }
function makePng(w, h) {
 const raw = Buffer.alloc((w * 3 + 1) * h);
 for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3, center = Math.abs(x - w / 2) < w * 0.22 && Math.abs(y - h / 2) < h * 0.22, c = center ? [255, 255, 255] : [45, 63, 160]; raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2]; } }
 const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
 return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const png = makePng(96, 64), pngSha = sha(png);

const requests = [];
const server = http.createServer(async (req, res) => {
 try {
  const send = (status, value) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  if (req.method === 'GET') {
   if (req.url === '/props') return send(200, { default_generation_settings: { n_ctx: 131072 }, modalities: { vision: false } });
   if (req.url === '/models' || req.url === '/v1/models') return send(200, { object: 'list', data: [{ id: 'qa-ok', context_length: 131072 }] });
   return send(404, {});
  }
  let raw = ''; for await (const c of req) raw += c;
  const body = JSON.parse(raw);
  const pictures = body.messages.flatMap(m => Array.isArray(m.content) ? m.content : []).filter(p => p.type === 'image_url').map(p => sha(Buffer.from((p.image_url.url.split(',')[1]) || '', 'base64')));
  const user = body.messages.filter(m => m.role === 'user').map(m => typeof m.content === 'string' ? m.content : (m.content || []).filter(p => p.type === 'text').map(p => p.text || '').join(' ')).join(' ');
  requests.push({ model: body.model, pictures, user, stream: !!body.stream });
  report.requests.push({ model: body.model, pictures, user: user.slice(0, 300) });
  const message = { role: 'assistant', content: 'RISPOSTA LOCALE QA' };
  if (!body.stream) return send(200, { object: 'chat.completion', choices: [{ message, finish_reason: 'stop' }] });
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const data = value => 'data: ' + JSON.stringify(value) + '\n\n';
  res.end(data({ choices: [{ delta: message, finish_reason: null }] }) + data({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + 'data: [DONE]\n\n');
 } catch (error) { finish(error); }
});
const listening = new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
function finish(error) {
 if (finished) return; finished = true;
 if (error) report.error = String(error.stack || error);
 fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
 console.log(JSON.stringify({ output, checks: report.checks.length, error: report.error || null }));
 server.closeAllConnections(); server.close(); app.exit(error ? 1 : 0);
}
process.on('uncaughtException', finish); process.on('unhandledRejection', finish);
setTimeout(() => finish(Error('Post 1.6.8 UI check timeout')), 210000);
app.on('browser-window-created', (_event, win) => win.webContents.on('console-message', event => { if (event.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(event.message)) report.errors.push(event.message); }));
const Update = require(path.join(root, 'desktop/update.js')), setupUpdate = Update.setup;
let mainWindow = () => null;
Update.setup = host => { mainWindow = host.window; return setupUpdate(host); };
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 stage('ready');
 await listening;
 stage('listening');
 report.address = 'http://127.0.0.1:' + server.address().port;
 let win;
 for (let n = 0; n < 400; n++) { win = mainWindow(); if (win && !win.webContents.isLoading()) break; await pause(50); }
 assert.ok(win, 'Real application window exists');
 win.setContentSize(1280, 860); win.show(); win.focus(); win.webContents.setBackgroundThrottling(false);
 const js = code => { report.lastScript = code.slice(0, 600); return win.webContents.executeJavaScript(code); };
 const wait = async (condition, timeout = 20000) => { let last = ''; const end = Date.now() + timeout; while (Date.now() < end) { try { if (await js(condition)) return; } catch (error) { last = String(error); } await pause(30); } throw Error('Not ready: ' + condition + ' ' + last); };
 const settle = async () => { await pause(80); await js(`Promise.race([Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity&&a.playState==='running').map(a=>a.finished.catch(()=>{}))),new Promise(resolve=>setTimeout(resolve,1300))]).then(()=>null)`); await pause(120); };
 const boot = async () => {
  await wait("typeof chat!=='undefined'&&!!chatList&&!!library.home&&!!settings&&settings.settled&&!document.documentElement.classList.contains('is-splash')", 40000);
  await js('library.ready.then(()=>null)');
  await wait("!document.documentElement.classList.contains('is-splash')");
  await js("window.workspaceMode?.apply('ghost',{animate:false});0");
 };
 const shot = async name => { await settle(); const file = path.join(output, name + '.png'); fs.writeFileSync(file, (await win.webContents.capturePage()).toPNG()); report.screenshots.push(file); return file; };
 const shotComposer = async name => { await settle(); const rect = await js(`(()=>{const r=document.querySelector('.composer').getBoundingClientRect();return {x:Math.max(0,Math.floor(r.left-12)),y:Math.max(0,Math.floor(r.top-12)),width:Math.ceil(r.width+24),height:Math.ceil(r.height+24)}})()`); const file = path.join(output, name + '.png'); fs.writeFileSync(file, (await win.webContents.capturePage(rect)).toPNG()); report.screenshots.push(file); return file; };

 stage('boot');
 await boot();
 stage('booted');
 if (await js("I18n.lang!=='it'")) { await js("I18n.set('it');void 0"); win.webContents.reload(); await pause(250); await boot(); }
 report.lang = await js('I18n.lang');
 stage('lang ' + report.lang);
 check('The isolated application starts in Italian with a disposable profile and temporary HOME', report.lang === 'it' && home === path.join(output, 'home') && profile === path.join(output, 'profile') && !home.startsWith(path.join(realHome, 'OpenComputer')) && !home.startsWith(path.join(realHome, 'Library')) && !profile.startsWith(path.join(realHome, 'Library')));

 // ---- QA-168-03: a picture and a text-only model ----
 stage('open settings');
 await js(`settings.open();settings.page('providers',true);0`);
 stage('settings opened');
 await wait("!!settings.inputs?.local");
 stage('local input found');
 await js(`settings.inputs.local.value=${JSON.stringify(report.address)};settings.onKeyInput('local');0`);
 stage('local address given');
 await wait("settings.models.filter(m=>m.provider==='local').length===1", 25000);
 stage('local models found');
 const models = await js(`(()=>{const base=settings.models.find(m=>m.provider==='local');if(!base)return null;base.vision=false;for(const [id,vision] of [['local:qa-see',true],['local:qa-unknown',undefined],['local:qa-blind',false]])settings.models.push({...base,id,vision});settings.dialog.close();syncAll();return {base:{id:base.id,vision:base.vision},all:settings.models.filter(m=>m.provider==='local').map(m=>({id:m.id,vision:m.vision}))}})()`);
 check('The loopback model declares that it cannot see pictures', models && models.base.id === 'local:qa-ok' && models.base.vision === false && models.all.some(m => m.id === 'local:qa-see' && m.vision === true) && models.all.some(m => m.id === 'local:qa-unknown' && m.vision === undefined));
 await js(`workspaceMode.set('chat',{animate:false});chat.newChat();chat.setModel('local:qa-blind');syncAll();0`);
 await settle();
 check('The selected text-only model is not treated as knowing pictures', await js("chat.config(chat.active).vision===false"));
 const addPhoto = async () => { await js(`attachments.add([new File([Uint8Array.from(atob(${JSON.stringify(png.toString('base64'))}),c=>c.charCodeAt(0))],'campione.png',{type:'image/png'})]);0`); await wait("attachments.count===1&&attachments.items[0]?.payload?.type==='image'", 12000); await settle(); };
 const warningState = () => js(`(()=>{const w=document.querySelector('.composer .composer-warning'),c=document.querySelector('.composer').getBoundingClientRect(),f=document.querySelector('.composer-field').getBoundingClientRect();if(!w)return {present:false};const r=w.getBoundingClientRect(),s=getComputedStyle(w);return {present:true,text:w.querySelector('.composer-warning-text')?.textContent?.trim()||'',expected:I18n.t('composer.image.textOnly'),display:s.display,visibility:s.visibility,opacity:s.opacity,width:r.width,height:r.height,top:r.top,bottom:r.bottom,fieldTop:f.top,inside:r.top>=c.top-1&&r.bottom<=c.bottom+1,nearField:f.top-r.bottom<180&&f.top-r.bottom>-8,sendDisabled:composerSend.button.disabled,stop:composerSend.hasAttribute('stop')}})()`);
 const checkWarning = async (label, want) => {
  const s = await warningState(); report.warningStates.push({ label, ...s });
  const ok = want ? s.present && s.text === s.expected && s.display !== 'none' && s.visibility === 'visible' && Number(s.opacity) > 0 && s.width > 40 && s.height > 12 && s.inside && s.nearField && !s.sendDisabled && !s.stop : !s.present;
  check(label, ok);
 };
 await checkWarning('QA-168-03: no picture, no warning', false);
 await addPhoto();
 await checkWarning('QA-168-03: picture and text-only model show the warning before sending, send stays available', true);
 await js("Theme.set('light').then(()=>null)"); await settle(); await pause(250); await shot('avviso-immagini-chiaro'); await shotComposer('avviso-immagini-chiaro-dettaglio');
 await js("Theme.set('dark').then(()=>null)"); await settle(); await pause(250); await shot('avviso-immagini-scuro'); await shotComposer('avviso-immagini-scuro-dettaglio');
 await js("Theme.set('light').then(()=>null)"); await settle();
 await js("chat.setModel('local:qa-see');syncAll();0"); await settle();
 await checkWarning('QA-168-03: switching to a compatible model removes the warning', false);
 await js("chat.setModel('local:qa-unknown');syncAll();0"); await settle();
 await checkWarning('QA-168-03: unknown picture support shows no warning', false);
 await js("chat.setModel('local:qa-blind');syncAll();0"); await settle();
 await checkWarning('QA-168-03: switching back to the text-only model brings the warning back', true);
 await js("document.querySelector('.composer-attachments .attachment-remove').click();0"); await pause(500); await settle();
 await checkWarning('QA-168-03: removing the picture removes the warning', false);

 const waitSent = async (from, tag) => { let sent = null; for (let n = 0; n < 600 && !sent; n++) { sent = requests.slice(from).find(r => r.user.includes(tag)) || null; if (!sent) await pause(50); } assert.ok(sent, 'Request arrived for ' + tag); await wait("!chat.busy&&chat.active.list.textContent.includes('RISPOSTA LOCALE QA')", 15000); return sent; };
 await js("chat.setModel('local:qa-see');syncAll();0"); await addPhoto();
 await checkWarning('QA-168-03: compatible model with picture shows no warning', false);
 await js("composerText.place('QA immagine visibile');syncComposer();0"); await settle();
 const beforeSee = requests.length;
 await js("composerSend.button.click();0");
 const see = await waitSent(beforeSee, 'QA immagine visibile');
 check('QA-168-03: compatible model receives the PNG intact', see.pictures.length === 1 && see.pictures[0] === pngSha && await js("chat.active.list.textContent.includes('RISPOSTA LOCALE QA')"));
 check('QA-168-03: after sending, the picture and any warning are cleared', await js("attachments.count===0&&!document.querySelector('.composer-warning')"));

 await js("chat.setModel('local:qa-blind');syncAll();0"); await addPhoto();
 await checkWarning('QA-168-03: text-only model warns again before the next send', true);
 await js("composerText.place('QA immagine non visibile');syncComposer();0"); await settle();
 const beforeBlind = requests.length;
 await js("composerSend.button.click();0");
 const blind = await waitSent(beforeBlind, 'QA immagine non visibile');
 check('QA-168-03: sending stays possible with a text-only model and sends no image data', blind.pictures.length === 0 && await js("chat.active.list.textContent.includes('RISPOSTA LOCALE QA')"));
 check('QA-168-03: the warning leaves once the sent draft is empty', await js("attachments.count===0&&!document.querySelector('.composer-warning')"));

 // ---- QA-168-03: the same note in Agent mode ----
 await js("workspaceMode.set('ghost',{animate:false});chat.newChat();chat.setModel('local:qa-blind');syncAll();0"); await settle();
 await addPhoto();
 await checkWarning('QA-168-03: the warning also appears beside the Agent composer', true);
 await js("document.querySelector('.composer-attachments .attachment-remove').click();0"); await pause(500); await settle();
 await checkWarning('QA-168-03: removing the picture removes the Agent warning', false);

 // ---- QA-168-02: file card with a folder relative to the chat working folder ----
 await settle();
 const showCard = async (base, row, size = '28 B') => {
  const code = `files\ntitle Allegati QA\npath ${base}\n${row} | ${size}`;
  await js(`(()=>{window.qaHost?.remove();const host=window.qaHost=document.createElement('div');host.style.cssText='position:fixed;z-index:50;left:260px;top:80px;width:650px;height:370px;background:var(--chat-bg)';const el=document.createElement('div');host.append(el);document.body.append(host);window.qaView=Diagram.view(el,null,{instant:true});qaView.update(${JSON.stringify(code)});return 0})()`);
  await wait("!!qaHost.querySelector('[data-key^=\"fv:row\"]')");
  await js("qaHost.querySelector('[data-key^=\"fv:row\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));0");
  await pause(800);
  return js("(()=>{const d=document.querySelector('dialog.file-viewer');return d?{name:d.querySelector('.file-viewer-name')?.textContent??null,body:d.querySelector('.file-viewer-body')?.innerText??null,note:d.querySelector('.file-viewer-note-text')?.textContent??null}:null})()");
 };
 const closeCard = async () => { await js("document.querySelector('dialog.file-viewer .viewer-close')?.click();qaHost?.remove();0"); await pause(450); };
 const missingText = await js("I18n.t('viewer.missing')");
 await js(`chat.newChat({path:${JSON.stringify(workDir)},name:'Spazio QA'});syncAll();0`); await settle();
 let card = await showCard('allegati', 'prova con spazi.txt');
 check('QA-168-02: relative folder opens the document from the chat working folder', card && card.name === 'prova con spazi.txt' && card.body.includes('CONTENUTO FILE SINTETICO QA'));
 await closeCard();
 card = await showCard(path.join(workDir, 'allegati'), 'prova con spazi.txt');
 check('QA-168-02: the full-path control opens the same document', card && card.name === 'prova con spazi.txt' && card.body.includes('CONTENUTO FILE SINTETICO QA'));
 await closeCard();
 await js(`chat.newChat({path:${JSON.stringify(workspace)},name:'Spazio QA'});syncAll();0`); await settle();
 card = await showCard('spazio di lavoro/allegati', 'prova con spazi.txt');
 check('QA-168-02: relative folder with spaces resolves against the working folder', card && card.name === 'prova con spazi.txt' && card.body.includes('CONTENUTO FILE SINTETICO QA'));
 await closeCard();
 card = await showCard('allegati', 'manca.txt', '1 B');
 check('QA-168-02: missing relative file shows a message instead of silence', card && card.note === missingText && !card.body.includes('SEGRETO'));
 await closeCard();
 card = await showCard('../profile/store', 'segreti.txt');
 check('QA-168-02: relative traversal into the private app store is refused with a message', card && card.note === missingText && !card.body.includes('SEGRETO PROFILO'));
 await closeCard();
 card = await showCard('link-profilo/store', 'segreti.txt');
 check('QA-168-02: symlink into the private app store is refused with a message', card && card.note === missingText && !card.body.includes('SEGRETO PROFILO'));
 await closeCard();
 await js(`chat.newChat({path:${JSON.stringify(path.join(chatHome, 'Mio'))},name:'Mia chat'});syncAll();0`); await settle();
 card = await showCard('../Altro', 'nota.txt');
 check('QA-168-02: another chat folder stays blocked as before', card && card.note === missingText && !card.body.includes('SEGRETO ALTRA CHAT'));
 await closeCard();

 check('The real application reported no renderer errors', report.errors.length === 0);
 finish();
}).catch(async error => {
 stage('catch ' + String(error));
 try {
  const win = mainWindow();
  if (win) {
   const photo = await Promise.race([win.webContents.capturePage(), pause(2000).then(() => null)]);
   if (photo) fs.writeFileSync(path.join(output, 'failure.png'), photo.toPNG());
   report.state = await Promise.race([win.webContents.executeJavaScript(`({lang:typeof I18n!=='undefined'?I18n.lang:'',busy:typeof chat!=='undefined'&&chat.busy,text:document.body.innerText.slice(-1800),warning:document.querySelector('.composer-warning')?.textContent||null,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.className)})`), pause(2000).then(() => ({ timeout: true }))]);
  }
 } catch {}
 finish(error);
});
