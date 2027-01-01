'use strict';
// Offline dictation end to end in the real app with an isolated profile, Chromium's synthetic microphone playing an
// Italian spoken sample and all external network blocked: model verification, Settings section, microphone capture,
// pause/resume/insert at the caret with one undo, cancel, busy in another composer, denied and absent microphone,
// model removal and network-error state. Needs a provisioned model dir and a 16 kHz mono WAV sample:
//   OPENCOMPUTER_ASR_MODEL_DIR=... OPENCOMPUTER_ASR_AUDIO=... electron tests/dictation-ui.cjs
const { app, shell, session } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.env.OPENCOMPUTER_ROOT || path.resolve(__dirname, '..');
const modelSource = process.env.OPENCOMPUTER_ASR_MODEL_DIR, audio = process.env.OPENCOMPUTER_ASR_AUDIO;
if (!modelSource || !audio || !fs.existsSync(path.join(modelSource, 'onnx', 'encoder_model_quantized.onnx')) || !fs.existsSync(audio)) {
 console.log(JSON.stringify({ skipped: 'set OPENCOMPUTER_ASR_MODEL_DIR and OPENCOMPUTER_ASR_AUDIO to run the real dictation check' }));
 app.exit(0);
}
const output = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oc170-dictation-'));
for (const name of ['profile', 'session', 'home']) fs.mkdirSync(path.join(output, name), { recursive: true });
process.env.HOME = path.join(output, 'home');
app.setPath('userData', path.join(output, 'profile')); app.setPath('sessionData', path.join(output, 'session'));
for (const flag of ['disable-backgrounding-occluded-windows', 'disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('use-file-for-fake-audio-capture', audio);
// The speech model is already on this computer, as after a download: the app verifies it and goes ready.
fs.cpSync(modelSource, path.join(output, 'profile', 'asr', 'models', 'whisper-small-q8'), { recursive: true });
fs.writeFileSync(path.join(output, 'profile', 'asr', 'settings.json'), JSON.stringify({ language: 'it' }));
const report = { checks: [], failed: [], errors: [], requests: [] }; let finished = false;
function finish(error) { if (finished) return; finished = true; const bad = error || report.failed.length || report.errors.length; console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.failed, errors: report.errors, error: error ? String(error.stack || error).slice(0, 1200) : null })); app.exit(bad ? 1 : 0); }
process.on('uncaughtException', finish); process.on('unhandledRejection', finish); setTimeout(() => finish(Error('dictation check timeout')), 90000);
const wait = ms => new Promise(r => setTimeout(r, ms));
shell.writeShortcutLink = () => true;
let main = () => null; const update = require(path.join(root, 'desktop/update.js')), setup = update.setup; update.setup = host => { main = host.window; return setup(host); };
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', e => { if (e.level === 'error' && !/ERR_|40[0-9]|ResizeObserver loop/.test(e.message)) report.errors.push(e.message); }));
// No network at all: even the explicit download cannot reach anything. Transcription must not need it.
app.whenReady().then(() => {
 session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, done) => { report.requests.push(details.url); done({ cancel: true }); });
});
require(path.join(root, 'desktop/main.js'));

