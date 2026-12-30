(() => {
'use strict';

// A note beside the message field when a picture and a text-only model meet before sending. Sending stays possible;
// the note goes away as soon as either the picture or the model changes. Unknown picture support is never warned on:
// only a model that declares `vision: false` does.
class ComposerWarning {
 static sync(composer, { chat, conv, attachments } = {}) {
  const tray = composer?.querySelector?.('.composer-attachments');
  if (!tray) return null;
  const stack = tray.querySelector(':scope > .attachments-stack') || tray;
  const items = attachments?.items || [];
  // Pictures only: a video is looked at frame by frame even by a model that does not watch the file itself.
  const hasPicture = items.some(item => item.image && !item.video);
  let textOnly = false;
  if (hasPicture && chat && conv) {
   const slots = typeof chat.slotsOf === 'function' ? chat.slotsOf(conv) : [];
   if (slots.length >= 2 && typeof chat.slotConfig === 'function') textOnly = slots.some(slot => chat.slotConfig(conv, slot).vision === false);
   else textOnly = chat.config(conv)?.vision === false;
  }
  let note = stack.querySelector(':scope > .composer-warning');
  if (!hasPicture || !textOnly) {
   note?.remove();
   return null;
  }
  if (!note) {
   note = document.createElement('div');
   note.className = 'composer-warning';
   note.setAttribute('role', 'status');
   note.innerHTML = '<svg class="composer-warning-mark" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 14.2 13H1.8L8 2.2Z"/><path d="M8 6.4v3.2M8 11.4h.01"/></svg><span class="composer-warning-text"></span>';
   stack.append(note);
  }
  const text = I18n.t('composer.image.textOnly');
  const words = note.querySelector('.composer-warning-text');
  if (words.textContent !== text) words.textContent = text;
  return note;
 }
}

window.ComposerWarning = ComposerWarning;
})();
