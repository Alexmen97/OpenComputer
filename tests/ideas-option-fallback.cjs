'use strict';
// D21: personal ideas (retries:false) make one request plus at most one request after a 400 for an option, and the second
// request carries no optional reasoning options. Real desktop adapters against loopback fake servers only.
const http = require('node:http'), assert = require('node:assert/strict');
const local = require('../desktop/local.js');
const OpenRouter = require('../desktop/openrouter.js');
const OpenCode = require('../desktop/opencode.js');
const OpenAI = require('../desktop/openai.js');
const Anthropic = require('../desktop/anthropic.js');
const Xai = require('../desktop/xai.js');
let count = 0;
const check = (name, pass) => { assert.ok(pass, name); count++; console.log('ok  ' + name); };
const rejected = async work => { try { await work; return null; } catch (error) { return error; } };

async function serve(handler) {
 const posts = [];
 const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  let body = null;
  if (raw) { try { body = JSON.parse(raw); } catch {} }
  if (req.method === 'POST') posts.push({ url: req.url, body });
  await handler(req, res, body, posts);
 });
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 const base = `http://127.0.0.1:${server.address().port}`;
 return { base, posts, close: () => new Promise(resolve => server.close(resolve)) };
}
const json = (res, status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
const bad = (res, message = 'Unsupported reasoning effort') => json(res, 400, { error: { message } });
const sseChat = res => {
 res.writeHead(200, { 'content-type': 'text/event-stream' });
 res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: 'OK' }, finish_reason: 'stop' }], usage: { prompt_tokens: 2, completion_tokens: 1, total_tokens: 3 } }) + '\n\ndata: [DONE]\n\n');
};
const sseResponses = res => {
 res.writeHead(200, { 'content-type': 'text/event-stream' });
 res.end('data: ' + JSON.stringify({ type: 'response.output_text.delta', item_id: 'm', delta: 'OK' }) + '\n\ndata: ' + JSON.stringify({ type: 'response.completed', response: { usage: { input_tokens: 2, output_tokens: 1 } } }) + '\n\n');
};
const sseGemini = res => {
 res.writeHead(200, { 'content-type': 'text/event-stream' });
 res.end('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 2, candidatesTokenCount: 1 } }) + '\n\n');
};
const sseAnthropic = (res, model) => {
 res.writeHead(200, { 'content-type': 'text/event-stream' });
 const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
 send('message_start', { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 2, output_tokens: 0 } } });
 send('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
 send('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'OK' } });
 send('content_block_stop', { type: 'content_block_stop', index: 0 });
 send('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
 send('message_stop', { type: 'message_stop' });
 res.end();
};

async function testLocal() {
 const localServer = handler => serve((req, res, body) => {
  if (req.method === 'GET') {
   if (req.url === '/props') return json(res, 200, { default_generation_settings: { n_ctx: 131072 }, modalities: { vision: false }, chat_template_caps: { supports_reasoning_effort: true } });
   if (req.url === '/models' || req.url === '/v1/models') return json(res, 200, { object: 'list', data: [{ id: '*' }] });
   return json(res, 404, { error: 'none' });
  }
  return handler(body, res);
 });
 const idea = (base, model) => ({ provider: 'local', key: base, model, vision: false, thinking: 'levels', effort: 'none', messages: [{ role: 'user', content: 'The records:\n- Coltivo la salvia\n- Catalogo minerali' }], maxTokens: 40, once: true, retries: false });
 const chat = (base, model) => ({ provider: 'local', key: base, model, vision: false, thinking: 'levels', effort: 'none', messages: [{ role: 'user', content: 'Ciao' }], maxTokens: 40 });

 let server = await localServer((body, res) => body.reasoning_effort === undefined ? sseChat(res) : bad(res));
 try {
  const answer = await local.stream(idea(server.base, 'm-idea'));
  const bodies = server.posts.map(entry => entry.body);
  const { reasoning_effort: removed, ...rest } = bodies[0];
  check('local: option rejected, ideas make 2 requests and the second drops reasoning', answer.content === 'OK' && bodies.length === 2 && removed === 'none' && bodies[1].reasoning_effort === undefined && JSON.stringify(rest) === JSON.stringify(bodies[1]));
 } finally { await server.close(); }

 server = await localServer((body, res) => body.reasoning_effort === undefined ? sseChat(res) : bad(res));
 try {
  const answer = await local.stream(idea(server.base, '*'));
  const [model] = await local.models({ provider: 'local', key: server.base });
  check('local: after ideas the chat with the same model still offers its reasoning levels', answer.content === 'OK' && server.posts.length === 2 && ['low', 'medium', 'high'].every(level => model.efforts.includes(level)) && model.thinking === 'levels' && !model.efforts.includes('none'));
 } finally { await server.close(); }

 server = await localServer((_body, res) => bad(res));
 try {
  const error = await rejected(local.stream(idea(server.base, 'm-bad')));
  const bodies = server.posts.map(entry => entry.body);
  check('local: repeated option refusals stop at 2 requests and no third', error?.status === 400 && bodies.length === 2 && bodies[0].reasoning_effort === 'none' && bodies[1].reasoning_effort === undefined);
 } finally { await server.close(); }

 server = await localServer((body, res) => {
  const carriesEcho = body.messages.some(m => m.role === 'assistant' && m.reasoning_content);
  if (carriesEcho) return json(res, 400, { error: { message: 'reasoning_content is not supported' } });
  if (body.reasoning_effort !== undefined) return bad(res);
  return sseChat(res);
 });
 try {
  const echoIdea = base => ({ ...idea(base, 'm-echo'), messages: [{ role: 'user', content: 'The records' }, { role: 'assistant', content: 'Bozza', native: { provider: 'local', at: base, model: 'm-echo', field: 'reasoning_content', reasoning: 'pensiero' } }, { role: 'user', content: 'Ancora' }] });
  const answer = await local.stream(echoIdea(server.base));
  const bodies = server.posts.map(entry => entry.body), secondAssistant = bodies[1].messages.find(m => m.role === 'assistant');
  check('local D7: echo refused on an idea makes 2 requests and drops echo and reasoning together', answer.content === 'OK' && bodies.length === 2 && !!bodies[0].messages.find(m => m.reasoning_content) && !secondAssistant?.reasoning_content && bodies[1].reasoning_effort === undefined);
 } finally { await server.close(); }
 server = await localServer((_body, res) => json(res, 400, { error: { message: 'reasoning_content is not supported' } }));
 try {
  const echoIdea = base => ({ ...idea(base, 'm-echo-bad'), messages: [{ role: 'user', content: 'The records' }, { role: 'assistant', content: 'Bozza', native: { provider: 'local', at: base, model: 'm-echo-bad', field: 'reasoning_content', reasoning: 'pensiero' } }, { role: 'user', content: 'Ancora' }] });
  const error = await rejected(local.stream(echoIdea(server.base)));
  check('local D7: echo and reasoning refusals together stop at 2 requests and no third', error?.status === 400 && server.posts.length === 2 && server.posts[1].body.reasoning_effort === undefined);
 } finally { await server.close(); }

 server = await localServer((body, res) => body.reasoning_effort === 'none' ? bad(res) : sseChat(res));
 try {
  const answer = await local.stream(chat(server.base, 'm-chat-none'));
  check('local: chat keeps today\'s none-to-low step after "none" is refused', answer.content === 'OK' && JSON.stringify(server.posts.map(entry => entry.body.reasoning_effort)) === JSON.stringify(['none', 'low']));
 } finally { await server.close(); }

 server = await localServer((body, res) => body.reasoning_effort === undefined ? sseChat(res) : bad(res));
 try {
  const answer = await local.stream(chat(server.base, 'm-chat-all'));
  check('local: chat keeps today\'s three-send compatibility when levels are refused in series', answer.content === 'OK' && JSON.stringify(server.posts.map(entry => entry.body.reasoning_effort)) === JSON.stringify(['none', 'low', undefined]));
 } finally { await server.close(); }
}

async function testOpenRouter() {
 let reject = true;
 const server = await serve((_req, res, body) => {
  if (body.model === 'openrouter-bad') return bad(res, 'Reasoning is not supported');
  if (body.model === '~anthropic/chat') {
   const marked = !!body.cache_control || JSON.stringify(body.messages).includes('cache_control');
   if (marked) return bad(res, 'cache_control is not supported');
   if (body.reasoning) return bad(res, 'reasoning is not supported');
   return sseChat(res);
  }
  if (body.model === '~anthropic/single-multi') {
   const marked = !!body.cache_control || JSON.stringify(body.messages).includes('cache_control');
   if (marked) return bad(res, 'cache_control is not supported');
   if (body.reasoning) return bad(res, 'reasoning is not supported');
   return sseChat(res);
  }
  if (body.model === '~anthropic/single-ttl' || body.model === '~anthropic/single-ttl-bad') {
   if (body.model.endsWith('-bad')) return bad(res, 'cache_control ttl is not supported');
   const marked = !!body.cache_control || JSON.stringify(body.messages).includes('cache_control');
   if (marked) return bad(res, 'cache_control is not supported');
   if (body.reasoning) return bad(res, 'reasoning is not supported');
   return sseChat(res);
  }
  if (body.reasoning && reject) return bad(res, 'Reasoning is not supported');
  return sseChat(res);
 });
 try {
  const base = { key: 'k', model: 'openrouter-idea', messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'The records' }], maxTokens: 40, thinking: 'levels', effort: 'none', once: true, retries: false };
  const answer = await OpenRouter.stream(base, { apiUrl: server.base + '/api/v1' });
  const bodies = server.posts.map(entry => entry.body);
  check('openrouter: option rejected, ideas make 2 requests and the second drops reasoning', answer.content === 'OK' && bodies.length === 2 && bodies[0].reasoning?.effort === 'none' && bodies[1].reasoning === undefined);
  reject = false;
  const again = await OpenRouter.stream({ ...base, once: false, retries: true, effort: 'low' }, { apiUrl: server.base + '/api/v1' });
  check('openrouter: an idea refusal is not remembered against the chat request', again.content === 'OK' && server.posts.at(-1).body.reasoning?.effort === 'low');

  server.posts.length = 0;
  const persistent = await rejected(OpenRouter.stream({ ...base, model: 'openrouter-bad' }, { apiUrl: server.base + '/api/v1' }));
  check('openrouter: repeated option refusals stop at 2 requests and no third', persistent?.status === 400 && server.posts.length === 2 && server.posts[0].body.reasoning?.effort === 'none' && server.posts[1].body.reasoning === undefined);

  server.posts.length = 0;
  const multi = await OpenRouter.stream({ key: 'k', model: '~anthropic/single-multi', messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }], maxTokens: 40, thinking: 'levels', effort: 'low', once: false, retries: false }, { apiUrl: server.base + '/api/v1' });
  const first = server.posts[0].body, second = server.posts[1].body;
  check('openrouter: a single-attempt 400 for cache marks removes marks and reasoning together on the second send', multi.content === 'OK' && server.posts.length === 2 && (first.cache_control || JSON.stringify(first.messages).includes('cache_control')) && !second.reasoning && !second.cache_control && !JSON.stringify(second.messages).includes('cache_control'));

  server.posts.length = 0;
  const ttlIdea = model => ({ key: 'k', model, messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }], maxTokens: 40, thinking: 'levels', effort: 'low', once: false, retries: false });
  const ttlMulti = await OpenRouter.stream(ttlIdea('~anthropic/single-ttl'), { apiUrl: server.base + '/api/v1' });
  const ttlBodies = server.posts.map(entry => entry.body);
  check('openrouter D7: ttl refused on a single-attempt job makes 2 requests and the second drops ttl, marks and reasoning', ttlMulti.content === 'OK' && ttlBodies.length === 2 && JSON.stringify(ttlBodies[0]).includes('"ttl":"1h"') && !JSON.stringify(ttlBodies[1]).includes('"ttl"') && !JSON.stringify(ttlBodies[1]).includes('cache_control') && !ttlBodies[1].reasoning);
  server.posts.length = 0;
  const ttlBad = await rejected(OpenRouter.stream(ttlIdea('~anthropic/single-ttl-bad'), { apiUrl: server.base + '/api/v1' }));
  check('openrouter D7: ttl refusals together stop at 2 requests and no third', ttlBad?.status === 400 && server.posts.length === 2);

  server.posts.length = 0;
  const chat = await OpenRouter.stream({ key: 'k', model: '~anthropic/chat', messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }], maxTokens: 40, thinking: 'levels', effort: 'low' }, { apiUrl: server.base + '/api/v1' });
  const chatBodies = server.posts.map(entry => entry.body);
  check('openrouter: chat keeps the upstream ttl-then-marks-then-thinking fallback', chat.content === 'OK' && chatBodies.length === 4 && !!chatBodies[0].reasoning && !!chatBodies[1].reasoning && !!chatBodies[2].reasoning && !chatBodies[3].reasoning && !chatBodies[3].cache_control);
 } finally { await server.close(); }
}

