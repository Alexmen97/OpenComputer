(() => {
'use strict';

// "File prodotti" and "File della chat": the sidebar collection, the per-chat view, the card with its safe preview,
// the actions on files, the menu of a row and the little blocks under the messages that made them. Everything here
// works on opaque references from desktop/produced.js: no local path reaches the page, and every action is checked
// again on the main side (a protected chat, a moved file, a swapped link, a change while the card was open).
const bridge = window.opencomputer?.files;
const quick = window.opencomputer?.quickChat;
const t = (key, params) => I18n.t(key, params);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DOC = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h6"/></svg>';
const ELLIPSIS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6"/></svg>';
const CLEAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';

const CATEGORIES = ['all', 'documents', 'images', 'media', 'code', 'other'];
let seq = 0;
let bound = new Map(); // controller -> { chatId, kind, panel }
let live = null; // the global announcer
let activeCard = null;
let activeMenu = null;

const fmtSize = bytes => {
 if (bytes == null || !Number.isFinite(Number(bytes))) return '';
 const b = Number(bytes);
 if (window.FileKinds?.formatSize) return FileKinds.formatSize(b);
 if (b < 1000) return `${b} B`;
 const units = ['KB', 'MB', 'GB']; let v = b / 1000, u = 0;
 while (v >= 1000 && u < units.length - 1) { v /= 1000; u++; }
 return `${v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)} ${units[u]}`;
};
const fmtDate = ms => {
 if (!ms) return '';
 try { return new Date(ms).toLocaleDateString(I18n.lang, { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; }
};
const iconFor = item => {
 const info = FileKinds?.describe ? FileKinds.describe(item.name) : { tone: '120, 120, 120', glyph: 'text', label: 'FILE', name: 'File', ext: item.ext };
 return { html: FileKinds?.icon ? FileKinds.icon(info) : DOC, title: FileKinds?.title ? FileKinds.title(info) : (item.ext || '').toUpperCase() };
};
const originText = item => item.origin === 'attachment' ? t('files.originAttachment') : item.via === 'command' ? t('files.originCommand') : t('files.originGenerated');
const catLabel = cat => t(`files.cat.${cat}`);

function announce(text) {
 live ||= (() => { const el = document.createElement('div'); el.className = 'sr-only'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.append(el); return el; })();
 live.textContent = '';
 requestAnimationFrame(() => { live.textContent = text; });
}

function escapeText(el, text) { el.textContent = text; return el; }

// ---- The modal card ----
function ensureDialog() {
 if (activeCard?.dialog?.isConnected) return activeCard.dialog;
 const dialog = document.createElement('dialog');
 dialog.className = 'files-card-dialog';
 dialog.innerHTML = `
  <div class="files-card" role="document">
   <header class="files-card-head">
    <span class="files-card-icon"></span>
    <span class="files-card-heading"><span class="files-card-name" tabindex="-1"></span><span class="files-card-chat"></span></span>
   </header>
   <p class="files-card-meta"></p>
   <div class="files-card-status" role="status" aria-live="polite"></div>
   <div class="files-card-body" tabindex="0"></div>
   <footer class="files-card-foot"></footer>
  </div>`;
 dialog.addEventListener('cancel', event => { event.preventDefault(); closeCard(); });
 dialog.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const buttons = [...dialog.querySelectorAll('button:not([disabled]):not([aria-disabled="true"]), [tabindex="0"]')].filter(el => el.offsetParent !== null);
  if (!buttons.length) return;
  const first = buttons[0], last = buttons[buttons.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
 });
 dialog.addEventListener('mousedown', event => { if (event.target === dialog) closeCard(); });
 document.body.append(dialog);
 return dialog;
}

function closeCard({ restoreFocus = true } = {}) {
 const card = activeCard;
 activeCard = null;
 if (!card) return;
 card.dialog?.close?.();
 card.dialog?.remove?.();
 if (card.viewer?.open) card.viewer.close();
 if (restoreFocus) {
  const back = card.trigger && card.trigger.isConnected ? card.trigger : null;
  if (back) back.focus({ preventScroll: true });
  else document.querySelector('.files-sidebar-input')?.focus({ preventScroll: true });
 }
}

function cardActions(item, card, state) {
 const actions = card.footer;
 actions.replaceChildren();
 const add = (key, label, run, { primary = false, disabled = false, why = '' } = {}) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `files-card-action${primary ? ' is-primary' : ''}`;
  button.dataset.action = key;
  button.textContent = label;
  if (disabled) { button.setAttribute('aria-disabled', 'true'); button.classList.add('is-disabled'); if (why) { button.title = why; button.setAttribute('aria-description', why); } }
  button.addEventListener('click', event => {
   event.preventDefault();
   if (button.getAttribute('aria-disabled') === 'true') return;
   run();
  });
  actions.append(button);
  return button;
 };
 const available = state.available && item.available;
 const openLabel = item.open === 'system' ? t('files.action.openSystem') : t('files.action.open');
 const openWhy = !available ? t('files.missing') : item.open === 'none' ? t('files.openBlocked') : '';
 add('open', openLabel, () => openItem(card, false), { primary: true, disabled: !available || item.open === 'none', why: openWhy });
 add('reveal', t('files.action.reveal'), () => revealItem(card), { disabled: !available, why: available ? '' : t('files.missing') });
 add('jump', t('files.action.jump'), () => jumpItem(card), { disabled: false });
 add('close', t('files.action.close'), () => closeCard());
}

function renderCardBody(card, item, result) {
 const body = card.dialog.querySelector('.files-card-body');
 body.replaceChildren();
 const preview = result?.preview;
 if (!result?.ok) {
  const box = document.createElement('div'); box.className = 'files-preview-state is-missing';
  box.append(escapeText(Object.assign(document.createElement('strong'), {}), t('files.missing')), escapeText(document.createElement('span'), t('files.missingHint')));
  body.append(box);
  return;
 }
 if (preview.kind === 'text') {
  const pre = document.createElement('pre'); pre.className = 'files-preview-text'; pre.textContent = preview.text;
  body.append(pre);
  if (preview.partial) body.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-preview-note' }), t('files.previewPartial')));
 } else if (preview.kind === 'image') {
  const img = document.createElement('img'); img.className = 'files-preview-image'; img.alt = item.name; img.src = preview.dataUrl; img.decoding = 'async';
  body.append(img);
  const meta = document.createElement('p'); meta.className = 'files-preview-note'; meta.textContent = `${preview.width} × ${preview.height}`;
  body.append(meta);
 } else if (preview.kind === 'empty') {
  body.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-preview-state' }), t('files.emptyFile')));
 } else if (preview.kind === 'too-big') {
  body.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-preview-state' }), t('files.previewTooBig')));
 } else if (preview.kind === 'missing') {
  const box = document.createElement('div'); box.className = 'files-preview-state is-missing';
  box.append(escapeText(Object.assign(document.createElement('strong'), {}), t('files.missing')), escapeText(document.createElement('span'), t('files.missingHint')));
  body.append(box);
 } else {
  body.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-preview-state' }), t('files.previewUnavailable')));
 }
}

function fillCardMeta(card, item) {
 card.dialog.querySelector('.files-card-chat').textContent = [item.chatTitle || '', originText(item)].filter(Boolean).join(' · ');
 const parts = [fmtDate(item.at), fmtSize(item.size)].filter(Boolean);
 card.dialog.querySelector('.files-card-meta').textContent = parts.join(' · ');
 card.dialog.querySelector('.files-card-meta').hidden = !parts.length;
}

async function openCard(item, trigger, { onLocked = null } = {}) {
 if (!bridge) return;
 closeMenu();
 if (activeCard) closeCard({ restoreFocus: false });
 const dialog = ensureDialog();
 const card = activeCard = { id: item.id, chatId: item.chatId, item, trigger, dialog, onLocked, viewer: null, token: ++seq, state: { available: item.available }, loading: true };
 card.footer = dialog.querySelector('.files-card-foot');
 dialog.querySelector('.files-card-icon').innerHTML = iconFor(item).html;
 dialog.querySelector('.files-card-name').textContent = item.name;
 dialog.querySelector('.files-card-icon').title = iconFor(item).title;
 fillCardMeta(card, item);
 const status = dialog.querySelector('.files-card-status'); status.textContent = '';
 const body = dialog.querySelector('.files-card-body'); body.replaceChildren(escapeText(Object.assign(document.createElement('p'), { className: 'files-preview-state' }), t('files.loading')));
 cardActions(item, card, card.state);
 dialog.showModal();
 dialog.querySelector('.files-card-name').focus({ preventScroll: true });
 let result;
 try { result = await bridge.preview(item.id); } catch { result = { ok: false, reason: 'unavailable' }; }
 if (activeCard !== card || card.token !== seq) return;
 card.loading = false;
 if (!result?.ok && result.reason === 'locked') { closeCard({ restoreFocus: false }); card.onLocked?.(); return; }
 if (result?.item) {
  Object.assign(item, result.item);
  card.state.available = item.available;
  dialog.querySelector('.files-card-icon').innerHTML = iconFor(item).html;
  fillCardMeta(card, item);
 }
 if (result?.ok && result.preview?.kind === 'image' && result.preview.dataUrl) {
  const probe = new Image();
  probe.onerror = () => { if (activeCard === card) renderCardBody(card, item, { ok: true, preview: { kind: 'none' } }); };
  probe.src = result.preview.dataUrl;
 }
 card.lastResult = result;
 renderCardBody(card, item, result);
 cardActions(item, card, card.state);
 card.onLocked = onLocked;
 card.openResult = result;
 if (result?.ok && (result.preview?.kind === 'missing' || result.item?.available === false)) sidebar?.refresh?.({ quiet: true });
}

// Open in the app's viewer (safe formats) or ask before handing an ordinary file to the desktop.
async function openItem(card, systemConfirmed = false) {
 const item = card.item;
 if (!item.available) return;
 if (item.open === 'system' && !systemConfirmed) { confirmSystemOpen(card); return; }
 if (item.open === 'system' && systemConfirmed) {
  const res = await bridge.launch(item.id).catch(() => ({ ok: false, reason: 'open-failed' }));
  if (activeCard !== card) return;
  if (!res?.ok) {
   if (res?.reason === 'missing') { markMissing(card); setCardStatus(card, t('files.missing')); }
   else setCardStatus(card, t('files.openFailed'), true);
  }
  return;
 }
 let result;
 try { result = await bridge.preview(item.id); } catch { result = { ok: false, reason: 'unavailable' }; }
 if (activeCard !== card) return;
 if (!result?.ok) {
  if (result?.reason === 'locked') { closeCard({ restoreFocus: false }); card.onLocked?.(); return; }
  if (result?.reason === 'missing') { markMissing(card); setCardStatus(card, t('files.missing'), true); }
  else setCardStatus(card, t('files.openFailed'), true);
  return;
 }
 if (result.preview?.kind === 'none' || result.preview?.kind === 'too-big') { setCardStatus(card, t('files.openFailed'), true); return; }
 openViewer(card, result);
}

function setCardStatus(card, text, alert = false) {
 const status = card.dialog.querySelector('.files-card-status');
 status.setAttribute('role', alert ? 'alert' : 'status');
 status.textContent = text;
}
function markMissing(card) {
 card.state.available = false; card.item.available = false;
 renderCardBody(card, card.item, { ok: false, reason: 'missing' });
 cardActions(card.item, card, card.state);
}

function confirmSystemOpen(card) {
 if (card.dialog.querySelector('.files-confirm')) return;
 const box = document.createElement('div'); box.className = 'files-confirm'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-label', t('files.openConfirm', { name: card.item.name }));
 box.innerHTML = `<p></p><div class="files-confirm-actions"></div>`;
 box.querySelector('p').textContent = t('files.openConfirm', { name: card.item.name });
 const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'files-card-action'; cancel.textContent = t('files.cancel');
 const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'files-card-action is-primary'; ok.textContent = t('files.openConfirmYes');
 cancel.addEventListener('click', () => { box.remove(); card.footer?.querySelector('[data-action="open"]')?.focus(); });
 ok.addEventListener('click', () => { box.remove(); openItem(card, true); });
 box.querySelector('.files-confirm-actions').append(cancel, ok);
 box.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel.click(); } });
 card.dialog.querySelector('.files-card').append(box);
 cancel.focus({ preventScroll: true });
}

