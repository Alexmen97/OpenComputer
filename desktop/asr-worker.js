'use strict';

// Offline speech recognition in a process of its own (desktop/asr.js starts it): Whisper small (ONNX, 8-bit) on the
// ONNX Runtime this app already ships. The audio is turned into a log-Mel spectrogram here, the encoder reads 30-second
// windows, and the decoder writes the words one token at a time, keeping its own past as the cache the model expects.
// Nothing is fetched and nothing is sent: the model files are local and every step is arithmetic on this computer.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const port = process.parentPort;
const tell = (id, result) => port.postMessage({ id, result });
const fail = (id, error) => port.postMessage({ id, error: { message: String(error?.message || error), code: error?.code || '' } });
const breath = () => new Promise(resolve => setImmediate(resolve));

const SR = 16000, N_FFT = 400, HOP = 160, N_MELS = 80, N_SAMPLES = 480000, N_FRAMES = 3000, CHUNK = 30;
const MAX_TOKENS = 224;

let modelDir = '', model = null, waking = null;

// ---------- log-Mel spectrogram (WhisperFeatureExtractor) ----------
function hertzToMel(f) { return f >= 1000 ? 15 + Math.log(f / 1000) * (27 / Math.log(6.4)) : (3 * f) / 200; }
function melToHertz(m) { return m >= 15 ? 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)) : (200 * m) / 3; }
const linspace = (a, b, n) => Float64Array.from({ length: n }, (_, i) => a + ((b - a) / (n - 1)) * i);

function melFilters() {
 const bins = N_FFT / 2 + 1, hz = SR / 2;
 const edges = linspace(hertzToMel(0), hertzToMel(hz), N_MELS + 2).map(melToHertz);
 const fftFreqs = linspace(0, hz, bins);
 const filters = new Float64Array(N_MELS * bins);
 for (let m = 0; m < N_MELS; m++) {
  const enorm = 2 / (edges[m + 2] - edges[m]);
  const down = edges[m + 1] - edges[m], up = edges[m + 2] - edges[m + 1];
  for (let k = 0; k < bins; k++) {
   const f = fftFreqs[k];
   filters[m * bins + k] = Math.max(0, Math.min((f - edges[m]) / down, (edges[m + 2] - f) / up)) * enorm;
  }
 }
 return filters;
}
const BINS = N_FFT / 2 + 1;
const COS = new Float64Array(BINS * N_FFT), SIN = new Float64Array(BINS * N_FFT);
for (let k = 0; k < BINS; k++) for (let n = 0; n < N_FFT; n++) {
 const a = (2 * Math.PI * k * n) / N_FFT;
 COS[k * N_FFT + n] = Math.cos(a); SIN[k * N_FFT + n] = -Math.sin(a);
}
const WINDOW = Float64Array.from({ length: N_FFT }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT));
const FILTERS = melFilters();

function features(audio) {
 const wav = new Float32Array(N_SAMPLES);
 wav.set(audio.subarray(0, Math.min(audio.length, N_SAMPLES)));
 // Reflect padding of half a window on both sides, as the spectrogram that centers each frame does.
 const pad = N_FFT / 2, padded = new Float32Array(N_SAMPLES + 2 * pad);
 padded.set(wav, pad);
 for (let i = 1; i <= pad; i++) {
  padded[pad - i] = wav[Math.abs(i) % wav.length];
  padded[pad + N_SAMPLES - 1 + i] = wav[N_SAMPLES - 1 - (i % (wav.length - 1))];
 }
 const power = new Float32Array(BINS * N_FRAMES), frame = new Float64Array(N_FFT);
 for (let t = 0; t < N_FRAMES; t++) {
  const off = t * HOP;
  for (let n = 0; n < N_FFT; n++) frame[n] = padded[off + n] * WINDOW[n];
  for (let k = 0; k < BINS; k++) {
   let re = 0, im = 0;
   const cb = k * N_FFT;
   for (let n = 0; n < N_FFT; n++) { re += frame[n] * COS[cb + n]; im += frame[n] * SIN[cb + n]; }
   power[k * N_FRAMES + t] = re * re + im * im;
  }
 }
 const mel = new Float32Array(N_MELS * N_FRAMES);
 let max = -Infinity;
 for (let m = 0; m < N_MELS; m++) {
  const fb = m * BINS, ob = m * N_FRAMES;
  for (let t = 0; t < N_FRAMES; t++) {
   let s = 0;
   for (let k = 0; k < BINS; k++) s += FILTERS[fb + k] * power[k * N_FRAMES + t];
   const v = Math.log10(Math.max(1e-10, s));
   mel[ob + t] = v;
   if (v > max) max = v;
  }
 }
 const threshold = max - 8;
 for (let i = 0; i < mel.length; i++) mel[i] = (Math.max(mel[i], threshold) + 4) / 4;
 return mel;
}

