'use strict';
// After the app is packed: keep only the ONNX Runtime engine that belongs to this package's platform and architecture.
// The engine files sit outside app.asar (asarUnpack) in app.asar.unpacked/node_modules/onnxruntime-node/bin.
const fs = require('node:fs'), path = require('node:path');

const ARCH = { 0: 'ia32', 1: 'x64', 2: 'armv7l', 3: 'arm64', 4: 'universal' };

module.exports = async function afterPack(context) {
  const rawPlatform = String(context.electronPlatformName || '');
  const platform = rawPlatform === 'win' || rawPlatform === 'win32' ? 'win32' : rawPlatform === 'mac' || rawPlatform === 'macos' ? 'darwin' : rawPlatform === 'darwin' ? 'darwin' : 'linux';
  const arch = typeof context.arch === 'number' ? ARCH[context.arch] : String(context.arch || '');
  const resources = rawPlatform === 'darwin' || rawPlatform === 'mac' || rawPlatform === 'macos'
    ? path.join(context.appOutDir, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources');
  const bin = path.join(resources, 'app.asar.unpacked', 'node_modules', 'onnxruntime-node', 'bin');
  if (!fs.existsSync(bin)) {
    console.log(`afterPack: no ONNX engine directory in ${context.appOutDir}`);
    return;
  }
  const kept = [];
  for (const api of fs.readdirSync(bin)) {
    const apiDir = path.join(bin, api);
    if (!fs.statSync(apiDir).isDirectory()) continue;
    for (const platformName of fs.readdirSync(apiDir)) {
      const platformDir = path.join(apiDir, platformName);
      if (!fs.statSync(platformDir).isDirectory()) continue;
      if (platformName !== platform) { fs.rmSync(platformDir, { recursive: true, force: true }); continue; }
      for (const archName of fs.readdirSync(platformDir)) {
        const archDir = path.join(platformDir, archName);
        if (!fs.statSync(archDir).isDirectory()) continue;
        if (arch !== 'universal' && archName !== arch) { fs.rmSync(archDir, { recursive: true, force: true }); continue; }
        kept.push(`${api}/${platformName}/${archName}/` + fs.readdirSync(archDir).join(','));
      }
    }
  }
  console.log(`afterPack: ONNX engine kept for ${platform}/${arch}: ${kept.join(' | ') || '(none)'}`);
};
