'use strict';
// "What's new" (whats-new.js): shown once on the first start of a version that has an entry, never to someone who has
// just installed the app, never again for the same version; every entry's words are there in every language, and every
// picture it names is in the app. The store, the DOM and the dialog are stand-ins.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
let count = 0;
const check = (name, ok, detail = '') => { assert.ok(ok, `${name}${detail ? ` — ${detail}` : ''}`); count++; console.log(`ok  ${name}`); };

function world({ version, seen = null, tour = null, chats = 0, tourDuringLoad = false }) {
 const store = new Map([['news', seen], ['tour', tour]]), opened = [], dialogs = [];
 const el = () => {
  const node = {
   done: false, listeners: {}, children: [],
   append(...children) { node.children.push(...children); }, setAttribute() {},
   addEventListener(type, fn) { (node.listeners[type] ||= []).push(fn); },
   querySelector: () => ({ focus() {} }), animate() {}, remove() {},
   showModal() { opened.push(true); dialogs.push(node); },
   close() { if (node.done) return; node.done = true; for (const fn of node.listeners.close || []) fn(); },
   style: {}, dataset: {},
  };
  return node;
 };
 const c = {
  window: { opencomputer: { about: async () => ({ version }) }, matchMedia: () => ({ matches: true }) },
  document: { createElement: el, documentElement: { classList: { contains: () => false }, dataset: {} }, body: { append() {} } },
  ChatStore: { read: async key => store.get(key) ?? null, write: async (key, value) => { store.set(key, value); } },
  I18n: { t: key => key, lang: 'en' }, ChangeIcons: { of: () => '' }, setTimeout,
 };
 c.window.window = c.window;
 vm.createContext(c);
 vm.runInContext(read('change-icons.js'), c);
 vm.runInContext(read('whats-new.js'), c);
 // The welcome cards count themselves seen while the app loads, as they do once the opening has played.
 const ready = tourDuringLoad ? new Promise(resolve => setTimeout(() => { store.set('tour', { seen: Date.now() }); resolve(); }, 10)) : Promise.resolve();
 // Closing each window the way someone does; the next one comes after it.
 const closeAll = () => { for (let k = 0; k < 20; k++) { const next = dialogs.find(node => !node.done); if (!next) break; next.close(); } };
 return { WhatsNew: c.window.WhatsNew, store, opened, closeAll, library: { ready, chats: Array.from({ length: chats }) } };
}

