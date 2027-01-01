(() => {
'use strict';

// Offline dictation in the message field: the microphone button, the bar that shows and commands the session, the audio
// capture and the insertion of the words into the draft. One session at a time for the whole app (desktop/asr.js keeps
// the claim); each window and each composer (main, split, mini, quick) has its own control bound to its own field.
const bridge = window.opencomputer;
const t = (key, params) => I18n.t(key, params);
const MIN_SAMPLES = 1600; // a tenth of a second at 16 kHz: less than this holds no word to transcribe.

const MIC = '<svg class="dictation-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/></svg>';
const PAUSE = '<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>';
const DOT = '<svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor" aria-hidden="true"><circle cx="8" cy="8" r="4"/></svg>';

let asrState = null;
let asrListeners = new Set();
let ownerControl = null;
let otherBusy = false;
let settingsOpener = null;
let controls = new Set();
let composing = new WeakMap();

function refreshAsr() {
 if (!bridge?.asr) return Promise.resolve(null);
 return bridge.asr.state().then(state => { asrState = state; broadcast(); return state; }).catch(() => null);
}
function broadcast() { for (const control of controls) control.syncIdle(); }

if (bridge?.asr) {
 bridge.asr.onState(state => { asrState = state; broadcast(); for (const fn of asrListeners) fn(state); });
 bridge.asr.state().then(state => { asrState = state; broadcast(); for (const fn of asrListeners) fn(state); }).catch(() => {});
}
if (bridge?.dictation) {
 bridge.dictation.status().then(status => { otherBusy = !!status?.busy; broadcast(); }).catch(() => {});
 bridge.dictation.onOwner(state => { otherBusy = !!state?.busy; broadcast(); });
}

// Escape with the keyboard in the owning composer cancels the dictation first, before any stop or close of a pane;
// an open menu or dialog takes it first (it sits above).
window.addEventListener('keydown', event => {
 if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
 if (document.querySelector('dialog[open], :popover-open')) return;
 for (const control of controls) {
  if (!control.session && control.state !== 'notice') continue;
  if (!control.composer?.contains(document.activeElement) && document.activeElement !== control.input) continue;
  event.preventDefault(); event.stopImmediatePropagation();
  if (control.session) control.cancel(); else control.closeBar();
  return;
 }
}, true);

// A protected chat was just locked: a dictation bound to it (or to anything no longer on screen) ends quietly.
document.addEventListener('opencomputer:chat-locked', () => {
 for (const control of controls) {
  if (control.session && (control.destinationKey() === '' || control.destinationKey() !== control.session.dest)) control.cancel({ silent: true });
 }
});

const fmtTime = seconds => {
 const total = Math.max(0, Math.floor(seconds));
 const m = Math.floor(total / 60), s = total % 60;
 return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

class DictationControl {
 constructor(options) {
  this.options = options;
  this.composer = options.composer;
  this.input = options.input;
  this.sendButton = options.sendButton || null;
  this.getDestination = options.getDestination || (() => 'draft');
  this.onChange = options.onChange || null;
  this.state = 'idle'; // idle | notice | starting | active | paused | processing | interrupted | transient
  this.notice = '';
  this.session = null;
  this.bar = null;
  this.timer = 0;
  this.closingTimer = 0;
  this.destroyed = false;
  this.focusWasOnButton = false;
  this.busyToken = '';
  this.wasBlocking = false;
  this.noticeDest = '';
  this.build();
  controls.add(this);
  this.input.addEventListener('compositionstart', () => composing.set(this.input, true));
  this.input.addEventListener('compositionend', () => { composing.set(this.input, false); this.compositionWaiters?.forEach(fn => fn()); this.compositionWaiters?.clear?.(); });
  this.onBlur = () => { if (this.session && this.state === 'active') this.pause(); };
  window.addEventListener('blur', this.onBlur);
  window.addEventListener('pagehide', () => this.cancelForLifecycle());
 }
 build() {
  const composer = this.composer, send = this.sendButton;
  composer.querySelectorAll(':scope > .composer-dictate, :scope > .dictation-bar').forEach(node => node.remove());
  const button = this.button = document.createElement('button');
  button.type = 'button';
  button.className = 'composer-dictate';
  button.innerHTML = MIC;
  button.addEventListener('click', () => this.onMicClick());
  if (send && send.parentElement) send.parentElement.insertBefore(button, send);
  else {
   const actions = composer.querySelector('.composer-actions');
   if (actions) actions.append(button);
  }
  this.syncIdle();
 }
 syncIdle() {
  if (!this.button) return;
  const mine = !!this.session || (['starting', 'active', 'paused', 'processing', 'interrupted'].includes(this.state));
  const busy = otherBusy && !mine;
  const label = mine ? t('dictation.goto') : busy ? t('dictation.busy') : t('dictation.start');
  if (this.button.getAttribute('aria-label') !== label) this.button.setAttribute('aria-label', label);
  if (this.button.title !== label) this.button.title = label;
  const blocking = this.blocksSend();
  this.composer.classList.toggle('is-dictating', blocking);
  this.button.classList.toggle('is-recording', this.state === 'active');
  this.button.classList.toggle('is-paused', this.state === 'paused');
  this.button.setAttribute('aria-pressed', String(mine));
  this.button.disabled = !bridge?.asr;
  if (!this.button.disabled && !label) this.button.setAttribute('aria-label', t('dictation.start'));
  // The composer's own Send/Queue control mirrors the suspension through its sync, which reads blocksSend().
  if (blocking !== this.wasBlocking) {
   this.wasBlocking = blocking; this.notifying = true;
   try { this.onChange?.(); } finally { this.notifying = false; }
  }
 }
 isAttached() { return !!this.composer && this.composer.isConnected && !this.destroyed; }
 destinationKey() { try { return String(this.getDestination() || ''); } catch { return ''; } }
 ownsSession() { return !!this.session; }
 blocksSend() { return !!this.session && ['starting', 'active', 'paused', 'processing', 'interrupted'].includes(this.state); }
 isSessionActive() { return this.blocksSend(); }

 onMicClick() {
  if (this.session) { this.focusCommands(); return; }
  if (this.state === 'notice') {
   const was = this.notice;
   this.state = 'idle';
   this.closeBar();
   if (was === 'busy' && !otherBusy) this.start();
   return;
  }
  if (otherBusy) { this.showNotice('busy'); return; }
  if (ownerControl && ownerControl !== this) return;
  this.start();
 }

 // ---- Bar ----
 ensureBar() {
  if (this.bar?.isConnected) return this.bar;
  const bar = this.bar = document.createElement('div');
  bar.className = 'dictation-bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', t('dictation.group'));
  bar.innerHTML = `
   <div class="dictation-status" aria-live="polite" aria-atomic="true">
    <span class="dictation-mark" aria-hidden="true"></span>
    <span class="dictation-text"></span>
    <span class="dictation-time" aria-hidden="true"></span>
   </div>
   <div class="dictation-actions"></div>`;
  const toolbar = this.composer.querySelector(':scope > .composer-toolbar');
  if (toolbar) this.composer.insertBefore(bar, toolbar);
  else this.composer.append(bar);
  this.statusEl = bar.querySelector('.dictation-status');
  this.markEl = bar.querySelector('.dictation-mark');
  this.textEl = bar.querySelector('.dictation-text');
  this.timeEl = bar.querySelector('.dictation-time');
  this.actionsEl = bar.querySelector('.dictation-actions');
  return bar;
 }
 closeBar({ restoreFocus = true } = {}) {
  clearTimeout(this.closingTimer);
  if (!this.bar) return;
  const hadFocus = this.bar.contains(document.activeElement);
  this.bar.remove();
  this.bar = this.statusEl = this.markEl = this.textEl = this.timeEl = this.actionsEl = null;
  this.noticeDest = '';
  if (this.state !== 'idle' && this.state !== 'starting' && this.state !== 'active' && this.state !== 'paused' && this.state !== 'processing' && this.state !== 'interrupted') this.state = 'idle';
  if (restoreFocus && hadFocus && this.isAttached() && this.input.offsetParent !== null) this.button?.focus({ preventScroll: true });
  this.syncIdle();
 }
 setActions(list, { focusKey = '', focusIfGone = '' } = {}) {
  const bar = this.ensureBar(), previous = document.activeElement, hadInBar = bar.contains(previous);
  const prevKey = previous?.dataset?.action || '';
  this.actionsEl.replaceChildren();
  for (const action of list) {
   if (!action) continue;
   const button = document.createElement('button');
   button.type = 'button';
   button.className = `dictation-action${action.primary ? ' is-primary' : ''}`;
   button.dataset.action = action.key;
   button.textContent = action.label;
   if (action.title) button.title = action.title;
   if (action.disabled) { button.setAttribute('aria-disabled', 'true'); button.classList.add('is-disabled'); if (action.why) { button.title = action.why; button.setAttribute('aria-description', action.why); } }
   button.addEventListener('click', event => { event.preventDefault(); if (button.getAttribute('aria-disabled') === 'true') return; action.run?.(); });
   this.actionsEl.append(button);
  }
  // Focus stays on the same command when it is still there (Pause becomes Resume); if it went away while focused,
  // move to the command that replaces it or to the first available one.
  if (hadInBar) {
   const same = this.actionsEl.querySelector(`[data-action="${focusKey || prevKey}"]`);
   const fallback = focusIfGone ? this.actionsEl.querySelector(`[data-action="${focusIfGone}"]`) : null;
   const usable = button => button && button.getAttribute('aria-disabled') !== 'true';
   const target = usable(same) ? same : usable(fallback) ? fallback : [...this.actionsEl.querySelectorAll('button')].find(usable);
   if (target) target.focus({ preventScroll: true });
  }
 }
 say(text, { alert = false, time = '' } = {}) {
  const bar = this.ensureBar();
  this.statusEl.setAttribute('role', alert ? 'alert' : 'status');
  // The state's own sign: a red dot while listening, a pause sign in pause. Every other state carries no sign and
  // leaves no empty slot before the words (VIS-170-09).
  const mark = this.state === 'active' ? DOT : this.state === 'paused' ? PAUSE : '';
  if (this.markEl && this.markEl.dataset.mark !== this.state) {
   this.markEl.dataset.mark = this.state;
   this.markEl.innerHTML = mark;
  }
  if (this.textEl.textContent !== text) this.textEl.textContent = text;
  this.timeEl.textContent = time;
  this.timeEl.hidden = !time;
  bar.dataset.state = this.state;
  bar.classList.toggle('is-alert', alert);
 }
 focusCommands() {
  if (!this.bar) return;
  const all = [...this.actionsEl.querySelectorAll('button')];
  const target = all.find(button => button.getAttribute('aria-disabled') !== 'true');
  (target || all[0])?.focus({ preventScroll: true });
 }
 focusMic() { if (this.isAttached()) this.button?.focus({ preventScroll: true }); }
 // While listening, Insert turns on as soon as enough audio has arrived, without a pause: same markup setActions makes,
 // the accessible description and reason follow the state, and a focused command stays where it is.
 syncInsertAction() {
  const button = this.actionsEl?.querySelector('[data-action="insert"]');
  if (!button) return;
  const ready = !!(this.session && this.session.samples >= MIN_SAMPLES), why = t('dictation.needAudio');
  if (ready) {
   button.removeAttribute('aria-disabled'); button.classList.remove('is-disabled');
   button.removeAttribute('aria-description'); button.removeAttribute('title');
  } else {
   button.setAttribute('aria-disabled', 'true'); button.classList.add('is-disabled');
   button.title = why; button.setAttribute('aria-description', why);
  }
 }

 // ---- Notices (no capture) ----
 showNotice(kind) {
  if (this.session) return;
  this.state = 'notice';
  this.notice = kind;
  // A notice belongs to the chat it was opened in: data refreshes, the end of a turn or typing in the field must not
  // dismiss it; only closing, retrying, starting a dictation or changing chat does (QA-170-09).
  this.noticeDest = this.destinationKey();
  this.ensureBar();
  const actions = [];
  let text = '', alert = false;
  if (kind === 'busy') { text = t('dictation.busy'); actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() }); }
  else if (kind === 'model-missing') {
   text = t('dictation.modelMissing');
   actions.push({ key: 'settings', label: t('dictation.openSettings'), run: () => { Dictation.settingsTrigger = this.button; this.closeBar(); Dictation.openSettings(); } });
   actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() });
  } else if (kind === 'unsupported') { text = t('dictation.unsupported'); actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() }); }
  else if (kind === 'denied') {
   alert = true; text = t('dictation.denied');
   if (asrState?.platform === 'darwin' || asrState?.platform === 'win32') actions.push({ key: 'mic-settings', label: t('dictation.micSettings'), run: () => bridge.asr.openMicSettings().catch(() => {}) });
   actions.push({ key: 'retry', label: t('dictation.retry'), run: () => this.start() });
   actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() });
  } else if (kind === 'absent') { alert = true; text = t('dictation.absent'); actions.push({ key: 'retry', label: t('dictation.retry'), run: () => this.start() }); actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() }); }
  else if (kind === 'no-words') { alert = true; text = t('dictation.noWords'); actions.push({ key: 'retry', label: t('dictation.retry'), run: () => this.start() }); actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() }); }
  else if (kind === 'engine-error') {
   alert = true; text = t('dictation.engineError');
   actions.push({ key: 'retry', label: t('dictation.retry'), run: () => this.start() });
   if (!asrState || asrState.phase !== 'ready') actions.push({ key: 'settings', label: t('dictation.openSettings'), run: () => { Dictation.settingsTrigger = this.button; this.closeBar(); Dictation.openSettings(); } });
   actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() });
  } else if (kind === 'interrupted') {
   alert = true; text = t('dictation.interrupted');
   if (this.session?.samples >= MIN_SAMPLES) {
    actions.push({ key: 'insert', label: t('dictation.insert'), primary: true, run: () => this.insert() });
    actions.push({ key: 'resume', label: t('dictation.resume'), run: () => this.resume() });
    actions.push({ key: 'cancel', label: t('dictation.cancel'), run: () => this.cancel() });
   } else {
    this.dropSession();
    actions.push({ key: 'retry', label: t('dictation.retry'), run: () => this.start() });
    actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() });
   }
  }
  this.say(text, { alert });
  this.setActions(actions, { focusIfGone: actions.some(a => a.key === 'cancel') ? 'cancel' : '' });
  this.syncIdle();
 }

 transient(kind) {
  this.state = 'transient';
  this.notice = kind;
  const text = kind === 'inserted' ? t('dictation.inserted') : t('dictation.cancelled');
  this.ensureBar();
  this.setActions([], {});
  this.say(text);
  const bar = this.bar;
  clearTimeout(this.closingTimer);
  this.closingTimer = setTimeout(() => {
   if (this.bar === bar && this.state === 'transient') { this.state = 'idle'; this.closeBar(); }
  }, 1700);
  this.syncIdle();
 }

 // ---- Session ----
 makeToken() { return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; }

 async start({ resume = false } = {}) {
  if (!bridge?.asr || (this.session && !resume)) return;
  if (!asrState) await refreshAsr();
  if (!asrState) { this.showNotice('unsupported'); return; }
  if (!asrState.supported) { this.showNotice('unsupported'); return; }
  if (asrState.phase !== 'ready') { this.showNotice('model-missing'); return; }
  const dest = this.destinationKey();
  if (!dest) return;
  if (!resume) {
   if (ownerControl && ownerControl !== this) { this.showNotice('busy'); return; }
   this.focusAtStart = document.activeElement;
   this.focusWasOnButton = document.activeElement === this.button || document.activeElement === document.body || !document.activeElement;
   const token = this.makeToken();
   let claimed;
   try { claimed = await bridge.dictation.claim(token); } catch { claimed = { ok: false }; }
   if (!claimed?.ok) { this.showNotice('busy'); return; }
   if (!this.isAttached() || this.destinationKey() !== dest) { this.releaseToken(token); return; }
   ownerControl = this; this.busyToken = token;
   this.session = { token, dest, language: asrState.language || 'auto', chunks: [], samples: 0, activeMs: 0, activeSince: 0, capture: null, cancelled: false, startedAt: Date.now() };
  }
  const session = this.session;
  if (!session) return;
  clearTimeout(this.closingTimer);
  this.state = 'starting';
  this.ensureBar();
  this.say(t('dictation.waitingPermission'));
  this.setActions([{ key: 'cancel', label: t('dictation.cancel'), run: () => this.cancel() }], { focusKey: 'cancel' });
  this.syncIdle();
  let access = 'unknown';
  try { access = await bridge.asr.micAccess(); } catch {}
  if (session.cancelled || this.session !== session) return;
  if (access === 'denied' || access === 'restricted') {
   if (resume && session.samples >= MIN_SAMPLES) { this.state = 'interrupted'; this.say(t('dictation.interrupted'), { alert: true }); this.showInterruptedActions(); this.syncIdle(); return; }
   this.dropSession(); this.showNotice('denied'); return;
  }
  this.say(t('dictation.startingMic'));
  try {
   await this.openAudio(session);
  } catch (error) {
   if (session.cancelled || this.session !== session) return;
   const name = String(error?.name || '');
   if (resume && this.session === session) { this.state = 'interrupted'; this.say(t('dictation.interrupted'), { alert: true }); this.showInterruptedActions(); this.syncIdle(); return; }
   if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') { this.dropSession(); this.showNotice('denied'); return; }
   this.dropSession(); this.showNotice('absent'); return;
  }
  if (session.cancelled || this.session !== session || !this.isAttached() || this.destinationKey() !== session.dest) {
   if (this.session === session) this.cancel({ silent: true });
   return;
  }
  this.state = 'active';
  this.say(t('dictation.listening'), { time: this.timeText() });
  this.setActions([
   { key: 'toggle', label: t('dictation.pause'), title: t('dictation.pause'), run: () => this.pause() },
   { key: 'cancel', label: t('dictation.cancel'), run: () => this.cancel() },
   { key: 'insert', label: t('dictation.insert'), primary: true, disabled: session.samples < MIN_SAMPLES, why: t('dictation.needAudio'), run: () => this.insert() },
  ], { focusKey: 'toggle', focusIfGone: 'cancel' });
  if (this.focusWasOnButton) {
   this.focusWasOnButton = false;
   const now = document.activeElement;
   if (now === this.button || now === this.focusAtStart || now === document.body || !now) this.focusCommands();
  }
  this.startTimer();
  this.syncIdle();
 }

 showInterruptedActions() {
  const actions = [];
  const hasAudio = this.session?.samples >= MIN_SAMPLES;
  if (hasAudio) actions.push({ key: 'insert', label: t('dictation.insert'), primary: true, run: () => this.insert() });
  actions.push({ key: 'resume', label: t('dictation.resume'), run: () => this.resume() });
  actions.push({ key: 'cancel', label: t('dictation.cancel'), run: () => this.cancel() });
  if (!hasAudio) { actions.push({ key: 'retry', label: t('dictation.retry'), run: () => this.start() }); actions.push({ key: 'close', label: t('dictation.close'), run: () => this.closeBar() }); }
  this.setActions(actions, { focusIfGone: hasAudio ? 'insert' : 'retry' });
 }

 async openAudio(session) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no microphone'), { name: 'NotFoundError' });
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  if (session.cancelled || this.session !== session) { stream.getTracks().forEach(track => track.stop()); return; }
  let ctx;
  try { ctx = new AudioContext({ sampleRate: 16000 }); } catch { ctx = new AudioContext(); }
  const source = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const gain = ctx.createGain(); gain.gain.value = 0;
  proc.onaudioprocess = event => {
   if (this.session !== session || this.state !== 'active') return;
   const data = event.inputBuffer.getChannelData(0);
   const copy = new Float32Array(data.length); copy.set(data);
   session.chunks.push({ data: copy, rate: ctx.sampleRate });
   const had = session.samples >= MIN_SAMPLES;
   session.samples += Math.round(data.length * 16000 / ctx.sampleRate);
   if (!had && session.samples >= MIN_SAMPLES) this.syncInsertAction();
  };
  source.connect(proc); proc.connect(gain); gain.connect(ctx.destination);
  try { await ctx.resume(); } catch {}
  const track = stream.getAudioTracks()[0];
  track?.addEventListener('ended', () => { if (this.session === session && (this.state === 'active' || this.state === 'paused')) this.interrupted(); });
  session.capture = { stream, ctx, source, proc, gain, track };
  session.activeSince = performance.now();
 }

 stopCapture(session) {
  const cap = session?.capture;
  if (!cap) return;
  session.capture = null;
  if (session.activeSince) { session.activeMs += performance.now() - session.activeSince; session.activeSince = 0; }
  try { cap.proc.onaudioprocess = null; cap.source.disconnect(); cap.proc.disconnect(); cap.gain.disconnect(); } catch {}
  try { cap.track?.stop(); } catch {}
  try { cap.stream.getTracks().forEach(track => track.stop()); } catch {}
  try { cap.ctx.close?.(); } catch {}
 }

 startTimer() {
  clearInterval(this.timer);
  const tick = () => { if (this.state === 'active' && this.timeEl) this.timeEl.textContent = this.timeText(); };
  tick();
  this.timer = setInterval(tick, 500);
 }
 timeText() {
  const s = this.session; if (!s) return '';
  const ms = s.activeMs + (s.activeSince ? performance.now() - s.activeSince : 0);
  return fmtTime(ms / 1000);
 }

 pause() {
  const s = this.session;
  if (!s || this.state !== 'active') return;
  this.stopCapture(s);
  clearInterval(this.timer);
  this.state = 'paused';
  this.say(t('dictation.paused'), { time: this.timeText() });
  this.setActions([
   { key: 'toggle', label: t('dictation.resume'), title: t('dictation.resume'), run: () => this.resume() },
   { key: 'cancel', label: t('dictation.cancel'), run: () => this.cancel() },
   { key: 'insert', label: t('dictation.insert'), primary: true, disabled: s.samples < MIN_SAMPLES, why: t('dictation.needAudio'), run: () => this.insert() },
  ], { focusKey: 'toggle', focusIfGone: 'cancel' });
  this.syncIdle();
 }

 resume() {
  const s = this.session;
  if (!s || this.state !== 'paused' && this.state !== 'interrupted') return;
  if (ownerControl && ownerControl !== this) return;
  this.start({ resume: true });
 }

 interrupted() {
  const s = this.session;
  if (!s) return;
  this.stopCapture(s);
  clearInterval(this.timer);
  this.state = 'interrupted';
  this.say(t('dictation.interrupted'), { alert: true });
  this.showInterruptedActions();
  if (s.samples < MIN_SAMPLES) this.dropSession({ release: true });
  this.syncIdle();
 }

 dropSession({ release = true } = {}) {
  const s = this.session;
  if (!s) return;
  clearInterval(this.timer);
  this.stopCapture(s);
  s.cancelled = true;
  this.session = null;
  if (release) this.releaseToken(s.token);
}
 releaseToken(token) {
  if (!token) return;
  if (ownerControl && ownerControl.busyToken === token) ownerControl = null;
  if (this.busyToken === token) this.busyToken = '';
  try { bridge?.dictation?.release(token).catch(() => {}); } catch {}
 }

 cancel({ silent = false } = {}) {
  const hadSession = !!this.session;
  if (this.session) this.dropSession();
  clearInterval(this.timer);
  if (silent) { if (hadSession) { this.state = 'idle'; this.closeBar({ restoreFocus: false }); this.syncIdle(); } return; }
  if (hadSession || ['starting', 'active', 'paused', 'processing', 'interrupted'].includes(this.state)) {
   this.state = 'transient';
   this.transient('cancelled');
   this.syncIdle();
  } else { this.state = 'idle'; this.closeBar(); }
 }
 cancelForLifecycle() {
  if (this.session) { this.dropSession(); this.state = 'idle'; this.closeBar({ restoreFocus: false }); }
  else if (this.state === 'notice' || this.state === 'transient') { clearTimeout(this.closingTimer); this.state = 'idle'; this.closeBar({ restoreFocus: false }); }
  this.syncIdle();
 }

 whenNotComposing() {
  if (!composing.get(this.input)) return Promise.resolve(true);
  return new Promise(resolve => {
   this.compositionWaiters ||= new Set();
   this.compositionWaiters.add(resolve);
  }).then(() => true);
 }

 async insert() {
  const s = this.session;
  if (!s || !['active', 'paused', 'interrupted'].includes(this.state)) return;
  if (s.samples < MIN_SAMPLES) return;
  if (this.state === 'active') { this.stopCapture(s); }
  clearInterval(this.timer);
  this.state = 'processing';
  this.say(t('dictation.processing'));
  this.setActions([{ key: 'cancel', label: t('dictation.cancel'), run: () => this.cancel() }], { focusIfGone: 'cancel' });
  this.syncIdle();
  const pcm = this.pcm(s);
  let result;
  try { result = await bridge.asr.transcribe(pcm, s.language); } catch { result = { ok: false, error: 'engine' }; }
  if (s.cancelled || this.session !== s) return; // Annulla, another chat, a closed mini window: the late answer is let go.
  const text = String(result?.text || '').trim();
  if (!result?.ok) {
   this.dropSession();
   if (result?.error === 'model') refreshAsr().then(() => { if (this.state === 'processing') this.showNotice('engine-error'); });
   else this.showNotice('engine-error');
   this.syncIdle();
   return;
  }
  if (!text) {
   this.dropSession();
   this.showNotice('no-words');
   this.syncIdle();
   return;
  }
  await this.whenNotComposing();
  if (s.cancelled || this.session !== s) return;
  if (!this.isAttached() || this.destinationKey() !== s.dest) { this.dropSession(); this.state = 'idle'; this.closeBar({ restoreFocus: false }); return; }
  const active = document.activeElement;
  const elsewhere = active && active !== this.input && active !== this.button && !this.composer.contains(active) && active !== document.body;
  if (!elsewhere) {
   try { this.input.focus({ preventScroll: true }); const end = this.input.value.length; this.input.setSelectionRange(end, end); } catch {}
  }
  const inserted = this.insertPlainText(text, { keepFocus: elsewhere });
  this.dropSession();
  if (!inserted) { this.state = 'idle'; this.closeBar({ restoreFocus: false }); return; }
  this.transient('inserted');
  this.syncIdle();
  if (!elsewhere) {
   try { this.input.focus({ preventScroll: true }); const end = this.input.value.length; this.input.setSelectionRange(end, end); } catch {}
  }
  this.onChange?.();
 }

 insertPlainText(text, { keepFocus = false } = {}) {
  const input = this.input, before = input.value;
  if (!text) return false;
  const sep = before && !/\s$/.test(before) ? ' ' : '';
  const addition = sep + text;
  const end = before.length;
  if (!keepFocus && document.activeElement === input) {
   // One native editing command: Ctrl/Cmd+Z takes the whole dictation out in one step and keeps what was typed before.
   const selection = [input.selectionStart, input.selectionEnd];
   try {
    input.setSelectionRange(end, end);
    const done = document.execCommand('insertText', false, addition);
    if (done && input.value === before + addition) return true;
   } catch {}
   // Put the field back exactly as it was, then use the plain range change below.
   const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
   try { if (setter) setter.call(input, before); else input.value = before; } catch { input.value = before; }
   try { input.setSelectionRange(selection[0], selection[1]); } catch {}
  }
  // The field was not focused (or the editing command refused): the same range change, the same input event.
  input.setRangeText(addition, end, end, 'end');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
 }

 pcm(session) {
  const parts = [], rates = new Set();
  let total = 0;
  for (const chunk of session.chunks) { parts.push(chunk.data); total += chunk.data.length; rates.add(chunk.rate); }
  const rate = [...rates][0] || 16000;
  const merged = new Float32Array(total);
  let at = 0;
  for (const part of parts) { merged.set(part, at); at += part.length; }
  if (rate === 16000) return merged;
  // The browser gave another rate: linear resampling to the 16 kHz the speech model reads.
  const ratio = rate / 16000, outLength = Math.max(1, Math.round(total / ratio)), out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
   const pos = i * ratio, i0 = Math.floor(pos), i1 = Math.min(total - 1, i0 + 1), frac = pos - i0;
   out[i] = (merged[i0] || 0) * (1 - frac) + (merged[i1] || 0) * frac;
  }
  return out;
 }

 // Called by a composer when its chat or draft may have changed: the session belongs to the destination it started in.
 onDestinationMayChange() {
  const dest = this.destinationKey();
  if (this.session && dest !== this.session.dest) this.cancel({ silent: true });
  // Notices stay through typing, data refreshes and the end of a turn; they go only when the destination chat changes.
  if (!this.session && this.state === 'notice' && this.notice !== 'busy' && dest !== this.noticeDest) this.closeBar({ restoreFocus: false });
 }

 destroy() {
  this.cancelForLifecycle();
  window.removeEventListener('blur', this.onBlur);
  if (this.bar?.isConnected) this.bar.remove();
  this.button?.remove();
  this.destroyed = true;
  controls.delete(this);
 }
}

