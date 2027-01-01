'use strict';

// The speech model of offline dictation: Whisper small, multilingual, converted to ONNX and held to 8-bit weights by
// Xenova on Hugging Face. The weights are not part of the installer: they are taken once, when the user asks for
// them, from one pinned revision, and every file is checked against its size and SHA-256 before it is kept.
// Audio and text never leave the computer; nothing here talks to a service to transcribe.
const MODEL = {
 id: 'whisper-small-q8',
 name: 'Whisper Small multilingue (ONNX, 8 bit)',
 engine: 'ONNX Runtime (Whisper encoder + merged decoder)',
 version: '1.0.0',
 format: 1,
 source: {
  repository: 'https://huggingface.co/Xenova/whisper-small',
  base: 'https://huggingface.co/Xenova/whisper-small/resolve/2d67713f236afa48a18992566e7647f6ca848e13/',
  revision: '2d67713f236afa48a18992566e7647f6ca848e13',
  upstream: 'https://huggingface.co/openai/whisper-small',
  upstreamRevision: '973afd24965f72e36ca33b3055d56a652f456b4d',
  converter: 'Xenova/whisper-small (transformers.js ONNX export)',
 },
 license: {
  name: 'Apache License 2.0',
  url: 'https://www.apache.org/licenses/LICENSE-2.0',
  note: 'Weights and configuration: Apache-2.0 (Xenova/whisper-small and openai/whisper-small model cards). The engine (ONNX Runtime) is MIT.',
 },
 files: [
  { name: 'config.json', size: 2232, sum: '5a6429d21d7a3379dd0861b74510f9f7076f32b563bffc9fcb072482d55ab3be' },
  { name: 'generation_config.json', size: 3837, sum: '0b7407a4e53a677f826e03c75d409e6f830663932bf43dda3b08c5efa2223279' },
  { name: 'preprocessor_config.json', size: 339, sum: 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d' },
  { name: 'tokenizer.json', size: 2480466, sum: '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566' },
  { name: 'onnx/encoder_model_quantized.onnx', size: 92324809, sum: '969f5ac12974340386bf7a02ea6626003e5e2dee396ffc6ab0eec282bf55ba06' },
  { name: 'onnx/decoder_model_merged_quantized.onnx', size: 156780950, sum: 'fcfc6100dc7339e7507e10f8b274350be7c4f8d8b575f0293f94cc0e156d6d24' },
 ],
 // The languages the multilingual model can transcribe in (the file names of the model's own language tokens).
 languages: ['af','am','ar','as','az','ba','be','bg','bn','bo','br','bs','ca','cs','cy','da','de','el','en','es','et','eu','fa','fi','fo','fr','gl','gu','haw','ha','he','hi','hr','ht','hu','hy','id','is','it','ja','jw','ka','kk','km','kn','ko','la','lb','ln','lo','lt','lv','mg','mi','mk','ml','mn','mr','ms','mt','my','ne','nl','nn','no','oc','pa','pl','ps','pt','ro','ru','sa','sd','si','sk','sl','sn','so','sq','sr','su','sv','sw','ta','te','tg','th','tk','tl','tr','tt','uk','ur','uz','vi','yi','yo','zh'],
};
MODEL.bytes = MODEL.files.reduce((sum, file) => sum + file.size, 0);

// Whether this computer has an engine for the model: the native ONNX Runtime for its kind of processor, as the app
// already ships it (search by meaning), with its WebAssembly copy as the fallback (macOS Intel).
function supported(platform = process.platform, arch = process.arch) {
 if (platform === 'darwin' && arch === 'x64') return true; // WebAssembly (the universal package carries the ARM64 engine only)
 if (!['x64', 'arm64'].includes(arch)) return false;
 return ['win32', 'darwin', 'linux'].includes(platform);
}

module.exports = { MODEL, supported };
