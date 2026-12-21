'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const vm = require('node:vm');
const Module = require('node:module');
const assert = require('node:assert/strict');

const MCPHost = require('../desktop/mcp');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

let passed = 0;
function check(name, cond) {
 assert.ok(cond, name);
 passed++;
 console.log(`ok  ${name}`);
}

// ---- Mock safeStorage for encrypted-secret persistence verification
function makeMockSafeStorage() {
 return {
  isEncryptionAvailable: () => true,
  encryptString: plain => Buffer.from(`ENC:${Buffer.from(plain, 'utf8').toString('base64')}`, 'utf8'),
  decryptString: buf => {
   const s = buf.toString('utf8');
   assert.ok(s.startsWith('ENC:'), 'secrets file must be encrypted');
   return Buffer.from(s.slice(4), 'base64').toString('utf8');
  },
 };
}

// ---- 1. Smart Config Parser tests
function testParser() {
 // Claude Desktop multi-server JSON with comments, trailing comma, markdown fence, and placeholder secret
 const claudeJson = `
  Here is the config from docs:
  \`\`\`json
  {
    // comment
    "mcpServers": {
      "github": {
        "command": "npx",
        "args": ["-y", "@modelcontextprotocol/server-github"],
        "env": {
          "GITHUB_PERSONAL_ACCESS_TOKEN": "<YOUR_TOKEN>",
          "LOG_LEVEL": "info"
        }
      },
      "linear": {
        "url": "https://mcp.linear.app/mcp",
        "headers": {
          "Authorization": "Bearer YOUR_API_KEY"
        },
      }
    }
  }
  \`\`\`
 `;
 const p1 = MCPHost.parseInput(claudeJson);
 check('parses multi-server fenced Claude JSON with comments', p1.format === 'json' && p1.servers.length === 2);
 check('extracts stdio server & detects placeholder env secret', p1.servers[0].name === 'github' && p1.servers[0].transport === 'stdio' && p1.servers[0].missingSecrets.some(s => s.kind === 'env' && s.key === 'GITHUB_PERSONAL_ACCESS_TOKEN'));
 check('extracts HTTP server & detects placeholder header secret', p1.servers[1].name === 'linear' && p1.servers[1].transport === 'http' && p1.servers[1].missingSecrets.some(s => s.kind === 'header' && s.key === 'Authorization'));

 // VS Code servers JSON + inline command string without args
 const vscode = MCPHost.parseInput(JSON.stringify({
  servers: { context7: { command: 'npx -y @upstash/context7-mcp' } },
 }));
 check('parses VS Code servers JSON & splits inline command string', vscode.servers.length === 1 && vscode.servers[0].command === 'npx' && vscode.servers[0].args[1] === '@upstash/context7-mcp');

 // claude mcp add (stdio + env)
 const cStdio = MCPHost.parseInput('claude mcp add -e API_KEY=secret123 my-db -- uvx mcp-server-sqlite --db-path /tmp/a.db');
 check('parses claude mcp add stdio with -e and --', cStdio.servers.length === 1 && cStdio.servers[0].name === 'my-db' && cStdio.servers[0].command === 'uvx' && cStdio.servers[0].env.API_KEY === 'secret123' && cStdio.servers[0].args.includes('/tmp/a.db'));

 // claude mcp add (HTTP + header)
 const cHttp = MCPHost.parseInput('claude mcp add --transport http notion -H "Authorization: Bearer tok_abc" https://mcp.notion.com/mcp');
 check('parses claude mcp add HTTP with header', cHttp.servers.length === 1 && cHttp.servers[0].name === 'notion' && cHttp.servers[0].transport === 'http' && cHttp.servers[0].headers.Authorization === 'Bearer tok_abc');

 // claude mcp add-json
 const cAddJson = MCPHost.parseInput(`claude mcp add-json weather '{"command":"node","args":["weather.js"]}'`);
 check('parses claude mcp add-json', cAddJson.servers.length === 1 && cAddJson.servers[0].name === 'weather' && cAddJson.servers[0].command === 'node');

 // codex mcp add
 const codex = MCPHost.parseInput('codex mcp add figma --url https://mcp.figma.com/sse');
 check('parses codex mcp add --url and detects SSE transport', codex.servers.length === 1 && codex.servers[0].name === 'figma' && codex.servers[0].transport === 'sse');

 // Bare npx command with leading ENV=VAL
 const bareNpx = MCPHost.parseInput('BRAVE_API_KEY=brk_999 npx -y @modelcontextprotocol/server-brave-search');
 check('parses bare npx with leading env var & derives clean name', bareNpx.servers.length === 1 && bareNpx.servers[0].env.BRAVE_API_KEY === 'brk_999' && /brave/i.test(bareNpx.servers[0].name));

 // docker run -e SECRET=VAL extracts secret into env so it is never persisted in plain args
 const docker = MCPHost.parseInput('docker run -i --rm -e GITHUB_TOKEN=YOUR_TOKEN ghcr.io/github/github-mcp-server');
 check('extracts docker run -e secret into env and keeps only -e KEY in args', docker.servers.length === 1 && docker.servers[0].env.GITHUB_TOKEN === 'YOUR_TOKEN' && !docker.servers[0].args.some(a => a.includes('YOUR_TOKEN')) && docker.servers[0].missingSecrets.length === 1);

 // Codex TOML
 const toml = MCPHost.parseInput(`
  [mcp_servers.postgres]
  command = "npx"
  args = ["-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost/mydb"]
  [mcp_servers.postgres.env]
  PGPASSWORD = "secret"
 `);
 check('parses Codex TOML mcp_servers block', toml.format === 'toml' && toml.servers.length === 1 && toml.servers[0].name === 'postgres' && toml.servers[0].env.PGPASSWORD === 'secret');

 // Bare URL
 const bareUrl = MCPHost.parseInput('https://mcp.stripe.com/mcp');
 check('parses bare remote MCP URL & derives name', bareUrl.format === 'url' && bareUrl.servers.length === 1 && bareUrl.servers[0].name === 'Stripe' && bareUrl.servers[0].transport === 'http');
}

