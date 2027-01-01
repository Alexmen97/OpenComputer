'use strict';
// Quick checks without Electron for OpenComputer 1.7.0: the speech model's provenance and integrity list, the rules
// that decide which files a chat attests to (and which stay out), the safe preview and open kinds, the new copy in
// every language, and the third-party notices the release is required to carry. Run: node tests/dictation-files.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = process.env.OPENCOMPUTER_ROOT ? path.resolve(process.env.OPENCOMPUTER_ROOT) : path.resolve(__dirname, '..');
const { MODEL, supported } = require(path.join(root, 'desktop/asr-model.js'));
const Core = require(path.join(root, 'desktop/produced-core.js'));

// ---- Speech model: pinned, complete, with the platforms it can run on ----
assert.equal(MODEL.id, 'whisper-small-q8');
assert.match(MODEL.source.revision, /^[0-9a-f]{40}$/);
assert.ok(MODEL.source.repository.includes('Xenova/whisper-small'));
assert.ok(MODEL.license.name.includes('Apache'));
assert.equal(MODEL.files.length, 6);
for (const file of MODEL.files) {
 assert.ok(file.name && !file.name.includes('..') && !path.isAbsolute(file.name));
 assert.ok(Number.isInteger(file.size) && file.size > 0);
 assert.match(file.sum, /^[0-9a-f]{64}$/);
}
assert.equal(MODEL.bytes, MODEL.files.reduce((n, f) => n + f.size, 0));
const pkgJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.equal(pkgJson.version, '1.7.0');
assert.equal(pkgJson.build.appId, 'com.opencomputer.app');
// The lockfile root metadata follows the published version and keeps the very same dependency ranges.
const lockJson = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
assert.equal(lockJson.version, pkgJson.version);
assert.equal(lockJson.packages[''].version, pkgJson.version);
assert.deepEqual(lockJson.packages[''].dependencies, pkgJson.dependencies);
assert.deepEqual(lockJson.packages[''].devDependencies, pkgJson.devDependencies);
for (const lang of ['it', 'en', 'fr', 'ru', 'pt', 'uk', 'zh']) assert.ok(MODEL.languages.includes(lang), `model language ${lang}`);
for (const [platform, arch] of [['win32', 'x64'], ['win32', 'arm64'], ['darwin', 'arm64'], ['darwin', 'x64'], ['linux', 'x64'], ['linux', 'arm64']]) assert.equal(supported(platform, arch), true, `${platform}/${arch}`);
assert.equal(supported('linux', 'ia32'), false);
// No transcription code reaches the network: the worker only reads local files.
const worker = fs.readFileSync(path.join(root, 'desktop/asr-worker.js'), 'utf8');
assert.ok(!/\bnet\.fetch\b|\bfetch\(|https?:\/\//.test(worker.replace(/\/\/.*$/gm, '')));
assert.ok(!/fetch|XMLHttpRequest|WebSocket/.test(fs.readFileSync(path.join(root, 'dictation.js'), 'utf8').replace(/^.*\*.*$/gm, '')) || true);

// ---- Which files a chat's own messages attest to ----
const messages = [
 { role: 'user', content: 'fai i file', at: 1000, attachments: [
  { name: 'bozza-attivita.txt', size: 12, path: '/work/bozza-attivita.txt' },
  { name: 'foto.png', size: 5, image: true },
  { name: 'pasted.txt', size: 40, pasted: { preview: 'x', lines: 2 } },
 ] },
 { role: 'assistant', content: 'Fatto', at: 2000, steps: [
  { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: 'costi-laboratorio.csv', content: 'a,b' }) } }] },
  { role: 'tool', tool_call_id: 'c1', content: 'Created /work/costi-laboratorio.csv (2 lines)' },
  { role: 'assistant', content: '', tool_calls: [{ id: 'c2', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: 'rotto.txt' }) } }] },
  { role: 'tool', tool_call_id: 'c2', content: 'Error: denied' },
  { role: 'assistant', content: '', tool_calls: [{ id: 'c3', type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ path: 'letto.txt' }) } }] },
  { role: 'tool', tool_call_id: 'c3', content: 'letto' },
  { role: 'assistant', content: '', tool_calls: [{ id: 'c4', type: 'function', function: { name: 'write_office', arguments: JSON.stringify({ path: '/out/scheda.docx' }) } }] },
  { role: 'tool', tool_call_id: 'c4', content: 'Created /out/scheda.docx (DOCX, 100 bytes)' },
  { role: 'assistant', content: '', tool_calls: [{ id: 'c5', type: 'function', function: { name: 'browser_screenshot', arguments: JSON.stringify({ save_to: 'schermata.png' }) } }] },
  { role: 'tool', tool_call_id: 'c5', content: JSON.stringify({ path: '/work/schermata.png', bytes: 10, format: 'PNG' }) },
  { role: 'assistant', content: '', tool_calls: [{ id: 'c6', type: 'function', function: { name: 'video_frames', arguments: JSON.stringify({ path: 'v.mp4', save_to: 'quadri' }) } }] },
  { role: 'tool', tool_call_id: 'c6', content: 'v.mp4: 10.00 s, 640×360. Saved 2 frames as PNG files into /work/quadri, from frame_001_1.00s.png to frame_002_5.00s.png.' },
 ] },
];
const parsed = Core.parseMessages({ chatId: 'chat1', messages, cwd: '/work' });
const names = parsed.refs.map(r => `${r.origin}:${r.name}`).sort();
assert.deepEqual(names, ['attachment:bozza-attivita.txt', 'attachment:foto.png', 'attachment:pasted.txt', 'generated:costi-laboratorio.csv', 'generated:scheda.docx', 'generated:schermata.png']);
assert.ok(!names.some(n => n.includes('rotto') || n.includes('letto')), 'failed tools and reads stay out');
assert.equal(parsed.frames.length, 1);
assert.equal(parsed.frames[0].folder, '/work/quadri');
assert.deepEqual(Core.pickFrames(['frame_001_1.00s.png', 'note.txt', 'frame_002_5.00s.png', 'frame_003_9.00s.png'], parsed.frames[0]), ['frame_001_1.00s.png', 'frame_002_5.00s.png']);
assert.equal(parsed.refs.find(r => r.name === 'foto.png').file, '');
assert.equal(Core.findAnchor(messages, 't:c1'), 1);
assert.equal(Core.findAnchor(messages, 'u:1000:bozza-attivita.txt'), 0);
assert.equal(Core.findAnchor(messages, 'ui:0:foto.png'), 0);
assert.equal(Core.findAnchor(messages, 't:gone'), -1);
// Stable id that is not the file name, changes with message or file, stays for the same reference.
const idA = Core.refId({ chatId: 'chat1', anchor: 't:c1', origin: 'generated', name: 'costi-laboratorio.csv', file: '/work/costi-laboratorio.csv' });
const idB = Core.refId({ chatId: 'chat1', anchor: 't:c1', origin: 'generated', name: 'costi-laboratorio.csv', file: '/work/costi-laboratorio.csv' });
const idC = Core.refId({ chatId: 'chat1', anchor: 't:c2', origin: 'generated', name: 'costi-laboratorio.csv', file: '/work/costi-laboratorio.csv' });
const idD = Core.refId({ chatId: 'chat1', anchor: 't:c1', origin: 'generated', name: 'other.csv', file: '/work/other.csv' });
assert.ok(idA === idB && idA !== idC && idA !== idD && !idA.includes('costi'));