async function revealItem(card) {
 const res = await bridge.reveal(card.item.id).catch(() => ({ ok: false, reason: 'reveal-failed' }));
 if (activeCard !== card) return;
 if (!res?.ok) {
  if (res?.reason === 'missing') { markMissing(card); setCardStatus(card, t('files.missing'), true); }
  else if (res?.reason === 'locked') { closeCard({ restoreFocus: false }); card.onLocked?.(); }
  else setCardStatus(card, t('files.revealFailed'), true);
 }
}

async function jumpItem(card) {
 const item = card.item;
 let loc;
 try { loc = await bridge.locate(item.id); } catch { loc = { ok: false, reason: 'unavailable' }; }
 if (activeCard !== card) return;
 if (!loc?.ok) {
  if (loc?.reason === 'locked') { closeCard({ restoreFocus: false }); card.onLocked?.(); return; }
  setCardStatus(card, t('files.jumpMissing'), true);
  return;
 }
 const outcome = await jumpTo(loc.chatId, loc.anchor, loc.source || 'chats');
 if (activeCard !== card) return;
 if (outcome === 'ok') { closeCard({ restoreFocus: false }); announce(t('files.jumpReached')); }
 else if (outcome === 'locked') { closeCard({ restoreFocus: false }); card.onLocked?.(); }
 else if (outcome === 'message-gone') { closeCard(); announce(t('files.jumpMissing')); document.querySelector('.files-sidebar-input')?.focus({ preventScroll: true }); }
 else { setCardStatus(card, t('files.jumpMissing'), true); }
}