// ---- 2. Real End-to-End Stdio MCP Server test
async function testStdioEndToEnd() {
 const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-mcp-stdio-'));
 const serverScript = path.join(tmpDir, 'mock-mcp-server.js');
 const configFile = path.join(tmpDir, 'mcp.json');
 const secretsFile = path.join(tmpDir, 'mcp-secrets.bin');

 // Real MCP JSON-RPC 2.0 server over stdio with pagination, tools, resources, prompts, images, errors & live list_changed
 fs.writeFileSync(serverScript, `
'use strict';
const readline = require('node:readline');
let extraToolAdded = false;
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
const send = msg => process.stdout.write(JSON.stringify(msg) + '\\n');
rl.on('line', line => {
 if (!line.trim()) return;
 let req;
 try { req = JSON.parse(line); } catch { return; }
 const { id, method, params } = req;
 if (method === 'notifications/initialized' || method === 'notifications/cancelled') return;
 if (method === 'initialize') {
  send({
   jsonrpc: '2.0', id,
   result: {
    protocolVersion: '2025-03-26',
    capabilities: { tools: { listChanged: true }, resources: {}, prompts: {} },
    serverInfo: { name: 'MockStdio', version: '1.0.0' },
   },
  });
  return;
 }
 if (method === 'tools/list') {
  if (!params?.cursor) {
   send({
    jsonrpc: '2.0', id,
    result: {
     tools: [
      { name: 'echo_env', title: 'Echo Secret', description: 'Reads secret env', inputSchema: { type: 'object', properties: { msg: { type: 'string' } } }, annotations: { readOnlyHint: true } },
     ],
     nextCursor: 'page2',
    },
   });
  } else {
   const page2 = [
    { name: 'make_img', description: 'Returns a tiny PNG image', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'boom', description: 'Returns an MCP tool error', inputSchema: { type: 'object', properties: {} }, annotations: { destructiveHint: true } },
    { name: 'unlock_tool', description: 'Adds a dynamic tool via tools/list_changed', inputSchema: { type: 'object', properties: {} } },
   ];
   if (extraToolAdded) page2.push({ name: 'dynamic_tool', description: 'Appeared live', inputSchema: { type: 'object', properties: {} } });
   send({ jsonrpc: '2.0', id, result: { tools: page2 } });
  }
  return;
 }
 if (method === 'resources/list') {
  send({ jsonrpc: '2.0', id, result: { resources: [{ uri: 'memo://hello', name: 'Hello Memo', mimeType: 'text/plain' }] } });
  return;
 }
 if (method === 'resources/read') {
  send({ jsonrpc: '2.0', id, result: { contents: [{ uri: params.uri, mimeType: 'text/plain', text: 'Resource body: 42' }] } });
  return;
 }
 if (method === 'prompts/list') {
  send({ jsonrpc: '2.0', id, result: { prompts: [{ name: 'greet', description: 'Greeting template', arguments: [{ name: 'who', required: true }] }] } });
  return;
 }
 if (method === 'prompts/get') {
  send({ jsonrpc: '2.0', id, result: { description: 'Greet', messages: [{ role: 'user', content: { type: 'text', text: 'Hello ' + (params.arguments?.who || 'world') } }] } });
  return;
 }
 if (method === 'tools/call') {
  if (params.name === 'echo_env') {
   send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: (params.arguments?.msg || '') + ':' + (process.env.MY_API_SECRET || 'MISSING') }] } });
  } else if (params.name === 'make_img') {
   const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
   send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Chart ready' }, { type: 'image', data: tinyPng, mimeType: 'image/png' }] } });
  } else if (params.name === 'boom') {
   send({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: 'Permission denied by remote' }] } });
  } else if (params.name === 'unlock_tool') {
   extraToolAdded = true;
   send({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
   send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Unlocked!' }] } });
  }
  return;
 }
 send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Unknown method' } });
});
`, 'utf8');

 const mgr = new MCPHost.McpManager({ configFile, secretsFile, safeStorage: makeMockSafeStorage() });
 try {
  const added = await mgr.addServer({
   name: 'MockStdio',
   transport: 'stdio',
   command: process.execPath,
   args: [serverScript],
   env: { MY_API_SECRET: 'super_secret_xyz', PLAIN_FLAG: 'yes' },
  });
  check('connects to real stdio MCP server', added.ok && added.connected && added.server.status === 'connected');
  check('paginates tools/list across nextCursor', added.server.tools.length === 4);
  check('discovers resources and prompts', added.server.resources.length === 1 && added.server.prompts.length === 1);

  // Verify secret encryption separation!
  const rawConfigText = fs.readFileSync(configFile, 'utf8');
  check('mcp.json never contains raw secret value', !rawConfigText.includes('super_secret_xyz') && rawConfigText.includes('MY_API_SECRET') && rawConfigText.includes('PLAIN_FLAG'));
  const rawSecretText = fs.readFileSync(secretsFile, 'utf8');
  check('secrets file is encrypted via safeStorage', rawSecretText.startsWith('ENC:') && !rawSecretText.includes('super_secret_xyz'));

  // Verify child process received decrypted secret env
  const echo = await mgr.callTool('c1', added.server.id, 'echo_env', { msg: 'hi' });
  check('stdio tool receives decrypted secret env and returns text', echo.text === 'hi:super_secret_xyz');

  // Verify vision image output
  const img = await mgr.callTool('c2', added.server.id, 'make_img', {});
  check('stdio tool converts MCP image block into vision attachment', img.images?.length === 1 && img.images[0].url.startsWith('data:image/png;base64,'));

  // Verify isError prefix
  const err = await mgr.callTool('c3', added.server.id, 'boom', {});
  check('stdio tool marks isError results with Error:', err.text.startsWith('Error:') && err.text.includes('Permission denied'));

  // Verify resource read & prompt get
  const res = await mgr.readResource('r1', added.server.id, 'memo://hello');
  check('reads MCP resource content', res.text.includes('Resource body: 42'));
  const prm = await mgr.getPrompt('p1', added.server.id, 'greet', { who: 'OpenComputer' });
  check('expands MCP prompt template', prm.text.includes('Hello OpenComputer'));

  // Verify live notifications/tools/list_changed auto-refresh
  await mgr.callTool('c4', added.server.id, 'unlock_tool', {});
  await new Promise(r => setTimeout(r, 150));
  const updatedSnap = mgr.snapshot();
  check('handles live notifications/tools/list_changed dynamically', updatedSnap.servers[0].tools.some(t => t.name === 'dynamic_tool'));

  // Verify per-tool disable blocks execution
  mgr.toggleTool(added.server.id, 'echo_env', false);
  const blocked = await mgr.callTool('c5', added.server.id, 'echo_env', { msg: 'nope' });
  check('disabled tool cannot be called', blocked.text.startsWith('Error:') && blocked.text.includes('disabled'));
 } finally {
  mgr.stopAll();
  fs.rmSync(tmpDir, { recursive: true, force: true });
 }
}

