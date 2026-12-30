'use strict';
// Verify every tracked runtime file inside the built ASAR, the files kept outside it for the search engine, and the
// licenses of the three libraries it brings. Tests, website and workflow helpers must stay outside it.
// Usage: node verify-package.js <app.asar> [platform-arch]   (platform-arch: win32-x64, win32-arm64, darwin-universal, linux-x64)
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), cp = require('node:child_process'), assert = require('node:assert/strict');
const asar = require('@electron/asar');
const archive = process.argv[2];
assert.ok(archive && fs.existsSync(archive), 'Pass the packaged app.asar');
const root = path.resolve(__dirname, '../..');
const digest = data => crypto.createHash('sha256').update(data).digest('hex');
const files = cp.execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(name => name && !/^(\.github|site|_site|server|design-assets|images|tests|qa)\//.test(name) && (/^(desktop|sounds|brands|fonts|whats-new)\//.test(name) || /\.(js|css|html)$/.test(name) || name === 'LICENSE'));
const checked = [];
for (const name of files) {
  const expected = fs.readFileSync(path.join(root, name));
  const actual = asar.extractFile(archive, path.normalize(name));
  assert.equal(digest(actual), digest(expected), 'Packaged runtime mismatch: ' + name);
  checked.push({ name, size: actual.length, sha256: digest(actual) });
}
const pkg = JSON.parse(asar.extractFile(archive, 'package.json'));
// The version the repository is at now, not a number written here: a release changes it in one place.
assert.equal(pkg.version, require(path.join(root, 'package.json')).version);
const entries = asar.listPackage(archive).map(name => name.replace(/\\/g, '/').replace(/^\//, ''));
assert.ok(!entries.some(name => /^(tests|site|_site|server|design-assets|images|\.github|qa)\//.test(name)), 'Development files must not ship');
assert.ok(!entries.some(name => /^(profile|store|session|\.env)(\/|$)/.test(name)), 'No user data in the package');

// ---- Platform and architecture of this package
const normalized = archive.replace(/\\/g, '/');
const platformArch = process.argv[3] || (/\/win-arm64-unpacked\//.test(normalized) ? 'win32-arm64'
  : /\/win-unpacked\//.test(normalized) ? 'win32-x64'
  : /\/linux-unpacked\//.test(normalized) ? `linux-${process.arch === 'arm64' ? 'arm64' : 'x64'}`
  : /\/mac-universal\//.test(normalized) || /OpenComputer\.app\/Contents\/Resources\/app\.asar$/.test(normalized) ? 'darwin-universal'
  : '');
assert.ok(platformArch, 'Pass platform-arch (win32-x64, win32-arm64, darwin-universal, linux-x64)');
const [platform, arch] = platformArch.split('-');
const unpacked = archive + '.unpacked';

// ---- The three new libraries: engine outside the archive, license inside
const binDir = path.join(unpacked, 'node_modules', 'onnxruntime-node', 'bin');
assert.ok(fs.existsSync(binDir), 'ONNX Runtime engine directory must be outside the ASAR: ' + binDir);
const engine = [];
const walk = dir => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, entry.name); if (entry.isDirectory()) walk(full); else engine.push(path.relative(binDir, full).replace(/\\/g, '/')); } };
walk(binDir);
const enginePlatforms = new Set(engine.map(rel => rel.split('/')[1])), engineArchs = new Set(engine.map(rel => rel.split('/')[2]));
assert.deepEqual([...enginePlatforms], [platform], `Only the ${platform} engine may ship, found: ${[...enginePlatforms].join(', ')}`);
if (arch !== 'universal') assert.deepEqual([...engineArchs], [arch], `Only the ${arch} engine may ship, found: ${[...engineArchs].join(', ')}`);
else for (const one of engineArchs) assert.ok(one === 'arm64', `macOS universal engine files: unexpected ${one}`);
assert.ok(engine.some(rel => /onnxruntime_binding\.node$/.test(rel)), 'onnxruntime_binding.node missing');
assert.ok(engine.some(rel => platform === 'win32' ? /onnxruntime\.dll$/.test(rel) : platform === 'darwin' ? /libonnxruntime\.1\.dylib$/.test(rel) : /libonnxruntime\.so/.test(rel)), `The ${platform} runtime library is missing`);
const forbiddenEngine = engine.filter(rel => /(DirectML|dxcompiler|dxil)\.dll$/i.test(rel) || /libonnxruntime_providers_/i.test(rel) || /\.pdb$/i.test(rel));
assert.deepEqual(forbiddenEngine, [], 'Extra graphics/symbol engine files must not ship');

const unpackedPkg = name => JSON.parse(fs.readFileSync(path.join(unpacked, 'node_modules', name, 'package.json'), 'utf8'));
for (const name of ['onnxruntime-node', 'onnxruntime-web', 'onnxruntime-common']) {
  const lib = unpackedPkg(name);
  assert.equal(lib.license, 'MIT', `${name} must declare the MIT license`);
  assert.ok(fs.existsSync(path.join(unpacked, 'node_modules', name, 'package.json')), `${name} must ship its package`);
}
const tokenizers = JSON.parse(asar.extractFile(archive, 'node_modules/@huggingface/tokenizers/package.json'));
assert.equal(tokenizers.version, '0.3.0'); assert.equal(tokenizers.license, 'Apache-2.0');
const tokenizersLicense = asar.extractFile(archive, 'node_modules/@huggingface/tokenizers/LICENSE').toString('utf8');
assert.ok(/Apache License/.test(tokenizersLicense) && /Version 2\.0/.test(tokenizersLicense), '@huggingface/tokenizers LICENSE text missing');
const notices = asar.extractFile(archive, 'THIRD-PARTY-LICENSES.txt').toString('utf8');
assert.ok(/@huggingface\/tokenizers 0\.3\.0 — Apache License 2\.0/.test(notices) && /ONNX Runtime/.test(notices) && /MIT License/.test(notices) && /Copyright \(c\) Microsoft Corporation/.test(notices), 'THIRD-PARTY-LICENSES.txt missing one of the three licenses');
assert.ok(entries.includes('node_modules/@huggingface/tokenizers/dist/tokenizers.cjs'), '@huggingface/tokenizers runtime missing');
assert.ok(entries.includes('node_modules/onnxruntime-web/dist/ort.node.min.mjs') && entries.includes('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'), 'onnxruntime-web runtime missing');

const report = { version: pkg.version, archive, platformArch, checked: checked.length, files: checked, engine, engineUnpacked: `${unpacked}/node_modules/onnxruntime-node/bin`, libraries: { '@huggingface/tokenizers': { version: tokenizers.version, license: tokenizers.license }, 'onnxruntime-node': '1.31.1 MIT', 'onnxruntime-web': '1.31.1 MIT' }, licenses: { tokenizersLicense: true, thirdPartyNotices: true }, excludedDevelopmentFiles: true, excludedUserData: true };
const out = path.join(root, 'dist', 'package-verification.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`PASS package ${pkg.version} (${platformArch}): ${checked.length} runtime files match; engine ${engine.join(', ')}; three licenses present; no test/site/profile data`);