// ---- In-app viewer for the files the collection may open: text and raster images, nothing active ----
function openViewer(card, result) {
 const dialog = document.createElement('dialog');
 dialog.className = 'files-viewer-dialog';
 dialog.innerHTML = `<div class="files-viewer"><header class="files-viewer-head"><span class="files-card-icon"></span><span class="files-card-name"></span><button type="button" class="files-viewer-close"></button></header><div class="files-card-body" tabindex="0"></div></div>`;
 dialog.querySelector('.files-card-icon').innerHTML = iconFor(card.item).html;
 dialog.querySelector('.files-card-name').textContent = card.item.name;
 dialog.querySelector('.files-viewer-close').textContent = t('files.action.close');
 dialog.querySelector('.files-viewer-close').addEventListener('click', () => closeViewer());
 dialog.addEventListener('cancel', event => { event.preventDefault(); closeViewer(); });
 document.body.append(dialog);
 const viewer = { dialog, open: true, close: () => { dialog.close?.(); dialog.remove(); card.viewer = null; card.footer?.querySelector('[data-action="open"]')?.focus({ preventScroll: true }); } };
 const closeViewer = viewer.close;
 card.viewer = viewer;
 const body = dialog.querySelector('.files-card-body');
 const preview = result.preview;
 if (preview.kind === 'text') {
  const pre = document.createElement('pre'); pre.className = 'files-preview-text'; pre.textContent = preview.text; body.append(pre);
  if (preview.partial) body.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-preview-note' }), t('files.previewPartial')));
 } else if (preview.kind === 'image') {
  const img = document.createElement('img'); img.className = 'files-preview-image'; img.alt = card.item.name; img.src = preview.dataUrl; img.draggable = false; body.append(img);
 }
 dialog.showModal();
 dialog.querySelector('.files-viewer-close').focus({ preventScroll: true });
}

