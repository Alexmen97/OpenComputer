'use strict';

// What "File prodotti" knows of a file, without touching the disk: which files a chat's own messages record as made
// by its agent (write_file, write_office, exported screenshots and frames), which the user attached, and how each is
// named, sorted and previewed. Kept apart from Electron so tests can read chats and check the rules directly.
const path = require('node:path');
const crypto = require('node:crypto');

const CATEGORIES = ['all', 'documents', 'images', 'media', 'code', 'other'];

const SETS = {
 documents: 'txt text log md mdx markdown rst adoc rtf tex bib pdf doc docx docm odt pages xls xlsx xlsm ods numbers ppt pptx pptm odp key epub mobi fb2 srt vtt'.split(' '),
 images: 'png jpg jpeg jfif pjpeg webp gif bmp tif tiff ico avif heic heif svg psd ai sketch fig xd'.split(' '),
 media: 'mp3 wav flac aac m4a ogg opus aiff wma mp4 mov m4v avi mkv webm wmv flv'.split(' '),
 code: 'csv tsv json jsonc json5 jsonl ndjson xml xsl xslt plist xaml yaml yml toml ini cfg conf env properties editorconfig gitignore gitattributes gitmodules dockerignore npmrc lock sql psql graphql gql proto html htm xhtml css scss sass less styl js mjs cjs jsx ts mts cts tsx py pyw pyi ipynb c h cpp cc cxx c++ hpp hh hxx h++ ino cs csx java kt kts scala sc swift go rs rb erb rake gemspec php dart lua r rmd jl pl pm ex exs erl hrl hs clj cljs edn elm zig nim fs fsx vb bas sol asm s wat vue svelte astro glsl hlsl frag vert wgsl shader cmake gradle dockerfile makefile mk sh bash zsh fish ps1 psm1 psd1 bat cmd'.split(' '),
 // Text that can be shown as plain, inert text in the card (never HTML or SVG).
 previewText: 'txt text log md mdx markdown rst adoc tex bib srt vtt csv tsv json jsonc json5 jsonl ndjson xml yaml yml toml ini cfg conf env properties editorconfig gitignore gitattributes gitmodules dockerignore npmrc lock sql psql graphql gql proto css scss sass less styl js mjs cjs jsx ts mts cts tsx py pyw pyi ipynb c h cpp cc cxx c++ hpp hh hxx h++ ino cs csx java kt kts scala sc swift go rs rb erb rake gemspec php dart lua r rmd jl pl pm ex exs erl hrl hs clj cljs edn elm zig nim fs fsx vb bas sol asm s wat vue svelte astro glsl hlsl frag vert wgsl shader cmake gradle dockerfile makefile mk sh bash zsh fish ps1 psm1 psd1 bat cmd'.split(' '),
 previewImage: ['png', 'jpg', 'jpeg', 'webp'],
 // Files an explicit "Apri nell'app di sistema" may hand to the desktop. Executables, installers, scripts, shortcuts,
 // web pages and anything with active content are not here: they are only shown in their folder.
 launch: 'pdf doc docx odt rtf pages xls xlsx xlsm ods numbers ppt pptx pptm odp key txt text log md markdown rst csv tsv json xml yaml yml toml ini cfg conf png jpg jpeg jfif webp gif bmp tif tiff ico avif heic heif mp3 wav flac aac m4a ogg opus aiff wma mp4 mov m4v avi mkv webm wmv flv zip 7z rar tar gz tgz bz2 xz epub'.split(' '),
};
const PREVIEW_MAX = { bytes: 64 * 1024, lines: 200 };
const IMAGE_MAX = { bytes: 8 * 1024 * 1024, pixels: 16 * 1000 * 1000 };

function extOf(name) {
 const lower = String(name || '').toLowerCase().split(/[\\/]/).pop();
 const base = lower.split(/[\\/]/).pop();
 const aliases = { dockerfile: 'dockerfile', makefile: 'makefile', gnumakefile: 'makefile', license: 'txt', readme: 'txt', changelog: 'txt', procfile: 'conf', gemfile: 'rb', rakefile: 'rb' };
 if (aliases[base]) return aliases[base];
 const dot = base.lastIndexOf('.');
 return dot > 0 ? base.slice(dot + 1) : '';
}

