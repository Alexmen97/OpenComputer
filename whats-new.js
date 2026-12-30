(() => {
'use strict';

// What a new version brings, shown once on the first start after the app has updated itself: a small window as the
// settings are, with the new features each as a picture and a few words beside it, and the smaller changes under them
// as a line each with its sign (change-icons.js). To someone who has just installed the app nothing is new: this version
// counts as seen.
//
// A version's entry: `features` with a picture of each (whats-new/<version>/<picture>-<theme>.png), `changes` with the
// sign of each. Their words are in the languages' files, as news.<version>.<key>.title and .text.
const RELEASES = {
 '1.6.10': {
  features: [
   { key: 'search', picture: 'search' },
   { key: 'grok', picture: 'grok' },
   { key: 'move', picture: 'move' },
   { key: 'usage', picture: 'usage' },
  ],
  changes: [
   { key: 'favorites', icon: 'model' },
   { key: 'video', icon: 'vision' },
   { key: 'steps', icon: 'agent' },
   { key: 'switch', icon: 'speed' },
   { key: 'signs', icon: 'look' },
   { key: 'cache', icon: 'cost' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.6.8': {

  features: [
   { key: 'theme', picture: 'theme' },
   { key: 'begin', picture: 'begin' },
   { key: 'gather', picture: 'gather' },
  ],
  changes: [
   { key: 'files', icon: 'files' },
   { key: 'atonce', icon: 'agent' },
   { key: 'calm', icon: 'speed' },
   { key: 'local', icon: 'local' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.6.7': {
  features: [
   { key: 'look', picture: 'look' },
   { key: 'notes', picture: 'notes' },
   { key: 'calendar', picture: 'calendar' },
   { key: 'picker', picture: 'picker' },
  ],
  changes: [
   { key: 'stops', icon: 'agent' },
   { key: 'switch', icon: 'model' },
   { key: 'office', icon: 'files' },
   { key: 'helpers', icon: 'agent' },
   { key: 'auto', icon: 'safety' },
   { key: 'modes', icon: 'look' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.6.6': {
  features: [
   { key: 'extensions', picture: 'extensions' },
   { key: 'media', picture: 'media' },
   { key: 'helpers', picture: 'helpers' },
  ],
  changes: [
   { key: 'chat', icon: 'agent' },
   { key: 'quick', icon: 'vision' },
   { key: 'providers', icon: 'model' },
   { key: 'fold', icon: 'look' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.6.1': {
  features: [
   { key: 'improve', picture: 'improve' },
   { key: 'files', picture: 'files' },
  ],
  changes: [
   { key: 'ukrainian', icon: 'language' },
   { key: 'cards', icon: 'model' },
   { key: 'browser', icon: 'vision' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.6.0': {
  features: [
   { key: 'compare', picture: 'compare' },
   { key: 'fuse', picture: 'fuse' },
  ],
  changes: [
   { key: 'second', icon: 'model' },
   { key: 'browser', icon: 'vision' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.5.9': {
  features: [
   { key: 'chat', picture: 'chat' },
   { key: 'code', picture: 'code' },
   { key: 'text', picture: 'text' },
   { key: 'providers', picture: 'providers' },
  ],
  changes: [
   { key: 'languages', icon: 'language' },
   { key: 'memory', icon: 'memory' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.5.8': {
  features: [
   { key: 'calendar', picture: 'calendar' },
   { key: 'notes', picture: 'notes' },
   { key: 'tactics', picture: 'tactics' },
  ],
  changes: [
   { key: 'sendnow', icon: 'agent' },
   { key: 'browser', icon: 'language' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.5.7': {
  features: [
   { key: 'rules', picture: 'rules' },
   { key: 'widgets', picture: 'widgets' },
  ],
  changes: [
   { key: 'browser', icon: 'language' },
   { key: 'economy', icon: 'cost' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
 '1.5.6': {
  features: [
   { key: 'economy', picture: 'economy' },
   { key: 'ghost', picture: 'max' },
   { key: 'books', picture: 'books' },
   { key: 'stats', picture: 'stats' },
  ],
  changes: [
   { key: 'memory', icon: 'memory' },
   { key: 'models', icon: 'model' },
   { key: 'local', icon: 'local' },
   { key: 'fixes', icon: 'fix' },
  ],
 },
};
const KEY = 'news';
// Public releases page of OpenComputer: the footer links the card to this version's tag.
const RELEASES_URL = 'https://github.com/Alexmen97/OpenComputer/releases';
const RISE = { duration: 520, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' };
const STAGGER = 45;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function element(tag, className, text) {
 const el = document.createElement(tag);
 if (className) el.className = className;
 if (text != null) el.textContent = text;
 return el;
}

// Versions in order, counted as numbers: 1.6.10 comes after 1.6.9.
function versionOrder(a, b) {
 const left = String(a).split('.').map(Number), right = String(b).split('.').map(Number);
 for (let k = 0; k < Math.max(left.length, right.length); k++) {
  const step = (left[k] || 0) - (right[k] || 0);
  if (step) return step;
 }
 return 0;
}

class WhatsNew {
 // On the first start after an update, once for each entry the update passed. A first start of the app at all only
 // counts the version as seen.
 static async start({ library, onDone } = {}) {
  try {
   // Whether the welcome cards were ever seen is read first: someone who has seen them is no newcomer. Up to 1.6.3
   // a first start showed welcome cards and kept that under `tour`.
   const [info, seen, tour] = await Promise.all([window.opencomputer?.about?.(), ChatStore.read(KEY), ChatStore.read('tour')]);
   const version = info?.version;
   if (!version) return;
   if (seen?.version === version) return;
   await library.ready;
   const fresh = !seen && !library.chats.length && !tour?.seen;
   if (fresh) { ChatStore.write(KEY, { version, at: Date.now() }); return; }
   // Every entry after the version seen last, up to this one: someone who jumped over a release sees what it brought
   // instead of losing it. The oldest are left out when the jump was very long (three windows at most). With no
   // version seen there is no history to walk, so only this version's own entry is shown.
   const from = seen?.version || '0.0.0';
   const queue = (seen
    ? Object.keys(RELEASES).filter(v => versionOrder(v, from) > 0 && versionOrder(v, version) <= 0)
    : (RELEASES[version] ? [version] : []))
    .sort(versionOrder)
    .slice(-3);
   if (!queue.length) { ChatStore.write(KEY, { version, at: Date.now() }); return; }
   if (document.documentElement.classList.contains('is-splash')) await new Promise(resolve => window.addEventListener('splashend', resolve, { once: true }));
   // Each window closed counts its own release as seen, so closing the app halfway through the queue keeps the rest
   // for the next start.
   const show = k => {
    if (k >= queue.length) { ChatStore.write(KEY, { version, at: Date.now() }); onDone?.(); return; }
    new WhatsNew(queue[k], { onDone: () => { ChatStore.write(KEY, { version: queue[k], at: Date.now() }); show(k + 1); } }).open();
   };
   show(0);
  } catch {}
 }

 static has(version) { return !!RELEASES[version]; }

 constructor(version, { onDone } = {}) {
  this.version = version;
  this.onDone = onDone;
  const release = RELEASES[version], t = key => I18n.t(`news.${key}`), item = (key, part) => I18n.t(`news.${version}.${key}.${part}`);
  // A picture in each theme, the theme's own showing (styles.css), so a theme changed while the window is open is
  // followed; with its words in the app's language. A language with no captures of its own falls back to English.
  // 1.6.7 has captures in ru, it, fr and en; pt, uk and zh read the English captures directly. Older cards keep their base rule.
  const shots = ['1.6.7', '1.6.8', '1.6.10'].includes(version) ? ['ru', 'it', 'fr'] : ['ru', 'it', 'fr', 'pt', 'zh'];
  const lang = shots.includes(I18n.lang) ? I18n.lang : 'en';
  const shot = (v, feature, theme, code) => `whats-new/${v}/${feature}-${theme}-${code}.png`;
  const dialog = this.el = element('dialog', 'news');
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-labelledby', 'news-title');
  const head = element('header', 'news-head');
  const icon = element('img', 'news-app');
  icon.src = 'desktop/icon.png';
  icon.alt = '';
  icon.draggable = false;
  const titles = element('div', 'news-titles');
  const title = element('h2', 'news-title', t('title'));
  title.id = 'news-title';
  titles.append(title, element('div', 'news-version', I18n.t('news.version', { version })));
  head.append(icon, titles);
  const list = element('div', 'news-list');
  this.rows = [];
  for (const feature of release.features || []) {
   const row = element('article', 'news-feature');
   const picture = element('span', 'news-picture');
   for (const theme of ['dark', 'light']) {
    const img = element('img', `news-shot is-${theme}`);
    img.src = shot(version, feature.picture, theme, lang);
    img.alt = '';
    img.draggable = false;
    // A missing capture in this language is tried in English once; if that is missing too the row stands without
    // a picture rather than with an empty plate.
    img.addEventListener('error', () => {
     if (lang !== 'en' && !img.dataset.fallback) {
      img.dataset.fallback = '1';
      img.src = shot(version, feature.picture, theme, 'en');
      return;
     }
     row.classList.add('is-text-only');
    });
    picture.append(img);
   }
   const words = element('div', 'news-words');
   words.append(element('h3', 'news-name', item(feature.key, 'title')), element('p', 'news-text', item(feature.key, 'text')));
   row.append(picture, words);
   list.append(row);
   this.rows.push(row);
  }
  if (release.changes?.length) {
   const more = element('div', 'news-more', t('more'));
   list.append(more);
   this.rows.push(more);
   // The smaller changes in two columns: each its sign, what changed, and a line of what that means.
   const grid = element('div', 'news-changes');
   for (const change of release.changes) {
    const row = element('div', 'news-change');
    const sign = element('span', 'news-sign');
    sign.innerHTML = ChangeIcons.of(change.icon);
    const words = element('div', 'news-change-words');
    words.append(element('b', 'news-change-name', item(change.key, 'title').replace(/\.$/, '')), element('span', 'news-change-text', item(change.key, 'text')));
    row.append(sign, words);
    grid.append(row);
    this.rows.push(row);
   }
   list.append(grid);
  }
  const foot = element('footer', 'news-foot');
  const ok = element('button', 'news-ok', t('ok'));
  ok.type = 'button';
  ok.addEventListener('click', () => dialog.close());
  // The public repository starts at v1.6.0: older cards have no tag of ours to link to, so they keep the button alone.
  if (RELEASES_URL && versionOrder(version, '1.6.0') >= 0) {
   const all = element('a', 'news-all', t('all'));
   all.href = `${RELEASES_URL}/tag/v${version}`;
   all.target = '_blank';
   all.rel = 'noopener noreferrer';
   foot.append(all);
  }
  foot.append(ok);
  dialog.append(head, list, foot);
  dialog.addEventListener('close', () => this.closed(), { once: true });
 }

 open() {
  document.body.append(this.el);
  this.el.showModal();
  // Ready for Enter, with no ring shown round it until the keyboard is used.
  this.el.querySelector('.news-ok').focus({ preventScroll: true, focusVisible: false });
  if (reducedMotion()) return;
  // The rows come in one after another, rising a little, once the window has come.
  this.rows.forEach((row, k) => row.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { ...RISE, delay: 90 + k * STAGGER, fill: 'backwards' }));
 }

 closed() {
  // The window leaves as the settings do (styles.css); it is taken away once it has.
  setTimeout(() => this.el.remove(), 200);
  this.onDone?.();
 }
}

window.WhatsNew = WhatsNew;
})();