// ---- Row menu (same direct actions, readable reasons when unavailable) ----
function closeMenu() {
 if (activeMenu?.el?.isConnected) activeMenu.el.remove();
 if (activeMenu?.trigger?.isConnected && activeMenu?.restore) activeMenu.trigger.focus({ preventScroll: true });
 activeMenu = null;
}
function openMenu(item, button, { onLocked = null } = {}) {
 if (activeMenu?.trigger === button) { activeMenu.restore = false; closeMenu(); return; }
 const restore = !!activeMenu;
 closeMenu();
 const menu = document.createElement('div'); menu.className = 'files-menu'; menu.setAttribute('role', 'menu');
 const entries = [
  { key: 'open', label: item.open === 'system' ? t('files.action.openSystem') : t('files.action.open'), enabled: item.available && item.open !== 'none', why: !item.available ? t('files.missing') : item.open === 'none' ? t('files.openBlocked') : '' },
  { key: 'reveal', label: t('files.action.reveal'), enabled: item.available, why: item.available ? '' : t('files.missing') },
  { key: 'jump', label: t('files.action.jump'), enabled: true, why: '' },
 ];
 for (const entry of entries) {
  const el = document.createElement('button'); el.type = 'button'; el.className = 'files-menu-item'; el.dataset.action = entry.key; el.setAttribute('role', 'menuitem');
  el.textContent = entry.label;
  if (!entry.enabled) { el.setAttribute('aria-disabled', 'true'); el.classList.add('is-disabled'); const why = document.createElement('span'); why.className = 'files-menu-why'; why.textContent = entry.why; el.append(why); }
  el.addEventListener('click', async () => {
   if (el.getAttribute('aria-disabled') === 'true') return;
   closeMenu({ restore: false });
   if (entry.key === 'jump') {
    let loc; try { loc = await bridge.locate(item.id); } catch { loc = { ok: false, reason: 'unavailable' }; }
    if (!loc?.ok) { if (loc?.reason === 'locked') onLocked?.(); else announce(t('files.jumpMissing')); return; }
    const outcome = await jumpTo(loc.chatId, loc.anchor, loc.source || 'chats');
    if (outcome === 'ok') announce(t('files.jumpReached'));
    else if (outcome === 'locked') onLocked?.();
    else announce(t('files.jumpMissing'));
    return;
   }
   if (entry.key === 'reveal') {
    const res = await bridge.reveal(item.id).catch(() => null);
    if (!res?.ok) announce(res?.reason === 'locked' ? t('files.missing') : t('files.revealFailed'));
    if (res?.reason === 'locked') onLocked?.();
    return;
   }
   // Apri: in-app opens the viewer directly; system asks first.
   const res = await bridge.preview(item.id).catch(() => null);
   if (!res?.ok) { if (res?.reason === 'locked') onLocked?.(); else announce(t('files.openFailed')); return; }
   if (item.open === 'system') { openCard(res.item, button, { onLocked }); setTimeout(() => confirmSystemOpen(activeCard), 0); }
   else openCard(res.item, button, { onLocked }).then(() => { if (activeCard && activeCard.id === item.id) openItem(activeCard); });
  });
  menu.append(el);
 }
 document.body.append(menu);
 const rect = button.getBoundingClientRect();
 menu.style.top = `${Math.min(innerHeight - 140, rect.bottom + 4)}px`;
 menu.style.left = `${Math.min(innerWidth - 230, Math.max(8, rect.right - 210))}px`;
 activeMenu = { el: menu, trigger: button, restore };
 const items = [...menu.querySelectorAll('.files-menu-item')];
 items[0]?.focus({ preventScroll: true });
 menu.addEventListener('keydown', event => {
  const at = items.indexOf(document.activeElement);
  if (event.key === 'ArrowDown') { event.preventDefault(); items[(at + 1) % items.length]?.focus(); }
  else if (event.key === 'ArrowUp') { event.preventDefault(); items[(at - 1 + items.length) % items.length]?.focus(); }
  else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); const trig = activeMenu?.trigger; closeMenu(); trig?.focus({ preventScroll: true }); }
 });
 const outside = event => { if (!menu.contains(event.target) && event.target !== button) { closeMenu(); document.removeEventListener('pointerdown', outside, true); } };
 document.addEventListener('pointerdown', outside, true);
}

// ---- Rows and lists ----
function rowFor(item, { onOpen, onMenu, onLocked, triggerStore }) {
 const li = document.createElement('li'); li.className = 'files-row'; li.dataset.id = item.id;
 const icon = document.createElement('span'); icon.className = 'files-row-icon'; icon.innerHTML = iconFor(item).html; icon.setAttribute('aria-hidden', 'true');
 const main = document.createElement('div'); main.className = 'files-row-main';
 const name = document.createElement('button'); name.type = 'button'; name.className = 'files-row-name'; name.textContent = item.name; name.title = item.name; name.setAttribute('aria-label', item.name);
 if (!item.available) { name.classList.add('is-missing'); }
 const sub = document.createElement('span'); sub.className = 'files-row-chat'; sub.textContent = item.chatTitle || t('files.untitledChat');
 if (!item.available) { const miss = document.createElement('span'); miss.className = 'files-row-missing'; miss.textContent = t('files.missing'); main.append(name, sub, miss); }
 else main.append(name, sub);
 name.addEventListener('click', () => { triggerStore.last = name; onOpen(item, name); });
 const more = document.createElement('button'); more.type = 'button'; more.className = 'files-row-more'; more.innerHTML = ELLIPSIS; more.setAttribute('aria-label', t('files.actionsFor', { name: item.name })); more.title = t('files.actionsFor', { name: item.name });
 more.addEventListener('click', () => onMenu(item, more));
 li.append(icon, main, more);
 return li;
}

function listFor(container, items, options) {
 const triggers = { last: null };
 for (const item of items) container.append(rowFor(item, { ...options, triggerStore: triggers }));
 return triggers;
}

// ---- Jump to the message ----
function messageIndex(messages, anchor) {
 if (!Array.isArray(messages)) return -1;
 const parts = String(anchor || '').split(':');
 if (parts[0] === 't') {
  const id = parts.slice(1).join(':');
  return messages.findIndex(entry => entry && (entry.tool_call_id === id || (Array.isArray(entry.steps) && entry.steps.some(step => step && (step.tool_call_id === id || (Array.isArray(step.tool_calls) && step.tool_calls.some(call => call?.id === id)))))));
 }
 if (parts[0] === 'u' || parts[0] === 'ui') {
  const isIndex = parts[0] === 'ui', at = Number(parts[1]), name = parts.slice(2).join(':');
  const match = entry => entry?.role === 'user' && (entry.attachments || []).some(item => String(item?.name || '').split(/[\\/]/).pop() === name);
  if (isIndex) return match(messages[at]) ? at : -1;
  return messages.findIndex(entry => match(entry) && Number(entry.at || 0) === at);
 }
 return -1;
}