function categoryOf(name) {
 const ext = extOf(name);
 if (SETS.documents.includes(ext)) return 'documents';
 if (SETS.images.includes(ext)) return 'images';
 if (SETS.media.includes(ext)) return 'media';
 if (SETS.code.includes(ext)) return 'code';
 return 'other';
}

function previewKind(name) {
 const ext = extOf(name);
 if (SETS.previewImage.includes(ext)) return 'image';
 if (SETS.previewText.includes(ext)) return 'text';
 return null;
}

function openKind(name) {
 const preview = previewKind(name);
 if (preview) return 'in-app';
 if (SETS.launch.includes(extOf(name))) return 'system';
 return null;
}

// The words of a file name and of a chat title as search compares them: lower case, without accents, with what is not a
// letter or a digit collapsed to one space.
function fold(text) {
 return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function matches(item, query) {
 const needle = fold(query);
 if (!needle) return true;
 return fold(item.name).includes(needle) || fold(item.chatTitle || '').includes(needle);
}

const pathKey = (file, platform = process.platform) => platform === 'linux' ? path.normalize(file) : path.normalize(file).toLowerCase();

function refId({ chatId, anchor, origin, name, file }) {
 const key = `${chatId}\n${anchor}\n${origin}\n${name}\n${pathKey(String(file || name))}`;
 return 'f' + crypto.createHash('sha1').update(key).digest('hex').slice(0, 20);
}

function basename(file) {
 return String(file || '').split(/[\\/]/).filter(Boolean).pop() || String(file || '');
}

function cleanName(name, fallback) {
 const base = basename(String(name || '').replace(/[\u0000-\u001f]/g, '')).trim();
 return (base || fallback || 'file').slice(0, 240);
}

function resolveFile(cwd, raw) {
 if (typeof raw !== 'string' || !raw.trim()) return '';
 const clean = raw.trim().replace(/^~(?=$|[\\/])/, require('node:os').homedir());
 if (!cwd && !path.isAbsolute(clean)) return '';
 try { return path.resolve(cwd || '', clean); } catch { return ''; }
}

// All files a chat's persisted messages attest to, with the anchor of the message that produced or carried each one.
// `messages` are the saved entries of `chats/<id>` or `mini/<id>`. Pure: frame folders are returned to be listed by
// the caller (needs the disk).
function parseMessages({ chatId, messages, cwd, source = 'chats' }) {
 const refs = [], frames = [];
 if (!Array.isArray(messages)) return { refs, frames };
 const outputs = new Map(), calls = [];
 const add = ref => {
  if (!refs.some(one => one.origin === ref.origin && one.anchor === ref.anchor && pathKey(one.file || one.name) === pathKey(ref.file || ref.name))) refs.push(ref);
 };
 messages.forEach((entry, index) => {
  if (!entry || typeof entry !== 'object') return;
  const at = Number.isFinite(Number(entry.at)) && Number(entry.at) > 0 ? Number(entry.at) : 0;
  if (entry.role === 'user') {
   const seen = new Set();
   for (const item of Array.isArray(entry.attachments) ? entry.attachments : []) {
    if (!item || typeof item !== 'object' || !item.name) continue;
    const name = cleanName(item.name);
    if (seen.has(pathKey(name))) continue;
    seen.add(pathKey(name));
    const raw = item.path || item.pdf?.path || item.video?.path || '';
    const file = raw ? resolveFile(cwd, raw) : '';
    const anchor = at ? `u:${at}:${name}` : `ui:${index}:${name}`;
    add({ chatId, anchor, origin: 'attachment', name, file, size: Number.isFinite(Number(item.size)) ? Number(item.size) : null, at, source });
   }
  }
  const steps = Array.isArray(entry.steps) ? entry.steps : [];
  const scan = step => {
   if (!step || typeof step !== 'object') return;
   if (Array.isArray(step.tool_calls)) for (const call of step.tool_calls) if (call?.id && call.function?.name) calls.push({ call, entry, index, at });
   if (step.role === 'tool' && step.tool_call_id) outputs.set(step.tool_call_id, typeof step.content === 'string' ? step.content : JSON.stringify(step.content ?? ''));
  };
  scan(entry);
  for (const step of steps) scan(step);
 });
 for (const { call, entry, index, at } of calls) {
  const name = call.function.name;
  let args = {};
  try { args = JSON.parse(call.function.arguments || '{}') || {}; } catch { continue; }
  const output = outputs.get(call.id) || '';
  const failed = /^Error\b/.test(output);
  const anchor = `t:${call.id}`;
  const time = at || Number(entry.at) || 0;
  if (name === 'write_file' || name === 'write_office') {
   if (failed || typeof args.path !== 'string') continue;
   const file = resolveFile(cwd, args.path);
   if (!file) continue;
   add({ chatId, anchor, origin: 'generated', tool: name, name: cleanName(file), file, size: null, at: time, source });
  } else if (name === 'browser_screenshot') {
   if (failed || typeof args.save_to !== 'string') continue;
   let file = '';
   try { const parsed = JSON.parse(output); if (parsed && typeof parsed.path === 'string') file = resolveFile(cwd, parsed.path); } catch {}
   if (!file) file = resolveFile(cwd, args.save_to);
   if (!file) continue;
   add({ chatId, anchor, origin: 'generated', tool: name, name: cleanName(file), file, size: null, at: time, source });
  } else if (name === 'video_frames') {
   if (failed || typeof args.save_to !== 'string') continue;
   const folder = resolveFile(cwd, args.save_to);
   if (!folder) continue;
   const found = /Saved (\d+) frames as PNG files into .*?, from (.+?) to (.+?)\./.exec(output);
   frames.push({ chatId, anchor, folder, count: found ? Math.max(1, Number(found[1])) : 1, first: found ? found[2] : '', last: found ? found[3] : '', at: time, source, tool: name });
  }
 }
 return { refs, frames };
}

// The files of a frames folder that the recorded output names: between the first and the last frame it says it saved.
const FRAME_NAME = /^frame_\d+_[\d.]+s\.png$/;
function pickFrames(names, frame) {
 const pngs = names.filter(name => FRAME_NAME.test(name)).sort((a, b) => a.localeCompare(b));
 if (!pngs.length) return [];
 let from = frame.first ? pngs.indexOf(frame.first) : 0, to = frame.last ? pngs.indexOf(frame.last) : pngs.length - 1;
 if (from < 0) from = 0;
 if (to < 0 || to < from) to = Math.min(pngs.length - 1, from + frame.count - 1);
 return pngs.slice(from, Math.min(pngs.length, from + frame.count));
}

// Where an anchor's message stands in a conversation's messages, or -1 when that message is no longer there.
function findAnchor(messages, anchor) {
 if (!Array.isArray(messages) || typeof anchor !== 'string') return -1;
 const parts = anchor.split(':');
 if (parts[0] === 't' && parts[1]) {
  const id = parts.slice(1).join(':');
  return messages.findIndex(entry => entry && (entry.tool_call_id === id || (Array.isArray(entry.steps) && entry.steps.some(step => step && (step.tool_call_id === id || (Array.isArray(step.tool_calls) && step.tool_calls.some(call => call?.id === id)))))));
 }
 if (parts[0] === 'u') {
  const at = Number(parts[1]), name = parts.slice(2).join(':');
  return messages.findIndex(entry => entry?.role === 'user' && Number(entry.at || 0) === at && (entry.attachments || []).some(item => cleanName(item?.name) === name));
 }
 if (parts[0] === 'ui') {
  const index = Number(parts[1]), name = parts.slice(2).join(':');
  return messages[index]?.role === 'user' && (messages[index].attachments || []).some(item => cleanName(item?.name) === name) ? index : -1;
 }
 return -1;
}

module.exports = {
 CATEGORIES, SETS, PREVIEW_MAX, IMAGE_MAX, extOf, categoryOf, previewKind, openKind, fold, matches, pathKey, refId, basename, cleanName,
 resolveFile, parseMessages, pickFrames, findAnchor, FRAME_NAME,
};
