'use strict';
// The note shown when a picture meets a text-only model speaks every language of the app.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
const key = 'composer.image.textOnly', langs = ['en', 'it', 'fr', 'pt', 'ru', 'uk', 'zh'];
const load = lang => {
 const store = new Map([['opencomputer.lang', lang]]);
 const context = { window: { opencomputer: { languages: [lang] } }, localStorage: { length: 1, getItem: name => store.get(name) ?? null, setItem: (name, value) => store.set(name, String(value)) }, navigator: { languages: [lang] }, document: { querySelectorAll: () => [], documentElement: {} } };
 vm.createContext(context);
 if (lang !== 'en') vm.runInContext(read(`i18n-${lang}.js`), context);
 vm.runInContext(read('i18n.js'), context);
 return context.window.I18n;
};
const results = [], check = (name, pass) => results.push({ name, pass: !!pass });
const english = load('en').t(key);
for (const lang of langs) {
 const I = load(lang), text = I.t(key);
 check(`${lang}: the image warning has its own words`, I.has(key) && typeof text === 'string' && text.trim().length > 8 && text !== key && (lang === 'en' || text !== english));
 if (lang === 'uk') check('uk: the warning has no Russian-only letters', !/[ыэъё]/i.test(text));
}
const failed = results.filter(result => !result.pass);
if (failed.length) process.exitCode = 1;
console.log(JSON.stringify({ count: results.length, passed: results.length - failed.length, failed: failed.map(result => result.name) }, null, 2));
