// Small shared pieces for Card Tracking's screens: panels, fields, card pictures.
import { h } from '../../ui.js';
import { isShiny, GAMES } from './config.js';
import { isGraded, gradeLabel } from './data.js';
import { photoUrl } from './photos.js';

// A sheet that slides over the current screen. body can be a node or a function
// of close. actions: { label, submit(close), remove?(close), extra? }.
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
  overlay.querySelector('input:not([type=hidden]), select, textarea')?.focus();
  return { overlay, close };
}

export const field = (label, input, cls = '') => h('label', { class: `ct-field ${cls}` }, h('span', {}, label), input);

export const options = (map, selected, { blank } = {}) => [
  blank != null ? h('option', { value: '', selected: !selected }, blank) : null,
  ...Object.entries(map).map(([value, label]) => h('option', { value, selected: value === selected }, typeof label === 'string' ? label : label.label)),
];

export const link = (href, text) => (href ? h('a', { class: 'ct-a', href, target: '_blank', rel: 'noopener noreferrer' }, text) : null);

// The card itself: your photo if you took one, else the printing's image, else a
// blank card face with the name. Foils shimmer; graded cards sit in a slab.
export function cardFace(item, { size = '' } = {}) {
  const img = h('img', { class: 'ct-face-img', alt: item.name, loading: 'lazy', referrerPolicy: 'no-referrer' });
  const blank = h('div', { class: 'ct-face-blank' }, h('span', {}, GAMES[item.game]?.icon ?? '🃏'), h('strong', {}, item.name || 'Card'));
  const showBlank = () => { img.replaceWith(blank); };
  img.addEventListener('error', showBlank);
  if (item.photo) photoUrl(item.photo).then((url) => { if (url) img.src = url; else if (item.imageUrl) img.src = item.imageUrl; else showBlank(); });
  else if (item.imageUrl) img.src = item.imageUrl;
  else queueMicrotask(showBlank);

  const face = h('div', { class: `ct-face ${item.game}${isShiny(item.finish) ? ' shiny' : ''} ${size}` }, img);
  if (!isGraded(item)) return h('div', { class: 'ct-sleeve' }, face);
  return h('div', { class: 'ct-slab' },
    h('div', { class: 'ct-slab-label' },
      h('span', { class: 'ct-slab-grader' }, item.grader),
      h('span', { class: 'ct-slab-name' }, item.name),
      h('span', { class: 'ct-slab-grade' }, item.grade || '?')),
    face);
}

export { gradeLabel };

// replaceChildren that skips null/false and flattens arrays (like h() does for children).
export const fill = (el, ...kids) => el.replaceChildren(...kids.flat(2).filter((k) => k != null && k !== false));