const Dictation = {
 controls,
 settingsTrigger: null,
 restoreSettingsFocus() {
  const trigger = Dictation.settingsTrigger;
  if (!trigger || !trigger.isConnected) return false;
  Dictation.settingsTrigger = null;
  trigger.focus({ preventScroll: true });
  return document.activeElement === trigger;
 },
 get state() { return asrState; },
 onAsrState(fn) { asrListeners.add(fn); if (asrState) fn(asrState); return () => asrListeners.delete(fn); },
 setSettingsOpener(fn) { settingsOpener = fn; },
 openSettings() {
  if (settingsOpener) { settingsOpener(); return; }
  if (bridge?.quickChat) { bridge.quickChat.settings({ page: 'composer', section: 'dictation' }); return; }
  window.settings?.open?.();
  window.settings?.page?.('composer');
  window.composerSettings?.focusDictation?.();
 },
 attach(options) {
  const control = new DictationControl(options);
  return control;
 },
 blocksSend(composer) {
  if (!composer) return false;
  const control = [...controls].find(one => one.composer === composer);
  return !!control?.blocksSend();
 },
 isActive(composer) {
  const control = [...controls].find(one => one.composer === composer);
  return !!control?.isSessionActive();
 },
 refresh() { return refreshAsr(); },
};

window.Dictation = Dictation;
})();
