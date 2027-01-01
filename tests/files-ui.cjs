'use strict';
// File prodotti: the sidebar collection, search and categories, the card with safe previews, the actions, the chat
// view, command-observed files and the full exclusion (and temporary local view) of a protected chat, with real files
// in an isolated profile. Run: electron tests/files-ui.cjs
const { app, shell, session } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170-files-'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
for (const name of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, name), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
const report = { checks: [], failed: [], errors: [] }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('files check timeout')), 60000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
const opened = [];
shell.openPath = async target => { opened.push(['openPath', target]); return ''; };
shell.showItemInFolder = target => { opened.push(['reveal', target]); };
let main = () => null; const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { main = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]/.test(e.message)) report.errors.push(e.message); }));

// ---- synthetic world on disk (isolated) ----
const workA = path.join(output, 'workA'), workB = path.join(output, 'workB'), workC = path.join(output, 'workC');
for (const dir of [workA, workB, workC]) fs.mkdirSync(dir, { recursive: true });
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const files = {
 'costi-laboratorio.csv': 'Voce,Importo\nCarta,12\nColla,4\n',
 'scheda-materiali.txt': 'Materiali per il laboratorio\nCarta colorata\nForbici\n',
 'relazione-citta.txt': 'Relazione sulla città di prova.\n',
 'bozza-attivita.txt': 'Bozza attività dei partecipanti.\n',
 'nota-html.html': '<html><body><img src="https://example.invalid/x.png" onerror="window.__pwned=1"><script>window.__pwned=1</script>HTML attivo</body></html>',
 'icona.png': pixel,
 'schema.pdf': '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n',
 'script.sh': '#!/bin/sh\necho ciao\n',
};
for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(workA, name), data);
fs.writeFileSync(path.join(workB, 'costi-laboratorio.csv'), 'Altro,Importo\nPenne,7\n');
fs.writeFileSync(path.join(workB, 'allegato-b.txt'), 'Allegato della seconda chat.\n');
fs.writeFileSync(path.join(workC, 'segreto.txt'), 'SEGRETO DELLA CHAT PROTETTA\n');
fs.writeFileSync(path.join(output, 'segreto-fuori.txt'), 'SEGRETO FUORI CARTELLA\n');

