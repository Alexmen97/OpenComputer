'use strict';
// The language the page speaks before one is picked (i18n.js): the computer's own on the very first start, English
// for a language the app does not know, and nothing changed for someone who used the app before. Real source in VMs.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const results = [];
const check = (name, actual, expected) => results.push({ name, pass: JSON.stringify(actual) === JSON.stringify(expected), actual, expected });

// The page as it starts: what the app passed of the computer's languages and what localStorage holds already.
function start({ languages, kept = {}, desktop = true, browser = [] }) {
 const store = new Map(Object.entries(kept));
 const localStorage = {
  get length() { return store.size; },
  getItem: key => store.has(key) ? store.get(key) : null,
  setItem: (key, value) => store.set(key, String(value)),
 };
 const window = desktop ? { opencomputer: { languages } } : {};
 const context = { window, localStorage, navigator: { languages: browser }, document: { querySelectorAll: () => [], documentElement: {} } };
 vm.createContext(context);
 for (const file of ['i18n-it.js', 'i18n-fr.js', 'i18n-pt.js', 'i18n-ru.js', 'i18n-uk.js', 'i18n-zh.js', 'i18n.js']) vm.runInContext(read(file), context);
 return { lang: context.window.I18n.lang, kept: store.get('opencomputer.lang') ?? null };
}

check('The first start on a Russian computer speaks Russian and keeps it', start({ languages: ['ru-UA', 'en-US'] }), { lang: 'ru', kept: 'ru' });
check('The first start on a Ukrainian computer speaks Ukrainian and keeps it', start({ languages: ['uk-UA', 'en-US'] }), { lang: 'uk', kept: 'uk' });
check('Ukrainian before Russian picks Ukrainian', start({ languages: ['uk', 'ru-RU'] }), { lang: 'uk', kept: 'uk' });
check('The first start on a Portuguese computer speaks Portuguese and keeps it', start({ languages: ['pt-BR', 'en-US'] }), { lang: 'pt', kept: 'pt' });
check('European Portuguese selects Portuguese too', start({ languages: ['pt-PT'] }), { lang: 'pt', kept: 'pt' });
check('The first start on a Chinese computer speaks Chinese and keeps it', start({ languages: ['zh-CN', 'en-US'] }), { lang: 'zh', kept: 'zh' });
check('Traditional Chinese tag selects Chinese too', start({ languages: ['zh-Hans-SG'] }), { lang: 'zh', kept: 'zh' });
check('The first language the app knows wins, in the computer\'s order', start({ languages: ['de-DE', 'fr-CA', 'it-IT'] }), { lang: 'fr', kept: 'fr' });
check('English before a language it knows stays English', start({ languages: ['en-GB', 'ru-RU'] }), { lang: 'en', kept: 'en' });
check('A computer in a language the app lacks gets English', start({ languages: ['de-DE', 'ja-JP'] }), { lang: 'en', kept: 'en' });
check('Someone who used the app before and never picked one keeps English', start({ languages: ['ru-RU'], kept: { 'opencomputer.theme': 'dark' } }), { lang: 'en', kept: null });
check('A language picked in the settings stands', start({ languages: ['ru-RU'], kept: { 'opencomputer.lang': 'it' } }), { lang: 'it', kept: 'it' });
check('No languages passed (a harness window) is English', start({ languages: [] }), { lang: 'en', kept: 'en' });
check('Outside the app the browser\'s languages are asked', start({ desktop: false, browser: ['it-IT', 'en'] }), { lang: 'it', kept: 'it' });

// Ukrainian says every word Russian says, with the same {names} filled in as the English.
{
 const context = { window: {} };
 vm.createContext(context);
 for (const file of ['i18n-ru.js', 'i18n-uk.js']) vm.runInContext(read(file), context);
 const { ru, uk } = context.window.I18nMore;
 // The English words as the page says them: a page that speaks English, asked for each word with nothing filled in.
 const page = { window: { opencomputer: { languages: [] } }, localStorage: { length: 0, getItem: () => null, setItem() {} }, navigator: { languages: [] }, document: { querySelectorAll: () => [], documentElement: {} } };
 vm.createContext(page);
 vm.runInContext(read('i18n.js'), page);
 const english = page.window.I18n;
 const names = text => (String(text).match(/\{\w+\}/g) || []).sort().join();
 check('Ukrainian has every word Russian has', Object.keys(ru).filter(key => !(key in uk)), []);
 // A count's «one» form is 21 and 31 too in Ukrainian, so it may say {n} where the English says «1».
 const oneForm = key => key.endsWith('.one') && names(uk[key]) === '{n}' && !names(english.t(key));
 check('Ukrainian fills in the same names as English', Object.keys(uk).filter(key => english.has(key) && names(uk[key]) !== names(english.t(key)) && !oneForm(key)), []);
 check('Ukrainian words have no Russian-only letters', Object.keys(uk).filter(key => /[ыэъё]/i.test(uk[key])), []);
}