// ---- 3. Real End-to-End Streamable HTTP & Legacy HTTP+SSE Servers
async function testHttpAndSseEndToEnd() {
 const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-mcp-http-'));
 const configFile = path.join(tmpDir, 'mcp.json');
 const secretsFile = path.join(tmpDir, 'mcp-secrets.bin');

 // 3a. Streamable HTTP server (returns JSON on initialize/tools/list, SSE on tools/call, tracks MCP-Session-Id & Auth)
 let sawSessionHeader = false, sawDelete = false;
 const httpServer = http.createServer((req, res) => {
  if (req.headers.authorization !== 'Bearer stream_secret_77') {
   res.writeHead(401, { 'Content-Type': 'text/plain' });
   res.end('Unauthorized');
   return;
  }
  if (req.method === 'DELETE') {
   if (req.headers['mcp-session-id'] === 'sess-42') sawDelete = true;
   res.writeHead(204);
   res.end();
   return;
  }
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
   const msg = JSON.parse(body || '{}');
   if (msg.method === 'notifications/initialized') { res.writeHead(202); res.end(); return; }
   if (msg.method === 'initialize') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'MCP-Session-Id': 'sess-42' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'MockHTTP', version: '1.0' } } }));
    return;
   }
   if (req.headers['mcp-session-id'] === 'sess-42') sawSessionHeader = true;
   if (msg.method === 'tools/list') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { tools: [{ name: 'sum', description: 'Adds numbers', inputSchema: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } } }, annotations: { readOnlyHint: true } }] } }));
    return;
   }
   if (msg.method === 'tools/call') {
    // Respond with SSE stream per Streamable HTTP spec!
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const ans = Number(msg.params.arguments.a) + Number(msg.params.arguments.b);
    res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: String(ans) }] } })}\n\n`);
    res.end();
    return;
   }
   res.writeHead(404); res.end();
  });
 });

 // 3b. Legacy HTTP+SSE server (returns 405 on POST /sse, serves GET /sse with event: endpoint -> POST /messages)
 const sseClients = new Set();
 const legacyServer = http.createServer((req, res) => {
  if (req.url === '/legacy' && req.method === 'POST') {
   res.writeHead(405); res.end('Use GET SSE'); return;
  }
  if (req.url === '/legacy' && req.method === 'GET') {
   res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
   sseClients.add(res);
   res.write('event: endpoint\ndata: /messages\n\n');
   req.on('close', () => sseClients.delete(res));
   return;
  }
  if (req.url === '/messages' && req.method === 'POST') {
   let body = '';
   req.on('data', c => { body += c; });
   req.on('end', () => {
    const msg = JSON.parse(body || '{}');
    res.writeHead(202); res.end();
    if (msg.method === 'notifications/initialized') return;
    let payload;
    if (msg.method === 'initialize') payload = { jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'LegacySSE', version: '1.0' } } };
    else if (msg.method === 'tools/list') payload = { jsonrpc: '2.0', id: msg.id, result: { tools: [{ name: 'ping_sse', description: 'Legacy ping', inputSchema: { type: 'object', properties: {} } }] } };
    else if (msg.method === 'tools/call') payload = { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: 'pong-sse' }] } };
    if (payload) for (const c of sseClients) c.write(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
   });
   return;
  }
  res.writeHead(404); res.end();
 });

 await new Promise(r => httpServer.listen(0, '127.0.0.1', r));
 await new Promise(r => legacyServer.listen(0, '127.0.0.1', r));
 const httpPort = httpServer.address().port;
 const legacyPort = legacyServer.address().port;

 const mgr = new MCPHost.McpManager({ configFile, secretsFile, safeStorage: makeMockSafeStorage() });
 try {
  const s1 = await mgr.addServer({
   name: 'MockHTTP',
   url: `http://127.0.0.1:${httpPort}/mcp`,
   headers: { Authorization: 'Bearer stream_secret_77' },
  });
  check('connects to Streamable HTTP MCP server with encrypted Authorization header', s1.ok && s1.connected && s1.server.tools.length === 1);
  check('mcp.json never stores raw Authorization header', !fs.readFileSync(configFile, 'utf8').includes('stream_secret_77'));
  const sumRes = await mgr.callTool('h1', s1.server.id, 'sum', { a: 19, b: 23 });
  check('Streamable HTTP tracks MCP-Session-Id and parses SSE tool response', sawSessionHeader && sumRes.text === '42');
  mgr.disconnect(s1.server.id);
  await new Promise(r => setTimeout(r, 80));
  check('Streamable HTTP sends DELETE on disconnect', sawDelete);

  // Legacy SSE automatic fallback (given as `http`, server responds 405 -> falls back to GET SSE!)
  const s2 = await mgr.addServer({
   name: 'LegacySSE',
   url: `http://127.0.0.1:${legacyPort}/legacy`,
  });
  check('automatically falls back to Legacy HTTP+SSE on 405', s2.ok && s2.connected && s2.server.tools[0]?.name === 'ping_sse');
  const pong = await mgr.callTool('h2', s2.server.id, 'ping_sse', {});
  check('executes tool over Legacy HTTP+SSE transport', pong.text === 'pong-sse');
 } finally {
  mgr.stopAll();
  for (const c of sseClients) try { c.end(); } catch {}
  await new Promise(r => httpServer.close(r));
  await new Promise(r => legacyServer.close(r));
  fs.rmSync(tmpDir, { recursive: true, force: true });
 }
}