app.whenReady().then(async () => {
 let win; for (let k = 0; k < 200; k++) { win = main(); if (win && !win.webContents.isLoading()) break; await wait(50); }
 win.setContentSize(1280, 860); win.show(); win.focus(); const wc = win.webContents, js = code => wc.executeJavaScript(code);
 wc.debugger.attach('1.3'); await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
 const keyOn = async (wc, key, modifiers = 0) => {
  const base = { key, code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, modifiers };
  await wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: '\r', unmodifiedText: '\r' });
  await wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
 };
 const SHIFT = 8;
 const check = (name, value, want = true) => { report.checks.push(name); if (JSON.stringify(value) !== JSON.stringify(want)) report.failed.push(`${name} got ${JSON.stringify(value)} want ${JSON.stringify(want)}`); };
 const until = async (code, ms = 25000) => { const end = Date.now() + ms; for (;;) { const v = await js(code).catch(() => false); if (v) return v; if (Date.now() > end) return v; await wait(150); } };
 for (let k = 0; k < 300 && !await js("typeof chat!=='undefined' && typeof Dictation!=='undefined' && !document.documentElement.classList.contains('is-splash')").catch(() => false); k++) await wait(50);
 await wait(500);
 // The test profile has no provider connected: the connect card makes the ordinary composer inert. For dictation,
 // as on a computer with a model connected, the field and the toolbar are usable.
 await js("document.querySelectorAll('.main .composer > [inert]').forEach(el=>{el.inert=false}); document.querySelector('.main .connect-card')?.remove();0");
 check('model files checked on startup and ready', await until("Dictation.state && Dictation.state.phase === 'ready'", 15000), true);
 check('language starts from the profile preference', await js("Dictation.state.language"), 'it');

 // Settings → Composer → Offline dictation
 await js("settings.open(); settings.page('composer');0"); await wait(400);
 const settingsSeen = await js("(()=>{const s=document.querySelector('[data-part=\"dictation\"]');const r=s.getBoundingClientRect();return {title:s.querySelector('.dictation-settings-title').textContent,visible:r.height>0,lang:s.querySelector('.dictation-language').value,status:s.querySelector('[data-role=\"status\"]').textContent,actions:[...s.querySelectorAll('[data-role=\"actions\"] button')].map(b=>b.textContent)}})()");
 check('Settings shows the offline dictation section with ready model and Italian', [settingsSeen.title, settingsSeen.visible, settingsSeen.lang, settingsSeen.status, settingsSeen.actions], ['Dettatura offline', true, 'it', 'Modello pronto per l’uso offline', ['Rimuovi modello']]);
 // language change persists in the main side and comes back
 await js("(()=>{const s=document.querySelector('.dictation-language');s.value='en';s.dispatchEvent(new Event('change',{bubbles:true}));return 0})()"); await wait(350);
 check('language choice is saved independently of the interface', [JSON.parse(fs.readFileSync(path.join(output, 'profile', 'asr', 'settings.json'), 'utf8')).language, await js("Dictation.state.language")], ['en', 'en']);
 await js("(()=>{const s=document.querySelector('.dictation-language');s.value='it';s.dispatchEvent(new Event('change',{bubbles:true}));return 0})()"); await wait(350);
 // removal confirmation: focus starts on Cancel, Esc returns to the Remove button, then Cancel
 await js("document.querySelector('[data-role=\"actions\"] [data-action=\"remove\"]').click();0"); await wait(200);
 check('remove confirmation opens with focus on Cancel', await js("[document.activeElement?.textContent, !document.querySelector('[data-role=\"confirm\"]').hidden]"), ['Annulla', true]);
 await wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await wait(250);
 check('Esc closes removal confirmation and returns focus to Remove model', await js("[document.querySelector('[data-role=\"confirm\"]').hidden, document.activeElement?.dataset?.action]"), [true, 'remove']);
 await js("document.querySelector('.settings .viewer-close, .settings .close, .settings-close, .settings [data-close]')?.click?.(); settings.dialog.close();0"); await wait(300);

 // Start dictation in the main composer: fake microphone, real engine
 await js("chat.newChat(); syncAll();0"); await wait(250);
 await js("(()=>{const i=document.querySelector('.main .composer-input');i.value='Bozza esistente';i.dispatchEvent(new Event('input',{bubbles:true}));const b=document.querySelector('.main .composer-dictate');b.focus();b.click();return 0})()");
 const active = await until("composerDictation.state === 'active'", 10000);
 check('mic starts capture and the bar shows listening, timer and the three commands', [active, await js("(()=>{const b=document.querySelector('.main .dictation-bar');return {text:b.querySelector('.dictation-text').textContent,actions:[...b.querySelectorAll('.dictation-action')].map(x=>x.textContent),mic:document.querySelector('.main .composer-dictate').getAttribute('aria-label')}})()")], [true, { text: 'In ascolto', actions: ['Pausa', 'Annulla', 'Inserisci'], mic: 'Vai ai comandi della dettatura' }]);
 check('focus moved to the first dictation command', await js("document.activeElement?.dataset?.action"), 'toggle');
 await wait(1300);
 check('timer runs while listening (hidden from announcements)', await js("document.querySelector('.main .dictation-time').textContent !== '00:00' && document.querySelector('.main .dictation-time').getAttribute('aria-hidden') === 'true'"), true);
 check('Send is suspended during the session: Enter does not send', await js("(()=>{const i=document.querySelector('.main .composer-input');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));return {value:i.value,messages:chat.active.messages?.length||0,record:!!chat.active.record}})()"), { value: 'Bozza esistente', messages: 0, record: false });
 // QA-170-06: while still listening, after enough audio, Insert turns on without any pause.
 const liveInsert = await js("(()=>{const b=document.querySelector('.main .dictation-bar [data-action=\"insert\"]');return {state:composerDictation.state,samples:composerDictation.session?.samples||0,disabled:b.getAttribute('aria-disabled'),cls:b.classList.contains('is-disabled'),title:b.getAttribute('title'),desc:b.getAttribute('aria-description')}})()");
 check('while listening Insert is enabled as soon as audio exists, without a pause', [liveInsert.state === 'active', liveInsert.samples >= 1600, liveInsert.disabled, liveInsert.cls, liveInsert.title, liveInsert.desc], [true, true, null, false, null, null]);
 // QA-170-02: Send is dimmed, disabled and names the suspension while the session is open.
 const suspended = await js("(()=>{const s=composerSend,label=s.button.getAttribute('aria-label');return {host:s.hasAttribute('suspended'),disabled:s.hasAttribute('disabled'),inner:s.button.disabled,label,want:I18n.t('dictation.sendSuspended'),opacity:parseFloat(getComputedStyle(s.button).opacity)}})()");
 check('Send appears suspended and is semantically disabled while listening', [suspended.host, suspended.disabled, suspended.inner, suspended.label.includes(suspended.want), suspended.opacity <= 0.5], [true, true, true, true, true]);
 // The same control in its Stop state (agent at work, empty field) is never held back by the suspension.
 check('Stop stays available and labelled as Stop while the agent works and dictation is suspended', await js("(()=>{const s=composerSend;s.configure({busy:true,empty:true,stopping:false,suspended:true});const r=[s.hasAttribute('stop'),s.hasAttribute('suspended'),s.button.disabled,s.button.getAttribute('aria-label').includes(I18n.t('composer.stop'))];syncComposer();return r})()"), [true, false, false, true]);
 // QA-170-03: real Shift+Enter writes a newline in the draft while plain Enter still waits; the draft is then restored.
 await js("(()=>{const i=document.querySelector('.main .composer-input');i.focus();i.setSelectionRange(i.value.length,i.value.length);return 0})()");
 await keyOn(wc, 'Enter', SHIFT); await wait(200);
 const afterShift = await js("(()=>{const i=document.querySelector('.main .composer-input');return {value:i.value,messages:chat.active.messages?.length||0,record:!!chat.active.record}})()");
 check('Shift+Enter adds a line break during dictation and does not send', [afterShift.value, afterShift.messages, afterShift.record], ['Bozza esistente\n', 0, false]);
 await keyOn(wc, 'Enter', 0); await wait(200);
 check('plain Enter during dictation still does not send', await js("(()=>{const i=document.querySelector('.main .composer-input');return {value:i.value,messages:chat.active.messages?.length||0,record:!!chat.active.record}})()"), { value: 'Bozza esistente\n', messages: 0, record: false });
 await js("(()=>{const i=document.querySelector('.main .composer-input');i.value='Bozza esistente';i.dispatchEvent(new Event('input',{bubbles:true}));return 0})()"); await wait(100);
 const netBefore = report.requests.length;
 // Pause stops acquisition and the timer, Insert is available after audio
 await js("document.querySelector('.main .dictation-bar [data-action=\"toggle\"]').click();0"); await wait(350);
 const paused = await js("(()=>{const b=document.querySelector('.main .dictation-bar');return {state:composerDictation.state,text:b.querySelector('.dictation-text').textContent,toggle:b.querySelector('[data-action=\"toggle\"]').textContent,insert:b.querySelector('[data-action=\"insert\"]').getAttribute('aria-disabled'),time:b.querySelector('.dictation-time').textContent}})()");
 check('Pause shows In pausa, offers Resume and unlocks Insert with audio', [paused.state, paused.text, paused.toggle, paused.insert], ['paused', 'In pausa', 'Riprendi', null]);
 check('Send stays suspended and explained in pause too', await js("(()=>{const s=composerSend;return [s.hasAttribute('suspended'),s.hasAttribute('disabled'),s.button.disabled,s.button.getAttribute('aria-label').includes(I18n.t('dictation.sendSuspended'))]})()"), [true, true, true, true]);
 await wait(1100);
 check('timer stops in pause', await js("document.querySelector('.main .dictation-time').textContent"), paused.time);
 // Resume adds audio in the same composer
 await js("document.querySelector('.main .dictation-bar [data-action=\"toggle\"]').click();0");
 const resumed = await until("composerDictation.state === 'active'", 6000);
 check('Resume listens again in the same session', resumed, true);
 await wait(4500);
 await js("document.querySelector('.main .dictation-bar [data-action=\"insert\"]').click();0"); await wait(250);
 check('processing state shows Trascrizione in corso… and only Cancel', await js("(()=>{const b=document.querySelector('.main .dictation-bar');return b?{text:b.querySelector('.dictation-text').textContent,actions:[...b.querySelectorAll('.dictation-action')].map(x=>x.textContent)}:null})()"), { text: 'Trascrizione in corso…', actions: ['Annulla'] });
 const done = await until("composerDictation.state === 'transient' && composerDictation.notice === 'inserted'", 25000);
 await wait(350);
 const draft = await js("(()=>{const i=document.querySelector('.main .composer-input');return {value:i.value,focus:document.activeElement===i,active:document.activeElement?.tagName+'.'+document.activeElement?.className,caret:i.selectionStart,tail:i.value.slice(-12),bar:document.querySelector('.main .dictation-bar .dictation-text')?.textContent,record:!!chat.active.record}})()");
 check('transcription inserted into the draft at the end without sending', [done, draft.value.startsWith('Bozza esistente '), /dettatur/i.test(draft.value), /computer/i.test(draft.value), draft.focus, draft.caret === draft.value.length, draft.bar, draft.record], [true, true, true, true, true, true, 'Trascrizione inserita nella bozza.', false]);
 check('no network request was made while capturing and transcribing', report.requests.length - netBefore, 0);
 await wait(1900);
 check('toolbar returns to normal after the insertion', await js("[!!document.querySelector('.main .dictation-bar'), document.querySelector('.main .composer-dictate').getAttribute('aria-label')]"), [false, 'Avvia dettatura']);
 // one undo removes the whole insertion and keeps the earlier draft
 await js("document.querySelector('.main .composer-input').focus();0");
 await js("document.execCommand('undo');0"); await wait(250);
 check('one undo removes the dictation and keeps the pre-existing draft', await js("document.querySelector('.main .composer-input').value"), 'Bozza esistente');
 check('after the session Send is back to normal and available for the non-empty draft', await js("(()=>{const s=composerSend;return [s.hasAttribute('suspended'),s.hasAttribute('disabled'),s.button.disabled]})()"), [false, false, false]);

 // Cancel keeps the draft and announces it
 await js("document.querySelector('.main .composer-dictate').click();0");
 await until("composerDictation.state === 'active'", 8000); await wait(700);
 await js("document.querySelector('.main .dictation-bar [data-action=\"cancel\"]').click();0"); await wait(250);
 check('Cancel announces and leaves the draft untouched', await js("[document.querySelector('.main .composer-input').value, document.querySelector('.main .dictation-bar .dictation-text')?.textContent, composerDictation.state]"), ['Bozza esistente', 'Dettatura annullata.', 'transient']);
 await wait(1900);

 // Another composer while a dictation runs: mini shows the busy reason and opens no second microphone
 await js("(()=>{const r=library.create({folder:null,text:'Chat per la mini',attachments:[],kind:''});return library.saveMessages(r.id,[],0).then(()=>{window.__chatId=r.id;return chat.open(r.id)})})()"); await wait(500);
 await js("document.querySelector('.main .composer-dictate').click();0");
 await until("composerDictation.state === 'active'", 8000);
 await js("MiniChat.open({settings, source: chat, library});0"); await wait(600);
 const miniBusy = await js("(()=>{const m=[...MiniChat.visible].at(-1);const b=m?.dialog.querySelector('.composer-dictate');return {exists:!!b,label:b?.getAttribute('aria-label')}})()");
 check('mini chat shows a running dictation elsewhere without naming the chat', [miniBusy.exists, miniBusy.label], [true, 'Dettatura in corso in un’altra chat']);
 await js("(()=>{const m=[...MiniChat.visible].at(-1);m.dialog.querySelector('.composer-dictate').click();return 0})()"); await wait(200);
 check('the other composer explains the busy reason when pressed', await js("(()=>{const m=[...MiniChat.visible].at(-1);return m.dialog.querySelector('.dictation-text')?.textContent})()"), 'Dettatura in corso in un’altra chat');
 await js("document.querySelector('.main .dictation-bar [data-action=\"cancel\"]').click();0"); await wait(300);
 await js("[...MiniChat.visible].at(-1)?.close();0"); await wait(300);

 // Denied and absent microphone
 await js("(()=>{window.__realGum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:()=>Promise.reject(Object.assign(new Error('denied'),{name:'NotAllowedError'}))});return 0})()");
 await js("document.querySelector('.main .composer-dictate').click();0"); await wait(700);
 const denied = await js("(()=>{const b=document.querySelector('.main .dictation-bar');return b?{text:b.querySelector('.dictation-text').textContent,actions:[...b.querySelectorAll('.dictation-action')].map(x=>x.textContent)}:null})()");
 check('denied microphone explains system settings and offers settings, retry, close', [denied?.text, denied?.actions], ['Consenti a OpenComputer di usare il microfono nelle impostazioni di sistema.', ['Impostazioni microfono', 'Riprova', 'Chiudi']]);
 await js("document.querySelector('.main .dictation-bar [data-action=\"close\"]').click();0"); await wait(200);
 await js("Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:()=>Promise.reject(Object.assign(new Error('absent'),{name:'NotFoundError'}))});0");
 await js("document.querySelector('.main .composer-dictate').click();0"); await wait(600);
 const absent = await js("(()=>{const b=document.querySelector('.main .dictation-bar');return b?{text:b.querySelector('.dictation-text').textContent,actions:[...b.querySelectorAll('.dictation-action')].map(x=>x.textContent)}:null})()");
 check('absent microphone explains and offers retry and close', [absent?.text, absent?.actions], ['Microfono non disponibile. Collega un microfono e riprova.', ['Riprova', 'Chiudi']]);
 await js("document.querySelector('.main .dictation-bar [data-action=\"close\"]').click();0"); await wait(200);
 await js("Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:window.__realGum});0");

 // Remove the model from Settings, then: mic guides to Settings without asking for the microphone; a download with no
 // network ends in the network error state with its retry; no microphone prompt was opened for the missing model.
 await js("settings.open(); settings.page('composer');0"); await wait(350);
 await js("document.querySelector('[data-role=\"actions\"] [data-action=\"remove\"]').click();0"); await wait(200);
 await js("document.querySelector('[data-role=\"confirm-remove\"]').click();0"); await wait(900);
 check('model removed: absent state with download action and size', await js("(()=>{const s=document.querySelector('[data-part=\"dictation\"]');return {status:s.querySelector('[data-role=\"status\"]').textContent,actions:[...s.querySelectorAll('[data-role=\"actions\"] button')].map(b=>b.textContent)}})()"), { status: 'Modello da scaricare · Dimensione del download: 252 MB', actions: ['Scarica modello'] });
 await js("settings.dialog.close();0"); await wait(250);
 let gumAsked = 0; await js("(()=>{const real=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:(...a)=>{window.__gumAsked=(window.__gumAsked||0)+1;return real(...a)}});return 0})()");
 await js("document.querySelector('.main .composer-dictate').click();0"); await wait(500);
 const missing = await js("(()=>{const b=document.querySelector('.main .dictation-bar');return b?{text:b.querySelector('.dictation-text').textContent,actions:[...b.querySelectorAll('.dictation-action')].map(x=>x.textContent),asked:window.__gumAsked||0}:null})()");
 check('missing model guides to Settings and does not ask for the microphone', [missing?.text, missing?.actions, missing?.asked], ['Scarica il modello per dettare offline.', ['Apri impostazioni', 'Chiudi'], 0]);
 await js("document.querySelector('.main .dictation-bar [data-action=\"settings\"]').click();0"); await wait(500);
 check('Open settings lands on Composer with the offline dictation title focused', await js("[settings.dialog.open, settings.current, document.activeElement?.id]"), [true, 'composer', 'settings-dictation-title']);
 await js("document.querySelector('[data-role=\"actions\"] [data-action=\"download\"]').click();0");
 await until("Dictation.state && Dictation.state.phase === 'error'", 15000); await wait(250);
 check('download with no network reports the network error and offers retry', await js("(()=>{const s=document.querySelector('[data-part=\"dictation\"]');return {status:s.querySelector('[data-role=\"status\"]').textContent,actions:[...s.querySelectorAll('[data-role=\"actions\"] button')].map(b=>b.textContent)}})()"), { status: 'Connessione assente. Riprova quando sei online.', actions: ['Riprova download'] });
 check('no page errors', report.errors, []);
 assert.deepEqual(report.failed, []);
}).then(() => finish(), finish);