// ---------- tokens ----------
function byteDecoder() {
 const bytes = [];
 for (let i = 33; i <= 126; i++) bytes.push(i);
 for (let i = 161; i <= 172; i++) bytes.push(i);
 for (let i = 174; i <= 255; i++) bytes.push(i);
 const chars = bytes.slice();
 let n = 0;
 for (let b = 0; b < 256; b++) if (!bytes.includes(b)) { bytes.push(b); chars.push(256 + n); n++; }
 return new Map(bytes.map((b, i) => [chars[i], b]));
}

// ---------- the model ----------
async function wake() {
 return waking ||= (async () => {
  const json = async name => JSON.parse(await fs.promises.readFile(path.join(modelDir, name), 'utf8'));
  const config = await json('config.json'), generation = await json('generation_config.json');
  const tokenizer = await json('tokenizer.json');
  const vocab = new Map(Object.entries(tokenizer.model.vocab).map(([text, id]) => [id, text]));
  for (const added of tokenizer.added_tokens || []) vocab.set(added.id, added.content);
  const threads = Math.max(1, Math.min(4, Math.floor(require('node:os').cpus().length / 2)));
  const encFile = path.join(modelDir, 'onnx', 'encoder_model_quantized.onnx');
  const decFile = path.join(modelDir, 'onnx', 'decoder_model_merged_quantized.onnx');
  let ort = null, encoder = null, decoder = null;
  // The native engine made for this very system is the fast one; where it will not load (macOS Intel in the
  // universal package, an old Linux) the same ONNX Runtime in WebAssembly does the work.
  // Electron's macOS build and the native ONNX Runtime (1.31.1) do not get along on this model: its first run
  // stops the process or never answers. On macOS the WebAssembly copy does the counting; on Windows and Linux the
  // native engine is tried first and is the fast one.
  try {
   if (process.platform === 'darwin') throw new Error('wasm engine on macOS');
   ort = require('onnxruntime-node');
   encoder = await ort.InferenceSession.create(encFile, { executionProviders: ['cpu'], intraOpNumThreads: threads, graphOptimizationLevel: 'all' });
   decoder = await ort.InferenceSession.create(decFile, { executionProviders: ['cpu'], intraOpNumThreads: threads, graphOptimizationLevel: 'all' });
  } catch (nativeError) {
   try {
    const dist = path.join(__dirname, '..', 'node_modules', 'onnxruntime-web', 'dist').replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');
    ort = await import(pathToFileURL(path.join(dist, 'ort.node.min.mjs')));
    ort.env.wasm.numThreads = threads;
    ort.env.wasm.wasmPaths = pathToFileURL(dist).href.replace(/\/?$/, '/');
    encoder = await ort.InferenceSession.create(new Uint8Array(await fs.promises.readFile(encFile)), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    decoder = await ort.InferenceSession.create(new Uint8Array(await fs.promises.readFile(decFile)), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
   } catch (wasmError) {
    throw Object.assign(new Error(`No speech engine on this computer: ${wasmError.message}`), { code: 'engine' });
   }
  }
  const heads = config.decoder_attention_heads, headDim = config.d_model / heads;
  const kvInputs = decoder.inputNames.filter(name => name.startsWith('past_key_values.'));
  const pastNames = decoder.outputNames.filter(name => name.startsWith('present.'));
  const eos = generation.eos_token_id, sot = config.decoder_start_token_id, notimestamps = generation.no_timestamps_token_id;
  const langIds = new Map(Object.entries(generation.lang_to_id || {}).map(([tag, id]) => [tag.slice(2, -2), id]));
  const transcribe = generation.task_to_id?.transcribe ?? 50359;
  const suppressBegin = new Set(generation.begin_suppress_tokens || []);
  const suppressAlways = new Set(generation.suppress_tokens || []);
  const timestampBegin = notimestamps + 1;
  const bytes = byteDecoder();

  function textOf(ids) {
   let raw = '';
   for (const id of ids) {
    if (id === eos || id === sot) continue;
    const token = vocab.get(id);
    if (token && !/^<\|.*\|>$/.test(token)) raw += token;
   }
   const out = [];
   for (const ch of raw) {
    const b = bytes.get(ch.codePointAt(0));
    if (b === undefined) for (const x of Buffer.from(ch, 'utf8')) out.push(x);
    else out.push(b);
   }
   return Buffer.from(out).toString('utf8').trim();
  }

  async function encode(pcm) {
   const feat = features(pcm);
   const out = await encoder.run({ input_features: new ort.Tensor('float32', feat, [1, N_MELS, N_FRAMES]) });
   return out.last_hidden_state;
  }

  function initialFeeds(hidden, tokens, past) {
   const feeds = {
    encoder_hidden_states: hidden,
    use_cache_branch: new ort.Tensor('bool', [!!past], [1]),
   };
   if (past) {
    feeds.input_ids = null; // filled per step
    Object.assign(feeds, past);
   } else {
    feeds.input_ids = new ort.Tensor('int64', BigInt64Array.from(tokens, BigInt), [1, tokens.length]);
    for (const name of kvInputs) feeds[name] = new ort.Tensor('float32', new Float32Array(0), [1, heads, 0, headDim]);
   }
   return feeds;
  }

  function keepPast(out, previous = null) {
   const past = {};
   for (const name of pastNames) {
    const key = name.replace('present.', 'past_key_values.');
    // The encoder's keys and values never change once counted: keep the first, as the model's own cache does.
    if (previous && key.includes('.encoder.') && previous[key]) past[key] = previous[key];
    else past[key] = out[name];
   }
   return past;
  }

  async function detectLanguage(hidden) {
   const feeds = initialFeeds(hidden, [sot], null);
   const out = await decoder.run(feeds);
   const dims = out.logits.dims, vocabSize = dims[2], base = (dims[1] - 1) * vocabSize, data = out.logits.data;
   let best = 'en', bestValue = -Infinity;
   for (const [code, id] of langIds) {
    const value = data[base + id];
    if (value > bestValue) { bestValue = value; best = code; }
   }
   return langIds.has(best) ? best : 'en';
  }

  async function transcribeWindow(pcm, language) {
   const hidden = await encode(pcm);
   let lang = language;
   if (!langIds.has(lang)) lang = await detectLanguage(hidden);
   const prompt = [sot, langIds.get(lang), transcribe, notimestamps];
   let out = await decoder.run(initialFeeds(hidden, prompt, null));
   let past = keepPast(out);
   const ids = [], seen = new Map();
   for (let step = 0; step < MAX_TOKENS; step++) {
    const dims = out.logits.dims, vocabSize = dims[2], length = dims[1], data = out.logits.data, base = (length - 1) * vocabSize;
    let best = -1, bestValue = -Infinity;
    for (let v = 0; v < vocabSize; v++) {
     // No timestamps in dictation; the tokens the model was told not to begin with stay out of the first word.
     if (v >= timestampBegin) continue;
     if (suppressAlways.has(v) || (step === 0 && suppressBegin.has(v))) continue;
     const value = data[base + v];
     if (value > bestValue) { bestValue = value; best = v; }
    }
    if (best < 0 || best === eos) break;
    ids.push(best);
    // A token repeating in a tight loop is the model stuck on silence or noise: stop before it fills the draft.
    const count = (seen.get(best) || 0) + 1;
    seen.set(best, count);
    if (count > 24) break;
    const next = initialFeeds(hidden, null, past);
    next.input_ids = new ort.Tensor('int64', BigInt64Array.from([BigInt(best)]), [1, 1]);
    out = await decoder.run(next);
    past = keepPast(out, past);
   }
   return { text: textOf(ids), language: lang };
  }

  async function transcribeAudio(pcm, requested = 'auto') {
   const audio = pcm instanceof Float32Array ? pcm : new Float32Array(pcm);
   const per = CHUNK * SR;
   const count = Math.max(1, Math.ceil(audio.length / per));
   let language = langIds.has(requested) ? requested : '';
   const parts = [];
   let detected = language || '';
   for (let k = 0; k < count; k++) {
    const slice = audio.subarray(k * per, Math.min(audio.length, (k + 1) * per));
    // A window of silence (or one with less than a hundredth of full scale) is skipped: the model would invent words.
    let sum = 0;
    for (let i = 0; i < slice.length; i++) sum += slice[i] * slice[i];
    if (!slice.length || Math.sqrt(sum / slice.length) < 0.0008) continue;
    const result = await transcribeWindow(slice, language);
    if (!detected) { detected = result.language; language = result.language; }
    if (result.text) parts.push(result.text);
    // Let the main process answer a cancel between windows rather than holding the event loop for a long recording.
    await breath();
   }
   const text = parts.join(' ').replace(/\s+/g, ' ').trim();
   return { text, language: detected || language || requested, chunks: count, samples: audio.length };
  }

  model = { transcribe: transcribeAudio, ort, encoder, decoder };
  return model;
 })();
}

port.on('message', async event => {
 const { id, name, args = {} } = event.data || {};
 try {
  if (name === 'start') { modelDir = args.dir || ''; waking = null; model = null; if (args.warm) await wake(); tell(id, { ready: true }); return; }
  if (name === 'release') { model = null; waking = null; tell(id, { released: true }); return; }
  if (name === 'warm') { await wake(); tell(id, { ready: true }); return; }
  if (name === 'transcribe') {
   const engine = await wake();
   tell(id, await engine.transcribe(args.pcm, args.language || 'auto'));
   return;
  }
  fail(id, new Error(`Unknown job ${name}`));
 } catch (error) {
  fail(id, error);
 }
});
