'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-media-test-'));

// Mock `electron` before requiring desktop/gen-media.js
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
 if (request === 'electron') {
  return {
   app: { getPath: () => tmpDir },
   dialog: { showSaveDialog: async () => ({ canceled: true }) },
   ipcMain: { on: () => {}, handle: () => {} },
   net: { fetch: (...a) => globalThis.fetch(...a) },
   protocol: { registerSchemesAsPrivileged: () => {}, handle: () => {} },
  };
 }
 return origLoad.apply(this, arguments);
};

const GenMedia = require('../desktop/gen-media');
const OpenRouter = require('../desktop/openrouter');
const Local = require('../desktop/local');

let passed = 0;
async function test(name, fn) {
 await fn();
 passed++;
 console.log(`  ✓ ${name}`);
}

async function main() {
 console.log('Media generation unit tests');

 await test('all 6 new providers have curated catalogs with valid media capability metadata', () => {
  for (const p of ['huggingface', 'fal', 'replicate', 'gemini', 'elevenlabs', 'suno']) {
   assert.ok(GenMedia.isMediaProvider(p), `${p} should be a media provider`);
   const list = GenMedia.CATALOGS[p];
   assert.ok(Array.isArray(list) && list.length >= 2, `${p} should have at least 2 models`);
   for (const m of list) {
    assert.ok(m.id.startsWith(`${p}:`), `id prefix for ${m.id}`);
    assert.equal(m.provider, p);
    assert.equal(m.context, 0, `${m.id} should have context 0 so it passes Settings.collect()`);
    assert.ok(m.media && ['image', 'video', 'audio'].includes(m.media.kind), `media.kind for ${m.id}`);
   }
  }
  assert.ok(GenMedia.OPENAI_MEDIA_MODELS.some(m => m.api === 'gpt-image-1'));
  assert.ok(GenMedia.OPENAI_MEDIA_MODELS.some(m => m.api === 'dall-e-3'));
 });

 await test('aspectToDims computes valid dimensions for 1K and 2K across ratios', () => {
  assert.deepEqual(GenMedia.aspectToDims('1:1', '1K'), [1024, 1024]);
  assert.deepEqual(GenMedia.aspectToDims('16:9', '1K'), [1344, 768]);
  assert.deepEqual(GenMedia.aspectToDims('9:16', '2K'), [1024, 1792]);
  assert.deepEqual(GenMedia.aspectToDims('4:3', '1K'), [1152, 896]);
 });

 await test('OpenRouter tags image-output models with media metadata and preserves text models', async () => {
  const srv = http.createServer((req, res) => {
   res.setHeader('Content-Type', 'application/json');
   res.end(JSON.stringify({
    data: [
     {
      id: 'openai/gpt-4o',
      name: 'OpenAI: GPT-4o',
      context_length: 128000,
      architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
     },
     {
      id: 'google/gemini-2.5-flash-image-preview',
      name: 'Google: Gemini 2.5 Flash Image',
      context_length: 32768,
      architecture: { input_modalities: ['text', 'image'], output_modalities: ['text', 'image'] },
     },
    ],
   }));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
   const port = srv.address().port;
   const models = await OpenRouter.models({ key: 'test-key' }, { apiUrl: `http://127.0.0.1:${port}` });
   const textModel = models.find(m => m.api === 'openai/gpt-4o');
   const imgModel = models.find(m => m.api === 'google/gemini-2.5-flash-image-preview');
   assert.ok(textModel && !textModel.media);
   assert.ok(imgModel && imgModel.media?.kind === 'image' && imgModel.media.i2i === true);
   assert.equal(imgModel.context, 0);
  } finally {
   srv.close();
  }
 });

 await test('Custom OpenAI API detects image models without filtering them out', async () => {
  const srv = http.createServer((req, res) => {
   res.setHeader('Content-Type', 'application/json');
   res.end(JSON.stringify({
    data: [
     { id: 'llama-3.3-70b' },
     { id: 'black-forest-labs/FLUX.1-schnell' },
     { id: 'dall-e-3' },
     { id: 'text-embedding-3-large' },
    ],
   }));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
   const port = srv.address().port;
   const models = await Local.models({ provider: 'custom', key: 'k', address: `http://127.0.0.1:${port}/v1` });
   const flux = models.find(m => m.api === 'black-forest-labs/FLUX.1-schnell');
   const dalle = models.find(m => m.api === 'dall-e-3');
   const embed = models.find(m => m.api === 'text-embedding-3-large');
   assert.ok(flux && flux.media?.kind === 'image');
   assert.ok(dalle && dalle.media?.kind === 'image');
   assert.equal(embed, undefined);
  } finally {
   srv.close();
  }
 });

 await test('Custom OpenAI /images/generations persists generated image locally under ogmedia:// and forget() cleans up', async () => {
  const png1x1 = Buffer.from(
   'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
   'base64',
  );
  let seenBody = null;
  const srv = http.createServer((req, res) => {
   const chunks = [];
   req.on('data', c => chunks.push(c));
   req.on('end', () => {
    seenBody = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ data: [{ b64_json: png1x1.toString('base64') }] }));
   });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
   const port = srv.address().port;
   const stages = [];
   const items = await GenMedia.generate({
    provider: 'custom',
    key: 'sk-test',
    address: `http://127.0.0.1:${port}/v1`,
    model: 'gpt-image-1',
    prompt: 'A neon tram in Lisbon',
    options: { kind: 'image', aspect: '16:9', quality: '1K', count: 1 },
    chatId: 'chat-test-1',
   }, { onStatus: s => stages.push(s) });

   assert.equal(seenBody.model, 'gpt-image-1');
   assert.equal(seenBody.prompt, 'A neon tram in Lisbon');
   assert.equal(items.length, 1);
   assert.equal(items[0].kind, 'image');
   assert.match(items[0].url, /^ogmedia:\/\/chat\/chat-test-1\/[a-f0-9]+\.png$/);
   assert.ok(stages.includes('generating'));

   const fileName = items[0].url.split('/').pop();
   const savedPath = path.join(tmpDir, 'media', 'chat-test-1', fileName);
   assert.ok(fs.existsSync(savedPath), 'generated PNG must be saved to disk');
   assert.deepEqual(fs.readFileSync(savedPath), png1x1);

   await GenMedia.forget('chat-test-1');
   assert.equal(fs.existsSync(savedPath), false, 'forget() must remove chat media folder');
  } finally {
   srv.close();
  }
 });

 await test('MediaBar.defaultFor and sanitize respect per-model capabilities', () => {
  const ctx = { window: {}, localStorage: { getItem: () => null, setItem: () => {} } };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'media-bar.js'), 'utf8'), ctx);
  const { defaultFor, sanitize } = ctx.window.MediaBar;

  const plain = v => JSON.parse(JSON.stringify(v));
  const videoSpec = { kind: 'video', aspects: ['16:9', '9:16'], durations: [5, 8], resolutions: ['720p', '1080p'], audioToggle: true, i2v: true };
  assert.deepEqual(plain(defaultFor(videoSpec)), { kind: 'video', aspect: '16:9', duration: 5, resolution: '720p', audio: true });
  assert.deepEqual(plain(sanitize(videoSpec, { aspect: '4:3', duration: 8, resolution: '1080p', audio: false })), { kind: 'video', aspect: '16:9', duration: 8, resolution: '1080p', audio: false });

  const audioSpec = { kind: 'audio', durations: [30, 60, 120], instrumentalToggle: true };
  assert.deepEqual(plain(defaultFor(audioSpec)), { kind: 'audio', duration: 30, instrumental: false });
  assert.deepEqual(plain(sanitize(audioSpec, { duration: 120, instrumental: true })), { kind: 'audio', duration: 120, instrumental: true });
 });

 await test('provider-marks.js contains official SVGs for all 6 new providers', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'provider-marks.js'), 'utf8'), ctx);
  for (const id of ['huggingface', 'fal', 'replicate', 'gemini', 'elevenlabs', 'suno']) {
   assert.ok(ctx.window.ProviderMarks[id]?.includes('<svg'), `missing SVG mark for ${id}`);
  }
 });

 await test('Hugging Face discovers text LLMs via router, detects HF PRO account, and routes partner media via router.huggingface.co', async () => {
  const png1x1 = Buffer.from(
   'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
   'base64',
  );
  let partnerPath = '';
  const srv = http.createServer((req, res) => {
   if (req.url === '/api/whoami-v2') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ name: 'pro-user', isPro: true }));
    return;
   }
   if (req.url === '/v1/models') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
     data: [
      { id: 'deepseek-ai/DeepSeek-V3.2', owned_by: 'deepseek-ai', context_length: 131072, architecture: { input_modalities: ['text'], output_modalities: ['text'] }, providers: [{ supports_tools: true, context_length: 131072 }] },
      { id: 'Qwen/Qwen2.5-VL-72B-Instruct', owned_by: 'Qwen', context_length: 131072, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
     ],
    }));
    return;
   }
   if (req.url.startsWith('/api/models/Wan-AI/Wan2.1-T2V-14B')) {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
     inferenceProviderMapping: {
      'fal-ai': { status: 'live', providerId: 'fal-ai/wan/v2.1' },
     },
    }));
    return;
   }
   if (req.url === '/fal-ai/fal-ai/wan/v2.1') {
    partnerPath = req.url;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ image: { url: `http://127.0.0.1:${srv.address().port}/asset.png` } }));
    return;
   }
   if (req.url === '/asset.png') {
    res.setHeader('Content-Type', 'image/png');
    res.end(png1x1);
    return;
   }
   res.statusCode = 404;
   res.end('not found');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
   const base = `http://127.0.0.1:${srv.address().port}`;
   const list = await GenMedia.models({ provider: 'huggingface', key: 'hf_test' }, { hfApiUrl: base, routerUrl: base });
   const llm = list.find(m => m.api === 'deepseek-ai/DeepSeek-V3.2');
   const vlm = list.find(m => m.api === 'Qwen/Qwen2.5-VL-72B-Instruct');
   const media = list.find(m => m.media?.kind === 'image');
   assert.ok(llm && !llm.media && llm.tools === true && llm.context === 131072);
   assert.ok(vlm && !vlm.media && vlm.vision === true);
   assert.ok(media, 'HF should include media models alongside LLMs');

   const acc = await GenMedia.account({ provider: 'huggingface', key: 'hf_test' }, { hfApiUrl: base });
   assert.deepEqual(acc, { pro: true, name: 'pro-user', plan: 'PRO' });

   const generated = await GenMedia.generate({
    provider: 'huggingface',
    key: 'hf_test',
    model: 'Wan-AI/Wan2.1-T2V-14B',
    prompt: 'Lisbon tram in the rain',
    options: { kind: 'image', aspect: '16:9' },
    chatId: 'chat-hf-pro',
   }, { hfApiUrl: base, routerUrl: base, onStatus: () => {} });
   assert.equal(partnerPath, '/fal-ai/fal-ai/wan/v2.1');
   assert.equal(generated.length, 1);
   await GenMedia.forget('chat-hf-pro');
  } finally {
   srv.close();
  }
 });

 await test('Google Gemini discovers Gemini 2.5 text LLMs alongside Imagen & Veo media models', async () => {
  const srv = http.createServer((req, res) => {
   res.setHeader('Content-Type', 'application/json');
   res.end(JSON.stringify({
    models: [
     { name: 'models/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent'] },
     { name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent'] },
     { name: 'models/text-embedding-004', displayName: 'Text Embedding', supportedGenerationMethods: ['embedContent'] },
    ],
   }));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
   const base = `http://127.0.0.1:${srv.address().port}`;
   const list = await GenMedia.models({ provider: 'gemini', key: 'AIza-test' }, { geminiUrl: base });
   const pro = list.find(m => m.api === 'gemini-2.5-pro');
   const flash = list.find(m => m.api === 'gemini-2.5-flash');
   const imagen = list.find(m => m.media?.kind === 'image');
   const veo = list.find(m => m.media?.kind === 'video');
   assert.ok(pro && !pro.media && pro.context === 1048576 && pro.thinking === 'levels');
   assert.ok(flash && !flash.media && flash.tools === true);
   assert.ok(imagen && veo);
   assert.equal(list.find(m => m.api === 'text-embedding-004'), undefined);
  } finally {
   srv.close();
  }
 });

 await test('all 7 i18n locales define every media and new provider key', () => {
  const required = [
   'settings.models.word',
   'settings.sub.huggingface', 'settings.sub.fal', 'settings.sub.replicate',
   'settings.sub.gemini', 'settings.sub.elevenlabs', 'settings.sub.suno',
   'settings.suno.address', 'media.kind.image', 'media.kind.video', 'media.kind.audio',
   'media.aspect', 'media.quality', 'media.duration', 'media.resolution', 'media.sound',
   'media.instrumental', 'media.vocals', 'media.mode.edit', 'media.mode.i2v',
   'media.stage.queued', 'media.stage.generating', 'media.stage.rendering', 'media.download',
  ];
  const files = ['i18n.js', 'i18n-ru.js', 'i18n-uk.js', 'i18n-fr.js', 'i18n-it.js', 'i18n-pt.js', 'i18n-zh.js'];
  for (const file of files) {
   const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
   for (const key of required) {
    assert.ok(src.includes(`'${key}'`), `${file} missing key '${key}'`);
   }
  }
 });

 await test('CSP allows connect-src ogmedia: so audio waveform bars can use the real WAV peaks (QA-08)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  const connect = csp.split(';').map(part => part.trim()).find(part => part.startsWith('connect-src ')) || '';
  assert.ok(connect.split(/\s+/).includes('ogmedia:'), 'connect-src must list ogmedia:');
  assert.ok(connect.includes('https://api.deepseek.com'), 'the other connect-src source stays');
  assert.ok(csp.includes("media-src 'self' data: blob: ogmedia:"), 'media playback source stays');
  const card = fs.readFileSync(path.join(ROOT, 'media-card.js'), 'utf8');
  assert.ok(card.includes('async function hydrateRealPeaks') && card.includes('await fetch(url)') && card.includes('decodeAudioData'));
  const gen = fs.readFileSync(path.join(ROOT, 'desktop', 'gen-media.js'), 'utf8');
  assert.ok(gen.includes('corsEnabled: true'), 'ogmedia:// scheme must allow the renderer fetch');
  assert.ok(gen.includes("headers.set('Access-Control-Allow-Origin', '*')"), 'ogmedia:// responses must allow the renderer origin');
 });

 await test('Chat media shelf takes the top row and leaves the field full width (D1 / QA-11)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'chat-mode.css'), 'utf8');
  assert.ok(css.includes('html[data-workspace="chat"]:not(.is-quick) .composer:not(.is-asking) > .media-bar { grid-column: 1 / -1; grid-row: 1; }'));
  assert.ok(css.includes('html[data-workspace="chat"]:not(.is-quick) .composer.is-media-mode:not(.is-asking) { grid-template-rows: auto auto 1fr; }'));
  assert.ok(css.includes('html[data-workspace="chat"]:not(.is-quick) .composer.is-media-mode.is-chat-multiline:not(.is-asking) { grid-template-rows: auto auto 1fr auto; }'));
  assert.ok(css.includes('@media (max-width: 520px) {\n  html[data-workspace="chat"]:not(.is-quick) .composer.is-media-mode:not(.is-asking) { grid-template-rows: auto auto 1fr auto; }'));
 });

 await test('Light theme pills and audio player switch to dark ink; dark theme untouched (D2)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  for (const rule of [
   '[data-theme="light"] .thread-note { --pill-rgb: 26, 26, 31; }',
   '[data-theme="light"] .thread-note-go { color: #F1EFE9; }',
   '[data-theme="light"] .thread-note-text { color: rgba(var(--pill-rgb), .72); }',
   '[data-theme="light"] .thread-note.is-done .thread-note-text { color: rgba(var(--pill-rgb), .62); }',
   '[data-theme="light"] .media-audio-play { color: rgba(var(--fg-rgb), .94); }',
   '[data-theme="light"] .media-wave-bar.is-played { background: #e07b00; }',
   '@keyframes media-wave-breathe-light',
   '[data-theme="light"] .media-audio-pill.is-pending .media-wave-bar { animation-name: media-wave-breathe-light; }',
  ]) assert.ok(css.includes(rule), `missing light theme rule: ${rule}`);
  assert.ok(!/\[data-theme="light"\] \.thread-note \{ --pill-rgb: 255/.test(css));
 });

 await test('Helper mascots take each helper tone and the computer eyes stay visible (D3, D6)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.equal((css.match(/--computer-screen: rgb\(var\(--computer-rgb\)\);/g) || []).length, 2);
  assert.ok(/\.helper-island computer-thinking \{[^}]*--computer-screen: rgb\(var\(--computer-rgb\)\);/.test(css));
  assert.ok(/\.helper-launch-ghost \{[^}]*--computer-screen: rgb\(var\(--computer-rgb\)\);/.test(css));
  assert.ok(css.includes('svg.glyph-computer .glyph-computer-eye { fill: currentColor; }'));
  assert.ok(css.includes(':is(.notify-app, .notify-toast-from) svg.glyph-computer .glyph-computer-eye { fill: var(--computer-pupil, #182633); }'));
 });

 console.log(`\nAll ${passed} media generation tests passed!`);
}

main()
 .catch(err => { console.error(err); process.exitCode = 1; })
 .finally(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