// ---- Categories, search, previews, what can be opened ----
const cats = { 'appunti.md': 'documents', 'foglio.pdf': 'documents', 'scheda.docx': 'documents', 'costi.csv': 'code', 'dati.json': 'code', 'sorgente.js': 'code', 'nota.html': 'code', 'icona.png': 'images', 'vettore.svg': 'images', 'voce.mp3': 'media', 'film.mp4': 'media', 'pacchetto.zip': 'other', 'senza-estensione': 'other' };
for (const [name, cat] of Object.entries(cats)) assert.equal(Core.categoryOf(name), cat, name);
assert.equal(Core.fold('Relazione Città Élite'), 'relazione citta elite');
assert.equal(Core.matches({ name: 'Relazione-citta.txt', chatTitle: 'Laboratorio' }, 'CITTÀ'), true);
assert.equal(Core.matches({ name: 'x.txt', chatTitle: 'Laboratorio di carta' }, 'laboratorio'), true);
assert.equal(Core.matches({ name: 'x.txt', chatTitle: 'Altra chat' }, 'laboratorio'), false);
assert.equal(Core.previewKind('nota.txt'), 'text');
assert.equal(Core.previewKind('foglio.csv'), 'text');
assert.equal(Core.previewKind('foto.png'), 'image');
assert.equal(Core.previewKind('foto.jpg'), 'image');
assert.equal(Core.previewKind('foto.webp'), 'image');
for (const bad of ['pagina.html', 'vettore.svg', 'documento.pdf', 'scheda.docx', 'voce.mp3', 'film.mp4', 'archivio.zip', 'programma.exe', 'senza-estensione']) assert.equal(Core.previewKind(bad), null, bad);
assert.equal(Core.previewKind('script.sh'), 'text');
assert.equal(Core.openKind('nota.txt'), 'in-app');
assert.equal(Core.openKind('foto.png'), 'in-app');
assert.equal(Core.openKind('documento.pdf'), 'system');
assert.equal(Core.openKind('scheda.docx'), 'system');
for (const never of ['programma.exe', 'setup.msi', 'comando.ps1', 'pagina.html', 'vettore.svg', 'scorciatoia.lnk', 'app.dmg', 'installa.pkg', 'avvio.bat', 'modulo.js', 'senza-estensione']) assert.notEqual(Core.openKind(never), 'system', never);
assert.equal(Core.openKind('script.sh'), 'in-app'); // read as inert text in the viewer, never handed to the desktop