async function testOpenCode() {
 let rejectChat = true, rejectGemini = true;
 const server = await serve((_req, res, body, posts) => {
  const url = posts.at(-1).url;
  if (url.includes('/google/v1beta/')) {
   let model = '';
   try { model = decodeURIComponent(url.split('/models/')[1].split(':')[0]); } catch {}
   if (model === 'gemini-bad') return bad(res, 'Thinking is not supported');
   if (model === 'gemini-chat' && body.generationConfig?.thinkingConfig) return bad(res, 'Thinking is not supported');
   if (model === 'gemini-idea' && rejectGemini && body.generationConfig?.thinkingConfig) return bad(res, 'Thinking is not supported');
   return sseGemini(res);
  }
  if (body.model === 'oc-bad') return bad(res, 'reasoning_effort is not supported');
  if (body.model === 'oc-chat') {
   if (body.stream_options) return bad(res, 'stream_options is not supported');
   if (body.reasoning_effort !== undefined) return bad(res, 'reasoning_effort is not supported');
   return sseChat(res);
  }
  if (body.model === 'oc-idea') {
   if (rejectChat && body.stream_options) return bad(res, 'stream_options is not supported');
   return sseChat(res);
  }
  return sseChat(res);
 });
 try {
  const route = model => ({ kind: 'chat-completions', baseUrl: server.base + '/openai/v1', reasoningField: 'reasoning_content' });
  const idea = model => ({ provider: 'opencode', key: 'k', model, thinking: 'switch', effort: 'none', messages: [{ role: 'user', content: 'The records' }], maxTokens: 40, once: true, retries: false, route: route(model) });
  const answer = await OpenCode.stream(idea('oc-idea'));
  const bodies = server.posts.map(entry => entry.body);
  check('opencode chat: option rejected, ideas make 2 requests and drop stream_options and reasoning together', answer.content === 'OK' && bodies.length === 2 && !!bodies[0].stream_options && bodies[0].reasoning_effort === 'none' && bodies[1].stream_options === undefined && bodies[1].reasoning_effort === undefined);
  rejectChat = false;
  const again = await OpenCode.stream({ ...idea('oc-idea'), once: false, retries: true, effort: 'high' });
  check('opencode chat: idea refusals are not remembered against the chat request', again.content === 'OK' && !!server.posts.at(-1).body.stream_options && server.posts.at(-1).body.reasoning_effort === 'high');

  server.posts.length = 0;
  const persistent = await rejected(OpenCode.stream(idea('oc-bad')));
  check('opencode chat: repeated option refusals stop at 2 requests and no third', persistent?.status === 400 && server.posts.length === 2 && server.posts[0].body.stream_options !== undefined && server.posts[1].body.stream_options === undefined && server.posts[1].body.reasoning_effort === undefined);

  server.posts.length = 0;
  const chat = await OpenCode.stream({ provider: 'opencode', key: 'k', model: 'oc-chat', thinking: 'switch', effort: 'high', messages: [{ role: 'user', content: 'hi' }], maxTokens: 40, route: route('oc-chat') });
  const chatBodies = server.posts.map(entry => entry.body);
  check('opencode chat: chat keeps today\'s stream_options-then-reasoning fallback', chat.content === 'OK' && chatBodies.length === 3 && !!chatBodies[0].stream_options && chatBodies[0].reasoning_effort === 'high' && chatBodies[1].stream_options === undefined && chatBodies[1].reasoning_effort === 'high' && chatBodies[2].reasoning_effort === undefined);

  server.posts.length = 0;
  const gemRoute = model => ({ kind: 'generate-content', baseUrl: server.base + '/google/v1beta' });
  const gemIdea = model => ({ provider: 'opencode', key: 'k', model, thinking: 'switch', effort: 'none', messages: [{ role: 'user', content: 'The records' }], maxTokens: 40, once: true, retries: false, route: gemRoute(model) });
  const gem = await OpenCode.stream(gemIdea('gemini-idea'));
  const gemBodies = server.posts.map(entry => entry.body);
  check('opencode Gemini: option rejected, ideas make 2 requests and the second drops thinkingConfig', gem.content === 'OK' && gemBodies.length === 2 && gemBodies[0].generationConfig?.thinkingConfig?.thinkingBudget === 0 && gemBodies[1].generationConfig?.thinkingConfig === undefined);
  rejectGemini = false;
  const gemAgain = await OpenCode.stream({ ...gemIdea('gemini-idea'), thinking: 'levels', effort: 'high', once: false, retries: true });
  check('opencode Gemini: an idea refusal is not remembered against the chat request', gemAgain.content === 'OK' && server.posts.at(-1).body.generationConfig?.thinkingConfig?.thinkingLevel === 'HIGH');

  server.posts.length = 0;
  const gemBad = await rejected(OpenCode.stream(gemIdea('gemini-bad')));
  check('opencode Gemini: repeated option refusals stop at 2 requests and no third', gemBad?.status === 400 && server.posts.length === 2 && server.posts[0].body.generationConfig?.thinkingConfig !== undefined && server.posts[1].body.generationConfig?.thinkingConfig === undefined);

  server.posts.length = 0;
  const gemChat = await OpenCode.stream({ provider: 'opencode', key: 'k', model: 'gemini-chat', thinking: 'switch', effort: 'none', messages: [{ role: 'user', content: 'hi' }], maxTokens: 40, route: gemRoute('gemini-chat') });
  check('opencode Gemini: chat keeps today\'s fallback without thinkingConfig', gemChat.content === 'OK' && server.posts.length === 2 && server.posts[0].body.generationConfig?.thinkingConfig !== undefined && server.posts[1].body.generationConfig?.thinkingConfig === undefined);
 } finally { await server.close(); }
}

