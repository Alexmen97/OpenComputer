'use strict';
// D18: real Library + real OwnScenarios + the actual guard expression from script.js. No app profile, network or model:
// storage is an in-memory fixture and password tests use real WebCrypto on fixture files only.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
let count = 0;
const check = (name, pass) => { assert.ok(pass, name); count++; console.log('ok  ' + name); };
const TODAY = new Date(2026, 11, 24, 9, 0).getTime();
const ANSWER = JSON.stringify({
 chat: [['Prepara la valigia per ', ['il mare', 'un viaggio', 'il lavoro']], ['Scrivi una lista per ', ['la spesa', 'il viaggio', 'la settimana']]],
 agent: [['Crea una cartella per ', ['le foto', 'i documenti', 'i progetti']], ['Controlla i file in ', ['Download', 'Documenti', 'Scrivania']]],
});

const context = {
 window: { opencomputer: { platform: 'darwin', chatsFolder: async () => '/tmp/oc-chats' } },
 console, I18n: { t: key => key, has: () => false, lang: 'it' },
 crypto: require('node:crypto').webcrypto, TextEncoder, TextDecoder, Uint8Array, btoa, atob,
 setTimeout, clearTimeout, AbortController, DOMException, CustomEvent: class {},
 localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
};
context.window.window = context.window;
vm.createContext(context);
vm.runInContext(read('chat-lock.js'), context);
context.ChatLock = context.window.ChatLock;
vm.runInContext(read('library.js'), context);
vm.runInContext(read('scenarios-own.js'), context);
const { Library, OwnScenarios } = context.window;

const guardLine = read('script.js').split('\n').map(line => line.trim()).find(line => line.startsWith('guarded:'));
assert.ok(guardLine, 'script.js passes a guarded callback');
const guardExpression = guardLine.replace(/^guarded:\s*/, '').replace(/,$/, '');
const guardOf = vm.runInContext(`(library => (${guardExpression})())`, context);

function makeStore({ disk = new Map(), gate = null, failIndex = false } = {}) {
 const state = { disk, failIndex, reads: 0 };
 const store = {
  read: async key => {
   if (key === 'index') {
    state.reads++;
    if (gate) await gate;
    if (state.failIndex) throw Error('index unreadable');
   }
   return state.disk.has(key) ? clone(state.disk.get(key)) : null;
  },
  write: async (key, value) => { state.disk.set(key, clone(value)); },
  remove: async key => { state.disk.delete(key); },
 };
 return { store, state };
}

function ideasFor(library) {
 let disk = null; const calls = [];
 const memory = { on: true, items: [{ text: 'Coltivo la salvia' }, { text: 'Catalogo minerali' }], onChange() {} };
 const own = new OwnScenarios({
  store: { read: async () => clone(disk), write: async (_key, value) => { disk = clone(value); } },
  memory, models: () => [{ id: 'chat-model' }], lang: () => 'it', guarded: () => guardOf(library), now: () => TODAY,
  complete: async (model, options) => { calls.push({ model: model.id, retries: options.retries }); return ANSWER; },
 });
 return { own, calls, memory, get disk() { return disk; }, get day() { return disk?.day; } };
}

