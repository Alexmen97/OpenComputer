'use strict';
// Guards for the 1.6.10 integration: a chat with a password never enters the search index, before or after the password
// is set (D6, search.js and search-worker.js); and the switch card accepts both names the model may write (D3).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
let count = 0;
const check = (name, ok, detail = '') => { assert.ok(ok, `${name}${detail ? ` — ${detail}` : ''}`); count++; console.log('ok  ' + name); };

// ---- D3: the block the model writes accepts agent and ghost, both map to our internal 'ghost'
{
 const vm = require('node:vm');
 const context = { window: { matchMedia: () => ({ matches: false }) }, I18n: { t: k => k, has: () => true }, HTMLElement: class {}, customElements: { get: () => null, define() {} }, document: { documentElement: { dataset: {} } }, console, setTimeout, clearTimeout };
 vm.createContext(context);
 vm.runInContext(read('glyphs.js'), context);
 vm.runInContext(read('mode-switch-card.js'), context);
 const M = context.window.ModeSwitchCard;
 check('D3: switch block accepts {"to":"agent"} and maps it to the internal ghost mode', M.parse('{"to":"agent","reason":"Serve il terminale"}').to === 'ghost');
 check('D3: switch block still accepts {"to":"ghost"}', M.parse('{"to":"ghost","reason":"x"}').to === 'ghost');
 check('D3: switch block still accepts chat and rejects unknown targets', M.parse('{"to":"chat"}').to === 'chat' && M.parse('{"to":"other"}') === null);
 const prompt = read('agent-prompt.js');
 check('D3: the prompt teaches {"to":"agent"} and never {"to":"ghost"}', prompt.includes('\\"to\\":\\"agent\\"') || prompt.includes('"to":"agent"'));
 check('D3: the prompt never tells the model to write ghost (outside the quoted internal note)', !/"to":"ghost"/.test(prompt));
}