async function testOpenAI() {
 const server = await serve((req, res, body) => {
  const model = body.model;
  if (model === 'gpt-bad') return json(res, 400, { error: { code: 'unsupported_parameter', param: 'reasoning', message: 'Unsupported parameter: reasoning' } });
  if (model === 'gpt-chat') {
   if (body.reasoning?.summary !== undefined) return json(res, 400, { error: { code: 'unsupported_parameter', param: 'reasoning.summary', message: 'Unsupported parameter: reasoning.summary' } });
   if (body.include) return json(res, 400, { error: { code: 'unsupported_parameter', param: 'include', message: 'Unsupported parameter: include' } });
   return sseResponses(res);
  }
  if (model === 'gpt-summary' && body.reasoning?.summary !== undefined) return json(res, 400, { error: { code: 'unsupported_parameter', param: 'reasoning.summary', message: 'Unsupported parameter: reasoning.summary' } });
  if (model === 'gpt-invalid' && body.reasoning) return json(res, 400, { error: { code: 'invalid_value', param: 'reasoning.effort', message: 'Unsupported value for reasoning.effort' } });
  if ((model === 'gpt-idea' || model === 'gpt-chatgpt') && body.reasoning) return json(res, 400, { error: { code: 'unsupported_parameter', param: 'reasoning', message: 'Unsupported parameter: reasoning' } });
  return sseResponses(res);
 });
 try {
  const context = { apiUrl: server.base + '/api', codexUrl: server.base + '/codex', chatgpt: async () => ({ access: 'fixture', account: 'fixture' }), version: 'fixture' };
  const idea = model => ({ provider: 'openai', key: 'k', model, effort: 'none', thinking: 'levels', messages: [{ role: 'user', content: 'The records' }], maxTokens: 40, once: true, retries: false });
  const answer = await OpenAI.stream(idea('gpt-idea'), context);
  const bodies = server.posts.map(entry => entry.body);
  check('openai: option rejected, ideas make 2 requests and the second drops reasoning and include', answer.content === 'OK' && bodies.length === 2 && bodies[0].reasoning?.effort === 'none' && !!bodies[0].include && bodies[1].reasoning === undefined && bodies[1].include === undefined);

  server.posts.length = 0;
  const summary = await OpenAI.stream({ ...idea('gpt-summary'), effort: 'low' }, context);
  check('openai: a summary-only 400 still leaves the second send without any reasoning option', summary.content === 'OK' && server.posts.length === 2 && server.posts[0].body.reasoning?.summary === 'auto' && server.posts[1].body.reasoning === undefined && server.posts[1].body.include === undefined);

  server.posts.length = 0;
  const invalid = await OpenAI.stream(idea('gpt-invalid'), context);
  check('openai: a 400 naming the effort option gets one retry without reasoning options', invalid.content === 'OK' && server.posts.length === 2 && server.posts[0].body.reasoning?.effort === 'none' && server.posts[1].body.reasoning === undefined && server.posts[1].body.include === undefined);

  server.posts.length = 0;
  const persistent = await rejected(OpenAI.stream(idea('gpt-bad'), context));
  check('openai: repeated option refusals stop at 2 requests and no third', persistent?.status === 400 && server.posts.length === 2 && server.posts[0].body.reasoning?.effort === 'none' && server.posts[1].body.reasoning === undefined && server.posts[1].body.include === undefined);

  server.posts.length = 0;
  const chat = await OpenAI.stream({ provider: 'openai', key: 'k', model: 'gpt-chat', effort: 'high', thinking: 'levels', messages: [{ role: 'user', content: 'hi' }], maxTokens: 40 }, context);
  const chatBodies = server.posts.map(entry => entry.body);
  check('openai: chat keeps today\'s summary-then-include compatibility loop', chat.content === 'OK' && chatBodies.length === 3 && chatBodies[0].reasoning?.summary === 'auto' && !!chatBodies[0].include && chatBodies[1].reasoning?.summary === undefined && chatBodies[1].reasoning?.effort === 'high' && !!chatBodies[1].include && chatBodies[2].include === undefined);

  server.posts.length = 0;
  const chatgpt = await OpenAI.stream({ ...idea('gpt-chatgpt'), provider: 'chatgpt' }, context);
  check('openai: ChatGPT single-attempt option fallback also stops at 2 requests', chatgpt.content === 'OK' && server.posts.length === 2 && server.posts[1].url.includes('/codex/responses') && server.posts[1].body.reasoning === undefined && server.posts[1].body.include === undefined);
 } finally { await server.close(); }
}