(async () => {
 check('Library exposes no guarded() method (single-chat checks stay in chat.js)', typeof Library.prototype.guarded === 'undefined');
 const clean = new Library(makeStore().store, () => {});
 check('...nor on library instances', typeof clean.guarded === 'undefined');

 // A new profile has no index file: load resolves with a known empty list, not an error.
 {
  const { store, state } = makeStore();
  const lib = new Library(store, () => {}); await lib.ready;
  const w = ideasFor(lib); await w.own.ready;
  check('New profile without an index is a known empty list, not blocked', lib.chatsKnown === true && lib.chats.length === 0 && state.reads === 1 && guardOf(lib) === false && w.own.allowed === true);
  check('New profile asks once and records the local day', await w.own.make() === true && w.calls.length === 1 && w.calls[0].retries === false && w.day === '2026-12-24');
 }

 // Known index with no protected chat.
 {
  const plain = { id: 'plain', title: 'Chat normale', folder: '/tmp/oc-chats', space: 'plain' };
  const { store } = makeStore({ disk: new Map([['index', { version: 1, folders: [], chats: [plain] }]]) });
  const lib = new Library(store, () => {}); await lib.ready;
  const w = ideasFor(lib); await w.own.ready;
  check('Known list with no protected chat allows the request', lib.chatsKnown === true && guardOf(lib) === false && await w.own.make() === true && w.calls.length === 1 && w.day === '2026-12-24');
 }

 // List not read yet: the guard fails closed, consumes no day; once read as a new profile, the request can go.
 {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const { store } = makeStore({ gate });
  const lib = new Library(store, () => {});
  const w = ideasFor(lib); await w.own.ready;
  check('While the chat list has not been read, ideas are blocked and make spends nothing', lib.chatsKnown === false && guardOf(lib) === true && w.own.allowed === false && await w.own.make() === false && w.calls.length === 0 && w.disk === null);
  release(); await lib.ready;
  check('After the pending new-profile read resolves, the day is still free and the request goes once', lib.chatsKnown === true && guardOf(lib) === false && await w.own.make() === true && w.calls.length === 1 && w.day === '2026-12-24');
 }

 // Index read error: load resolves with empty chats, but the guard fails closed and consumes no day.
 {
  const { store, state } = makeStore({ failIndex: true });
  const lib = new Library(store, () => {}); await lib.ready;
  const w = ideasFor(lib); await w.own.ready;
  check('An unreadable index fails closed and spends no day', lib.chats.length === 0 && lib.chatsKnown === false && guardOf(lib) === true && w.own.allowed === false && await w.own.make() === false && w.calls.length === 0 && w.disk === null && w.own.spent === false);
  // A later successful reload with an ordinary list clears the failure and still leaves the day unspent.
  const plain = { id: 'plain', title: 'Chat normale', folder: '/tmp/oc-chats', space: 'plain' };
  state.failIndex = false;
  await store.write('index', { version: 1, folders: [], chats: [plain] });
  await lib.reload();
  check('A successful reload recovers the known list and still leaves the day unspent', lib.chatsKnown === true && guardOf(lib) === false && await w.own.make() === true && w.calls.length === 1 && w.day === '2026-12-24');
 }

 // Real WebCrypto protection on fixture files: closed, open, and password removed.
 {
  const plain = { id: 'plain', title: 'Chat normale', folder: '/tmp/oc-chats', space: 'plain' };
  const secret = { id: 'secret', title: 'Chat segreta', folder: '/tmp/oc-chats', space: 'secret' };
  const disk = new Map([
   ['index', { version: 1, folders: [], chats: [plain, secret] }],
   ['chats/secret', { version: 1, messages: [{ role: 'user', content: 'privato' }], tokens: 3 }],
  ]);
  const { store } = makeStore({ disk });
  const lib = new Library(store, () => {}); await lib.ready;
  check('Initially, with only unprotected chats, ideas are allowed', guardOf(lib) === false && lib.isProtected('secret') === false && typeof lib.guarded === 'undefined');
  check('Real Library.protect puts a password on the chat', await lib.protect('secret', 'prova-banco-168') === true && lib.isProtected('secret') === true && !!disk.get('chats/secret')?.sealed);

  // Reopen the same fixture store: the protected chat is closed/locked.
  const reopened = new Library(store, () => {}); await reopened.ready;
  const w = ideasFor(reopened); await w.own.ready;
  check('A closed protected chat blocks ideas before any request or day is written', reopened.isProtected('secret') === true && reopened.isLocked('secret') === true && reopened.chatsKnown === true && guardOf(reopened) === true && await w.own.make() === false && w.calls.length === 0 && w.disk === null);
  check('The blocked attempt leaves both the day and the stored counter untouched', w.own.spent === false && w.own.due === false && w.own.allowed === false && w.disk === null);

  check('Opening the protected chat with its password keeps the chat protected', await reopened.unlock('secret', 'prova-banco-168') === true && reopened.keys.has('secret') === true && reopened.isLocked('secret') === false && reopened.isProtected('secret') === true);
  check('An open protected chat still blocks ideas and still spends no day', guardOf(reopened) === true && await w.own.make() === false && w.calls.length === 0 && w.disk === null && w.own.spent === false);

  check('Removing the password from the open chat succeeds', await reopened.unprotect('secret') === true && reopened.isProtected('secret') === false && guardOf(reopened) === false);
  check('After the password is removed, the still-unspent day lets ideas run once', w.own.allowed === true && w.own.due === true && await w.own.make() === true && w.calls.length === 1 && w.day === '2026-12-24');
 }

 console.log(`\n${count} checks passed`);
})().catch(error => { console.error(error); process.exitCode = 1; });
