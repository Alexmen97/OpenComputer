'use strict';
// A place written in an agent's file list: relative paths join the chat's working folder through the same guard as
// the agent's own file tools. Full paths keep the rules they already had.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-places-')), home = path.join(temp, 'home'), profile = path.join(temp, 'profile'), workspace = path.join(temp, 'progetto');
const previousHome = process.env.HOME;
process.env.HOME = home;
const results = [];
const check = (name, pass) => results.push({ name, pass: !!pass });
try {
 const chats = path.join(home, 'OpenComputer', 'Chats');
 fs.mkdirSync(path.join(workspace, 'allegati'), { recursive: true });
 fs.writeFileSync(path.join(workspace, 'allegati', 'prova con spazi.txt'), 'CONTENUTO FILE SINTETICO');
 fs.writeFileSync(path.join(temp, 'fuori.txt'), 'FUORI');
 fs.mkdirSync(path.join(profile, 'store', 'record'), { recursive: true });
 fs.writeFileSync(path.join(profile, 'store', 'record', 'privato.json'), 'PRIVATO');
 fs.mkdirSync(path.join(chats, 'A'), { recursive: true });
 fs.mkdirSync(path.join(chats, 'B'), { recursive: true });
 fs.writeFileSync(path.join(chats, 'A', 'piano.txt'), 'PIANO');
 fs.writeFileSync(path.join(chats, 'B', 'segreto.txt'), 'SEGRETO');
 const link = (from, to, type) => { try { fs.symlinkSync(from, to, type); } catch {} };
 link(profile, path.join(workspace, 'link-profilo'), process.platform === 'win32' ? 'junction' : 'dir');
 link(path.join(chats, 'B'), path.join(chats, 'A', 'link-altra'), process.platform === 'win32' ? 'junction' : 'dir');
 const tools = { module: { exports: {} }, exports: {}, process, Buffer, TextDecoder, TextEncoder, URL, AbortController, setTimeout, clearTimeout, console,
  require: name => name === 'electron' ? { app: { getPath: () => profile }, net: {} } : name.startsWith('./') ? {} : require(name) };
 vm.createContext(tools);
 vm.runInContext(read('desktop/tools.js') + '\nmodule.exports.audit = { placePath, resolvePath, CHATS };', tools);
 const { placePath, resolvePath, CHATS } = tools.module.exports.audit, chatA = path.join(CHATS, 'A');
 check('Relative file opens under the chat working folder (spaces kept)', placePath(workspace, 'allegati/prova con spazi.txt') === path.join(workspace, 'allegati', 'prova con spazi.txt'));
 check('Relative folder and file are resolved together', placePath(workspace, 'allegati') === path.join(workspace, 'allegati'));
 check('A missing relative file still resolves so its viewer can say it is gone', placePath(workspace, 'allegati/manca.txt') === path.join(workspace, 'allegati', 'manca.txt'));
 check('Full paths keep the existing behaviour, inside or outside the working folder', placePath('', path.join(temp, 'fuori.txt')) === path.resolve(temp, 'fuori.txt') && placePath(workspace, path.join(profile, 'store', 'record', 'privato.json')) === path.resolve(profile, 'store', 'record', 'privato.json'));
 check('A relative path without a working folder opens nothing', placePath('', 'allegati/prova.txt') === null && placePath(null, 'allegati') === null);
 check('Empty names open nothing', placePath(workspace, '') === null && placePath(workspace, '   ') === null);
 check('A project chat follows the existing rule for paths outside its folder', placePath(workspace, '../fuori.txt') === resolvePath(workspace, '../fuori.txt'));
 check('A relative path into the private app store is blocked', placePath(workspace, '../profile/store/record/privato.json') === null);
 check('A symlink to the private app store is blocked', placePath(workspace, 'link-profilo/store/record/privato.json') === null);
 check('A chat without a project folder reaches its own files', placePath(chatA, 'piano.txt') === path.join(chatA, 'piano.txt'));
 check('A chat without a project folder cannot reach another chat through ..', placePath(chatA, '../B/segreto.txt') === null);
 check('A chat without a project folder cannot reach another chat through a symlink', placePath(chatA, 'link-altra/segreto.txt') === null);
 check('The rest of the computer remains open to it as before', placePath(chatA, path.join(temp, 'fuori.txt')) === path.resolve(temp, 'fuori.txt'));
} finally {
 process.env.HOME = previousHome;
 fs.rmSync(temp, { recursive: true, force: true });
}
const failed = results.filter(result => !result.pass);
if (failed.length) process.exitCode = 1;
console.log(JSON.stringify({ count: results.length, passed: results.length - failed.length, failed: failed.map(result => result.name) }, null, 2));