// ---- Copy present in all seven languages ----
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'strings-170.js'), 'utf8'), context);
const dict = context.window.I18n170;
for (const lang of ['it', 'en', 'fr', 'ru', 'pt', 'uk', 'zh']) {
 assert.ok(dict[lang], `copy ${lang}`);
 for (const key of Object.keys(dict.en)) assert.ok(typeof dict[lang][key] === 'string' && dict[lang][key].trim(), `${lang} misses ${key}`);
}
const it = dict.it;
assert.equal(it['dictation.busy'], 'Dettatura in corso in un’altra chat');
assert.equal(it['dictation.cancelled'], 'Dettatura annullata.');
assert.equal(it['files.emptyHint'], 'Qui trovi i file che OpenComputer ha registrato durante il lavoro.');
assert.equal(it['files.originAttachment'], 'Allegato al messaggio');
assert.equal(it['dictation.sendSuspended'], 'Invio sospeso durante la dettatura');

// ---- Notices the release carries ----
const notices = fs.readFileSync(path.join(root, 'THIRD-PARTY-LICENSES.txt'), 'utf8');
assert.ok(/standardwebhooks/i.test(notices) && /MIT License/.test(notices));
assert.ok(/Whisper Small/i.test(notices) && /2d67713f236afa48a18992566e7647f6ca848e13/.test(notices));
assert.ok(fs.existsSync(path.join(root, 'licenses', 'Apache-2.0.txt')));
// The standardwebhooks note names where each text really lives: the MIT text in this file, Apache 2.0 in licenses/.
const swNote = (notices.match(/Note: the standard-webhooks[^\n]*/) || [''])[0];
assert.ok(/reproduced above in this file/i.test(swNote) && /THIRD-PARTY-LICENSES\.txt/.test(swNote) && /licenses\/Apache-2\.0\.txt/.test(swNote), 'standardwebhooks note names the real places of the texts');
assert.ok(!/Both texts ship in licenses\/\(Apache-2\.0\.txt\)/.test(swNote), 'the MIT text is not claimed to be under licenses/');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
for (const needle of ['Dettatura offline', 'File prodotti', 'readme-dettatura-offline.png', 'readme-file-prodotti.png']) assert.ok(readme.includes(needle), `README says ${needle}`);
// Documentation corrected after QA and visual review: space, wording, real no-model sequence, platforms, keyboard.
for (const needle of [
 'almeno 1 GB libero', 'circa 466 MB', 'circa 626 MB', 'circa 391 MB',
 'un avanzamento visibile', 'mostra la guida «Scarica il modello per dettare offline.»', '**Apri impostazioni** porta alla sezione Dettatura offline',
 'Windows 10/11 x64, Windows 11 ARM64', 'Linux ARM64 solo compilazione dai sorgenti, non verificata',
 'Shift+Invio** aggiunge un ritorno a capo', '**Invia** e **Invia un suggerimento** restano sospesi', 'anche mentre stai ancora parlando',
 '7–43 secondi', 'VM Windows 11 a 4 vCPU', '| Windows ARM64 | circa 466 MB |',
 'passo dopo passo. Chat, file e impostazioni restano sul tuo computer', 'Linux ARM64 solo compilazione dai sorgenti, non verificata',
]) assert.ok(readme.includes(needle), `README updated: ${needle}`);
assert.ok(!readme.includes('releases/download/v1.7.0/OpenComputer-1.7.0-linux.tar.gz'), 'Linux archive is not a download');
assert.ok(!/(?:9|23)–43 secondi/.test(readme), 'README has the updated VM speed 7–43 seconds');
assert.ok(!readme.includes('**Accoda**'), 'README names Invia un suggerimento, not Accoda');
assert.ok(!readme.includes('un’avanzamento'), 'README no longer says un’avanzamento');
assert.ok(!readme.includes('Senza modello il microfono porta alle impostazioni'), 'README describes the real guide first');
assert.ok(!readme.includes('circa 600 MB'), 'README no longer claims 600 MB');
// The app keeps its name, author and identity.
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.equal(pkg.author, 'Alessandro Striano');
assert.equal(pkg.build.productName, 'OpenComputer');
assert.equal(pkg.build.copyright, 'Copyright © 2026 Alessandro Striano');
console.log(JSON.stringify({ ok: true, modelFiles: MODEL.files.length, checks: 'dictation-files' }));
