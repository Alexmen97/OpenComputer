'use strict';
// Real Providers.complete (providers.js) with fixture transports: D14 turns off the shared replays only when asked,
// while the default keeps today's bounded waits for titles, summaries, memory and rules. A provider's request-local 400
// compatibility remains inside the same attempt. No network, profile, key or model is touched.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
let count = 0;
const check = (name, pass) => { assert.ok(pass, name); count++; console.log('ok  ' + name); };
const WAITS = [1000, 2000, 4000, 8000, 16000, 32000];
const OVERLOAD = 'Our servers are currently overloaded. Please try again later.';
const messages = [{ role: 'system', content: 'fixture' }, { role: 'user', content: 'fixture' }];
const config = { provider: 'custom', id: 'fixture', model: 'fixture', key: 'fixture', effort: 'medium', efforts: ['none', 'low', 'medium', 'high'], address: 'http://127.0.0.1:1/v1', ready: true };
const rejected = async work => { try { await work; return null; } catch (error) { return error; } };

function harness(plan, { deepseek = null } = {}) {
 let listener, next = 0, attempts = 0;
 const timers = new Map(), waits = [], requests = [], usage = [];
 const bridge = {
  onEvent: fn => listener = fn,
  abort: id => listener({ id, type: 'error', aborted: true }),
  start: (id, asked) => {
   const attempt = ++attempts;
   requests.push(JSON.parse(JSON.stringify(asked)));
   queueMicrotask(async () => {
    try {
     const step = typeof plan === 'function' ? plan(attempt, asked) : (plan[attempt - 1] ?? plan.at(-1));
     if (step instanceof Error) throw step;
     if (step?.error) { listener({ id, type: 'error', ...step.error }); return; }
     listener({ id, type: 'done', result: { content: step?.content ?? 'OK', toolCalls: [], finishReason: 'stop', usage: { input_tokens: 10, output_tokens: 2 } } });
    } catch (error) {
     listener({ id, type: 'error', status: error.status || 0, code: error.code || '', message: error.message });
    }
   });
  },
 };
 const c = {
  window: { opencomputer: { llm: bridge } }, console, I18n: { t: key => key, has: () => false },
  Usage: { record: (...args) => usage.push(args), parts: () => null }, DeepSeek: deepseek,
  UserContext: { pictures: () => [] }, Skills: { blocks: () => '' }, AbortController, DOMException, CustomEvent: class {},
  localStorage: { getItem: () => null },
  setTimeout: (fn, ms) => { waits.push(ms); const id = ++next; timers.set(id, fn); queueMicrotask(() => { if (timers.delete(id)) fn(); }); return id; },
  clearTimeout: id => timers.delete(id),
 };
 vm.createContext(c); vm.runInContext(read('providers.js'), c);
 return { api: c.window.Providers, context: c, waits, requests, usage, get attempts() { return attempts; } };
}

function openAIBridge() {
 let listener, posts = 0; const bodies = [], requests = [];
 const engine = { module: { exports: {} }, exports: {}, require, TextDecoder, AbortController, setTimeout, clearTimeout, fetch: async (_url, init) => {
  posts++; bodies.push(JSON.parse(init.body));
  if (posts === 1) return { ok: false, status: 400, json: async () => ({ error: { code: 'unsupported_parameter', param: 'reasoning', message: 'Unsupported parameter: reasoning' } }) };
  const events = [
   { type: 'response.output_text.delta', item_id: 'm1', delta: 'OK' },
   { type: 'response.completed', response: { usage: { input_tokens: 2, output_tokens: 1 } } },
  ];
  return { ok: true, body: (async function* () { yield Buffer.from(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('')); })() };
 } };
 vm.createContext(engine); vm.runInContext(read('desktop/openai.js'), engine);
 const bridge = {
  onEvent: fn => listener = fn, abort: () => {},
  start: (id, asked) => {
   requests.push(JSON.parse(JSON.stringify(asked)));
   queueMicrotask(async () => {
    try {
     const result = await engine.module.exports.stream(asked, { onEvent: event => listener({ id, ...event }), chatgpt: async () => ({ access: 'fixture' }), version: 'fixture', apiUrl: 'http://127.0.0.1:1/v1', codexUrl: 'http://127.0.0.1:1/codex' });
     listener({ id, type: 'done', result });
    } catch (error) { listener({ id, type: 'error', status: error.status || 0, code: error.code || '', message: error.message }); }
   });
  },
 };
 const c = {
  window: { opencomputer: { llm: bridge } }, console, I18n: { t: key => key, has: () => false },
  Usage: { record() {}, parts: () => null }, DeepSeek: null, UserContext: { pictures: () => [] }, Skills: { blocks: () => '' },
  AbortController, DOMException, CustomEvent: class {}, localStorage: { getItem: () => null }, setTimeout, clearTimeout,
 };
 vm.createContext(c); vm.runInContext(read('providers.js'), c);
 return { api: c.window.Providers, get posts() { return posts; }, bodies, requests };
}