const storeDir = path.join(output, 'profile', 'store');
fs.mkdirSync(path.join(storeDir, 'chats'), { recursive: true });
fs.mkdirSync(path.join(storeDir, 'produced'), { recursive: true });
const chatA = 'chataaaaaaaaaaaa', chatB = 'chatbbbbbbbbbbbb', chatC = 'chatcccccccccccc';
const t0 = 1700000000000;
const stepsFor = (calls) => {
  const steps = [];
  for (const [id, file] of calls) {
    steps.push({ role: 'assistant', content: '', tool_calls: [{ id, type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: file, content: 'x' }) } }] });
    steps.push({ role: 'tool', tool_call_id: id, content: `Created ${path.join(workA, file)} (1 lines)` });
  }
  steps.push({ role: 'assistant', content: '', tool_calls: [{ id: 'callcmd1', type: 'function', function: { name: 'run_zsh', arguments: JSON.stringify({ command: 'printf nuovo > comando-prodotto.txt' }) } }] });
  steps.push({ role: 'tool', tool_call_id: 'callcmd1', content: 'Exit code 0\n' });
  return steps;
};
const callsA = [['callwrite1', 'costi-laboratorio.csv'], ['callwrite2', 'scheda-materiali.txt'], ['callwrite3', 'relazione-citta.txt'], ['callwrite4', 'nota-html.html'], ['callwrite5', 'icona.png'], ['callwrite6', 'schema.pdf'], ['callwrite7', 'script.sh'], ['callwrite8', 'sparito.txt']];
const msgsA = [
  { role: 'user', text: 'Prepara i file', content: 'Prepara i file', at: t0 + 1000, attachments: [{ name: 'bozza-attivita.txt', size: files['bozza-attivita.txt'].length, path: path.join(workA, 'bozza-attivita.txt'), note: '' }] },
  { role: 'assistant', content: 'Fatto', at: t0 + 2000, steps: stepsFor(callsA) },
  { role: 'user', text: 'Grazie', content: 'Grazie', at: t0 + 3000, attachments: [] },
];
const msgsB = [
  { role: 'user', text: 'Fai la tabella', content: 'Fai la tabella', at: t0 + 500, attachments: [{ name: 'allegato-b.txt', size: 28, path: path.join(workB, 'allegato-b.txt'), note: '' }] },
  { role: 'assistant', content: 'Fatta', at: t0 + 1500, steps: [{ role: 'assistant', content: '', tool_calls: [{ id: 'callb1', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: 'costi-laboratorio.csv', content: 'x' }) } }] }, { role: 'tool', tool_call_id: 'callb1', content: `Created ${path.join(workB, 'costi-laboratorio.csv')} (1 lines)` }] },
];
const msgsC = [
  { role: 'user', text: 'Segreto', content: 'Segreto', at: t0, attachments: [] },
  { role: 'assistant', content: 'Fatto', at: t0 + 100, steps: [{ role: 'assistant', content: '', tool_calls: [{ id: 'callc1', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: 'segreto.txt', content: 'x' }) } }] }, { role: 'tool', tool_call_id: 'callc1', content: `Created ${path.join(workC, 'segreto.txt')} (1 lines)` }] },
];
const index = { version: 1, folders: [{ path: workA, name: 'Laboratorio', collapsed: false }, { path: workB, name: 'Altro', collapsed: false }], home: { collapsed: false }, chats: [
  { id: chatA, title: 'Laboratorio di carta', folder: workA, created: t0, updated: t0 + 3000, pinned: false, named: true },
  { id: chatB, title: 'Altro progetto', folder: workB, created: t0, updated: t0 + 1500, pinned: false, named: true },
  { id: chatC, title: '', folder: workC, created: t0, updated: t0 + 100, pinned: false, named: true, lock: { version: 1, iterations: 600000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', title: { iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' }, pictures: { iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' } } },
] };
fs.writeFileSync(path.join(storeDir, 'index.json'), JSON.stringify(index));
fs.writeFileSync(path.join(storeDir, 'chats', `${chatA}.json`), JSON.stringify({ version: 1, messages: msgsA, tokens: 0 }));
fs.writeFileSync(path.join(storeDir, 'chats', `${chatB}.json`), JSON.stringify({ version: 1, messages: msgsB, tokens: 0 }));
fs.writeFileSync(path.join(storeDir, 'chats', `${chatC}.json`), JSON.stringify({ version: 1, messages: msgsC, tokens: 0 }));
fs.writeFileSync(path.join(storeDir, 'produced', `${chatC}.json`), JSON.stringify({ version: 1, refs: [{ anchor: 't:callc1', origin: 'generated', via: 'command', tool: 'run_zsh', name: 'segreto.txt', file: path.join(workC, 'segreto.txt'), at: t0 }] }));
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
  let win; for (let k = 0; k < 200; k++) { win = main(); if (win && !win.webContents.isLoading()) break; await wait(50); }
  win.setContentSize(1280, 860); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
  const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
  for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof FilesPanel!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
  await wait(400);
  // purgeProtected at startup removed the command record of the protected chat
  check('protected chat command record purged at startup', fs.existsSync(path.join(storeDir, 'produced', `${chatC}.json`)), false);

  const openSidebar = async () => { await js("document.querySelector('.files-nav-button').click();0"); await wait(450); };
  const rows = () => js("[...document.querySelectorAll('.files-sidebar .files-row')].map(r=>({name:r.querySelector('.files-row-name').textContent, chat:r.querySelector('.files-row-chat').textContent, missing:!!r.querySelector('.files-row-missing')}))");
  const setQuery = async q => { await js(`(()=>{const i=document.querySelector('.files-sidebar-input');i.value=${JSON.stringify(q)};i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()`); await wait(320); };
  const setCat = async c => { await js(`(()=>{const s=document.querySelector('.files-category');s.value=${JSON.stringify(c)};s.dispatchEvent(new Event('change',{bubbles:true}));return 0})()`); await wait(320); };
  const closeCard = async () => { await js("document.querySelector('.files-card-dialog .files-card-action[data-action=\"close\"]')?.click();0"); await wait(250); };
  const card = () => js(`(()=>{const d=document.querySelector('dialog.files-card-dialog');if(!d)return null;const b=d.querySelector('.files-card-body');return {name:d.querySelector('.files-card-name').textContent,chat:d.querySelector('.files-card-chat').textContent,meta:d.querySelector('.files-card-meta').textContent,body:b.innerText.trim(),img:b.querySelector('img')?.src.slice(0,22)||'',actions:[...d.querySelectorAll('.files-card-foot button')].map(x=>({k:x.dataset.action,t:x.textContent,dis:x.getAttribute('aria-disabled')==='true'})),status:d.querySelector('.files-card-status').textContent,focus:document.activeElement?.className}})()`);

  await openSidebar();
  let list = await rows();
  const names = list.map(r => r.name).sort();
  check('global list has only generated files of unlocked chats', names.includes('segreto.txt'), false);
  check('user attachment is not in the global collection', names.includes('bozza-attivita.txt'), false);
  check('protected chat file and title absent from global list', [names.includes('segreto.txt'), JSON.stringify(list).includes('Riservata')], [false, false]);
  check('both chats with the same file name keep their rows', list.filter(r => r.name === 'costi-laboratorio.csv').length, 2);
  check('missing historical file is listed as unavailable', list.find(r => r.name === 'sparito.txt')?.missing, true);
  check('generated files of chat A and B are all present', ['costi-laboratorio.csv', 'scheda-materiali.txt', 'relazione-citta.txt', 'nota-html.html', 'icona.png', 'schema.pdf', 'script.sh', 'sparito.txt'].every(n => names.includes(n)), true);
  check('count shown is filtered count', await js("document.querySelector('.files-sidebar-count').textContent"), `${list.length} file`);

  // search: case and accent insensitive, on name and chat title; category together; reset
  await setQuery('CITTA');
  check('search ignores case and accents in a file name', (await rows()).map(r => r.name), ['relazione-citta.txt']);
  await setQuery('laboratorio');
  const lab = await rows();
  check('search matches the chat title as well as the name', [lab.some(r => r.name === 'scheda-materiali.txt' && r.chat === 'Laboratorio di carta'), lab.some(r => r.name === 'costi-laboratorio.csv' && r.chat === 'Altro progetto')], [true, true]);
  // VIS-170-04: the search field has one clear command only (the custom Svuota ricerca), with focus back to the field.
  const searchUi = await js("(()=>{const i=document.querySelector('.files-sidebar-input'),w=i.closest('.files-search-wrap'),bs=[...w.querySelectorAll('.files-search-clear')];const cs=getComputedStyle(i,'::-webkit-search-cancel-button');return {type:i.type,role:i.getAttribute('role'),clears:bs.length,label:bs[0]?.getAttribute('aria-label'),hidden:bs[0]?.hidden,nativeAppearance:cs.webkitAppearance||cs.appearance||'',nativeDisplay:cs.display||''}})()");
  check('search field has no native second cross: only Svuota ricerca (one clear control)', [searchUi.type, searchUi.role, searchUi.clears, searchUi.label, searchUi.hidden, searchUi.nativeDisplay === 'none' || searchUi.type === 'text'], ['text', 'searchbox', 1, 'Svuota ricerca', false, true]);
  await js("document.querySelector('.files-search-clear').click();0"); await wait(350);
  check('Svuota ricerca clears the query, hides itself and returns focus to the field', await js("(()=>{const i=document.querySelector('.files-sidebar-input'),b=document.querySelector('.files-search-clear');return [i.value,document.activeElement===i,b.hidden,document.querySelectorAll('.files-search-clear:not([hidden])').length]})()"), ['', true, true, 0]);
  await setQuery('laboratorio');
  await setCat('documents');
  const docs = await rows();
  check('category combines with the query', [docs.every(r => r.chat === 'Laboratorio di carta'), docs.some(r => r.name === 'scheda-materiali.txt'), docs.some(r => r.name === 'costi-laboratorio.csv')], [true, true, false]);
  await setQuery('zzzz-non-esiste');
  check('no match state with search text', await js("document.querySelector('.files-sidebar .files-state').innerText.includes('Nessun file corrisponde alla ricerca.')"), true);
  await js("document.querySelector('.files-sidebar .files-state-button').click();0"); await wait(350);
  check('Azzera filtri clears query and category', [await js("document.querySelector('.files-sidebar-input').value"), await js("document.querySelector('.files-category').value"), (await rows()).length], ['', 'all', list.length]);

  // open a text card: safe, title focused, actions
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='scheda-materiali.txt').querySelector('.files-row-name').click();0");
  await wait(400);
  let c = await card();
  check('text card shows full name, chat and inert text', [c?.name, c?.chat.includes('Laboratorio di carta'), c?.body.includes('Materiali per il laboratorio'), c?.body.includes('<')], ['scheda-materiali.txt', true, true, false]);
  check('card actions in order: open, reveal, jump, close', c.actions.map(a => a.k), ['open', 'reveal', 'jump', 'close']);
  check('card focus enters on its title', c.focus, 'files-card-name');
  await wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await wait(300);
  check('Esc closes the card and returns to the trigger', [await js("!!document.querySelector('dialog.files-card-dialog')"), await js("document.activeElement?.className")], [false, 'files-row-name']);

  // HTML: no preview, no script, no remote resource, no launch
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='nota-html.html').querySelector('.files-row-name').click();0"); await wait(450);
  c = await card();
  check('HTML is never previewed or executed', [c.body.includes('Anteprima non disponibile per questo formato.'), (await js('typeof window.__pwned')) , c.actions.find(a => a.k === 'open').dis], [true, 'undefined', true]);
  await closeCard();

  // PNG preview by data URL, format checked
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='icona.png').querySelector('.files-row-name').click();0"); await wait(450);
  c = await card();
  check('PNG card previews the checked image', [c.img, c.actions.find(a => a.k === 'open').t, c.actions.find(a => a.k === 'open').dis], ['data:image/png;base64,', 'Apri', false]);
  await closeCard();
  // PDF: metadata only, system open needs confirmation with focus on Cancel
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='schema.pdf').querySelector('.files-row-name').click();0"); await wait(450);
  c = await card();
  check('PDF shows metadata and preview unavailable; system open is explicit', [c.body.includes('Anteprima non disponibile per questo formato.'), c.actions.find(a => a.k === 'open').t], [true, 'Apri nell’app di sistema']);
  await js("document.querySelector('dialog.files-card-dialog [data-action=\"open\"]').click();0"); await wait(250);
  check('system open confirmation focuses Cancel', await js("[document.activeElement?.textContent, !!document.querySelector('.files-confirm')]"), ['Annulla', true]);
  await js("document.querySelector('.files-confirm .files-card-action:not(.is-primary)').click();0"); await wait(200);
  await js("document.querySelector('dialog.files-card-dialog [data-action=\"open\"]').click();0"); await wait(200);
  await js("document.querySelector('.files-confirm .is-primary').click();0"); await wait(450);
  check('confirmed system open hands the ordinary file to the desktop', opened.at(-1), ['openPath', fs.realpathSync(path.join(workA, 'schema.pdf'))]);
  await closeCard();
  // script: never launched, reveal still possible
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='script.sh').querySelector('.files-row-name').click();0"); await wait(450);
  c = await card();
  const scriptLaunch = await js("(()=>{const r=[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='script.sh');return window.opencomputer.files.launch(r.dataset.id)})()");
  check('script is never launched by the system from the collection', [scriptLaunch.ok, scriptLaunch.reason, opened.length], [false, 'blocked', 1]);
  await js("document.querySelector('dialog.files-card-dialog [data-action=\"reveal\"]').click();0"); await wait(300);
  check('Show in folder reveals the script instead', opened.at(-1), ['reveal', fs.realpathSync(path.join(workA, 'script.sh'))]);
  await closeCard();

  // missing historical file card
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='sparito.txt').querySelector('.files-row-name').click();0"); await wait(450);
  c = await card();
  check('missing file card explains and disables Open and Reveal, not Go to message', [c.body.includes('File non disponibile'), c.body.includes('Il file potrebbe essere stato spostato'), c.actions.find(a => a.k === 'open').dis, c.actions.find(a => a.k === 'reveal').dis, c.actions.find(a => a.k === 'jump').dis], [true, true, true, true, false]);
  await closeCard();

  // symlink swap: a file replaced by a link outside must not be served
  fs.rmSync(path.join(workA, 'relazione-citta.txt'));
  fs.symlinkSync(path.join(output, 'segreto-fuori.txt'), path.join(workA, 'relazione-citta.txt'));
  await setQuery('relazione');
  const relRow = (await rows())[0];
  check('symlink is shown unavailable in the list', relRow?.missing, true);
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='relazione-citta.txt').querySelector('.files-row-name').click();0"); await wait(450);
  c = await card();
  check('symlink preview exposes nothing of the target', [c.body.includes('File non disponibile'), c.body.includes('SEGRETO'), await js("document.body.innerText.includes('SEGRETO FUORI')")], [true, false, false]);
  await closeCard();
  fs.rmSync(path.join(workA, 'relazione-citta.txt'));
  await setQuery('');

  // go to message from the card: opens the chat, scrolls and focuses the turn
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='scheda-materiali.txt').querySelector('.files-row-name').click();0"); await wait(450);
  await js("document.querySelector('dialog.files-card-dialog [data-action=\"jump\"]').click();0"); await wait(800);
  const jump = await js("(()=>{const el=document.querySelector('.message.is-file-target');return {chat:chat.activeId,target:!!el,focus:!!el&&(el===document.activeElement||el.contains(document.activeElement)),sidebar:!!document.querySelector('.files-sidebar')}})()");
  check('Go to message opens the chat, reaches and focuses the turn; filters stay in the sidebar', [jump.chat, jump.target, jump.focus, jump.sidebar], [chatA, true, true, true]);
  // message blocks: File generati under the assistant turn and Allegati by the user message
  const blocks = await js("[...document.querySelectorAll('.thread-list .message-files-title')].map(e=>e.textContent)");
  check('message blocks show File generati and Allegati', [blocks.includes('Generati'), blocks.includes('Allegati')], [true, true]);

  // menu: keyboard navigation and focus back
  await js("[...document.querySelectorAll('.files-sidebar .files-row')].find(r=>r.querySelector('.files-row-name').textContent==='icona.png').querySelector('.files-row-more').click();0"); await wait(200);
  check('row menu opens on its first action', [await js("!!document.querySelector('.files-menu')"), await js("document.activeElement?.dataset?.action")], [true, 'open']);
  await wc.sendInputEvent({ type: 'keyDown', keyCode: 'Down' }); await wc.sendInputEvent({ type: 'keyUp', keyCode: 'Down' }); await wait(120);
  check('arrow moves in the menu', await js("document.activeElement?.dataset?.action"), 'reveal');
  await wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await wait(200);
  check('Esc closes the menu and returns to its trigger', [await js("!!document.querySelector('.files-menu')"), await js("document.activeElement?.className")], [false, 'files-row-more']);

  // command observed in a chat folder
  const cmd = await js(`window.opencomputer.tools.run('cmd-test-1','run_zsh',{command:'printf "nuovo" > comando-prodotto.txt'},${JSON.stringify(workA)},{chat:${JSON.stringify(chatA)},call:'callcmd1'})`);
  await wait(600);
  await setQuery('comando-prodotto');
  const cmdRows = await rows();
  check('file made by an authorized command appears with its chat', [cmd.code, cmdRows.length, cmdRows[0]?.name, cmdRows[0]?.chat, fs.readFileSync(path.join(workA, 'comando-prodotto.txt'), 'utf8')], [0, 1, 'comando-prodotto.txt', 'Laboratorio di carta', 'nuovo']);
  await setQuery('');

  // rename the chat: title follows the index
  await js(`library.update(${JSON.stringify(chatA)},{title:'Laboratorio rinominato'});0`); await wait(500);
  await setQuery('rinominato');
  const renamed = await rows();
  check('renamed chat title is searched and shown', [renamed.length > 0, renamed[0]?.chat], [true, 'Laboratorio rinominato']);
  await setQuery('');

  // global protection: rows of chat B leave the collection at once, even while the chat is unlocked
  const beforeProtect = (await rows()).length;
  await js(`library.protect(${JSON.stringify(chatB)},'parola-sintetica').then(()=>0)`); await wait(700);
  const afterProtect = await rows();
  check('protecting a chat removes its rows from the global collection', [afterProtect.length === beforeProtect - 1, JSON.stringify(afterProtect).includes('Altro progetto'), JSON.stringify(afterProtect).includes('callb1')], [true, false, false]);
  await js(`library.unlock(${JSON.stringify(chatB)},'parola-sintetica').then(v=>window.__unlocked=v)`); await wait(600);
  check('unlocking does not put the protected chat back in the global collection', [await js('window.__unlocked'), (await rows()).some(r => r.chat === 'Altro progetto' || r.name === 'allegato-b.txt')], [true, false]);
  await js(`chat.open(${JSON.stringify(chatB)}).then(()=>0)`); await wait(700);
  await js("document.querySelector('.main .chat-files-button').click();0"); await wait(500);
  const localPanel = await js("(()=>{const p=document.querySelector('.chat-files-panel');return p?{sections:[...p.querySelectorAll('.chat-files-section')].map(s=>s.querySelector('.chat-files-section-title').textContent),names:[...p.querySelectorAll('.files-row-name')].map(e=>e.textContent)}:null})()");
  check('unlocked protected chat shows its own view with Generated and Attachments', [localPanel?.sections, localPanel?.names.includes('costi-laboratorio.csv'), localPanel?.names.includes('allegato-b.txt')], [['Generati · 1', 'Allegati · 1'], true, true]);
  await js("[...document.querySelectorAll('.chat-files-panel .files-row-name')].find(e=>e.textContent==='allegato-b.txt').click();0"); await wait(450);
  c = await card();
  check('card of local protected view tells its origin', c?.chat.includes('Allegato al messaggio'), true);
  await js(`chat.lock(${JSON.stringify(chatB)});0`); await wait(1000);
  check('locking the protected chat closes its local panel and card', [await js("!!document.querySelector('.chat-files-panel')"), await js("!!document.querySelector('dialog.files-card-dialog')")], [false, false]);

  // no secret file/title ever reached the page through the collection
  check('no protected name ever appeared in the page', await js("document.body.innerText.includes('segreto.txt')"), false);
  check('no page errors', report.errors, []);
  assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