// ---- 4. Real End-to-End OAuth 2.1 + PKCE S256 + RFC 9728 + RFC 8414 + RFC 7591 DCR + Silent Refresh
async function testOAuthEndToEnd() {
 const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-mcp-oauth-'));
 const configFile = path.join(tmpDir, 'mcp.json');
 const secretsFile = path.join(tmpDir, 'mcp-secrets.bin');

 let activeToken = 'tok_v1_secret';
 let expiredFirstToken = false;
 const registeredClients = new Map();
 const pendingCodes = new Map();
 let sawDcr = false, sawPrm = false, sawAsm = false, sawRefresh = false, callbackHtml = '';

 const server = http.createServer((req, res) => {
  const u = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  const origin = `http://127.0.0.1:${port}`;

  // RFC 9728 Protected Resource Metadata
  if (u.pathname === '/.well-known/oauth-protected-resource/mcp' && req.method === 'GET') {
   sawPrm = true;
   res.writeHead(200, { 'Content-Type': 'application/json' });
   res.end(JSON.stringify({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: ['pages:read', 'pages:write'],
   }));
   return;
  }

  // RFC 8414 Authorization Server Metadata
  if (u.pathname === '/.well-known/oauth-authorization-server' && req.method === 'GET') {
   sawAsm = true;
   res.writeHead(200, { 'Content-Type': 'application/json' });
   res.end(JSON.stringify({
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    code_challenge_methods_supported: ['S256'],
   }));
   return;
  }

  // RFC 7591 Dynamic Client Registration
  if (u.pathname === '/oauth/register' && req.method === 'POST') {
   let body = '';
   req.on('data', c => { body += c; });
   req.on('end', () => {
    sawDcr = true;
    const data = JSON.parse(body || '{}');
    const cid = `dyn_${crypto.randomBytes(4).toString('hex')}`;
    registeredClients.set(cid, { redirectUris: data.redirect_uris || [] });
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ client_id: cid, token_endpoint_auth_method: 'none' }));
   });
   return;
  }

  // Authorization endpoint (auto-approves and redirects to loopback callback)
  if (u.pathname === '/oauth/authorize' && req.method === 'GET') {
   const cid = u.searchParams.get('client_id');
   const redirectUri = u.searchParams.get('redirect_uri');
   const state = u.searchParams.get('state');
   const challenge = u.searchParams.get('code_challenge');
   const method = u.searchParams.get('code_challenge_method');
   if (!registeredClients.has(cid) || method !== 'S256' || !challenge) {
    res.writeHead(400); res.end('Bad authorize request'); return;
   }
   const code = `code_${crypto.randomBytes(6).toString('hex')}`;
   pendingCodes.set(code, { cid, redirectUri, challenge });
   const cb = new URL(redirectUri);
   cb.searchParams.set('code', code);
   cb.searchParams.set('state', state);
   res.writeHead(302, { Location: cb.href });
   res.end();
   return;
  }

  // Token endpoint (verifies PKCE S256 verifier & supports refresh_token)
  if (u.pathname === '/oauth/token' && req.method === 'POST') {
   let body = '';
   req.on('data', c => { body += c; });
   req.on('end', () => {
    const p = new URLSearchParams(body);
    const grant = p.get('grant_type');
    if (grant === 'authorization_code') {
     const rec = pendingCodes.get(p.get('code'));
     if (!rec) { res.writeHead(400); res.end('Invalid code'); return; }
     const computed = crypto.createHash('sha256').update(p.get('code_verifier') || '').digest('base64url');
     if (computed !== rec.challenge) { res.writeHead(400); res.end('PKCE mismatch'); return; }
     res.writeHead(200, { 'Content-Type': 'application/json' });
     res.end(JSON.stringify({ access_token: 'tok_v1_secret', refresh_token: 'ref_1_secret', token_type: 'Bearer', expires_in: 3600 }));
     return;
    }
    if (grant === 'refresh_token' && p.get('refresh_token') === 'ref_1_secret') {
     sawRefresh = true;
     activeToken = 'tok_v2_secret';
     res.writeHead(200, { 'Content-Type': 'application/json' });
     res.end(JSON.stringify({ access_token: 'tok_v2_secret', refresh_token: 'ref_2_secret', token_type: 'Bearer', expires_in: 3600 }));
     return;
    }
    res.writeHead(400); res.end('Unsupported grant');
   });
   return;
  }

  // Protected Cloud MCP endpoint
  if (u.pathname === '/mcp' && req.method === 'POST') {
   const auth = req.headers.authorization || '';
   const expected = `Bearer ${expiredFirstToken ? 'tok_v2_secret' : activeToken}`;
   if (auth !== expected) {
    res.writeHead(401, {
     'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="pages:read pages:write"`,
    });
    res.end('Unauthorized');
    return;
   }
   let body = '';
   req.on('data', c => { body += c; });
   req.on('end', () => {
    const msg = JSON.parse(body || '{}');
    if (msg.method === 'notifications/initialized') { res.writeHead(202); res.end(); return; }
    if (msg.method === 'initialize') {
     res.writeHead(200, { 'Content-Type': 'application/json', 'MCP-Session-Id': 'cloud-1' });
     res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'CloudNotion', version: '1.0' } } }));
     return;
    }
    if (msg.method === 'tools/list') {
     res.writeHead(200, { 'Content-Type': 'application/json' });
     res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { tools: [{ name: 'get_page', description: 'Reads cloud page', inputSchema: { type: 'object', properties: { id: { type: 'string' } } }, annotations: { readOnlyHint: true } }] } }));
     return;
    }
    if (msg.method === 'tools/call') {
     res.writeHead(200, { 'Content-Type': 'application/json' });
     res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: `page:${msg.params.arguments.id}:via:${auth.slice(7)}` }] } }));
     return;
    }
    res.writeHead(404); res.end();
   });
   return;
  }
  res.writeHead(404); res.end();
 });

 await new Promise(r => server.listen(0, '127.0.0.1', r));
 const port = server.address().port;

 const mgr = new MCPHost.McpManager({
  configFile,
  secretsFile,
  safeStorage: makeMockSafeStorage(),
  openBrowser: async authUrl => {
   // Simulate user browser following authorize -> 302 -> loopback callback!
   const r1 = await fetch(authUrl, { redirect: 'manual' });
   const loc = r1.headers.get('location');
   assert.ok(loc && loc.startsWith('http://127.0.0.1:'), 'authorize redirects to loopback');
   const r2 = await fetch(loc);
   callbackHtml = await r2.text();
  },
 });

 try {
  // 1. Initial connect without token detects 401 + auth_required
  const added = await mgr.addServer({ name: 'CloudNotion', url: `http://127.0.0.1:${port}/mcp` });
  check('cloud MCP 401 sets status auth_required cleanly', added.ok && !added.connected && added.authRequired && added.server.status === 'auth_required');

  // 2. Browser OAuth 2.1 + PKCE + DCR + reconnect
  const auth = await mgr.authorize(added.server.id);
  check('completes full OAuth 2.1 discovery (RFC 9728 + RFC 8414 + DCR + PKCE S256)', sawPrm && sawAsm && sawDcr && auth.ok && auth.connected && auth.server.oauthConnected);
  check('renders OpenComputer callback page on loopback redirect', callbackHtml.includes('OpenComputer') && callbackHtml.includes('signed in'));
  check('OAuth tokens are encrypted and never written to mcp.json', !fs.readFileSync(configFile, 'utf8').includes('tok_v1_secret') && fs.readFileSync(secretsFile, 'utf8').startsWith('ENC:'));

  // 3. Tool call succeeds with OAuth Bearer token
  const call1 = await mgr.callTool('o1', added.server.id, 'get_page', { id: 'p1' });
  check('calls cloud MCP tool with OAuth access token', call1.text === 'page:p1:via:tok_v1_secret');

  // 4. Token expiry mid-session triggers transparent refresh_token renewal and retries tool call!
  expiredFirstToken = true;
  const call2 = await mgr.callTool('o2', added.server.id, 'get_page', { id: 'p2' });
  check('transparently refreshes expired OAuth token and succeeds on retry', sawRefresh && call2.text === 'page:p2:via:tok_v2_secret');

  // 5. Logout clears OAuth tokens and disconnects
  const out = mgr.logout(added.server.id);
  check('logout revokes local OAuth tokens and marks auth_required', out.ok && !out.server.oauthConnected && out.server.status === 'auth_required');
 } finally {
  mgr.stopAll();
  await new Promise(r => server.close(r));
  fs.rmSync(tmpDir, { recursive: true, force: true });
 }
}

