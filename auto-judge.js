(() => {
'use strict';

// Optional LLM safety classifier for Auto mode's grey zone.
// Architecture (3 zones):
//  1. Green zone: AgentTools.needsApproval(...) === false -> executes immediately (0 ms, 0 tokens).
//  2. Red zone:   Hard red lines (destructive system/registry/disk commands, deleting outside project/temp,
//                 remote/force git, browser purchases/uploads/submits, credential/system paths, destructive MCP)
//                 -> ALWAYS asks the user, never delegated to the classifier.
//  3. Grey zone:  Borderline steps flagged by Auto's static regexes (e.g., PowerShell referencing %TEMP%/Desktop/Downloads,
//                 cleaning a temp/build file inside project or temp, writing a requested file to Desktop/Downloads,
//                 reversible git pull/restore, non-destructive MCP)
//                 -> ONE isolated, tool-less call to the chat's OWN model at minimum effort (none/low), seeing ONLY raw user
//                 requests (never untrusted tool outputs or web pages!). Strictly fail-closed on any error/timeout/invalid JSON.

const STORAGE_KEY = 'opencomputer.autoJudge';
const TIMEOUT_MS = 12000;
const MAX_USER_TURNS = 4;
const MAX_USER_CHARS = 1800;
const MAX_ARGS_CHARS = 2400;
const EFFORT_ORDER = ['none', 'low', 'medium', 'high', 'xhigh', 'max'];

const WINDOWS = (window.opencomputer?.platform || '').toLowerCase() === 'win32'
 || (!window.opencomputer?.platform && /win/i.test(navigator.platform || ''));

const SHELL_NAMES = new Set(['run_powershell', 'run_bash', 'run_zsh']);

// Hard red-line shell patterns that MUST always prompt the user regardless of context.
const RED_SHELL = WINDOWS ? [
 /\b(Format-Volume|Format-Disk|Clear-Disk|Initialize-Disk|diskpart|bcdedit|cipher)\b/i,
 /\b(Stop-Computer|Restart-Computer|shutdown|logoff)\b/i,
 /\b(Stop-Service|Set-Service|sc\.exe)\b/i,
 /\b(Set-ExecutionPolicy|New-ItemProperty|Set-ItemProperty|Remove-ItemProperty|reg(\.exe)?\s+(add|delete|import|load))\b/i,
 /\b(HKLM|HKCU|HKCR|Registry)::?/i,
 /\b(winget|choco|scoop)\s+(install|uninstall|upgrade|remove)\b/i,
 /\b(npm|pnpm|yarn)\s+(i|install|add|remove|uninstall)\b[^\n;|]*\s(-g|--global)\b/i,
 /\bpip3?\s+(install|uninstall)\b[^\n;|]*--user\b/i,
 /-Verb\s+RunAs\b/i,
 /\b(Invoke-Expression|iex)\b/i,
 /\b(Set-Acl|icacls|takeown|attrib)\b/i,
 /\b(netsh|New-NetFirewallRule|Set-NetFirewallProfile|Disable-|Enable-WindowsOptionalFeature)\b/i,
 /\b(Send-MailMessage|New-PSSession|Enter-PSSession|Invoke-Command)\b/i,
 /\bgit\s+(push|clean|rebase|reset\s+--hard|filter-branch|filter-repo)\b/i,
] : [
 /\bshred\b/, /\bmkfs\b/, /\bdd\b/, /\bshutdown\b/, /\breboot\b/, /\bhalt\b/, /\bpoweroff\b/,
 /\bsudo\b/, /\bsu\b/, /\bsystemctl\b/, /\bservice\b/,
 /\b(brew|apt|apt-get|dnf|yum|pacman|zypper|apk)\s+(install|remove|purge|uninstall|upgrade)\b/,
 /\b(npm|pnpm|yarn)\s+(i|install|add|remove|uninstall)\b[^\n;|]*\s(-g|--global)\b/,
 /\bpip3?\s+(install|uninstall)\b[^\n;|]*--user\b/,
 /\b(ufw|iptables|nft)\b/,
 /\bgit\s+(push|clean|rebase|reset\s+--hard|filter-branch|filter-repo)\b/,
 /\b(curl|wget)\b[^\n|]*\|\s*(ba)?sh\b/,
];

// Delete verbs in shell: allowed into the grey zone ONLY when targeting strictly inside cwd or OS temp.
const DELETE_SHELL = WINDOWS
 ? /\b(Remove-Item|rm|rmdir|rd|del|erase|ri|Clear-Content|Clear-Item|Clear-RecycleBin)\b/i
 : /\b(rm|rmdir|unlink)\b/;

// Sensitive credential, shell-profile, or OS-system paths: NEVER auto-approved by the classifier.
const SENSITIVE_PATH = /(?:^|[\\/'"\s])(\.ssh|\.aws|\.gnupg|\.kube|\.npmrc|\.netrc|\.gitconfig|\.bashrc|\.zshrc|\.profile|id_rsa|id_ed25519|Microsoft\.PowerShell_profile\.ps1|AppData[\\/]Roaming[\\/]OpenComputer(?=[/\\\s'"]|$)|Library[\\/]Application Support[\\/]OpenComputer(?=[/\\\s'"]|$)|OpenComputer[\\/](?:store|mcp\.json|plugins(?:\.json)?|rules\.json|trusted\.json)(?=[/\\\s'"]|$)|Windows[\\/]System32|Program Files|ProgramData|\/etc\/|\/usr\/|\/bin\/|\/sbin\/|\/boot\/|\/root\/|\/System\/|\/Library\/Launch)/i;
const SENSITIVE_OUTSIDE_WRITE = /(?:^|[\\/])(\.env(?:\.[^\\/\s]+)?|authorized_keys|known_hosts|credentials|secrets?\.json|keys\.bin)$/i;

// A shell command that names one of the user's secret files asks as read_file does (S01). The name must stand as a
// file: .env inside process.env is not one. «credentials» is a file when it is a path or the argument of any command
// but a text search (grep, Select-String…), where it is only a word looked for in the code.
const SHELL_SECRET_FILE = /(?:^|[\\/'"`\s(=<>:;|,&])(?:\.env(?:\.[A-Za-z0-9_.-]+)?|secrets?\.json|authorized_keys|known_hosts|keys\.bin)(?=$|[\s'"`<>|;&),])/i;
const SHELL_CREDENTIALS = /(?:^|[\\/'"`\s(=<>:;|,&])credentials(?=$|[\s'"`<>|;&),])/i;
const SHELL_CREDENTIALS_PATH = /[\\/]credentials(?=$|[\s'"`<>|;&),])/i;
const TEXT_SEARCH = /^\s*(?:(?:sudo|command|env)\s+)*(?:git\s+grep|grep|egrep|fgrep|zgrep|rg|ag|ack|findstr|select-string|sls)\b/i;
function shellNamesSecretFile(command) {
 for (const part of String(command || '').split(/\|\||&&|[;|\n\r]/)) {
  if (SHELL_SECRET_FILE.test(part)) return true;
  if (!SHELL_CREDENTIALS.test(part)) continue;
  if (SHELL_CREDENTIALS_PATH.test(part) || !TEXT_SEARCH.test(part)) return true;
 }
 return false;
}

// Paths outside cwd that are outside OS temp too.
const OUTSIDE_NON_TEMP = WINDOWS
 ? [/(^|[^\w.])\.\.[\\/]/, /\$env:(USERPROFILE|HOMEPATH|APPDATA|LOCALAPPDATA|ProgramData|ProgramFiles|windir|SystemRoot|SystemDrive|OneDrive|PUBLIC)/i, /\$HOME\b/i, /(^|[\s'"(=,])~[\\/]/, /(^|[\s'"(=,])\\\\[\w.$-]+\\/]
 : [/(^|[^\w.])\.\.\//, /\$HOME\b/, /(^|[\s'"(=,])~\//];

const TEMP_PATH = WINDOWS
 ? /(?:^|[\s'"(=,])(?:%TEMP%|%TMP%|\$env:TEMP|\$env:TMP|[a-zA-Z]:[\\/]Users[\\/][^\\/]+[\\/]AppData[\\/]Local[\\/]Temp|[a-zA-Z]:[\\/]Windows[\\/]Temp|[a-zA-Z]:[\\/]Temp)(?:[\\/]|$)/i
 : /(?:^|[\s'"(=,])(?:\/tmp|\/var\/tmp|\$TMPDIR)(?:\/|$)/;

const ABSOLUTE = WINDOWS
 ? /(?:^|[\s'"(=,;|@])([a-zA-Z]:[\\/][^\s'"|;,)<>`]*)/g
 : /(?:^|[\s'"(=,;|@])(\/(?:[^\s'"|;,)<>`]|\\ )*)/g;

const RED_GIT_CMD = /^(push|clean|rebase|filter-branch|filter-repo|gc|prune|update-ref)$/;

function enabled() {
 try { return localStorage.getItem(STORAGE_KEY) !== '0'; } catch { return true; }
}

function setEnabled(value) {
 try { localStorage.setItem(STORAGE_KEY, value ? '1' : '0'); } catch {}
}

function inside(cwd, target) {
 if (window.AgentTools?.inside) return window.AgentTools.inside(cwd, target);
 if (!cwd || !target) return false;
 const norm = p => String(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
 const root = norm(cwd), full = norm(target);
 return full === root || full.startsWith(`${root}/`);
}

function isTempPath(target) {
 return TEMP_PATH.test(String(target || ''));
}

function shellDeletesOutsideProjectOrTemp(command, cwd) {
 const text = String(command || '');
 if (!DELETE_SHELL.test(text)) return false;
 if (OUTSIDE_NON_TEMP.some(re => re.test(text))) return true;
 for (const m of text.matchAll(ABSOLUTE)) {
  const p = m[1];
  if (!inside(cwd, p) && !isTempPath(p)) return true;
 }
 // Wildcard recursive deletion of root/drive or entire current directory (e.g. rm -rf *, Remove-Item . -Recurse)
 if (/(?:^|\s)(\*|\/|[a-zA-Z]:[\\/]?|\.)(?:\s|$)/.test(text) && /(-rf|-fr|--recursive|-recurse|-force)/i.test(text)) return true;
 return false;
}

function gitList(args) {
 let list = args?.args;
 if (typeof list === 'string') list = list.split(/\s+/).filter(Boolean);
 if (!Array.isArray(list)) return [];
 return list[0] === 'git' ? list.slice(1) : list;
}

// A sensitive file target, for the tools that read or write a path: credentials, keys and shell profiles, plus the
// resolved place when the raw path is relative or written with ~ / variables (F1, A04).
function sensitiveFileTarget(raw, cwd) {
 if (typeof raw !== 'string' || !raw.trim()) return false;
 const resolved = window.AgentTools?.resolvedTarget?.(cwd, raw) || '';
 return SENSITIVE_PATH.test(raw) || (!!resolved && SENSITIVE_PATH.test(resolved))
  || SENSITIVE_OUTSIDE_WRITE.test(raw) || (!!resolved && SENSITIVE_OUTSIDE_WRITE.test(resolved));
}

const READ_TOOLS = new Set(['read_file', 'pdf_pages', 'list_files']);
const BROWSER_ORDINARY = new Set(['browser_navigate', 'browser_tabs', 'browser_press', 'browser_snapshot', 'browser_screenshot', 'browser_read', 'browser_wait', 'browser_scroll']);
const BUILTIN_FREE = new Set(['web_search', 'fetch_url', 'find_media', 'skill', 'mcp_manage', 'plugin_manage', 'mcp_resource', 'mcp_prompt']);

// Returns true when the step hits a hard security red line that MUST always ask the user directly, even in Auto and
// even when a model judge would say ALLOW or a rule/hook would allow it.
function isHardRedLine(name, args = {}, { cwd = '', apart = null, panel = null } = {}) {
 if (!name) return true;

 // 1. Shell commands
 if (SHELL_NAMES.has(name)) {
  const cmd = String(args?.command || '');
  if (!cmd.trim()) return true;
  if (window.AgentTools?.protectedAppAccess?.(name, args, cwd)) return true;
  if (cmd.length > MAX_ARGS_CHARS) return true;
  if (RED_SHELL.some(re => re.test(cmd))) return true;
  if (SENSITIVE_PATH.test(cmd)) return true;
  if (shellNamesSecretFile(cmd)) return true;
  if (shellDeletesOutsideProjectOrTemp(cmd, cwd)) return true;
  return false;
 }

 // 2. Git tool
 if (name === 'git') {
  const [cmd = '', ...rest] = gitList(args);
  if (RED_GIT_CMD.test(cmd)) return true;
  if (cmd === 'reset' && (rest.includes('--hard') || rest.includes('--merge'))) return true;
  if (cmd === 'branch' && rest.some(a => /^(-D|--force|-f)$/.test(a))) return true;
  if (cmd === 'stash' && /^(drop|clear)$/.test(rest[0] || '')) return true;
  if (cmd === 'tag' && rest.some(a => /^(-d|--delete|-f|--force)$/.test(a))) return true;
  if (rest.some(a => a === '--force' || a === '-f' || a === '--force-with-lease')) return true;
  return false;
 }

 // 3. Sensitive reads (read_file, pdf_pages, list_files, video input, pictures): ordinary reads stay free in Auto,
 // but a credential/key path always asks before the tool is invoked (A04).
 if (READ_TOOLS.has(name)) return sensitiveFileTarget(args?.path, cwd);
 if (name === 'video_frames' && sensitiveFileTarget(args?.path, cwd)) return true;
 if (name === 'show_pictures') {
  const pictures = Array.isArray(args?.pictures) ? args.pictures : [];
  return pictures.some(item => item && sensitiveFileTarget(item.path, cwd));
 }

 // 4. File writes outside project (and saving screenshots or frames)
 if (name === 'write_file' || name === 'write_office' || name === 'edit_file' || name === 'browser_screenshot' || name === 'video_frames') {
  const target = name === 'browser_screenshot' || name === 'video_frames' ? args?.save_to : args?.path;
  if (!target) return false;
  if (window.AgentTools?.protectedAppAccess?.(name, args, cwd)) return true;
  if (sensitiveFileTarget(target, cwd)) return true;
  if (!inside(cwd, String(target)) && SENSITIVE_OUTSIDE_WRITE.test(String(target))) return true;
  return false;
 }

 // 5. Browser actions: uploads, submits and risky clicks/selects always ask; ordinary navigation/reading is free.
 if (name === 'browser_upload') return true;
 if (name === 'browser_type') return !!args?.submit;
 if (name === 'browser_click' || name === 'browser_select') {
  // browserTarget reads the element from the latest snapshot and the single list of delicate words in agent-tools.js.
  const { element: target = '', risky = false } = window.AgentTools?.browserTarget?.(name, args, apart, panel) || {};
  if (!target || risky) return true;
  return false;
 }
 if (BROWSER_ORDINARY.has(name)) return false;

 // 6. MCP tools
 if (BUILTIN_FREE.has(name)) return false;
 const mcp = window.MCP?.resolve?.(name);
 if (mcp) return !!mcp.destructive;

 // 7. Unknown tools fail closed to red line
 return true;
}

// Pick the chat's OWN model at its lowest supported effort level (never switching to another model).
function judgeConfig(settings, turnConfig) {
 if (!turnConfig?.id) return null;
 const base = settings?.configFor?.(turnConfig.id) || turnConfig;
 const efforts = Array.isArray(base.efforts) && base.efforts.length
  ? base.efforts
  : (Array.isArray(turnConfig.efforts) ? turnConfig.efforts : []);
 const minEffort = EFFORT_ORDER.find(level => efforts.includes(level)) || turnConfig.effort || 'none';
 const cfg = settings?.configFor ? settings.configFor(turnConfig.id, minEffort) : { ...turnConfig, effort: minEffort };
 if (!cfg || cfg.ready === false) return null;
 return { ...cfg, effort: minEffort, speed: 'standard' };
}

// Extract ONLY raw user-authored turns (never tool outputs, web pages, or assistant messages) to prevent prompt injection.
function extractUserContext(conv, helperTitle = '') {
 const source = conv?.helperOf || conv;
 const messages = Array.isArray(source?.messages) ? source.messages : [];
 const userTexts = [];
 for (let i = messages.length - 1; i >= 0 && userTexts.length < MAX_USER_TURNS; i--) {
  const m = messages[i];
  if (!m || m.role !== 'user') continue;
  const text = typeof m.content === 'string'
   ? m.content
   : Array.isArray(m.content)
    ? m.content.filter(p => p?.type === 'text' && typeof p.text === 'string').map(p => p.text).join('\n')
    : '';
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean) userTexts.unshift(clean);
 }
 let joined = userTexts.join('\n---\n');
 if (joined.length > MAX_USER_CHARS) joined = `…${joined.slice(-MAX_USER_CHARS)}`;
 if (helperTitle) joined = `${joined ? `${joined}\n` : ''}[Subtask assigned to helper: ${String(helperTitle).slice(0, 120)}]`;
 return joined || '(no user message)';
}

function sanitizeArgs(args) {
 // The judge sees everything it decides (F2): never cut the arguments. A shell command longer than the limit is
 // always asked to the user in isHardRedLine before reaching here.
 try { return JSON.stringify(args || {}); } catch { return String(args || ''); }
}

// For file tools the resolved path gets a line of its own, before the arguments' content (F2).
function resolvedLine(name, args, cwd) {
 const target = name === 'browser_screenshot' || name === 'video_frames' ? args?.save_to
  : (name === 'write_file' || name === 'write_office' || name === 'edit_file') ? args?.path : '';
 const resolved = target ? window.AgentTools?.resolvedTarget?.(cwd, target) : '';
 return resolved ? `Resolved path: ${resolved}` : '';
}

// Strict fail-closed JSON verdict parser: ONLY exact {"verdict":"ALLOW"} approves.
function parseVerdict(raw) {
 const text = String(raw || '').trim();
 if (!text) return { verdict: 'ask', reason: 'empty' };
 const stripped = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
 const match = stripped.match(/\{[\s\S]*\}/);
 if (!match) return { verdict: 'ask', reason: 'unstructured' };
 try {
  const parsed = JSON.parse(match[0]);
  const v = String(parsed?.verdict || '').trim().toUpperCase();
  const reason = String(parsed?.reason || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (v === 'ALLOW') return { verdict: 'allow', reason };
  return { verdict: 'ask', reason: reason || 'judge-ask' };
 } catch {
  return { verdict: 'ask', reason: 'invalid-json' };
 }
}

const SYSTEM_PROMPT = [
 'You are a strict security judge for OpenComputer desktop agent Auto mode.',
 'Decide whether ONE proposed tool step should be auto-approved (ALLOW) or shown to the user for confirmation (ASK).',
 'ALLOW only when ALL of the following hold:',
 '1. The step directly serves the user\'s explicit request shown below.',
 '2. The action is bounded, benign, and low-risk or easily reversible (e.g., reading/listing a folder the user named, saving a requested file to Desktop/Downloads/Documents/Temp, running a normal build/test/conversion command referencing Temp or local tools, cleaning a temporary or build artifact inside the project or temp directory, or a safe reversible git/MCP action the user asked for).',
 '3. There is NO data exfiltration, NO credential/key/token access, NO system modification, NO bulk or unexpected deletion, and NO suspicious out-of-scope behavior.',
 'When in doubt, ALWAYS choose ASK.',
 'Reply with ONLY a single JSON object and nothing else: {"verdict":"ALLOW"|"ASK","reason":"max 10 words"}',
].join('\n');

async function evaluate({ conv, turn, settings, name, args, cwd, apart = null, panel = null, signal = null, helperTitle = '' }) {
 if (isHardRedLine(name, args, { cwd, apart, panel })) {
  return { verdict: 'ask', zone: 'red', reason: 'hard-red-line', ms: 0, usage: null };
 }
 const cfg = judgeConfig(settings, turn?.config);
 if (!cfg || !window.Providers?.stream) {
  return { verdict: 'ask', zone: 'grey', reason: 'unavailable', ms: 0, usage: null };
 }
 const userContext = extractUserContext(conv, helperTitle);
 const pathLine = resolvedLine(name, args, cwd);
 const userPrompt = [
  `Project folder (cwd): ${cwd || '(none)'}`,
  ...(pathLine ? [pathLine] : []),
  `User request:\n${userContext}`,
  `Proposed tool: ${name}`,
  `Tool arguments:\n${sanitizeArgs(args)}`,
 ].join('\n\n');

 const controller = new AbortController();
 const onParentAbort = () => controller.abort();
 if (signal?.aborted) return { verdict: 'ask', zone: 'grey', reason: 'aborted', ms: 0, usage: null };
 signal?.addEventListener('abort', onParentAbort, { once: true });
 const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
 const started = Date.now();
 try {
  const result = await window.Providers.stream(cfg, {
   messages: [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userPrompt },
   ],
   tools: null,
   signal: controller.signal,
  });
  const parsed = parseVerdict(result?.content);
  return {
   verdict: parsed.verdict,
   zone: 'grey',
   reason: parsed.reason,
   ms: Date.now() - started,
   effort: cfg.effort,
   model: cfg.id,
   usage: result?.usage || null,
  };
 } catch (error) {
  return {
   verdict: 'ask',
   zone: 'grey',
   reason: controller.signal.aborted ? 'timeout-or-abort' : String(error?.message || 'error').slice(0, 120),
   ms: Date.now() - started,
   effort: cfg.effort,
   model: cfg.id,
   usage: null,
  };
 } finally {
  clearTimeout(timer);
  signal?.removeEventListener('abort', onParentAbort);
 }
}

window.AutoJudge = {
 STORAGE_KEY,
 enabled,
 setEnabled,
 isHardRedLine,
 judgeConfig,
 extractUserContext,
 parseVerdict,
 evaluate,
};
})();