function revealInChat(controller, conv, index) {
 const entry = conv?.messages?.[index];
 if (!entry) return 'message-gone';
 let node = controller.nodes?.get?.(entry) || controller.nodes?.get?.(entry?.record) || null;
 if (!node) node = conv.list?.children?.[index] || null;
 if (!node) return 'message-gone';
 if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
 try { node.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch { node.scrollIntoView?.(); }
 const grab = () => { if (node.isConnected) node.focus({ preventScroll: true }); };
 grab(); setTimeout(grab, 90); setTimeout(grab, 320);
 node.classList.add('is-file-target');
 setTimeout(() => node.classList.remove('is-file-target'), 2200);
 return 'ok';
}

async function jumpTo(chatId, anchor, source = 'chats') {
 const chatController = window.chat;
 const split = window.splitView;
 // A chat open in the split pane stays there and is only focused; another opens in the main pane, never replacing the split.
 let target = null;
 const views = split?.opened ? [...(split.views || [])] : [];
 const inPane = views.find(view => view !== chatController && view?.activeId === chatId);
 if (inPane) target = inPane;
 else {
  if (!chatController) return 'unavailable';
  if (chatController.activeId !== chatId) {
   const record = window.library?.chat?.(chatId) || chatController.library?.chat?.(chatId);
   if (!record) return 'message-gone';
   if (record.lock && window.library?.isLocked?.(chatId)) return 'locked';
   await chatController.open(chatId);
  }
  target = chatController;
 }
 const conv = target.conversations?.get(chatId) || target.active;
 if (!conv || conv.id !== chatId) return 'unavailable';
 if (conv.locked) return 'locked';
 try { await conv.ready; } catch {}
 try { await decorate(target, conv); } catch {}
 const index = messageIndex(conv.messages, anchor);
 if (index >= 0) {
  const outcome = revealInChat(target, conv, index);
  if (outcome === 'ok') {
   if (window.sidePanels?.peek) window.sidePanels.setPeek(false);
   return 'ok';
  }
 }
 // A turn of a mini chat: open the mini chat of this conversation and reach it there.
 if (source === 'mini' && window.MiniChat?.open) {
  const existing = [...(window.MiniChat.visible || [])].find(mini => mini.origin?.id === chatId);
  const mini = existing || (window.MiniChat.open({ settings: window.settings, source: chatController, library: chatController.library }), [...(window.MiniChat.visible || [])].find(one => one.origin?.id === chatId));
  if (mini) {
   await mini.chat?.ready?.catch?.(() => {});
   await new Promise(done => setTimeout(done, 60));
   const sideConv = mini.chat.active;
   const at = messageIndex(sideConv?.messages, anchor);
   if (at >= 0) {
    const outcome = revealInChat(mini.chat, sideConv, at);
    if (outcome === 'ok') { if (window.sidePanels?.peek) window.sidePanels.setPeek(false); return 'ok'; }
   }
  }
 }
 return 'message-gone';
}

// ---- The sidebar collection ----
class SidebarFiles {
 constructor() {
  this.sidebar = document.querySelector('.sidebar'); this.nav = document.querySelector('.chats'); this.header = document.querySelector('.sidebar-header');
  this.root = null; this.open = false; this.query = ''; this.category = 'all'; this.items = []; this.request = 0; this.timer = 0; this.state = 'idle'; this.previousFocus = null; this.previousScroll = 0; this.trigger = null;
  if (!this.sidebar || !this.nav) return;
  this.button = document.createElement('button');
  this.button.type = 'button'; this.button.className = 'files-nav-button'; this.button.innerHTML = `${DOC}<span></span>`;
  this.button.querySelector('span').textContent = t('files.produced');
  this.button.addEventListener('click', () => this.show());
  this.sidebar.insertBefore(this.button, this.nav);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !event.defaultPrevented && this.open && !document.querySelector('dialog[open], :popover-open') && this.root?.contains(document.activeElement)) { event.preventDefault(); this.hide(); } });
 }
 show() {
  if (this.open) { this.input?.focus(); return; }
  this.open = true;
  this.previousFocus = document.activeElement;
  this.previousScroll = this.nav.querySelector('.chats-scroll')?.scrollTop || 0;
  this.nav.hidden = true; this.header.hidden = true; this.button.hidden = true;
  const root = this.root = document.createElement('section'); root.className = 'files-sidebar'; root.setAttribute('aria-label', t('files.produced'));
  root.innerHTML = `
   <div class="files-sidebar-top">
    <button type="button" class="files-back">${BACK}<span></span></button>
    <h2 class="files-sidebar-title" id="files-sidebar-title" tabindex="-1"></h2>
   </div>
   <label class="files-search-wrap"><span class="sr-only"></span><input class="files-sidebar-input" type="text" role="searchbox" autocomplete="off" spellcheck="false"><button type="button" class="files-search-clear" hidden aria-label=""></button></label>
   <label class="files-cat-wrap"><span></span><select class="files-category"></select></label>
   <p class="files-sidebar-count" role="status" aria-live="polite"></p>
   <div class="files-sidebar-list" aria-busy="false"><ul class="files-list" role="list"></ul><div class="files-state"></div></div>`;
  root.querySelector('.files-back span').textContent = t('files.back');
  root.querySelector('.files-sidebar-title').textContent = t('files.produced');
  const label = root.querySelector('.files-search-wrap .sr-only'); label.textContent = t('files.searchLabel');
  const input = this.input = root.querySelector('.files-sidebar-input'); input.placeholder = t('files.searchPlaceholder'); input.setAttribute('aria-label', t('files.searchPlaceholder')); input.value = this.query;
  const clear = this.clear = root.querySelector('.files-search-clear'); clear.innerHTML = CLEAR; clear.setAttribute('aria-label', t('files.clearSearch')); clear.title = t('files.clearSearch'); clear.hidden = !this.query;
  const catWrap = root.querySelector('.files-cat-wrap span'); catWrap.textContent = t('files.category');
  const select = this.select = root.querySelector('.files-category'); select.setAttribute('aria-label', t('files.category'));
  for (const cat of CATEGORIES) { const opt = document.createElement('option'); opt.value = cat; opt.textContent = catLabel(cat); select.append(opt); }
  select.value = this.category;
  root.querySelector('.files-back').addEventListener('click', () => this.hide());
  input.addEventListener('input', () => { this.query = input.value; clear.hidden = !this.query; this.schedule(); });
  clear.addEventListener('click', () => { input.value = ''; this.query = ''; clear.hidden = true; input.focus(); this.refresh(); });
  select.addEventListener('change', () => { this.category = select.value; this.refresh(); });
  this.sidebar.insertBefore(root, this.nav.nextSibling);
  this.refresh();
  input.focus({ preventScroll: true });
 }
 hide() {
  if (!this.open) return;
  this.open = false;
  this.root?.remove(); this.root = null;
  this.nav.hidden = false; this.header.hidden = false; this.button.hidden = false;
  const scroll = this.nav.querySelector('.chats-scroll'); if (scroll) scroll.scrollTop = this.previousScroll;
  const back = this.previousFocus && this.previousFocus.isConnected && this.previousFocus.offsetParent !== null ? this.previousFocus : this.button;
  back?.focus?.({ preventScroll: true });
 }
 schedule() { clearTimeout(this.timer); this.timer = setTimeout(() => this.refresh(), 130); }
 async refresh({ quiet = false } = {}) {
  if (!this.open || !bridge) return;
  const seq = ++this.request;
  if (!quiet) { this.state = 'loading'; this.renderLoading(); }
  let res;
  try { res = await bridge.list({ query: this.query, category: this.category }); } catch { res = null; }
  if (seq !== this.request || !this.open) return;
  if (!res?.ok) { this.state = 'error'; this.renderError(); return; }
  this.items = res.items || []; this.state = 'ready'; this.render();
 }
 renderLoading() {
  const root = this.root; if (!root) return;
  root.querySelector('.files-sidebar-count').textContent = '';
  const listWrap = root.querySelector('.files-sidebar-list'); listWrap.setAttribute('aria-busy', 'true');
  root.querySelector('.files-list').replaceChildren();
  const state = root.querySelector('.files-state'); state.replaceChildren(escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), t('files.loading')));
 }
 renderError() {
  const root = this.root; if (!root) return;
  const listWrap = root.querySelector('.files-sidebar-list'); listWrap.setAttribute('aria-busy', 'false');
  root.querySelector('.files-list').replaceChildren();
  const state = root.querySelector('.files-state'); state.replaceChildren(escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), t('files.loadError')));
  const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'files-state-button'; retry.textContent = t('files.retry');
  retry.addEventListener('click', () => this.refresh()); state.append(retry);
 }
 render() {
  const root = this.root; if (!root) return;
  const listWrap = root.querySelector('.files-sidebar-list'); listWrap.setAttribute('aria-busy', 'false');
  const ul = root.querySelector('.files-list'); ul.replaceChildren();
  const state = root.querySelector('.files-state'); state.replaceChildren();
  const count = root.querySelector('.files-sidebar-count');
  count.textContent = this.items.length ? t(this.items.length === 1 ? 'files.countOne' : 'files.countMany', { n: this.items.length }) : '';
  if (!this.items.length) {
   const hasFilter = !!this.query.trim() || this.category !== 'all';
   if (hasFilter) {
    const text = this.query.trim() ? t('files.noMatchSearch') : t('files.noMatchCategory');
    state.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), text));
    const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'files-state-button'; reset.textContent = t('files.reset');
    reset.addEventListener('click', () => { this.query = ''; this.category = 'all'; if (this.input) { this.input.value = ''; this.clear.hidden = true; } if (this.select) this.select.value = 'all'; this.refresh(); this.input?.focus(); });
    state.append(reset);
   } else {
    state.append(escapeText(Object.assign(document.createElement('strong'), { className: 'files-state-title' }), t('files.emptyTitle')), escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), t('files.emptyHint')));
   }
   return;
  }
  const onLocked = () => { this.refresh({ quiet: true }); };
  listFor(ul, this.items, { onOpen: (item, trigger) => openCard(item, trigger, { onLocked }), onMenu: (item, button) => openMenu(item, button, { onLocked }), onLocked });
 }
}