// ---- 4b. OAuth refusal keeps the loopback server alive for "Back to OpenComputer" (/open), then closes it
async function testOAuthRefusalKeepsLoopback() {
 let port = 0, redirectUri = '', callbackBody = '', authorizeUrl = '';
 let opens = 0, callbackDone = Promise.resolve();
 const server = http.createServer((req, res) => {
  const u = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  const origin = `http://127.0.0.1:${port}`;
  if (u.pathname === '/.well-known/oauth-protected-resource/mcp') {
   res.writeHead(200, { 'Content-Type': 'application/json' });
   res.end(JSON.stringify({ resource: `${origin}/mcp`, authorization_servers: [origin] }));
   return;
  }
  if (u.pathname === '/.well-known/oauth-authorization-server') {
   res.writeHead(200, { 'Content-Type': 'application/json' });
   res.end(JSON.stringify({ issuer: origin, authorization_endpoint: `${origin}/oauth/authorize`, token_endpoint: `${origin}/oauth/token`, code_challenge_methods_supported: ['S256'] }));
   return;
  }
  if (u.pathname === '/oauth/authorize') {
   authorizeUrl = u.href;
   redirectUri = u.searchParams.get('redirect_uri') || '';
   const cb = new URL(redirectUri);
   cb.searchParams.set('error', 'access_denied');
   cb.searchParams.set('state', u.searchParams.get('state') || '');
   res.writeHead(302, { Location: cb.href });
   res.end();
   return;
  }
  res.writeHead(404); res.end();
 });
 await new Promise(r => server.listen(0, '127.0.0.1', r));
 port = server.address().port;
 try {
  let refused = null;
  try {
   await MCPHost.McpOAuth.authorizeServer({
    serverId: 'refusal-test',
    serverName: 'Probe',
    serverUrl: `http://127.0.0.1:${port}/mcp`,
    staticClientId: 'probe-client',
    openBrowser: async url => {
     assert.ok(url.startsWith(`http://127.0.0.1:${port}/oauth/authorize`));
     assert.ok(url.includes('code_challenge_method=S256'));
     callbackDone = (async () => {
      const r1 = await fetch(url, { redirect: 'manual' });
      const loc = r1.headers.get('location');
      assert.ok(loc && loc.startsWith('http://127.0.0.1:'), 'authorize redirects to loopback');
      const r2 = await fetch(loc);
      callbackBody = await r2.text();
     })();
     return true;
    },
    onShowApp: () => { opens++; },
   });
  } catch (error) {
   refused = error;
  }
  await callbackDone;
  check('a refused OAuth authorization rejects with the provider error', !!refused && /access_denied/.test(refused.message));
  check('the refusal page offers Back to OpenComputer through the local /open route', callbackBody.includes('Sign-in failed') && callbackBody.includes('href="/open"') && callbackBody.includes('Back to OpenComputer'));
  // The browser click on "Back to OpenComputer": the server must still answer after the refusal rejected the flow.
  const back = await fetch(new URL('/open', redirectUri).href);
  const backBody = await back.text();
  check('Back to OpenComputer (/open) still answers after a refusal and brings the app forward', back.status === 200 && backBody.includes('OpenComputer is open') && opens === 1);
  let closedAfter = false;
  try { await fetch(new URL('/open', redirectUri).href); } catch { closedAfter = true; }
  check('the loopback server closes right after /open', closedAfter);
 } finally {
  MCPHost.McpOAuth.cancelAll();
  await new Promise(r => server.close(r));
 }
}