// ---- D6: source guards and the real search worker
{
 const search = read('desktop/search.js'), worker = read('desktop/search-worker.js'), main = read('desktop/main.js');
 check('D6: search-worker reads only chats without a lock', worker.includes('filter(chat => chat?.id && !chat.lock)') && worker.includes('if (!records.has(id)) await gone(id);'));
 check('D6: search.js guard builds the open set without locked chats and deletes their files', search.includes('filter(chat => !chat.lock).map(chat => chat.id)') && search.includes('if (!open.has(name.replace('));
 check('D6: every store write or removal tells the search', main.includes('writeStore(key, value).then(() => { told(event, key); Search.written(key); })') && main.includes('removeStore(key).then(() => { told(event, key); Search.written(key); })'));

 // The real worker: an open chat and a locked chat; stale index files for the locked chat and for a deleted chat.
 const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-integration-1610-'));
 try {
  const store = path.join(tmp, 'store'), home = path.join(tmp, 'search', 'chats'), open = 'aaaaaaaaaaaa', locked = 'bbbbbbbbbbbb', gone = 'cccccccccccc';
  fs.mkdirSync(path.join(store, 'chats'), { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [], chats: [
   { id: open, title: 'Aperta', folder: '/prova', created: 1, updated: 10 },
   { id: locked, title: '', folder: '/prova', created: 2, updated: 20, lock: { title: 'sigillata' } },
  ] }));
  fs.writeFileSync(path.join(store, 'chats', `${open}.json`), JSON.stringify({ messages: [{ role: 'user', content: 'parole della chat aperta' }, { role: 'assistant', content: 'risposta della chat aperta' }] }));
  fs.writeFileSync(path.join(store, 'chats', `${locked}.json`), JSON.stringify({ messages: [{ role: 'user', content: 'segreto della chat con password' }] }));
  // What a previous index would have kept for the now locked chat and for a deleted one.
  fs.writeFileSync(path.join(home, `${locked}.json`), JSON.stringify({ v: 3, sig: 'old', list: [{ m: 0, at: 2, w: 'u', t: 'segreto della chat con password', x: 0, h: 'old' }] }));
  fs.writeFileSync(path.join(home, `${locked}.vec`), Buffer.alloc(1024));
  fs.writeFileSync(path.join(home, `${gone}.json`), JSON.stringify({ v: 3, sig: 'old', list: [] }));

  const workerPath = path.join(root, 'desktop', 'search-worker.js');
  const boot = `
let cb = null, finished = false;
const finish = code => { if (finished) return; finished = true; setTimeout(() => process.exit(code), 30); };
process.parentPort = {
  on(event, fn) { if (event === 'message') cb = fn; },
  postMessage(message) {
    if (message.error) { console.log('WORKER_ERROR ' + message.error); finish(1); return; }
    if (message.id === 1) { console.log('STARTED'); setTimeout(() => cb({ data: { id: 2, name: 'sync', args: { ids: null } } }), 20); }
    else if (message.id === 2) { console.log('SYNCED ' + JSON.stringify(message.result)); finish(0); }
  },
};
require(process.env.OC_WORKER);
setTimeout(() => cb({ data: { id: 1, name: 'start', args: { store: process.env.OC_STORE, home: process.env.OC_HOME, model: process.env.OC_HOME + '_model', on: false } } }), 30);
setTimeout(() => { console.log('WORKER_TIMEOUT'); process.exit(3); }, 15000);
`;
  const run = cp.spawnSync(process.execPath, ['-e', boot], { env: { ...process.env, OC_WORKER: workerPath, OC_STORE: store, OC_HOME: home }, encoding: 'utf8', timeout: 20000 });
  const out = `${run.stdout || ''}\n${run.stderr || ''}`;
  check('D6: the real search worker starts and syncs only the open chat', run.status === 0 && /SYNCED \{"chats":1/.test(out), out.slice(0, 400));
  const indexed = fs.readdirSync(home).sort();
  check('D6: a chat with a password is never in search/chats', !indexed.some(name => name.startsWith(locked)), indexed.join(', '));
  check('D6: a stale index of the locked chat and of a deleted chat is removed at once', !indexed.some(name => name.startsWith(gone)) && indexed.includes(`${open}.json`), indexed.join(', '));
  const stored = JSON.parse(fs.readFileSync(path.join(home, `${open}.json`), 'utf8'));
  check('D6: the open chat is indexed, the password one leaves no trace in the passages', stored.list.length > 0 && !JSON.stringify(stored.list).includes('segreto della chat con password'));
 } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ---- D6: immediate startup cleanup, without opening the search UI
{
 const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-search-startup-'));
 try {
  const profile = path.join(tmp, 'profile'), store = path.join(profile, 'store'), home = path.join(profile, 'search', 'chats');
  fs.mkdirSync(store, { recursive: true }); fs.mkdirSync(home, { recursive: true });
  const open = 'aaaaaaaaaaaa', locked = 'bbbbbbbbbbbb', gone = 'cccccccccccc';
  fs.writeFileSync(path.join(store, 'index.json'), JSON.stringify({ version: 1, folders: [], chats: [
   { id: open, folder: '/x', title: 'Aperta', updated: 1 },
   { id: locked, folder: '/x', title: '', updated: 2, lock: { title: 'sigillata' } },
  ] }));
  for (const id of [open, locked, gone]) {
   fs.writeFileSync(path.join(home, `${id}.json`), JSON.stringify({ v: 3, sig: 'x', list: [{ m: 0, at: 1, w: 'u', t: 'testo', x: 0, h: 'h' }] }));
   fs.writeFileSync(path.join(home, `${id}.vec`), Buffer.alloc(8));
  }
  const boot = `
const Module = require('node:module');
const electron = { app: { getPath: () => process.env.OC_PROFILE, on() {} }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle() {} }, net: {}, utilityProcess: { fork() { throw Error('search process must not start at registration'); } } };
const load = Module._load;
Module._load = function (name, ...rest) { return name === 'electron' ? electron : load.call(this, name, ...rest); };
const Search = require(process.env.OC_SEARCH);
Search.register(() => true); // the app starts; the UI never opens the search
setTimeout(() => process.exit(0), 700);
`;
  const run = cp.spawnSync(process.execPath, ['-e', boot], { env: { ...process.env, OC_PROFILE: profile, OC_SEARCH: path.join(root, 'desktop', 'search.js') }, encoding: 'utf8', timeout: 8000 });
  const left = fs.readdirSync(home).sort();
  check('D6: startup cleanup runs before the UI or the delayed wake-up', run.status === 0 && !/search process must not start/.test(run.stderr || ''), (run.stderr || '').slice(0, 300));
  check('D6: at startup the index of a locked chat is removed at once', !left.some(name => name.startsWith(locked)), left.join(', '));
  check('D6: at startup a deleted chat index goes too; the open chat stays', !left.some(name => name.startsWith(gone)) && left.includes(`${open}.json`) && left.includes(`${open}.vec`), left.join(', '));
 } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ---- D10: the picture warning is for pictures only, never for a video alone
{
 const vm = require('node:vm');
 let note = null;
 const words = { textContent: '' };
 const stack = {
  querySelector: sel => sel === ':scope > .composer-warning' ? note : null,
  append: el => { el.remove = () => { if (note === el) note = null; }; note = el; },
 };
 const tray = { querySelector: sel => sel === ':scope > .attachments-stack' ? stack : null };
 const composer = { querySelector: sel => sel === '.composer-attachments' ? tray : null };
 const document = { createElement: () => ({ className: '', innerHTML: '', setAttribute() {}, querySelector: sel => sel === '.composer-warning-text' ? words : null, remove() {} }) };
 const context = { window: {}, document, I18n: { t: key => key } };
 vm.createContext(context);
 vm.runInContext(read('composer-warning.js'), context);
 const W = context.window.ComposerWarning, chat = { config: () => ({ vision: false }) }, conv = {};
 const sync = items => W.sync(composer, { chat, conv, attachments: { items } });
 check('D10: an image with a text-only model shows the warning', !!sync([{ image: true }]));
 sync([]);
 check('D10: a video alone shows no warning, even when it carries a thumbnail', sync([{ video: true, image: true, payload: { type: 'video' } }]) === null && sync([{ video: true, payload: { type: 'video' } }]) === null);
 check('D10: an image beside a video still warns', !!sync([{ video: true, image: true }, { image: true }]));
}

// ---- The age of a chat in the spotlight says weeks in the page's language, not a bare «w»
{
 const spotlight = read('spotlight.js');
 check('spotlight: weeks are said through the translations', spotlight.includes("I18n.t('time.weeks', { n: Math.floor(d / WEEK) })") && !/\$\{[^}]*\}\s*w`/.test(spotlight));
 const weeks = ['i18n.js', 'i18n-it.js', 'i18n-fr.js', 'i18n-pt.js', 'i18n-ru.js', 'i18n-uk.js', 'i18n-zh.js'].map(file => read(file).match(/^\s*'time\.weeks':\s*'([^']+)'/m)?.[1] || '');
 check('spotlight: every language has its own word for weeks', weeks.every(text => text.includes('{n}')) && weeks[1] === '{n} sett' && weeks[2] === '{n} sem', weeks.join(' | '));
}

console.log(`\nintegration-1610: all ${count} checks passed`);
