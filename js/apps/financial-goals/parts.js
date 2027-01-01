// Small pieces shared by the home screen, goals, and an idea's page.
import { h } from '../../ui.js';
import { daysSince, shortDate } from './data.js';

export const field = (label, input, wide = false) => h('label', { class: `fin-field${wide ? ' wide' : ''}` }, h('span', {}, label), input);

// options: { key: label }
export const choose = (label, options, selected, onpick, cls = '') => h('select', { class: `input ${cls}`, 'aria-label': label, onchange: (e) => onpick(e.target.value) },
  ...Object.entries(options).map(([value, text]) => h('option', { value, selected: value === selected }, text)));

// onpick gets a number, or null when the box is empty.
export const numberInput = (value, onpick, props = {}) => h('input', {
  class: 'input', type: 'number', step: 'any', inputMode: 'decimal', value: value ?? '', ...props,
  oninput: (e) => { if (!e.target.validity.badInput) onpick(e.target.value === '' ? null : Number(e.target.value)); },
});

export const bar = (share, label) => h('div', { class: 'fin-bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(share * 100) },
  h('span', { style: `width:${share * 100}%` }));

export function dueLabel(day) {
  if (!day) return null;
  const late = daysSince(day);
  return h('span', { class: `fin-due${late > 0 ? ' overdue' : late === 0 ? ' today' : ''}` }, late > 0 ? `${late}d overdue` : late === 0 ? 'today' : shortDate(day));
}

// A form in a dialog. `submit()` returns false to keep it open.
export function dialog(host, title, body, { submit, remove }) {
  const el = h('dialog', { class: 'fin-dialog', 'aria-label': title, onclose: () => el.remove() },
    h('form', { class: 'fin-form', onsubmit: (e) => { e.preventDefault(); if (submit() !== false) el.close(); } },
      h('h3', {}, title), ...body,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary' }, 'Save'),
        h('button', { type: 'button', class: 'btn', onclick: () => el.close() }, 'Cancel'),
        h('span', { class: 'spacer' }),
        remove ? h('button', { type: 'button', class: 'btn ghost danger', onclick: () => { if (remove() !== false) el.close(); } }, 'Delete') : null)));
  host.append(el);
  el.showModal();
}