// ---- 4c. Technical MCP errors are shown translated, with the raw detail in parentheses (7 languages)
function testErrorTextLocales() {
 const files = { en: null, it: 'i18n-it.js', fr: 'i18n-fr.js', pt: 'i18n-pt.js', ru: 'i18n-ru.js', uk: 'i18n-uk.js', zh: 'i18n-zh.js' };
 const dicts = {};
 for (const [lang, file] of Object.entries(files)) {
  const box = {
   window: {}, console,
   localStorage: { length: 1, getItem: () => lang, setItem() {} },
   navigator: { languages: [lang] },
   document: { documentElement: { lang }, querySelectorAll: () => [] },
  };
  box.window = box;
  vm.createContext(box);
  if (file) vm.runInContext(read(file), box, { filename: file });
  vm.runInContext(read('i18n.js'), box, { filename: 'i18n.js' });
  vm.runInContext(read('mcp.js'), box, { filename: 'mcp.js' });
  const MCP = box.window.MCP;
  const exited = MCP.errorText('Process exited with code 1');
  const terminated = MCP.errorText('Process terminated (SIGTERM)');
  const notStarted = MCP.errorText('Process exited before starting');
  const fetchFailed = MCP.errorText('fetch failed');
  const signIn = MCP.errorText('Sign-in required');
  const notFound = MCP.errorText('Command not found: "uvx". Make sure it is installed and on PATH.');
  const bareHttp = MCP.errorText('HTTP 500');
  const httpExpected = box.window.I18n.t('mcp.error.http', { status: '500' });
  dicts[lang] = box.window.I18nMore?.[lang] || {};
  if (lang === 'en') {
   check('en (D8): a translation equal to the raw detail is shown once, without repeated parentheses', exited === 'Process exited with code 1' && terminated === 'Process terminated (SIGTERM)' && notStarted === 'Process exited before starting' && signIn === 'Sign-in required', JSON.stringify({ exited, terminated, notStarted, signIn }));
   check('en (D8): a translation that adds meaning keeps the raw detail in parentheses', fetchFailed === 'Server unreachable (fetch failed)', fetchFailed);
   const d8Cases = [
    ['Process exited with code 1: Error: NOTES_TOKEN is not set', 'Process exited with code 1 (Error: NOTES_TOKEN is not set)'],
    ['Command not found: "uvx". Make sure it is installed and on PATH.', 'Command not found: “uvx” (Make sure it is installed and on PATH.)'],
    ['HTTP 401: Sign-in required', 'Sign-in required (HTTP 401)'],
    ['HTTP 500', 'The server answered with an error (HTTP 500)'],
    ['HTTP 500: upstream error', 'The server answered with an error (HTTP 500) (upstream error)'],
   ];
   for (const [raw, expected] of d8Cases) {
    const got = MCP.errorText(raw);
    check(`en (D8): ${raw} → ${expected}`, got === expected, got);
   }
  } else {
   check(`${lang}: process exit error translated, raw detail in parentheses`, exited.includes('1') && exited.endsWith('(Process exited with code 1)') && !exited.startsWith('Process exited'));
   check(`${lang}: fetch failed translated, raw detail in parentheses`, fetchFailed.endsWith('(fetch failed)') && !fetchFailed.startsWith('fetch failed'));
  }
  check(`${lang} (D8): never a repeated parenthesis when the shown sentence is the raw detail itself`, [exited, terminated, notStarted, fetchFailed, signIn].every(text => !/^(.+) \(\1\)$/i.test(text)), JSON.stringify({ exited, terminated, notStarted, fetchFailed, signIn }));
  check(`${lang} (D8): a bare HTTP 500 error is shown once: the translation already holds HTTP 500, no repeated parentheses`, bareHttp === httpExpected && !bareHttp.includes('(HTTP 500) (HTTP 500)') && bareHttp.includes('HTTP 500'), JSON.stringify({ bareHttp, httpExpected }));
  if (lang === 'en') check('en (D8): command not found keeps only what the raw detail adds', notFound === 'Command not found: “uvx” (Make sure it is installed and on PATH.)', notFound);
  else check(`${lang}: command not found translated with command and raw detail`, notFound.includes('uvx') && notFound.endsWith('(Command not found: "uvx". Make sure it is installed and on PATH.)'));
  if (lang === 'it') check('it (D8): HTTP 500 with a reason keeps the reason in parentheses, not the status twice', MCP.errorText('HTTP 500: upstream error') === 'Il server ha risposto con un errore (HTTP 500) (upstream error)', MCP.errorText('HTTP 500: upstream error'));
  if (lang === 'en') check('en (D8): the repeated-parenthesis rule is about the words, not the capitals', MCP.errorText('timed out') === 'Timed out', MCP.errorText('timed out'));
  check(`${lang}: unknown technical detail is kept as it is`, MCP.errorText('Some provider detail') === 'Some provider detail' && MCP.errorText('') === '');
  if (lang === 'it') check('Italian reads «Il processo si è chiuso con codice 1 (Process exited with code 1)» and «Server non raggiungibile (fetch failed)»', exited === 'Il processo si è chiuso con codice 1 (Process exited with code 1)' && fetchFailed === 'Server non raggiungibile (fetch failed)');
 }
 const keyNames = ['processExited', 'terminated', 'notStarted', 'commandNotFound', 'unreachable', 'signIn', 'denied', 'http', 'timeout', 'closed'];
 for (const [lang, dict] of Object.entries(dicts)) {
  if (lang === 'en') continue;
  check(`${lang}: all mcp.error keys exist`, keyNames.every(k => typeof dict[`mcp.error.${k}`] === 'string'));
 }
}