// The plan's count in the languages that inflect it: one finished step is singular, zero or more are plural.
{
 const count = (lang, done) => {
  const context = { localStorage: { length: 1, getItem: () => lang, setItem() {} }, navigator: { languages: [lang] }, document: { querySelectorAll: () => [], documentElement: {} } };
  context.window = context;
  vm.createContext(context);
  for (const file of ['i18n-it.js', 'i18n-fr.js', 'i18n-pt.js', 'i18n-ru.js', 'i18n-uk.js', 'i18n-zh.js', 'i18n.js', 'plan-island.js']) vm.runInContext(read(file), context);
  return context.PlanIsland.countText(done, 3);
 };
 check('The Italian plan says one step when one is done', count('it', 1), '1 passo su 3');
 check('The Italian plan says steps when none or more are done', [count('it', 0), count('it', 2), count('it', 3)], ['0 passi su 3', '2 passi su 3', '3 passi su 3']);
 check('The French plan says one step when one is done', count('fr', 1), '1 étape sur 3');
 check('The English plan says one step when one is done', count('en', 1), '1 of 3 step');
 check('The Portuguese plan says one step when one is done', count('pt', 1), '1 de 3 passo');
 check('The French plan says steps when more are done', count('fr', 2), '2 étapes sur 3');
 check('The Russian plan says one step when one is done', count('ru', 1), '1 из 3 шага');
 check('The Russian plan says steps when more are done', count('ru', 2), '2 из 3 шагов');
 check('The Ukrainian plan says one step when one is done', count('uk', 1), '1 з 3 кроку');
 check('The Chinese plan keeps its one wording', count('zh', 1), '已完成 1 / 3 步');
}

// The generic names of file kinds speak the app's language; a format's own name stays as it is.
{
 const context = { window: {}, localStorage: { length: 1, getItem: () => 'uk', setItem() {} }, navigator: { languages: ['uk'] }, document: { querySelectorAll: () => [], documentElement: {} } };
 vm.createContext(context);
 for (const file of ['i18n-uk.js', 'i18n.js', 'file-kinds.js']) vm.runInContext(read(file), context);
 check('A table is named in Ukrainian', context.window.FileKinds.title({ name: 'Table', nameKey: 'table' }), 'Таблиця');
 check('A format’s own name stays as it is', context.window.FileKinds.title({ name: 'Python' }), 'Python');
}


// One word for the helpers in Italian, the skill sheet headings, and the words for the new states in all 7 languages.
{
 const load = lang => {
  const store = new Map([['opencomputer.lang', lang]]);
  const context = {
   window: { opencomputer: { languages: [lang] } },
   localStorage: { length: 1, getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) },
   navigator: { languages: [lang] },
   document: { querySelectorAll: () => [], documentElement: {} },
  };
  vm.createContext(context);
  if (lang !== 'en') vm.runInContext(read(`i18n-${lang}.js`), context);
  vm.runInContext(read('i18n.js'), context);
  return context.window.I18n;
 };
 const it = load('it');
 check('Italian launch card says «aiutante» and «aiutanti»', [it.t('helpers.launch.title', { name: 'X' }), it.t('helpers.launch.titleMany', { count: 2 }), it.t('helpers.launch.one'), it.t('helpers.launch.many')], ['Avviare l’aiutante «X»?', 'Avviare 2 aiutanti?', 'Aiutante', 'Aiutanti']);
 check('Italian What\'s new says «aiutanti»', [it.t('news.1.6.6.helpers.title'), it.t('news.1.6.6.helpers.text')], ['Modelli dedicati per gli aiutanti', 'Scegli modello e impegno per ogni aiutante in un’unica scheda pulita prima di avviare da 1 a 3 aiutanti insieme.']);
 check('Italian skill sheet headings use the imperative', [it.t('skill.card.addHead'), it.t('skill.card.updateHead')], ['Aggiungi la skill', 'Aggiorna la skill']);
 check('Italian «Fatto:» has its colon', it.t('helpers.doneSep'), 'Fatto:');
 const langs = ['en', 'it', 'fr', 'pt', 'ru', 'uk', 'zh'];
 for (const lang of langs) {
  const I = load(lang);
  check(`${lang}: choose-a-model, done separator and all MCP error sentences exist`, ['model.pick', 'helpers.doneSep', 'mcp.error.processExited', 'mcp.error.terminated', 'mcp.error.notStarted', 'mcp.error.commandNotFound', 'mcp.error.unreachable', 'mcp.error.signIn', 'mcp.error.denied', 'mcp.error.http', 'mcp.error.timeout', 'mcp.error.closed'].every(key => I.has(key)), true);
  if (lang !== 'en') {
   const en = load('en');
   const placeholders = key => (String(I.t(key)).match(/\{\w+\}/g) || []).sort().join();
   check(`${lang}: new words fill in the same names as English`, ['mcp.error.processExited', 'mcp.error.terminated', 'mcp.error.commandNotFound', 'mcp.error.http'].every(key => placeholders(key) === (String(en.t(key)).match(/\{\w+\}/g) || []).sort().join()), true);
  }
 }
}

