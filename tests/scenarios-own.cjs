'use strict';
// The empty chat's lines made for this user (scenarios-own.js): when a model is asked and which, what of its answer is
// taken, that no line comes twice, the daily local-calendar limit written before the call, and that the memory's switch
// is theirs too.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
let passed = 0;
const check = (name, got, want = true) => { assert.deepEqual(JSON.parse(JSON.stringify(got ?? null)), want, name); passed++; };
const prefs = new Map();
const c = { console, setTimeout, clearTimeout, AbortController, MutationObserver: class { observe() {} }, addEventListener() {}, document: { documentElement: { classList: { contains: () => false } } }, matchMedia: () => ({ matches: true }), localStorage: { getItem: key => prefs.get(key) ?? null, setItem: (key, value) => prefs.set(key, String(value)), removeItem: key => prefs.delete(key) } };
c.window = c;
vm.createContext(c);
for (const file of ['scenarios-own.js']) vm.runInContext(read(file), c);
const { parse } = c.OwnScenarios;
const HOUR = 60 * 60 * 1000;
const local = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const TODAY = local(2026, 12, 24, 0, 5), TOMORROW = local(2026, 12, 25, 0, 6);
const good = (tag, n = 3) => ({ chat: Array.from({ length: n }, (_, k) => [`Chat ${tag}${k} about`, ['one thing', 'another', 'a third']]), agent: Array.from({ length: n }, (_, k) => [`Agent ${tag}${k} makes`, ['a page', 'a table', 'a report']]) });

function world({ items = ['Builds a desktop app', 'Likes jazz'], on = true, models = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], answers = [], clock = TODAY, write = null, disk = null } = {}) {
 const w = { disk, clock, asked: [], lang: 'en', heard: null, locked: false, calls: 0, seenDisk: null, models };
 w.memory = { on, items: items.map(text => ({ text })), onChange: fn => { w.heard = fn; } };
 w.own = new c.OwnScenarios({
  store: { read: async () => w.disk, write: async (key, value) => { if (write) return write(key, value); w.disk = JSON.parse(JSON.stringify(value)); } }, memory: w.memory, models: () => w.models, lang: () => w.lang, guarded: () => w.locked, now: () => w.clock,
  complete: async (model, options) => {
   w.calls++;
   w.seenDisk = w.disk ? JSON.parse(JSON.stringify(w.disk)) : w.disk;
   w.asked.push({ model: model.id, text: options.messages.map(message => message.content).join('\n'), retries: options.retries });
   const answer = answers.shift(); if (answer instanceof Error) throw answer;
   if (typeof answer === 'function') { const made = await answer(); return typeof made === 'string' ? made : JSON.stringify(made ?? {}); }
   return typeof answer === 'string' ? answer : JSON.stringify(answer ?? {});
  },
 });
 return w;
}