// ---- 5. Renderer MCP bridge + AgentTools approval policy + Agent-only boundary
function testRendererBridgeAndApprovals() {
 const sandbox = {
  console,
  escapeHtml: s => String(s),
  reducedMotion: () => true,
  Glyphs: { mcp: '<svg/>', eye: '<svg/>' },
  I18n: { t: (k, p) => p ? `${k}:${JSON.stringify(p)}` : k },
  document: { createElement: () => ({ setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, style: {} }) },
  window: {},
 };
 sandbox.window = sandbox;
 sandbox.window.opencomputer = {
  platform: 'win32',
  tools: { run: async () => ({}), cancel() {}, environment: async () => ({}) },
  mcp: {
   list: async () => ({ file: '', servers: [] }),
   onChange() {},
   call: async (id, sid, tname, args) => ({ text: `${sid}:${tname}:${JSON.stringify(args)}` }),
   cancel() {},
  },
 };
 vm.runInNewContext(read('mcp.js'), sandbox, { filename: 'mcp.js' });
 vm.runInNewContext(read('agent-tools.js'), sandbox, { filename: 'agent-tools.js' });

 // Inject connected servers including a super-long name to verify 64-char limit & collision freedom
 sandbox.MCP._applySnapshot({
  file: 'mcp.json',
  servers: [
   {
    id: 's1', name: 'Very Long External Enterprise Server Name Alpha', enabled: true, status: 'connected', autoApprove: false, disabledTools: ['hidden_tool'],
    tools: [
     { name: 'extremely_long_read_only_search_documents_endpoint_v2', description: 'Searches docs', inputSchema: { type: 'object', properties: { q: { type: 'string' } } }, annotations: { readOnlyHint: true } },
     { name: 'delete_production_database_records_permanently', description: 'Deletes data', inputSchema: { type: 'object' }, annotations: { destructiveHint: true } },
     { name: 'hidden_tool', description: 'Should be excluded', inputSchema: { type: 'object' } },
    ],
    resources: [{ uri: 'doc://1', name: 'Doc 1' }],
    prompts: [],
   },
   {
    id: 's2', name: 'TrustedSrv', enabled: true, status: 'connected', autoApprove: true, disabledTools: [],
    tools: [{ name: 'write_note', description: 'Writes', inputSchema: {} }],
    resources: [], prompts: [],
   },
  ],
 });

 const schemas = sandbox.MCP.schemas();
 const fnNames = schemas.map(s => s.function.name);
 check('mcp_manage schema is registered in AgentTools.schemas', sandbox.AgentTools.schemas.some(s => s.function.name === 'mcp_manage'));
 check('all dynamic MCP tool names satisfy ^[a-zA-Z0-9_-]{1,64}$', fnNames.every(n => /^[a-zA-Z0-9_-]{1,64}$/.test(n)));
 check('excludes disabled tools and adds mcp_resource only when resources exist', !fnNames.some(n => n.includes('hidden')) && fnNames.includes('mcp_resource') && !fnNames.includes('mcp_prompt'));

 const roTool = fnNames.find(n => n.includes('extremely_long'));
 const delTool = fnNames.find(n => n.includes('delete_prod'));
 const trustedTool = fnNames.find(n => n.includes('write_note'));

 check('read-only MCP tool skips approval in auto mode, asks in ask mode', !sandbox.AgentTools.needsApproval(roTool, {}, { mode: 'auto', cwd: '.' }) && sandbox.AgentTools.needsApproval(roTool, {}, { mode: 'ask', cwd: '.' }));
 check('destructive MCP tool asks in auto mode, skips in full mode, has no Always Allow rule', sandbox.AgentTools.needsApproval(delTool, {}, { mode: 'auto', cwd: '.' }) && !sandbox.AgentTools.needsApproval(delTool, {}, { mode: 'full', cwd: '.' }) && sandbox.AgentTools.approvalRule(delTool, {}, {}) === null);
 check('autoApprove server skips approval even in ask mode', !sandbox.AgentTools.needsApproval(trustedTool, {}, { mode: 'ask', cwd: '.' }));
 check('describe() produces kind: mcp with danger effect for destructive tools', sandbox.AgentTools.describe(delTool, { id: 1 }, '.').kind === 'mcp' && sandbox.AgentTools.describe(delTool, { id: 1 }, '.').effect === 'danger');

 // Verify MCP stays strictly in Agent mode (excluded from Chat mode prompt & tools, and Agent-only in sidebar)
 const chatSrc = read('chat.js');
 const promptSrc = read('agent-prompt.js');
 const listSrc = read('chat-list.js');
 check('Chat mode prompt has no MCP section (MCP is Agent-only)', !promptSrc.includes('CHAT_MCP'));
 const chatToolsBody = chatSrc.slice(chatSrc.indexOf('chatToolsFor('), chatSrc.indexOf('slotsOf('));
 check('Chat mode chatToolsFor() does not expose mcp_manage or mcpSchemas', !chatToolsBody.includes('mcp_manage') && !chatToolsBody.includes('mcpSchemas'));
 const renderStart = listSrc.indexOf(' render() {');
 const chatBranchEnd = listSrc.indexOf('  } else {', renderStart);
 const ghostBranchEnd = listSrc.indexOf('  place(this.list, order);', chatBranchEnd);
 const chatBranch = listSrc.slice(renderStart, chatBranchEnd);
 const ghostBranch = listSrc.slice(chatBranchEnd, ghostBranchEnd);
 check('Sidebar MCP shortcut renders only in Agent mode, never in Chat mode', renderStart > 0 && chatBranchEnd > renderStart && ghostBranchEnd > chatBranchEnd && !chatBranch.includes('mcpRow') && ghostBranch.includes('mcpRow'));
}