// D15-D17: the stop word, every generic file kind and both context notices exist in all seven languages.
{
 const langs = ['en', 'it', 'fr', 'pt', 'ru', 'uk', 'zh'];
 const load = lang => {
  const store = new Map([['opencomputer.lang', lang]]);
  const context = {
   window: { opencomputer: { languages: [lang] } },
   localStorage: { length: 1, getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) },
   navigator: { languages: [lang] },
   document: { querySelectorAll: () => [], documentElement: {} },
  };
  vm.createContext(context);
  if (lang !== 'en') vm.runInContext(read(`i18n-${lang}.js`), context);
  vm.runInContext(read('i18n.js'), context);
  vm.runInContext(read('file-kinds.js'), context);
  return context.window;
 };
 const END = { en: 'End', it: 'Ferma', fr: 'Arrêter', pt: 'Parar', ru: 'Стоп', uk: 'Стоп', zh: '停止' };
 const BELOW = { en: ['below', 'above'], it: ['qui sotto', 'qui sopra'], fr: ['ci-dessous', 'ci-dessus'], pt: ['abaixo', 'acima'], ru: ['ниже', 'выше'], uk: ['нижче', 'вище'], zh: ['下方', '上方'] };
 const FILES = {
  en: { build: 'Build script', shell: 'Shell script', batch: 'Batch file', stylesheet: 'Stylesheet', config: 'Config', rich: 'Rich Text', subtitles: 'Subtitles', disk: 'Disk image', ext: '{ext} file', file: 'File' },
  it: { build: 'Script di compilazione', shell: 'Script della shell', batch: 'File batch', stylesheet: 'Foglio di stile', config: 'Configurazione', rich: 'Testo formattato', subtitles: 'Sottotitoli', disk: 'Immagine disco', ext: 'File {ext}', file: 'File' },
  fr: { build: 'Script de compilation', shell: 'Script shell', batch: 'Fichier batch', stylesheet: 'Feuille de style', config: 'Configuration', rich: 'Texte enrichi', subtitles: 'Sous-titres', disk: 'Image disque', ext: 'Fichier {ext}', file: 'Fichier' },
  pt: { build: 'Script de compilação', shell: 'Script de shell', batch: 'Arquivo em lote', stylesheet: 'Folha de estilos', config: 'Configuração', rich: 'Texto formatado', subtitles: 'Legendas', disk: 'Imagem de disco', ext: 'Arquivo {ext}', file: 'Arquivo' },
  ru: { build: 'Скрипт сборки', shell: 'Скрипт оболочки', batch: 'Пакетный файл', stylesheet: 'Таблица стилей', config: 'Конфигурация', rich: 'Форматированный текст', subtitles: 'Субтитры', disk: 'Образ диска', ext: 'Файл {ext}', file: 'Файл' },
  uk: { build: 'Скрипт збирання', shell: 'Скрипт оболонки', batch: 'Пакетний файл', stylesheet: 'Таблиця стилів', config: 'Конфігурація', rich: 'Форматований текст', subtitles: 'Субтитри', disk: 'Образ диска', ext: 'Файл {ext}', file: 'Файл' },
  zh: { build: '构建脚本', shell: 'Shell 脚本', batch: '批处理文件', stylesheet: '样式表', config: '配置文件', rich: '富文本', subtitles: '字幕', disk: '磁盘映像', ext: '{ext} 文件', file: '文件' },
 };
 const samples = [
  ['sonda.cmake', 'Build script', 'build'],
  ['sonda.sh', 'Shell script', 'shell'],
  ['sonda.bat', 'Batch file', 'batch'],
  ['sonda.scss', 'Stylesheet', 'stylesheet'],
  ['sonda.ini', 'Config', 'config'],
  ['sonda.rtf', 'Rich Text', 'rich'],
  ['sonda.srt', 'Subtitles', 'subtitles'],
  ['sonda.iso', 'Disk image', 'disk'],
 ];
 for (const lang of langs) {
  const win = load(lang), I = win.I18n, K = win.FileKinds;
  check(`${lang}: composer.end has the agreed visible word`, I.t('composer.end'), END[lang]);
  const en = load('en').I18n, names = key => (String(I.t(key)).match(/\{\w+\}/g) || []).sort().join();
  check(`${lang}: context notices fill in the same names as English`, ['settings.window.small', 'settings.window.limit'].every(key => names(key) === (String(en.t(key)).match(/\{\w+\}/g) || []).sort().join()), true);
  check(`${lang}: both context notices point below the field`, ['settings.window.small', 'settings.window.limit'].every(key => I.t(key).includes(BELOW[lang][0]) && !I.t(key).includes(BELOW[lang][1])), true);
  const described = Object.fromEntries(samples.map(([file, english, bucket]) => [file, { info: K.describe(file), english, bucket }]));
  check(`${lang}: FileKinds.describe keeps every English name`, samples.every(([file, english]) => described[file].info.name === english), true);
  check(`${lang}: visible generic file kinds use the app language`, samples.every(([file]) => K.title(described[file].info) === (lang === 'en' ? described[file].english : FILES[lang][described[file].bucket])), true);
  check(`${lang}: LNK fallback and generic File are translated`, K.title(K.describe('sonda.lnk')) === FILES[lang].ext.replace('{ext}', 'LNK') && K.describe('sonda.lnk').name === 'LNK file' && K.describe('sonda.xyz').name === 'XYZ file' && K.title(K.describe('sonda.xyz')) === FILES[lang].ext.replace('{ext}', 'XYZ') && K.title({ name: 'File', nameKey: 'file' }) === FILES[lang].file, true);
  check(`${lang}: languages and formats stay as they are`, K.title(K.describe('sonda.py')) === 'Python' && K.title(K.describe('sonda.ps1')) === 'PowerShell' && K.title(K.describe('sonda.lock')) === 'Lockfile' && K.title(K.describe('sonda.dockerfile')) === 'Dockerfile', true);
 }
 check('Italian fixed-limit notice matches the plan wording', load('it').I18n.t('settings.window.limit', { models: 'X (32.768)', need: '107.000' }), 'Non sono nella scelta del modello: X (32.768). Il loro contesto massimo è sotto i 107.000 token che servono all’agente, e una dimensione maggiore qui sotto non lo cambia.');
}