// ---- The per-chat view ("File della chat") ----
class ChatFilesPanel {
 constructor({ controller, host, buttonContainer, buttonBefore = null, kind = 'chat', originHost = null, onLocked = null }) {
  this.controller = controller; this.host = host; this.kind = kind; this.onLocked = onLocked; this.open = false; this.items = []; this.request = 0; this.expanded = false;
  this.button = document.createElement('button');
  this.button.type = 'button'; this.button.className = 'chat-files-button'; this.button.innerHTML = DOC; this.button.setAttribute('aria-label', t('files.chatFiles')); this.button.title = t('files.chatFiles'); this.button.setAttribute('aria-pressed', 'false');
  if (buttonBefore && buttonBefore.parentElement) buttonBefore.parentElement.insertBefore(this.button, buttonBefore);
  else buttonContainer?.append(this.button);
  this.button.addEventListener('click', () => this.toggle());
  this.root = null;
 }
 get chatId() { return this.controller.activeId || this.controller.active?.record?.id || ''; }
 canShow() {
  const conv = this.controller.active;
  return !!(conv && (conv.record || this.originHost?.origin?.record) && !conv.locked && !this.originHost?.origin?.locked);
 }
 sync() {
  const shown = this.canShow();
  this.button.hidden = !shown;
  if (!shown && this.open) this.close({ focus: false });
 }
 toggle() { if (this.open) this.close(); else this.show(); }
 show() {
  if (!this.canShow()) return;
  this.open = true; this.button.setAttribute('aria-pressed', 'true');
  const chatId = this.chatId;
  if (this.root) this.root.remove();
  const root = this.root = document.createElement('aside');
  root.className = `chat-files-panel is-${this.kind}`; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', t('files.chatFilesTitle'));
  root.innerHTML = `
   <header class="chat-files-head"><h2 class="chat-files-title" tabindex="-1"></h2><button type="button" class="chat-files-close" aria-label=""></button></header>
   <div class="chat-files-body" aria-busy="false"></div>`;
  root.querySelector('.chat-files-title').textContent = t('files.chatFilesTitle');
  const close = root.querySelector('.chat-files-close'); close.textContent = t('files.action.close'); close.title = t('files.action.close');
  close.addEventListener('click', () => this.close());
  root.addEventListener('keydown', event => { if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]') && !event.target.matches?.('select')) { event.preventDefault(); event.stopPropagation(); this.close(); } });
  (this.host || document.body).append(root);
  root.querySelector('.chat-files-title').focus({ preventScroll: true });
  this.load(chatId);
 }
 close({ focus = true } = {}) {
  if (!this.open) return;
  this.open = false; this.button.setAttribute('aria-pressed', 'false');
  this.root?.remove(); this.root = null;
  if (focus && this.button.isConnected && this.button.offsetParent !== null) this.button.focus({ preventScroll: true });
 }
 async load(chatId = this.chatId) {
  if (!this.open || !bridge || !chatId) return;
  const seq = ++this.request;
  const body = this.root?.querySelector('.chat-files-body'); if (!body) return;
  body.setAttribute('aria-busy', 'true'); body.replaceChildren(escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), t('files.loading')));
  let res;
  try {
   const conv = this.controller.active;
   const isProtected = !!(conv?.record?.lock || this.controller.library?.isProtected?.(chatId));
   const request = { chatId };
   if (isProtected) {
    // The decrypted messages of a protected chat that is open travel for this view only; the main side keeps them in
    // memory while the key is there and never in the global collection or in a file of its own.
    if (this.kind === 'mini' && this.originHost?.source?.active?.messages) { request.messages = this.originHost.source.active.messages; request.miniMessages = conv?.messages || []; }
    else request.messages = conv?.messages || [];
   }
   res = await bridge.list(request);
  } catch { res = null; }
  if (seq !== this.request || !this.open) return;
  body.setAttribute('aria-busy', 'false');
  if (res && res.ok === false && res.reason === 'locked') { this.close({ focus: false }); this.onLocked?.(); return; }
  if (!res?.ok) {
   body.replaceChildren(escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), t('files.chatLoadError')));
   const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'files-state-button'; retry.textContent = t('files.retry');
   retry.addEventListener('click', () => this.load(chatId)); body.append(retry);
   return;
  }
  this.items = res.items || [];
  this.render();
 }
 render() {
  const body = this.root?.querySelector('.chat-files-body'); if (!body) return;
  body.replaceChildren();
  const generated = this.items.filter(item => item.origin !== 'attachment');
  const attachments = this.items.filter(item => item.origin === 'attachment');
  if (!this.items.length) {
   body.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), t('files.noneInChat')));
   return;
  }
  const onLocked = () => { this.close({ focus: false }); this.onLocked?.(); };
  const section = (key, title, list, emptyText) => {
   const sec = document.createElement('section'); sec.className = 'chat-files-section'; sec.dataset.section = key;
   const h = document.createElement('h3'); h.className = 'chat-files-section-title'; h.textContent = `${title} · ${list.length}`; sec.append(h);
   if (!list.length) { sec.append(escapeText(Object.assign(document.createElement('p'), { className: 'files-state-text' }), emptyText)); body.append(sec); return; }
   const ul = document.createElement('ul'); ul.className = 'files-list'; ul.setAttribute('role', 'list');
   listFor(ul, list, { onOpen: (item, trigger) => openCard(item, trigger, { onLocked }), onMenu: (item, button) => openMenu(item, button, { onLocked }), onLocked });
   sec.append(ul); body.append(sec);
  };
  section('generated', t('files.generated'), generated, t('files.noneGenerated'));
  section('attachments', t('files.attachments'), attachments, t('files.noneAttachments'));
 }
}

