// רכיבי ממשק בסיסיים: מודאלים, טוסטים, חלון אישור.
import { el, escapeHtml } from './util.js';
import { sfx } from './audio.js';

export function toast(text, kind = '') {
  let box = document.getElementById('toasts');
  if (!box) { box = el('div', { id: 'toasts' }); document.body.appendChild(box); }
  const t = el('div', { class: 'toast ' + kind });
  t.textContent = text;
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 2600);
  setTimeout(() => t.remove(), 3100);
}

export function openModal(html, { cls = '', onClose = null, dismissable = true } = {}) {
  const wrap = el('div', { class: 'modal-wrap' });
  const m = el('div', { class: 'modal ' + cls, role: 'dialog', 'aria-modal': 'true' });
  m.innerHTML = html;
  wrap.appendChild(m);
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
  const onKey = (e) => { if (e.key === 'Escape' && dismissable) close(); };
  document.addEventListener('keydown', onKey);
  if (dismissable) wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  m.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { sfx('click'); close(); }));
  return { wrap, m, close };
}

export function confirmBox(title, text, { ok = 'אישור', cancel = 'ביטול', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const md = openModal(`<h2>${escapeHtml(title)}</h2><p class="muted">${escapeHtml(text)}</p><div class="foot"><button class="btn btn-ghost" data-act="no">${escapeHtml(cancel)}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="yes">${escapeHtml(ok)}</button></div>`, {
      onClose: () => { if (!done) resolve(false); },
    });
    md.m.querySelector('[data-act=yes]').onclick = () => { done = true; md.close(); resolve(true); };
    md.m.querySelector('[data-act=no]').onclick = () => { done = true; md.close(); resolve(false); };
    setTimeout(() => md.m.querySelector('[data-act=yes]').focus(), 30);
  });
}