(async () => {
 const ok = harness([{ content: '  OK  ' }]);
 check('complete trims a short answer and sends one request by default', await ok.api.complete(config, { messages, maxTokens: 40 }) === 'OK' && ok.attempts === 1 && ok.waits.length === 0 && ok.requests[0].retries === true);
 const single = harness([{ content: '  OK  ' }]);
 check('complete with retries:false returns the answer as usual and forwards the flag to the adapter', await single.api.complete(config, { messages, maxTokens: 40, retries: false }) === 'OK' && single.attempts === 1 && single.waits.length === 0 && single.requests[0].retries === false);

 for (const status of [408, 409, 429, 500, 502, 503, 504, 529]) {
  const plan = attempt => attempt === 1 ? { error: { status, code: '', message: 'temporary' } } : { content: 'OK' };
  const normal = harness(plan);
  const value = await normal.api.complete(config, { messages, maxTokens: 40 });
  check(`default complete replays HTTP ${status} after the usual wait`, value === 'OK' && normal.attempts === 2 && JSON.stringify(normal.waits) === '[1000]');
  const once = harness(plan);
  const error = await rejected(once.api.complete(config, { messages, maxTokens: 40, retries: false }));
  check(`retries:false makes one request on HTTP ${status}`, error?.status === status && once.attempts === 1 && once.waits.length === 0);
 }

 const streamPlan = attempt => attempt === 1 ? { error: { status: 0, code: 'server_error', message: OVERLOAD } } : { content: 'OK' };
 const streamNormal = harness(streamPlan);
 check('default complete replays an error inside the stream', await streamNormal.api.complete(config, { messages, maxTokens: 40 }) === 'OK' && streamNormal.attempts === 2 && JSON.stringify(streamNormal.waits) === '[1000]');
 const streamOnce = harness(streamPlan);
 const streamError = await rejected(streamOnce.api.complete(config, { messages, maxTokens: 40, retries: false }));
 check('retries:false makes one request on an error inside the stream', streamError?.code === 'server_error' && streamOnce.attempts === 1 && streamOnce.waits.length === 0);

 const netPlan = attempt => attempt === 1 ? { error: { status: 0, code: 'network', message: 'network' } } : { content: 'OK' };
 const netNormal = harness(netPlan);
 check('default complete replays a broken network', await netNormal.api.complete(config, { messages, maxTokens: 40 }) === 'OK' && netNormal.attempts === 2 && JSON.stringify(netNormal.waits) === '[1000]');
 const netOnce = harness(netPlan);
 const netError = await rejected(netOnce.api.complete(config, { messages, maxTokens: 40, retries: false }));
 check('retries:false makes one request on a broken network', netError?.code === 'network' && netOnce.attempts === 1 && netOnce.waits.length === 0);

 const forever = { error: { status: 500, code: '', message: 'down' } };
 const persistent = harness(() => forever);
 const persistentError = await rejected(persistent.api.complete(config, { messages, maxTokens: 40 }));
 check('default complete keeps the six waits and seven requests for titles, summaries, memory and rules', persistentError?.status === 500 && persistent.attempts === 7 && JSON.stringify(persistent.waits) === JSON.stringify(WAITS));
 const persistentOnce = harness(() => forever);
 const persistentOnceError = await rejected(persistentOnce.api.complete(config, { messages, maxTokens: 40, retries: false }));
 check('retries:false stops after one request on a persistent service error', persistentOnceError?.status === 500 && persistentOnce.attempts === 1 && persistentOnce.waits.length === 0);

 let deepCalls = 0;
 const deepError = () => { deepCalls++; throw Object.assign(new Error('down'), { status: 500, code: '', name: 'DeepSeekError' }); };
 const deepOnce = harness([], { deepseek: { complete: deepError } });
 const deepResult = await rejected(deepOnce.api.complete({ ...config, provider: 'deepseek' }, { messages, maxTokens: 40, retries: false }));
 check('retries:false also makes one request on the direct DeepSeek path', deepResult?.status === 500 && deepCalls === 1 && deepOnce.waits.length === 0);
 deepCalls = 0;
 const deepNormal = harness([], { deepseek: { complete: deepError } });
 const deepRetried = await rejected(deepNormal.api.complete({ ...config, provider: 'deepseek' }, { messages, maxTokens: 40 }));
 check('the default direct DeepSeek path keeps its six waits', deepRetried?.status === 500 && deepCalls === 7 && JSON.stringify(deepNormal.waits) === JSON.stringify(WAITS));

 const fallback = openAIBridge();
 const fallbackResult = await fallback.api.complete({ provider: 'openai', id: 'fixture', model: 'gpt-fixture', key: 'fixture', effort: 'high', efforts: ['low', 'high'], output: 4096, ready: true }, { messages, maxTokens: 40, retries: false });
 check('a 400 request-option fallback stays inside the single retries:false attempt', fallbackResult === 'OK' && fallback.posts === 2 && fallback.requests.length === 1 && fallback.requests[0].retries === false && !fallback.bodies[1].reasoning && !fallback.bodies[1].include);

 console.log(`\n${count} checks passed`);
})().catch(error => { console.error(error); process.exitCode = 1; });