// ---- The little blocks under the messages that made or carried a file ----
async function decorate(controller, conv = controller?.active) {
 if (!controller || !conv || !conv.record || conv.locked || !bridge) return;
 const chatId = conv.id;
 let res; try { res = await bridge.list({ chatId }); } catch { return; }
 if (!res?.ok || conv.locked || controller.active !== conv) return;
 const items = res.items || [];
 // Remove old blocks in this conversation's nodes.
 for (const entry of conv.messages || []) { const node = controller.nodes?.get?.(entry); node?.querySelectorAll?.(':scope > .message-files').forEach(el => el.remove()); }
 const byAnchor = new Map();
 for (const item of items) {
  if (!byAnchor.has(item.anchor)) byAnchor.set(item.anchor, []);
  byAnchor.get(item.anchor).push(item);
 }
 for (const entry of conv.messages || []) {
  const node = controller.nodes?.get?.(entry); if (!node) continue;
  let list = [];
  if (entry.role === 'user') {
   // Match by the anchor the backend builds: u:<at>:<name>, or ui:<index>:<name> for messages without a time.
   const at = Number(entry.at || 0), index = (conv.messages || []).indexOf(entry);
   const prefix = at ? `u:${at}:` : `ui:${index}:`;
   list = items.filter(one => one.origin === 'attachment' && one.chatId === chatId && one.anchor.startsWith(prefix));
   if (!list.length) continue;
   appendFilesBlock(node, t('files.attachments'), list);
  } else {
   const ids = new Set();
   for (const step of Array.isArray(entry.steps) ? entry.steps : []) {
    if (Array.isArray(step.tool_calls)) for (const call of step.tool_calls) if (call?.id) ids.add(`t:${call.id}`);
    if (step?.role === 'tool' && step.tool_call_id) ids.add(`t:${step.tool_call_id}`);
   }
   for (const id of ids) for (const one of byAnchor.get(id) || []) if (one.origin !== 'attachment') list.push(one);
   if (!list.length && Array.isArray(entry.tool_calls)) for (const call of entry.tool_calls) if (call?.id) for (const one of byAnchor.get(`t:${call.id}`) || []) if (one.origin !== 'attachment') list.push(one);
   // Entries are assistant messages; tool call ids live in their steps. A file whose message is this entry's tool call.
   if (!list.length) continue;
   const unique = [...new Map(list.map(one => [one.id, one])).values()];
   appendFilesBlock(node, t('files.generated'), unique);
  }
 }
}
function itemName(entry, name) { return String(name || '').split(/[\\/]/).pop(); }