(async () => {
 const version = '1.5.9';
 let w = world({ version, seen: { version: '1.5.8' }, tour: { seen: 1 }, chats: 3 });
 await w.WhatsNew.start({ library: w.library });
 check('After an update to a version with an entry, it is shown', w.opened.length === 1);
 w.closeAll();
 check('...and the version counts as seen', w.store.get('news').version === version);
 await w.WhatsNew.start({ library: w.library });
 check('...once: the next start does not show it again', w.opened.length === 1);
 w = world({ version, seen: null, tour: { seen: 1 }, chats: 5 });
 await w.WhatsNew.start({ library: w.library });
 w.closeAll();
 check('Someone updating from a version before it shows it too', w.opened.length === 1 && w.store.get('news').version === version);
 w = world({ version, seen: null, tour: null, chats: 0 });
 await w.WhatsNew.start({ library: w.library });
 check('Someone who has just installed the app is not shown it: the welcome cards are theirs', w.opened.length === 0 && w.store.get('news').version === version);
 w = world({ version, seen: null, tour: null, chats: 0, tourDuringLoad: true });
 await w.WhatsNew.start({ library: w.library });
 check('...also when the welcome cards count themselves seen while the app loads', w.opened.length === 0);
 w = world({ version: '1.6.3', seen: { version: '1.6.0' }, tour: { seen: 1 }, chats: 2 });
 await w.WhatsNew.start({ library: w.library });
 w.closeAll();
 check('A jump over one release shows the cards that were missed', w.opened.length === 1 && w.store.get('news').version === '1.6.3');
 w = world({ version: '1.6.1', seen: { version: '1.5.5' }, tour: { seen: 1 }, chats: 2 });
 await w.WhatsNew.start({ library: w.library });
 w.closeAll();
 check('A very long jump shows three windows at most', w.opened.length === 3);
 w = world({ version: '9.9.9', seen: { version: '1.5.9' }, tour: { seen: 1 }, chats: 2 });
 await w.WhatsNew.start({ library: w.library });
 w.closeAll();
 // Three entries came after 1.5.9 (1.6.0, 1.6.1 and 1.6.6): the newest three cards it passed, and no more.
 check('A version with no entry still shows the newest cards it passed, and counts as seen', w.opened.length === 3 && w.store.get('news').version === '9.9.9');

 // The two signs that were ghosts are now the computer mascot (QA-02 / QA-03): no ghost trace, the computer paths are there.
 {
  const ci = read('change-icons.js'), sr = read('settings-rules.js');
  const agentLine = (ci.match(/^ agent: sign\(.*$/m) || [''])[0];
  const helperLine = (sr.match(/^ helper: svg\(.*$/m) || [''])[0];
  check('QA-02: the agent sign is the computer with antenna and face, not a ghost', agentLine.includes('<rect x="4.25" y="7" width="15.5" height="11.25"') && !agentLine.includes('M6.25 19.75V11a5.75'));
  check('QA-03: the helper sign in Rules is two computers, not a ghost', helperLine.includes('<rect x="3.5" y="10.25" width="12" height="8"') && !helperLine.includes('M4 18V11a6 6'));
  const compLine = (sr.match(/^ computer: svg\(.*$/m) || [''])[0];
  check('QA-04: the Rules field and banner use the 24-unit computer symbol, no old ghost class', compLine.includes('<rect x="3.5" y="6" width="17" height="12" rx="3"') && compLine.includes('M12 18v3m-4 0h8M15.5 6l1-2') && /\.computer\.replace\(/.test(sr) && sr.includes('<div class="rules-banner">${G.computer}') && !/^\s*ghost:/m.test(sr) && !/rules-ask-ghost/.test(sr + read('settings-rules.css')));
 }

 // The public repository starts at v1.6.0: older cards have no tag of ours to link to; from 1.6.0 on the link stays.
 const allLinks = version => {
  const found = [], walk = node => {
   if (!node || typeof node !== 'object') return;
   if (node.className === 'news-all') found.push(node);
   for (const child of node.children || []) walk(child);
  };
  const card = new (world({ version }).WhatsNew)(version);
  walk(card.el);
  return found;
 };
 check('Historical cards before 1.6.0 have no «All changes on GitHub» link', ['1.5.6', '1.5.7', '1.5.8', '1.5.9'].every(v => allLinks(v).length === 0));
 check('Cards from 1.6.0 on keep the link to this version\'s tag', ['1.6.0', '1.6.1', '1.6.6'].every(v => {
  const links = allLinks(v);
  return links.length === 1 && links[0].href === `https://github.com/Alexmen97/OpenComputer/releases/tag/v${v}` && links[0].target === '_blank';
 }));

 // Every word and picture of every entry is there.
 const source = read('whats-new.js'), entries = [...source.matchAll(/'(\d+\.\d+\.\d+)': \{([\s\S]*?)\n \},/g)];
 check('There is an entry', entries.length > 0);
 for (const [, v, body] of entries) {
  const keys = [...body.matchAll(/key: '([\w-]+)'/g)].map(m => m[1]), pictures = [...body.matchAll(/picture: '([\w-]+)'/g)].map(m => m[1]);
  for (const file of ['i18n.js', 'i18n-ru.js', 'i18n-it.js', 'i18n-fr.js', 'i18n-pt.js', 'i18n-zh.js']) {
   const text = read(file), missing = keys.flatMap(k => ['title', 'text'].map(p => `news.${v}.${k}.${p}`)).filter(k => !text.includes(`'${k}':`));
   check(`${v}: every word in ${file}`, !missing.length && ['news.title', 'news.version', 'news.more', 'news.all', 'news.ok'].every(k => text.includes(`'${k}':`)), missing.join(', '));
  }
  // Every picture in each language, or the English one a language with no captures falls back to.
  const langs = ['ru', 'en', 'it', 'fr', 'pt', 'zh'];
  const shots = pictures.flatMap(p => ['dark', 'light'].flatMap(theme => langs.map(lang => ({
   file: `whats-new/${v}/${p}-${theme}-${lang}.png`,
   fallback: `whats-new/${v}/${p}-${theme}-en.png`,
  }))));
  const lost = shots.filter(shot => !fs.existsSync(path.join(root, shot.file)) && !fs.existsSync(path.join(root, shot.fallback)));
  check(`${v}: every picture, or its English fallback, is there`, lost.length === 0, `${lost.length}/${shots.length} missing`);
  const icons = [...body.matchAll(/icon: '([\w-]+)'/g)].map(m => m[1]), names = world({ version: v }).WhatsNew && vm.runInNewContext(`${read('change-icons.js')}; window.ChangeIcons.names`, { window: {} });
  check(`${v}: every sign is one of the set`, icons.every(i => names.includes(i)), icons.filter(i => !names.includes(i)).join(', '));
 }
 console.log(`\n${count} checks passed`);
})().catch(error => { console.error(error); process.exit(1); });