// A count in the calendar is said in the language of the page: where that has no form for the number, its one wording
// for any number stands, and not the English form. The calendar's own t, out of its source.
{
 const source = read('calendar.js').match(/^const t = \(key, params\) => \{\r?\n[\s\S]*?^\};/m)[0];
 const counts = lang => {
  const context = { window: { opencomputer: { languages: [lang] } }, localStorage: { length: 0, getItem: () => null, setItem() {} }, navigator: { languages: [] }, document: { querySelectorAll: () => [], documentElement: {} } };
  vm.createContext(context);
  for (const file of ['i18n-it.js', 'i18n-fr.js', 'i18n-pt.js', 'i18n-ru.js', 'i18n-uk.js', 'i18n-zh.js', 'i18n.js']) vm.runInContext(read(file), context);
  return vm.runInContext(`(() => { ${source}\nreturn t; })()`, context);
 };
 const say = (lang, key, numbers) => numbers.map(n => counts(lang)(key, { n }));
 check('Russian counts the entries of a calendar in Russian', say('ru', 'cal.feeds.read', [1, 2, 21, 5]), ['Запись: 1', 'Записи: 2', 'Запись: 21', 'Записей: 5']);
 check('Ukrainian counts the entries copied in Ukrainian', say('uk', 'cal.feeds.copied', [1, 2, 21, 5]), ['Скопійовано запис: 1', 'Скопійовано записи: 2', 'Скопійовано запис: 21', 'Скопійовано записів: 5']);
 check('French counts the entries of a calendar in French', say('fr', 'cal.feeds.read', [1, 5]), ['Entrée : 1', 'Entrées : 5']);
 check('Italian counts the entries of a calendar in Italian', say('it', 'cal.feeds.read', [1, 5]), ['Voce: 1', 'Voci: 5']);
 check('Italian counts the tasks of a day in Italian', say('it', 'cal.brief.tasks', [1, 5]), ['1 attività', '5 attività']);
 check('A language with forms of its own still takes them', say('ru', 'cal.brief.events', [1, 2, 5]), ['1 событие', '2 события', '5 событий']);
 check('English still takes its own', say('en', 'cal.feeds.read', [1, 2]), ['1 entry', '2 entries']);
}

const failed = results.filter(item => !item.pass);
for (const item of results) console.log(`${item.pass ? 'ok  ' : 'FAIL'} ${item.name}${item.pass ? '' : `\n     got      ${JSON.stringify(item.actual)}\n     expected ${JSON.stringify(item.expected)}`}`);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