function appendFilesBlock(node, title, items) {
 const block = document.createElement('div'); block.className = 'message-files';
 const h = document.createElement('span'); h.className = 'message-files-title'; h.textContent = title; block.append(h);
 const wrap = document.createElement('div'); wrap.className = 'message-files-list';
 for (const item of items.slice(0, 24)) {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'message-file-chip'; button.dataset.id = item.id;
  const icon = document.createElement('span'); icon.className = 'message-file-icon'; icon.innerHTML = iconFor(item).html; icon.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span'); text.className = 'message-file-text'; const name = document.createElement('span'); name.className = 'message-file-name'; name.textContent = item.name; const origin = document.createElement('span'); origin.className = 'message-file-origin'; origin.textContent = item.origin === 'attachment' ? t('files.originAttachment') : originText(item);
  text.append(name, origin); button.append(icon, text);
  button.setAttribute('aria-label', `${item.name} · ${origin.textContent}`);
  if (!item.available) button.classList.add('is-missing');
  button.addEventListener('click', () => openCard(item, button));
  wrap.append(button);
 }
 if (items.length > 24) { const more = document.createElement('span'); more.className = 'message-files-more'; more.textContent = `+${items.length - 24}`; wrap.append(more); }
 block.append(wrap);
 node.append(block);
}

// ---- Binding and global events ----
function bind(controller, options) {
 if (!controller || bound.has(controller)) return bound.get(controller)?.panel || null;
 const panel = new ChatFilesPanel({ controller, host: options.host, buttonContainer: options.buttonContainer, buttonBefore: options.buttonBefore, kind: options.kind || 'chat', originHost: options.originHost || null, onLocked: () => lockView(controller) });
 bound.set(controller, { panel, kind: options.kind || 'chat' });
 return panel;
}
function unbind(controller) {
 const entry = bound.get(controller);
 if (!entry) return;
 entry.panel?.close?.({ focus: false });
 entry.panel?.button?.remove?.();
 bound.delete(controller);
}
function lockView(controller) {
 const entry = bound.get(controller); entry?.panel?.close({ focus: false });
 if (activeCard && activeCard.chatId === controller.activeId) closeCard({ restoreFocus: false });
 controller?.onFilesLocked?.();
}
function refreshBound() {
 for (const [controller, entry] of bound) {
  entry.panel?.sync?.();
  if (entry.panel?.open) entry.panel.load();
  const conv = controller.active;
  if (conv && conv.record && !conv.locked) decorate(controller, conv).catch(() => {});
 }
}
if (bridge) {
 bridge.onChange(() => {
  sidebar?.refresh({ quiet: sidebar.open });
  refreshBound();
  if (activeCard) {
   // The item of an open card is checked again: a chat that got a password, or a file that went, closes or updates it.
   const card = activeCard;
   bridge.list({ chatId: card.chatId }).then(res => {
    if (activeCard !== card) return;
    if (res && res.ok === false && res.reason === 'locked') {
     closeCard({ restoreFocus: false }); card.onLocked?.();
     if (!card.onLocked) document.querySelector('.files-sidebar-input')?.focus({ preventScroll: true });
    }
   }).catch(() => {});
  }
 });
 document.addEventListener('keydown', event => { if (event.key === 'Escape' && activeMenu && !event.defaultPrevented) { event.preventDefault(); event.stopImmediatePropagation(); const trigger = activeMenu.trigger; closeMenu(); if (trigger?.isConnected) trigger.focus({ preventScroll: true }); } }, true);
 // A chat locked in this window: its local view closes now, its card goes; a global card of that chat cannot stay either.
 document.addEventListener('opencomputer:chat-locked', event => {
  const id = event.detail?.id;
  if (activeCard && activeCard.chatId === id) closeCard({ restoreFocus: false });
  for (const [controller, entry] of bound) {
   const activeId = controller.activeId || controller.active?.record?.id;
   if (activeId === id && entry.panel?.open) { entry.panel.close({ focus: false }); controller.onFilesLocked?.(); }
  }
 });
}

const sidebar = new SidebarFiles();

window.FilesPanel = {
 sidebar,
 bind,
 decorate,
 refreshBound,
 unbind,
 jumpTo,
 openCard,
 closeCard,
 announce,
 ChatFilesPanel,
 _test: { imageInfoUnused: null, messageIndex },
};
})();