(async () => {
 // ---- What is taken of an answer
 check('A plain answer is read', parse(JSON.stringify(good('a', 1))), { chat: [{ lead: 'Chat a0 about ', examples: ['one thing', 'another', 'a third'] }], agent: [{ lead: 'Agent a0 makes ', examples: ['a page', 'a table', 'a report'] }] });
 check('also with words and a fence round it', parse('Here:\n```json\n' + JSON.stringify(good('a', 1)) + '\n```').chat.length, 1);
 check('What is no answer gives none', [parse('I cannot'), parse(''), parse('{"chat": 5}'), parse('{"chat": [["x"]]}')], Array(4).fill({ chat: [], agent: [] }));
 check('Too long, with one example only, or said twice: left out', parse(JSON.stringify({ chat: [['Write a very long beginning that never seems to come to its end at all', ['x y', 'z w']], ['Short one', ['alone']], ['Do this for', ['me now', 'you now']], ['do THIS for…', ['them', 'us all']]] })).chat.map(line => line.lead), ['Do this for ']);
 check('A brace or a bar cannot break the line', parse(JSON.stringify({ chat: [['Make {a} plan for', ['a|b day', 'week…', 'year.']]] })).chat, [{ lead: 'Make a plan for ', examples: ['ab day', 'week', 'year'] }]);
 check('Chinese stands with no space between', parse(JSON.stringify({ chat: [['帮我整理：', ['会议记录', '旅行照片']]] })).chat[0].lead, '帮我整理：');
 check('What was shown before does not come again', parse(JSON.stringify(good('a', 2)), ['Chat a0 about one thing', 'chat A1 about']).chat.length, 1);

 // ---- When, and whom
 let w = world({ answers: [good('a')] });
 check('The first time a model is asked', [await w.own.make(), w.asked.length, w.asked[0].model], [true, 1, 'a']);
 check('with the records and in the app\'s language', [w.asked[0].text.includes('- Likes jazz'), w.asked[0].text.includes('in English')], [true, true]);
 check('each personal-ideas request turns off provider retries', [w.asked[0].retries, 'fresh' in c.OwnScenarios.PACE, 'failed' in c.OwnScenarios.PACE], [false, false, false]);
 check('The attempt is in the profile before the model is called', w.seenDisk?.day, '2026-12-24');
 check('The stored state keeps no memory text', ['Builds a desktop app', 'Likes jazz'].filter(text => JSON.stringify(w.disk).includes(text)), []);
 const legacy = world({ disk: { at: 1, failed: 0, mark: 'en\nLikes jazz', lang: 'en', chat: [{ lead: 'Old ', examples: ['one', 'two'] }], agent: [] } });
 await legacy.own.ready; await new Promise(resolve => setTimeout(resolve, 0));
 check('A profile from the old build is cleaned of raw memory text on load', [JSON.stringify(legacy.disk).includes('Likes jazz'), legacy.disk.mark, legacy.disk.chat.length], [false, null, 1]);
 check('Once a day at most', [await w.own.make(), w.asked.length], [false, 1]);
 check('The lines come two by two, and none twice', [w.own.take('chat', 2), w.own.take('chat', 2), w.own.take('chat', 2)].map(lines => lines.map(line => line.lead)), [['Chat a0 about ', 'Chat a1 about '], ['Chat a2 about '], []]);
 w.clock = TOMORROW;
 check('Seen, they are made anew the next day, told what has been', [w.own.due, (await w.own.make(), w.asked.at(-1).text.includes('- Chat a0 about one thing'))], [true, true]);
 w = world({ answers: [good('a')] }); await w.own.make(); w.clock = TOMORROW;
 check('Unseen and with nothing new remembered, they are left as they are', w.own.due, false);
 w.memory.items.push({ text: 'Learns Italian' });
 check('Something new remembered makes them due', w.own.due);
 w = world({ answers: [new Error('no quota'), good('c')] });
 check('If the chat’s own model cannot answer, the app’s own lines stand and no other model is asked', [await w.own.make(), w.asked.map(one => one.model)], [false, ['a']]);
 check('An error still spends the day, with no memory text stored', [w.own.due, JSON.stringify(w.disk).includes('Likes jazz')], [false, false]);
 w.clock = local(2026, 12, 24, 3, 6);
 check('Some hours later on the same day it is still spent', [await w.own.make(), w.asked.length], [false, 1]);
 w.clock = TOMORROW;
 check('The next local day may try again', [await w.own.make(), w.asked.map(one => one.model)], [true, ['a', 'a']]);
 w = world({ answers: ['nonsense', good('c')] });
 check('So if its answer is nonsense: only the chat’s model is asked once', [await w.own.make(), w.asked.length, w.own.due], [false, 1, false]);
 w.clock = TOMORROW;
 check('and tried again the next day', w.own.due);
 w = world({ models: [], answers: [good('a')] });
 check('With no model there are none, and no day is spent', [await w.own.make(), w.asked.length, w.disk, w.own.spent], [false, 0, null, false]);
 w.models.push({ id: 'a' });
 check('A model that becomes ready can still be asked that day', [await w.own.make(), w.asked.map(one => one.model)], [true, ['a']]);

 // ---- R9: one per local calendar day per profile, recorded before the call
 w = world({ answers: [good('a')] });
 await w.own.make();
 const beforeDay = JSON.parse(JSON.stringify(w.disk));
 w.clock = local(2026, 12, 24, 20, 6);
 w.memory.items.push({ text: 'Annoto il meteo serale' }); w.lang = 'fr'; w.models = [{ id: 'b' }];
 check('Same day, memory/model/language changed: no second request', [await w.own.make(), w.asked.map(one => one.model)], [false, ['a']]);
 w.memory.on = false; w.heard();
 check('Memory off keeps the day, drops the generated lines, stores no memories', [w.own.take('chat', 2), w.disk], [[], { day: '2026-12-24' }]);
 w.memory.on = true; w.heard();
 check('Memory back on the same day still spends it', [await w.own.make(), w.asked.length, w.own.spent], [false, 1, true]);
 w = world({ answers: [good('a')] }); await w.own.make();
 w.memory.items = []; w.heard();
 check('Clearing memories keeps the day and drops generated lines', [w.own.take('chat', 2), w.disk], [[], { day: '2026-12-24' }]);
 w.memory.items = [{ text: 'Fresh item 1' }, { text: 'Fresh item 2' }]; w.heard();
 check('Refilling memories on the same day still spends it', [await w.own.make(), w.asked.length, w.own.spent], [false, 1, true]);
 const reloaded = new c.OwnScenarios({
  store: { read: async () => w.disk, write: async (key, value) => { w.disk = JSON.parse(JSON.stringify(value)); } }, memory: w.memory, models: () => w.models, lang: () => w.lang, guarded: () => w.locked, now: () => w.clock,
  complete: async () => { w.asked.push({ model: 'unexpected' }); return JSON.stringify(good('z')); },
 });
 check('After a restart on the same day nobody is asked', [await reloaded.make(), w.asked.length], [false, 1]);
 w.clock = TOMORROW;
 check('Next local day after changed memories is due again', [w.own.due, w.own.spent, beforeDay.day], [true, false, '2026-12-24']);
 w.answers = [good('b')]; w.own.complete = async () => JSON.stringify(good('b'));
 check('and asks once more', [await w.own.make(), w.own.spent], [true, true]);

 w = world({ answers: [good('a')] }); await w.own.make(); w.lang = 'fr';
 check('In another language the lines of the first are not shown', w.own.take('chat', 2), []);

 // ---- Crossing midnight and simultaneous callers
 let flip;
 w = world({ clock: local(2026, 12, 24, 23, 59), answers: [async () => { w.clock = local(2026, 12, 25, 0, 1); await new Promise(resolve => { flip = resolve; }); return good('a'); }] });
 const flying = w.own.make();
 for (let k = 0; k < 50 && !w.calls; k++) await new Promise(resolve => setTimeout(resolve, 0));
 w.clock = local(2026, 12, 25, 0, 1);
 check('A second caller while the first request is in flight is refused', [await w.own.make(), w.calls], [false, 1]);
 flip();
 check('The first request completes once', await flying, true);
 check('The attempt belongs to the local day it started on', [w.disk.day, w.calls], ['2026-12-24', 1]);

 let release;
 const gate = new Promise(resolve => { release = resolve; });
 w = world({ answers: [() => gate.then(() => good('a'))] });
 const first = w.own.make(), second = await w.own.make();
 for (let k = 0; k < 50 && !w.calls; k++) await new Promise(resolve => setTimeout(resolve, 0));
 check('Two simultaneous calls make one request', [second, w.calls], [false, 1]);
 release();
 check('and the first resolves with the lines', await first, true);

 // ---- No contact without a saved counter, and no spent day when blocked
 let fail = true;
 w = world({ answers: [good('a')], write: (key, value) => { if (fail) throw Error('disk full'); w.disk = JSON.parse(JSON.stringify(value)); } });
 check('A failed save of the counter does not authorize the call', [await w.own.make(), w.calls, w.disk, w.own.spent], [false, 0, null, false]);
 fail = false;
 check('When the counter can be saved the request goes ahead', [await w.own.make(), w.calls], [true, 1]);

 for (const [name, setup] of [
  ['memory off', x => { x.memory.on = false; }],
  ['one memory', x => { x.memory.items = [{ text: 'One thing' }]; }],
  ['guarded chats', x => { x.locked = true; }],
  ['switch off', x => { prefs.set('opencomputer.scenarios', 'off'); }],
 ]) {
  w = world({ answers: [good('a')] }); setup(w);
  check(`Blocked: ${name}: no contact and no day spent`, [await w.own.make(), w.calls, w.disk], [false, 0, null]);
  prefs.delete('opencomputer.scenarios');
 }

 // ---- The memory's own switch
 for (const [name, change] of [['switched off', { on: false }], ['nearly empty', { items: ['One thing'] }]]) {
  w = world({ ...change, answers: [good('a')] });
  check(`A memory ${name}: nobody is asked`, [await w.own.make(), w.asked.length], [false, 0]);
 }
 w = world({ answers: [good('a')] }); w.locked = true;
 check('Nor while the chats are under a password', [await w.own.make(), w.asked.length], [false, 0]);
 w = world({ answers: [good('a')] }); await w.own.make(); w.memory.on = false; w.heard();
 check('Switched off later, what was made from it is gone from the disk, the day stays', [w.own.take('chat', 2), w.disk], [[], { day: '2026-12-24' }]);

 // ---- Whose a model is, for its mark: as the service says, never by the model's name
 const source = read('multi-chat.js').replace(/\r\n/g, '\n');
 vm.runInContext(source.slice(source.indexOf('const COMPANY = '), source.indexOf("// The company's mark where")) + 'window.makerOf = makerOf;', c);
 check('The company it stands under, the author in its id, or the service', [c.makerOf({ provider: 'openrouter', group: 'Z.AI' }), c.makerOf({ provider: 'custom:1', api: 'nyx/ember' }), c.makerOf({ provider: 'chatgpt', api: 'slate' }), c.makerOf({ provider: 'local', api: 'ember' })], ['zai', 'nyx', 'openai', 'local']);
 console.log(`scenarios-own: ${passed} checks passed`);
})().catch(error => { console.error(error); process.exitCode = 1; });