async function testAnthropic() {
 let reject = true;
 const server = await serve((req, res, body) => {
  if (body.model === 'claude-bad') return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'thinking is not supported' } });
  if (body.model === 'claude-chat' && body.thinking?.type === 'disabled') return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'thinking is not supported' } });
  if (body.model === 'claude-idea' && reject && body.thinking) return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'thinking is not supported' } });
  if (body.model === 'claude-ttl' || body.model === 'claude-ttl-bad') {
   const text = JSON.stringify(body);
   if (body.model.endsWith('-bad')) return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'cache_control ttl is not supported' } });
   if (text.includes('"ttl":"1h"')) return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'cache_control ttl is not supported' } });
   if (body.thinking) return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'thinking is not supported' } });
   return sseAnthropic(res, body.model);
  }
  return sseAnthropic(res, body.model);
 });
 try {
  const baseURL = server.base + '/anthropic';
  const idea = model => ({ key: 'k', model, effort: 'none', thinking: 'adaptive', messages: [{ role: 'user', content: 'The records' }], maxTokens: 40, once: true, retries: false });
  const answer = await Anthropic.stream(idea('claude-idea'), { baseURL });
  const bodies = server.posts.map(entry => entry.body);
  check('anthropic: option rejected, ideas make 2 requests and the second drops thinking and output_config', answer.content === 'OK' && bodies.length === 2 && bodies[0].thinking?.type === 'disabled' && bodies[1].thinking === undefined && bodies[1].output_config === undefined);
  reject = false;
  const again = await Anthropic.stream({ ...idea('claude-idea'), once: false, retries: true }, { baseURL });
  check('anthropic: an idea refusal is not remembered against the chat request', again.content === 'OK' && server.posts.at(-1).body.thinking?.type === 'disabled');

  server.posts.length = 0;
  const persistent = await rejected(Anthropic.stream(idea('claude-bad'), { baseURL }));
  check('anthropic: repeated option refusals stop at 2 requests and no third', persistent?.status === 400 && server.posts.length === 2 && server.posts[0].body.thinking?.type === 'disabled' && server.posts[1].body.thinking === undefined && server.posts[1].body.output_config === undefined);

  server.posts.length = 0;
  const ttlIdea = model => ({ key: 'k', model, effort: 'none', thinking: 'adaptive', messages: [{ role: 'user', content: 'The records' }], maxTokens: 40, retries: false });
  const ttlAnswer = await Anthropic.stream(ttlIdea('claude-ttl'), { baseURL });
  const ttlBodies = server.posts.map(entry => entry.body);
  check('anthropic D7: ttl refused on a single-attempt job makes 2 requests and the second drops ttl and thinking', ttlAnswer.content === 'OK' && ttlBodies.length === 2 && JSON.stringify(ttlBodies[0]).includes('"ttl":"1h"') && !JSON.stringify(ttlBodies[1]).includes('"ttl"') && ttlBodies[1].thinking === undefined);
  server.posts.length = 0;
  const ttlBad = await rejected(Anthropic.stream(ttlIdea('claude-ttl-bad'), { baseURL }));
  check('anthropic D7: ttl refusals together stop at 2 requests and no third', ttlBad?.status === 400 && server.posts.length === 2);

  server.posts.length = 0;
  const chat = await Anthropic.stream({ key: 'k', model: 'claude-chat', effort: 'none', thinking: 'adaptive', messages: [{ role: 'user', content: 'hi' }], maxTokens: 40 }, { baseURL, allowFallbacks: false });
  const chatBodies = server.posts.map(entry => entry.body);
  check('anthropic: chat keeps today\'s quiet-step fallback to adaptive low effort', chat.content === 'OK' && chatBodies.length === 2 && chatBodies[0].thinking?.type === 'disabled' && chatBodies[1].thinking?.type === 'adaptive' && chatBodies[1].output_config?.effort === 'low');
 } finally { await server.close(); }
}

