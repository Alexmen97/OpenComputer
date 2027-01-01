(() => {
'use strict';

// Settings → Composer: what the message field does by itself (the predictions, scenarios) and, below them, offline
// dictation: the language, the local speech model and its one explicit download. All the work is on the main side
// (desktop/asr.js); this page shows its state and sends the user's choices.
const escapeHtml = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ARROW = '<svg viewBox="30 30 60 60" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M60 82V39"/><path d="M43 56 60 39 77 56"/></svg>';
const t = (key, params) => I18n.t(key, params);
const fmtSize = bytes => window.FileKinds?.formatSize ? FileKinds.formatSize(bytes) : `${Math.round(Number(bytes || 0) / 1e6)} MB`;
const langName = code => {
 try { return new Intl.DisplayNames([I18n.lang || 'en'], { type: 'language' }).of(code === 'jw' ? 'jv' : code) || code; } catch { return code; }
};

class ComposerSettings {
 constructor({ root, predictions, scenarios = null }) {
  const esc = key => escapeHtml(t(key));
  root.innerHTML = `
   <p class="settings-lead">${esc('settings.composer.lead')}</p>
   <section class="general-block">
    <div class="general-head memory-head">
     <span class="settings-label" id="settings-predictions-label">${esc('settings.composer.predictions')}</span>
     <button type="button" class="memory-switch" role="switch" aria-labelledby="settings-predictions-label"><span class="memory-switch-knob"></span></button>
    </div>
    <div class="predict-demo" aria-hidden="true">
     <div class="predict-demo-reply">
      <span class="predict-demo-ghost">${Glyphs.ghost}</span>
      <span class="predict-demo-lines"><i></i><i></i><i></i></span>
     </div>
     <div class="predict-demo-composer">
      <div class="predict-demo-field">
       <span class="predict-demo-ask">${esc('composer.placeholder')}</span>
       <span class="predict-demo-guess"><span class="predict-demo-words">${esc('settings.composer.demo')}</span><i class="predict-demo-caret"></i><kbd class="composer-key predict-demo-key">Tab</kbd></span>
      </div>
      <div class="predict-demo-tools"><i class="predict-demo-plus"></i><span class="predict-demo-send">${ARROW}</span></div>
     </div>
    </div>
    <p class="settings-hint">${esc('settings.composer.predictions.hint')}</p>
   </section>
   <section class="general-block" data-part="scenarios">
    <div class="general-head memory-head">
     <span class="settings-label" id="settings-scenarios-label">${esc('settings.composer.scenarios')}</span>
     <button type="button" class="memory-switch" role="switch" aria-labelledby="settings-scenarios-label"><span class="memory-switch-knob"></span></button>
    </div>
    <p class="settings-hint">${esc('settings.composer.scenarios.hint')}</p>
   </section>
   <section class="general-block dictation-settings" data-part="dictation" aria-labelledby="settings-dictation-title">
    <h3 class="dictation-settings-title" id="settings-dictation-title" tabindex="-1">${esc('settings.dictation.title')}</h3>
    <p class="settings-hint dictation-hint">${esc('settings.dictation.lead')}</p>
    <div class="dictation-settings-row">
     <label for="dictation-language">${esc('settings.dictation.language')}</label>
     <select id="dictation-language" class="dictation-language"></select>
     <p class="dictation-hint" data-role="lang-note" hidden>${esc('settings.dictation.unsupportedLanguage')}</p>
    </div>
    <div class="dictation-settings-row" data-role="model">
     <span class="dictation-settings-label">${esc('settings.dictation.model')}</span>
     <p class="dictation-model-name" data-role="model-name"></p>
     <div class="dictation-model-row">
      <span class="dictation-model-status" data-role="status" role="status" aria-live="polite" tabindex="-1"></span>
      <div class="dictation-model-actions" data-role="actions"></div>
     </div>
     <div class="dictation-progress" data-role="progress" role="progressbar" aria-label="${escapeHtml(t('settings.dictation.progressLabel'))}" aria-valuemin="0" aria-valuemax="100" hidden><div class="dictation-progress-fill"></div></div>
     <p class="dictation-model-meta" data-role="progress-text" hidden></p>
     <p class="dictation-model-meta" data-role="busy" hidden></p>
     <p class="dictation-model-meta" data-role="engine"></p>
     <div class="dictation-confirm" data-role="confirm" role="alertdialog" aria-labelledby="dictation-confirm-title" hidden>
      <p><strong id="dictation-confirm-title">${esc('settings.dictation.confirmTitle')}</strong><br><span>${esc('settings.dictation.confirmHint')}</span></p>
      <div class="dictation-confirm-actions">
       <button type="button" class="dictation-settings-button" data-role="confirm-cancel">${esc('files.cancel')}</button>
       <button type="button" class="dictation-settings-button is-primary" data-role="confirm-remove">${esc('settings.dictation.remove')}</button>
      </div>
     </div>
    </div>
   </section>`;
  const toggle = root.querySelector('.memory-switch'), demo = root.querySelector('.predict-demo');
  const sync = on => {
   toggle.setAttribute('aria-checked', String(on));
   demo.classList.toggle('is-off', !on);
  };
  toggle.addEventListener('click', () => predictions.setOn(!predictions.on));
  predictions.onChange(sync);
  sync(predictions.on);
  const block = root.querySelector('[data-part="scenarios"]'), offer = block.querySelector('.memory-switch');
  block.hidden = !scenarios;
  if (scenarios) {
   const show = on => offer.setAttribute('aria-checked', String(on));
   offer.addEventListener('click', () => scenarios.setOn(!scenarios.on));
   scenarios.onChange(show);
   show(scenarios.on);
  }
  this.root = root;
  this.dictation = this.setupDictation(root.querySelector('[data-part="dictation"]'));
 }

 setupDictation(section) {
  const bridge = window.opencomputer?.asr;
  const select = section.querySelector('.dictation-language');
  const note = section.querySelector('[data-role="lang-note"]');
  const modelName = section.querySelector('[data-role="model-name"]');
  const status = section.querySelector('[data-role="status"]');
  const actions = section.querySelector('[data-role="actions"]');
  const progress = section.querySelector('[data-role="progress"]');
  const fill = progress.querySelector('.dictation-progress-fill');
  const progressText = section.querySelector('[data-role="progress-text"]');
  const busyText = section.querySelector('[data-role="busy"]');
  const engine = section.querySelector('[data-role="engine"]');
  const confirm = section.querySelector('[data-role="confirm"]');
  const confirmCancel = confirm.querySelector('[data-role="confirm-cancel"]');
  const confirmRemove = confirm.querySelector('[data-role="confirm-remove"]');
  let state = null, confirming = false, rendered = '';

  const button = (key, label, run, { primary = false, disabled = false } = {}) => {
   const el = document.createElement('button'); el.type = 'button'; el.className = `dictation-settings-button${primary ? ' is-primary' : ''}`; el.dataset.action = key; el.textContent = label;
   if (disabled) el.disabled = true;
   el.addEventListener('click', run);
   return el;
  };
  const closeConfirm = (restore = true) => {
   confirming = false; confirm.hidden = true;
   if (restore) actions.querySelector('[data-action="remove"]')?.focus({ preventScroll: true });
  };
  confirmCancel.addEventListener('click', () => closeConfirm());
  confirmRemove.addEventListener('click', async () => {
   if (!bridge) return;
   confirmRemove.disabled = true;
   let result; try { result = await bridge.remove(); } catch { result = { ok: false }; }
   confirmRemove.disabled = false;
   if (result?.state) render(result.state);
   if (result?.ok) closeConfirm(false);
   else if (result?.reason === 'busy' || result?.reason === 'downloading') closeConfirm();
  });
  confirm.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeConfirm(); } });

  const render = next => {
   state = next;
   if (!state) return;
   // Remember where the keyboard was so a button replaced by the next state does not drop it on the page.
   const active = document.activeElement;
   const activeAction = section.contains(active) ? active?.dataset?.action || '' : '';
   const focusWasStatus = active === status;
   modelName.textContent = state.model?.name || '';
   const engineText = state.model ? t('settings.dictation.engineHint', { engine: state.model.engine, license: state.model.license?.name || '' }) : '';
   engine.textContent = engineText;
   engine.hidden = !engineText;
   // Language options: the model's languages, plus automatic detection, with names in the app's language.
   if (select.dataset.filled !== '1') {
    select.replaceChildren();
    const auto = document.createElement('option'); auto.value = 'auto'; auto.textContent = t('settings.dictation.auto'); select.append(auto);
    const codes = [...(state.languages || [])].map(code => ({ code, name: langName(code) })).sort((a, b) => a.name.localeCompare(b.name, I18n.lang));
    for (const { code, name } of codes) { const opt = document.createElement('option'); opt.value = code; opt.textContent = name.charAt(0).toLocaleUpperCase(I18n.lang) + name.slice(1); select.append(opt); }
    select.dataset.filled = '1';
    select.addEventListener('change', async () => {
     if (!bridge) return;
     const value = select.value;
     try { const res = await bridge.setLanguage(value); if (res?.state) render(res.state); } catch {}
    });
   }
   const supported = !!state.supported;
   select.disabled = !supported;
   select.value = state.language || 'auto';
   const invalidLang = select.value === '' || (select.value !== 'auto' && !(state.languages || []).includes(select.value));
   note.hidden = !invalidLang || !supported;
   if (select.value === '' && state.language) select.value = state.language;
   const phase = !supported ? 'unsupported' : state.phase || 'absent';
   const error = state.error || '';
   let statusText = '', buttons = [], showProgress = false, percent = null;
   if (phase === 'absent') {
    statusText = t('settings.dictation.absent');
    if (state.model?.bytes) statusText += ` · ${t('settings.dictation.size', { size: fmtSize(state.model.bytes) })}`;
    buttons.push(button('download', t('settings.dictation.download'), async () => { try { const s = await bridge.prepare(); if (s) render(s); } catch {} }, { primary: true }));
   } else if (phase === 'downloading' || phase === 'verifying') {
    const downloading = phase === 'downloading';
    statusText = t(downloading ? 'settings.dictation.downloading' : 'settings.dictation.verifying');
    showProgress = true;
    if (downloading && state.total) percent = Math.max(0, Math.min(100, Math.round((Number(state.got || 0) / state.total) * 100)));
    buttons.push(button('cancel', t(phase === 'verifying' ? 'settings.dictation.cancelDownload' : 'settings.dictation.cancelDownload'), async () => { try { const s = await bridge.cancel(); if (s) render(s); } catch {} }));
   } else if (phase === 'ready') {
    statusText = t('settings.dictation.ready');
    const busy = Number(state.busy || 0) > 0;
    buttons.push(button('remove', t('settings.dictation.remove'), () => { confirming = true; confirm.hidden = false; confirmCancel.focus({ preventScroll: true }); }, { disabled: busy }));
    busyText.hidden = !busy; busyText.textContent = busy ? t('settings.dictation.busy') : '';
   } else if (phase === 'error') {
    if (error === 'space') statusText = t('settings.dictation.errSpace');
    else if (error === 'invalid') statusText = t('settings.dictation.errInvalid');
    else if (error === 'remove') statusText = t('settings.dictation.errRemove');
    else statusText = t('settings.dictation.errNetwork');
    if (error === 'remove') buttons.push(button('retry-remove', t('settings.dictation.retryRemove'), async () => { try { const res = await bridge.remove(); if (res?.state) render(res.state); } catch {} }, { primary: true }));
    else buttons.push(button('retry', t('settings.dictation.retryDownload'), async () => { try { const s = await bridge.prepare(); if (s) render(s); } catch {} }, { primary: true }));
   } else if (phase === 'removing') {
    statusText = t('settings.dictation.removing');
   } else if (phase === 'unsupported') {
    statusText = t('settings.dictation.unsupported');
   }
   status.textContent = statusText;
   actions.replaceChildren(...buttons);
   progress.hidden = !showProgress;
   progress.classList.toggle('is-indeterminate', showProgress && percent === null);
   if (showProgress && percent !== null) {
    fill.style.width = `${percent}%`;
    progress.setAttribute('aria-valuenow', String(percent));
    progress.setAttribute('aria-valuetext', `${percent}%`);
   } else { fill.style.width = ''; progress.removeAttribute('aria-valuenow'); progress.removeAttribute('aria-valuetext'); }
   progressText.hidden = !(showProgress && percent !== null);
   progressText.textContent = percent !== null ? `${percent}%` : '';
   if (phase === 'ready' && Number(state.busy || 0) > 0) { busyText.hidden = false; busyText.textContent = t('settings.dictation.busy'); }
   if (!confirming) confirm.hidden = true;
   rendered = `${phase}:${error}:${state.busy || 0}:${statusText}`;
   // Keep the keyboard on the command that took the place of the one pressed, or on the state when there is none.
   if (activeAction && section.contains(document.activeElement) === false || (activeAction && !document.activeElement?.isConnected)) {
    const same = actions.querySelector(`[data-action="${activeAction}"]`);
    (same && !same.disabled ? same : actions.querySelector('button:not([disabled])') || status).focus?.({ preventScroll: true });
   } else if (focusWasStatus || (section.contains(active) && !document.activeElement?.isConnected)) {
    (actions.querySelector('button:not([disabled])') || status).focus?.({ preventScroll: true });
   }
  };

  if (!bridge) {
   render({ supported: false, phase: 'unsupported', language: 'auto', languages: [], model: { name: '', engine: '', license: {} } });
  } else {
   bridge.onState(render);
   bridge.state().then(render).catch(() => render({ supported: false, phase: 'unsupported', language: 'auto', languages: [], model: {} }));
  }
  this.dictationRender = render;
  this.dictationState = () => state;
  return section;
 }

 focusDictation() {
  const title = this.root?.querySelector('#settings-dictation-title');
  if (!title) return;
  try { title.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch { title.scrollIntoView?.(); }
  title.focus({ preventScroll: false });
  try { title.scrollIntoView({ block: 'start' }); } catch {}
 }
}

window.ComposerSettings = ComposerSettings;
})();