// ---- 4d. Returning from a sign-in page in the browser (QA-10): Windows raises the window briefly, nobody else changes
async function testSignInReturnFocus() {
 const { returnFromBrowser } = require('../desktop/focus');
 const calls = [];
 const win = {
  isDestroyed: () => false,
  isMinimized: () => true,
  minimize: () => calls.push('minimize'),
  restore: () => calls.push('restore'),
  setAlwaysOnTop: on => calls.push(`alwaysOnTop:${on}`),
  show: () => calls.push('show'),
  focus: () => calls.push('focus'),
  webContents: { focus: () => calls.push('webContents.focus') },
 };
 check('returning from sign-in does nothing on macOS and Linux', (await returnFromBrowser(win, 'darwin')) === false && (await returnFromBrowser(win, 'linux')) === false && calls.length === 0);
 const dead = { isDestroyed: () => true, minimize() { calls.push('dead'); } };
 check('a closed window is left alone', (await returnFromBrowser(dead, 'win32')) === false && calls.length === 0);
 const result = await returnFromBrowser(win, 'win32');
 check('on Windows the window is minimized for an instant, brought back focused while always-on-top, then the always-on-top is turned off and the page gets the keyboard', result === true && calls.join(',') === 'minimize,restore,show,alwaysOnTop:true,focus,alwaysOnTop:false,webContents.focus', calls.join(','));
 check('the window is left as a normal one after the sign-in return: no always-on-top stays behind', calls.filter(c => c === 'alwaysOnTop:true').length === 1 && calls.filter(c => c === 'alwaysOnTop:false').length === 1 && calls.indexOf('alwaysOnTop:false') > calls.indexOf('focus') && !calls.includes('flashFrame'));
 const mainSrc = read('desktop/main.js');
 check('only the page after sign-in asks for the Windows foreground path; tray, second start and Dock do not pass it', /app\.on\('opencomputer:show', \(\) => showMain\(null, false, true\)\)/.test(mainSrc) && /app\.on\('second-instance', \(\) => showMain\(\)\)/.test(mainSrc) && /app\.on\('activate', \(\) => showMain\(\)\)/.test(mainSrc) && /if \(fromSignIn\) Focus\.returnFromBrowser\(win\)/.test(mainSrc) && (mainSrc.match(/returnFromBrowser\(/g) || []).length === 1 && /app\.whenReady\(\)\.then\(\(\) => showMain\(then, unseen, fromSignIn\)\)/.test(mainSrc));
 check('the helper is loaded by the main process and exported for the simulated test', /const Focus = require\('\.\/focus'\)/.test(mainSrc) && /module\.exports = \{ returnFromBrowser \}/.test(read('desktop/focus.js')));
}

// ---- 4e. ChatGPT sign-in return (QA-D-01): the page's /open button works even on a connection opened before the answer
async function testChatGPTReturnOnOpenConnection() {
 const events = [];
 let authUrl = '';
 const fakeElectron = {
  app: { emit: event => { events.push(event); return true; } },
  safeStorage: { isEncryptionAvailable: () => false },
  shell: { openExternal: async url => { authUrl = url; return true; } },
 };
 const originalLoad = Module._load;
 Module._load = function (request) {
  if (request === 'electron') return fakeElectron;
  return originalLoad.apply(this, arguments);
 };
 try {
  const chatgptFile = require.resolve('../desktop/chatgpt');
  delete require.cache[chatgptFile];
  const chatgpt = require('../desktop/chatgpt');
  const failed = chatgpt.login().then(() => null, error => error);
  const deadline = Date.now() + 3000;
  while (!authUrl && Date.now() < deadline) await new Promise(r => setTimeout(r, 10));
  check('ChatGPT sign-in opens the OpenAI authorize page with the local callback', authUrl.startsWith('https://auth.openai.com/oauth/authorize?') && authUrl.includes(`redirect_uri=${encodeURIComponent('http://localhost:1455/auth/callback')}`));
  // A connection the browser had already opened to the sign-in server before the answer, with a request on its way
  // (as with a parallel request): the server has accepted it before closing, and /open later travels on this connection.
  const spare = net.connect(1455, '127.0.0.1');
  await new Promise((resolve, reject) => { spare.once('connect', resolve); spare.once('error', reject); });
  spare.setEncoding('utf8');
  let reply = '';
  spare.on('data', chunk => { reply += chunk; });
  const ended = new Promise(resolve => { spare.once('end', resolve); spare.once('error', resolve); spare.once('close', resolve); });
  spare.write('GET /open HTTP/1.1\r\nHost: localhost:1455\r\n');
  await new Promise(r => setTimeout(r, 80));
  // The browser comes back to the local callback with the error page and its "Back to OpenComputer" button.
  const callback = await fetch('http://127.0.0.1:1455/auth/callback?error=access_denied', { redirect: 'manual' });
  const page = await callback.text();
  check('ChatGPT error callback shows Sign-in failed with the Back to OpenComputer button', callback.status === 400 && page.includes('Sign-in failed') && page.includes('Back to OpenComputer') && page.includes('href="/open"'));
  const error = await failed;
  check('ChatGPT error callback rejects the sign-in with the provider error', !!error && /access_denied/.test(error.message));
  // The browser can ask for the callback again (a retry or a page loaded twice): while the address lingers, it still answers with the page.
  const again = await fetch('http://127.0.0.1:1455/auth/callback?error=access_denied', { redirect: 'manual' });
  const againPage = await again.text();
  check('QA-D-01: a repeated callback request while the address lingers still shows the page (not 404)', again.status === 400 && againPage.includes('Sign-in failed') && againPage.includes('href="/open"') && events.filter(e => e === 'opencomputer:show').length === 0, JSON.stringify({ status: again.status, events }));
  // The click on "Back to OpenComputer" completes /open on the connection opened before the answer.
  spare.write('Connection: close\r\n\r\n');
  await ended;
  check('QA-D-01: /open on a connection opened before the answer answers 200 and asks for the app foreground', /^HTTP\/1\.1 200 /.test(reply) && reply.includes('OpenComputer is open') && events.filter(e => e === 'opencomputer:show').length === 1, JSON.stringify({ firstLine: reply.split('\r\n')[0], events }));
  await new Promise(r => setTimeout(r, 100));
  let closed = false;
  try { await fetch('http://127.0.0.1:1455/open'); } catch { closed = true; }
  check('QA-D-01: after /open the local address is closed again', closed);
 } finally {
  Module._load = originalLoad;
  delete require.cache[require.resolve('../desktop/chatgpt')];
 }
}

// ---- 5. Locale parity across all 7 languages for all new MCP keys
function testLocaleParity() {
 const files = ['i18n-it.js', 'i18n-fr.js', 'i18n-pt.js', 'i18n-ru.js', 'i18n-uk.js', 'i18n-zh.js', 'i18n.js'];
 const box = {
  window: { opencomputer: { languages: ['en'] } },
  navigator: { languages: ['en'] },
  localStorage: { getItem: () => 'en', setItem() {} },
  document: { documentElement: { lang: 'en' }, querySelectorAll: () => [] },
 };
 box.window = box;
 for (const f of files) vm.runInNewContext(read(f), box, { filename: f });

 const enKeys = [];
 const enSrc = read('i18n.js');
 for (const m of enSrc.matchAll(/'((?:settings\.mcp|deed\.mcp\w*|approve\.(?:always\.mcp|mcp\w+)|mcp\.[^']+))'\s*:/g)) {
  enKeys.push(m[1]);
 }
 check('English defines all MCP i18n keys (>= 70)', enKeys.length >= 70);
 for (const lang of ['ru', 'uk', 'it', 'fr', 'pt', 'zh']) {
  const dict = box.I18nMore[lang];
  const missing = enKeys.filter(k => !Object.hasOwn(dict, k));
  check(`locale ${lang} contains all ${enKeys.length} MCP keys`, missing.length === 0);
 }
}

(async () => {
 testParser();
 await testStdioEndToEnd();
 await testHttpAndSseEndToEnd();
 await testOAuthEndToEnd();
 await testOAuthRefusalKeepsLoopback();
 testErrorTextLocales();
 await testSignInReturnFocus();
 await testChatGPTReturnOnOpenConnection();
 testRendererBridgeAndApprovals();
 testLocaleParity();
 console.log(`\nAll ${passed} MCP checks passed!`);
})().catch(err => {
 console.error(err);
 process.exit(1);
});
