'use strict';
// Guard: usage statistics must not come back. It checks the module, the channels, the switch, the texts and the
// addresses of the removed statistics, without forbidding the word itself: the Better Stack connector describes
// itself with it.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
let count = 0;
const check = (name, ok, detail = '') => { assert.ok(ok, `${name}${detail ? ` — ${detail}` : ''}`); count++; console.log(`ok  ${name}`); };

// Every runtime file, outside tests and the guard itself.
const walk = (dir, out = []) => {
 for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
  if (['node_modules', 'dist', '.git', 'images', 'whats-new', 'tests', 'qa', 'design-assets', 'site', 'server'].includes(entry.name)) continue;
  const rel = dir ? `${dir}/${entry.name}` : entry.name;
  if (entry.isDirectory()) walk(rel, out);
  else if (/\.(js|cjs|html|css|json)$/.test(entry.name)) out.push(rel);
 }
 return out;
};
const files = walk('');
const sources = new Map(files.map(file => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
const i18nFiles = files.filter(file => /^i18n(-[a-z]{2})?\.js$/.test(file));

// 1. The module and its tests are absent.
for (const file of ['desktop/telemetry.js', 'tests/telemetry.cjs', 'tests/stats-server.cjs']) {
 check(`absent: ${file}`, !fs.existsSync(path.join(root, file)));
}
check('absent: server/stats folder', !fs.existsSync(path.join(root, 'server', 'stats')));

// 2. The word "telemetry" is allowed only in the Better Stack connector's own description.
const allowed = new Set();
let telemetryUses = 0;
for (const [file, text] of sources) {
 text.split('\n').forEach((line, index) => {
  if (!/telemetry/i.test(line)) return;
  telemetryUses++;
  if (file === 'i18n.js' && line.includes("'ext.conn.betterstack'") && /Uptime incidents, logs, and telemetry\./.test(line)) allowed.add(`${file}:${index + 1}`);
 });
}
check('the Better Stack connector still says telemetry', allowed.size === 1);
check('telemetry appears nowhere else in runtime files', telemetryUses === allowed.size, [...allowed].join(','));
check('no telemetry keys in the seven languages',
 i18nFiles.every(file => !/['"]settings\.telemetry|news\.\d+\.\d+\.\d+\.telemetry|telemetry-switch|general-telemetry/i.test(sources.get(file))));

// 3. The channels, the switch and the file it wrote are gone from the main process, preload and page.
// The removed project's name is built here from two pieces, so the guard itself does not put it back in the tree.
const REMOVED = ['open', 'ghost'].join('');
const forbidden = [
 ['statistics module', /desktop\/telemetry/i],
 ['IPC channels', /telemetry:(?:add|get|set|report|state)/i],
 ['preload bridge', new RegExp(`(?:opencomputer|${REMOVED})[?.]*\\.telemetry\\b|\\btelemetry\\s*:\\s*\\{`, 'i')],
 ['settings switch', /\bTelemetrySettings\b|settings\.telemetry(?:\.hint)?\b|\.telemetry-switch\b|general-telemetry/i],
 ['telemetry storage', /telemetry\.json/i],
 ['report endpoint', new RegExp(`/v1/report\\b|stats\\.${REMOVED}|stats\\.opencomputer`, 'i')],
 ['old project addresses', new RegExp(`${REMOVED}\\.tech|${REMOVED}\\.app`, 'i')],
];
for (const [name, pattern] of forbidden) {
 const hits = [...sources].filter(([, text]) => pattern.test(text)).map(([file]) => file);
 // The allowed Better Stack line in i18n.js matches none of these patterns; it is counted separately above.
 check(`gone: ${name}`, hits.length === 0, hits.join(', '));
}

// 4. The new version is registered as 1.6.7 without a statistics line, and package.json is at 1.6.7.
const whatsNew = sources.get('whats-new.js');
check('News 1.6.7 entry exists and has no statistics sign', /'1\.6\.7': \{/.test(whatsNew) && !/telemetry/i.test(whatsNew));
check('package.json is 1.6.7', JSON.parse(sources.get('package.json')).version === '1.6.7');
const pkg = JSON.parse(sources.get('package.json'));
check('test script names no statistics test', !/tests\/telemetry\.cjs|tests\/stats-server\.cjs/.test(pkg.scripts.test));

console.log(`\n${count} privacy guard checks passed`);