async function testXaiGrok() {
 // Grok (xAI Responses behind OpenAI.stream): an idea whose token is refused (401) and whose reasoning option would be
 // refused too gets at most two sends, the second with no optional options; ordinary chat keeps its usual token renewal.
 let expireOnce = true, rejectReasoning = true, expireAt = 0, seen = 0;
 const server = await serve((req, res, body) => {
  if (req.url.endsWith('/responses')) {
   seen++;
   if (expireOnce || (expireAt && seen === expireAt)) { expireOnce = false; return json(res, 401, { code: 'unauthenticated', error: 'Token expired' }); }
   if (rejectReasoning && body.reasoning !== undefined) return json(res, 400, { error: { type: 'invalid_request_error', message: 'Unsupported parameter: reasoning effort is not supported' } });
   return sseResponses(res);
  }
  return json(res, 404, { error: { message: 'unexpected' } });
 });
 const realFetch = globalThis.fetch, API = 'https://api.x.ai/v1';
 globalThis.fetch = (url, init) => { const text = String(url?.url || url); return text.startsWith(API) ? realFetch(server.base + text.slice(API.length), init) : realFetch(url, init); };
 try {
  const messages = [{ role: 'system', content: 'sys' }, { role: 'user', content: 'The records' }];
  const tokens = [];
  const context = { signal: AbortSignal.timeout(8000), version: '1.6.10', grok: async stale => { tokens.push(stale || ''); return { access: stale ? 'qa-new' : 'qa-old' }; } };
  const idea = await Xai.stream({ provider: 'grok', model: 'grok-9', thinking: 'levels', effort: 'low', messages, maxTokens: 64, once: true, retries: false }, context);
  const ideaBodies = server.posts.map(entry => entry.body);
  check('grok D7: 401 and a refused reasoning option together make 2 sends, the second without reasoning or include', idea.content === 'OK' && ideaBodies.length === 2 && ideaBodies[0].reasoning?.effort === 'low' && ideaBodies[0].include !== undefined && ideaBodies[1].reasoning === undefined && ideaBodies[1].include === undefined);
  check('grok D7: the second send is the renewed token', tokens.length === 2 && tokens[1] === 'qa-old');

  server.posts.length = 0;
  rejectReasoning = false;
  const chat = await Xai.stream({ provider: 'grok', model: 'grok-9', thinking: 'levels', effort: 'low', messages, maxTokens: 64 }, context);
  const chatBody = server.posts[0]?.body || {};
  check('grok D7: ordinary Chat works as usual after the idea, with its reasoning level', chat.content === 'OK' && server.posts.length === 1 && chatBody.reasoning?.effort === 'low');

  server.posts.length = 0;
  expireOnce = true;
  const renew = await Xai.stream({ provider: 'grok', model: 'grok-9', thinking: 'levels', effort: 'low', messages, maxTokens: 64 }, context);
  check('grok D7: ordinary Chat still renews a refused token and keeps its reasoning level', renew.content === 'OK' && server.posts.length === 2 && server.posts[1].body.reasoning?.effort === 'low');

  // A refused reasoning option first, then a refused token on the compatibility send: two sends in all, then it stops.
  server.posts.length = 0; seen = 0; expireOnce = false; rejectReasoning = true; expireAt = 2;
  let stopped = null;
  try { await Xai.stream({ provider: 'grok', model: 'grok-9', thinking: 'levels', effort: 'low', messages, maxTokens: 64, once: true, retries: false }, context); }
  catch (cause) { stopped = cause; }
  check('grok D7: a refused option and a refused token together still stop at 2 sends', stopped?.status === 401 && server.posts.length === 2 && server.posts[0].body.reasoning?.effort === 'low' && server.posts[1].body.reasoning === undefined && server.posts[1].body.include === undefined);
 } finally { globalThis.fetch = realFetch; await server.close(); }
}

(async () => {
 await testLocal();
 await testOpenRouter();
 await testOpenCode();
 await testOpenAI();
 await testAnthropic();
 await testXaiGrok();
 console.log(`\n${count} checks passed`);
})().catch(error => { console.error(error); process.exitCode = 1; });
