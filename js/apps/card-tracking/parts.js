// Shared bits: panels, form fields, the card picture.
import { h } from '../../ui.js';
import { isShiny } from './config.js';

// A panel over the app (forms, details). Escape or a click outside closes it.
export function panel(ctx, title, body, actions = null, { wide = false } = {}) {
  const overlay = h('div', { class: 'ct-overlay', onclick: (e) => { if (e.target === overlay) close(); } });
  const close = () => { overlay.remove(); ctx.afterPanel?.(); };
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  const content = typeof body === 'function' ? body(close) : body;
  const Tag = actions ? 'form' : 'div';
  overlay.append(h(Tag, {
    class: `ct-panel${wide ? ' wide' : ''}`,
    onsubmit: actions ? (e) => { e.preventDefault(); actions.submit(close); } : null,
  },
  h('div', { class: 'ct-panel-head' }, h('h3', {}, title), h('button', { type: 'button', class: 'ct-link', onclick: close }, 'Close')),
  content,
  actions ? h('div', { class: 'ct-panel-actions' },
    h('button', { type: 'submit', class: 'ct-btn gold' }, actions.label ?? 'Save'),
    h('button', { type: 'button', class: 'ct-btn', onclick: close }, 'Cancel'),
    actions.extra ?? null,
    actions.remove ? h('button', { type: 'button', class: 'ct-btn danger ct-push', onclick: () => actions.remove(close) }, actions.removeLabel ?? 'Delete') : null) : null));
  ctx.host.append(overlay);
  overlay.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=file]), select, textarea')?.focus();
  return { overlay, close };
}

export const field = (label, input, cls = '') => h('label', { class: `ct-field ${cls}` }, h('span', {}, label), input);

export const options = (map, selected, { blank } = {}) => [
  blank != null ? h('option', { value: '', selected: !selected }, blank) : null,
  ...Object.entries(map).map(([value, label]) => h('option', { value, selected: value === selected }, label)),
];

export const link = (href, text) => (href ? h('a', { class: 'ct-a', href, target: '_blank', rel: 'noopener noreferrer' }, text) : null);

// replaceChildren that skips null/false and flattens arrays (like h() does for children).
export const fill = (el, ...kids) => el.replaceChildren(...kids.flat(2).filter((k) => k != null && k !== false));

// The card: its picture in a sleeve, or in a slab when graded. Foils shimmer.
// Cards you don't own yet are shown in grey (the .missing class).
export function cardFace(slot) {
  const img = h('img', { class: 'ct-face-img', alt: slot.name, loading: 'lazy', referrerPolicy: 'no-referrer', draggable: 'false' });
  const blank = h('div', { class: 'ct-face-blank' }, h('strong', {}, slot.name || 'Card'));
  img.addEventListener('error', () => img.replaceWith(blank));
  if (slot.imageUrl) img.src = slot.imageUrl; else queueMicrotask(() => img.replaceWith(blank));

  const face = h('div', { class: `ct-face${isShiny(slot.finish) && slot.owned ? ' shiny' : ''}` }, img);
  const wrapCls = slot.owned ? '' : ' missing';
  if (slot.grading !== 'graded' || !slot.owned) return h('div', { class: `ct-sleeve${wrapCls}` }, face);
  return h('div', { class: `ct-slab${wrapCls}` },
    h('div', { class: 'ct-slab-label' },
      h('span', { class: 'ct-slab-grader' }, slot.grader || '—'),
      h('span', { class: 'ct-slab-name' }, slot.name),
      h('span', { class: 'ct-slab-grade' }, slot.grade || '?')),
    face);
}

// "{2}{U}{R}" → little coloured pips.
export function manaSymbols(cost) {
  return (cost?.match(/\{[^}]+\}/g) ?? []).map((s) => {
    const sym = s.slice(1, -1).toUpperCase();
    const cls = /^[WUBRGC]$/.test(sym) ? sym.toLowerCase() : sym.includes('/') ? 'hybrid' : 'generic';
    return h('i', { class: `ct-pip ${cls}`, title: s }, sym.length > 2 ? sym[0] : sym);
  });
}

// ---- Your own photos ---------------------------------------------------------------
// A photo of a card (from the camera or your files), shrunk to at most 700px tall as a
// JPEG and kept with the card as a data URL, so it syncs like everything else.
export function photoFrom(file, max = 700) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); reject(new Error('That file isn\'t a picture this browser can read.')); };
    img.src = URL.createObjectURL(file);
  });
}
// A button that asks for a photo (on a phone: take one, or pick one) and hands it over.
export function photoButton(label, onPhoto, onError = () => {}) {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { onPhoto(await photoFrom(file)); } catch (err) { onError(err); }
  } });
  return h('span', { class: 'ct-photo-btn' }, h('button', { type: 'button', class: 'ct-btn small', onclick: () => input.click() }, label), input);
}
export const isOwnPhoto = (url) => typeof url === 'string' && url.startsWith('data:');
