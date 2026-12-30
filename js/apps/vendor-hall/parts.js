// Pieces shared by the Vendor Hall screens: forms, status pickers, dates, the
// follow-up bar, the timeline, and the "Log contact" panel.
import { h } from '../../ui.js';
import { ACTIVITY_KINDS, FOLLOW_UP_DAYS } from './config.js';
import {
  RECORDS, activities, activitiesFor, saveRecord, recordContact, deleteRecord, nameOf, isOpen,
  todayIso, addDays, daysSince, shortDate, shortTime,
} from './data.js';

export const view = (...children) => h('div', { class: 'hall-view' }, ...children);
export const field = (label, input, wide = false) => h('label', { class: `hall-field${wide ? ' wide' : ''}` }, h('span', {}, label), input);

export const choose = (label, options, selected, onpick) => h('select', { class: 'input hall-select', 'aria-label': label, onchange: (e) => onpick(e.target.value) },
  ...options.map(([value, text]) => h('option', { value, selected: value === selected }, text)));

// Two or more ways to see the same thing (List | Board).
export const seg = (options, selected, onpick) => h('div', { class: 'hall-seg', role: 'group' }, ...Object.entries(options).map(([key, label]) =>
  h('button', { type: 'button', class: key === selected ? 'on' : '', 'aria-pressed': String(key === selected), onclick: () => onpick(key) }, label)));

// Something clickable that isn't a button (a card or a table row).
export const opens = (go) => ({
  tabIndex: 0,
  onclick: go,
  onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go(); },
});

// A date box. While a year is being typed the browser reports years like 0002, so those are ignored.
export const dateInput = (value, onpick, props = {}) => h('input', {
  class: 'input', type: 'date', value: value ?? '', ...props,
  onchange: (e) => { if (!e.target.value || e.target.value >= '2000') onpick(e.target.value); },
});

const withScheme = (url) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
const link = (href, text) => h('a', { class: 'hall-link', href, target: '_blank', rel: 'noopener' }, text);
export const webLink = (url, text) => (url ? link(withScheme(url), text ?? url.replace(/^https?:\/\/(www\.)?/i, '')) : null);
export const mailLink = (email) => (email ? link(`mailto:${email}`, email) : null);
export const phoneLink = (phone) => (phone ? link(`tel:${phone.replace(/[^\d+]/g, '')}`, phone) : null);
export const mapLink = (address) => (address ? link(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, address) : null);

export const detail = (label, value) => (value ? h('div', { class: 'hall-detail' }, h('span', { class: 'muted small' }, label), h('span', {}, value)) : null);
export const section = (title, ...children) => h('section', { class: 'hall-section' }, h('h3', {}, title), ...children);

// ---- Status ----------------------------------------------------------------------
export const statusOptions = (kind) => Object.entries(RECORDS[kind].statuses).map(([key, s]) => [key, s.label]);

// The status as a coloured pill you can change on the spot.
export function statusPicker(kind, r) {
  const select = choose(`Status of ${nameOf(r)}`, statusOptions(kind), r.status, (status) => saveRecord(kind, { id: r.id, status }));
  select.className = `hall-pill ${RECORDS[kind].statuses[r.status]?.tone ?? 'neutral'}`;
  select.addEventListener('click', (e) => e.stopPropagation()); // it sits on clickable cards and rows
  return select;
}

const when = (iso) => {
  const late = daysSince(iso);
  return { tone: late > 0 ? 'overdue' : late === 0 ? 'today' : '', text: late > 0 ? `${late}d overdue` : late === 0 ? 'today' : shortDate(iso) };
};
export const dueLabel = (iso, prefix = '') => {
  if (!iso) return null;
  const { tone, text } = when(iso);
  return h('span', { class: `hall-due ${tone}` }, prefix ? `${prefix} ${text}` : text);
};

// What's next for a record: its meeting if one is booked, otherwise its follow-up.
export function nextLabel(kind, r) {
  if (!isOpen(kind, r)) return null;
  if (!r.meetingOn) return dueLabel(r.nextFollowUp, 'Follow up');
  const late = daysSince(r.meetingOn);
  const text = late > 0 ? `${shortDate(r.meetingOn)}: how did it go?` : `${late === 0 ? 'today' : shortDate(r.meetingOn)}${r.meetingTime ? `, ${shortTime(r.meetingTime)}` : ''}`;
  return h('span', { class: `hall-due ${late > 0 ? 'overdue' : late === 0 ? 'today' : ''}` }, `${RECORDS[kind].meeting} ${text}`);
}

// Status, meeting, and follow-up at the top of a record's page.
export function statusBar(kind, r) {
  const change = (changes) => saveRecord(kind, { id: r.id, ...changes });
  const disabled = !isOpen(kind, r);
  const { meeting } = RECORDS[kind];
  return h('div', { class: 'hall-status' },
    field('Status', choose('Status', statusOptions(kind), r.status, (status) => change({ status }))),
    field(meeting, dateInput(r.meetingOn, (meetingOn) => change({ meetingOn }), { disabled })),
    field(`${meeting} time`, h('input', { class: 'input', type: 'time', value: r.meetingTime ?? '', disabled: disabled || !r.meetingOn, onchange: (e) => change({ meetingTime: e.target.value }) })),
    field('Next follow-up', dateInput(r.nextFollowUp, (nextFollowUp) => change({ nextFollowUp }), { disabled })),
    h('div', { class: 'hall-field' }, h('span', {}, 'Last contacted'),
      h('strong', {}, r.lastContacted ? `${shortDate(r.lastContacted)} (${daysSince(r.lastContacted) === 0 ? 'today' : `${daysSince(r.lastContacted)}d ago`})` : 'Never')));
}

export function timeline(r) {
  const list = activitiesFor(r.id);
  return section('Timeline', list.length
    ? h('ul', { class: 'hall-timeline' }, ...list.map((a) => h('li', {},
      h('div', { class: 'hall-timeline-head' },
        h('span', {}, ACTIVITY_KINDS[a.kind] ?? a.kind),
        h('span', { class: 'muted small' }, shortDate(a.on)),
        h('button', { class: 'link-btn hall-remove', 'aria-label': 'Remove from timeline', title: 'Remove from timeline', onclick: () => { if (confirm('Remove this entry from the timeline?')) activities.remove(a.id); } }, '✕')),
      a.text ? h('p', { class: 'hall-text' }, a.text) : null)))
    : h('p', { class: 'muted hall-empty' }, 'Nothing logged yet. Use "Log contact" after you email, message, call, or meet them.'));
}

// ---- Panels ----------------------------------------------------------------------
// A form over the app. `submit(close)` runs on Save; `remove(close)` adds a Delete button.
export function panel(ctx, title, body, { submit, remove, label = 'Save' }) {
  const overlay = h('div', { class: 'hall-overlay', onkeydown: (e) => { if (e.key === 'Escape') close(); } });
  const close = () => overlay.remove();
  overlay.append(h('form', { class: 'hall-panel', role: 'dialog', 'aria-label': title, onsubmit: (e) => { e.preventDefault(); submit(close); } },
    h('div', { class: 'hall-panel-head' }, h('h3', {}, title), h('button', { type: 'button', class: 'link-btn', onclick: close }, 'Close')),
    body,
    h('div', { class: 'hall-panel-actions' },
      h('button', { type: 'submit', class: 'btn primary' }, label),
      h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
      remove ? h('button', { type: 'button', class: 'btn ghost danger hall-delete', onclick: () => remove(close) }, 'Delete') : null)));
  ctx.host.append(overlay);
  overlay.querySelector('input, select, textarea')?.focus();
}

// Inputs bound to one set of values. Only what was touched ends up in `changes`, so
// saving never undoes an edit that arrived from another device in the meantime.
export function formFor(values) {
  const changes = {};
  const set = (key, value) => { changes[key] = value; };
  const input = (key, props = {}) => h('input', { class: 'input', autocomplete: 'off', value: values[key] ?? '', ...props, oninput: (e) => set(key, e.target.value) });
  return {
    changes,
    set,
    text: input,
    date: (key) => h('input', { class: 'input', type: 'date', value: values[key] ?? '', onchange: (e) => set(key, e.target.value) }),
    number: (key, props = {}) => h('input', { class: 'input', type: 'number', min: '0', step: '1', inputMode: 'decimal', value: values[key] ?? '', ...props, oninput: (e) => set(key, e.target.value === '' ? null : Number(e.target.value)) }),
    area: (key, props = {}) => h('textarea', { class: 'input', rows: 3, value: values[key] ?? '', ...props, oninput: (e) => set(key, e.target.value) }),
    select: (key, options) => choose(key, options, values[key] ?? '', (value) => set(key, value)),
    // A text box with suggestions you can ignore.
    pick(key, suggestions, props = {}) {
      const id = `hall-${key}-${Math.random().toString(36).slice(2)}`;
      const box = input(key, { placeholder: 'Pick or type', ...props });
      box.setAttribute('list', id); // `list` is read-only as a property, so set the attribute
      return h('span', { class: 'hall-pick' }, box, h('datalist', { id }, ...[...new Set(suggestions)].map((value) => h('option', { value }))));
    },
    trimmed: () => Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])),
  };
}

// The add/edit form of a vendor or location: `build(form)` returns its fields.
export function recordEditor(ctx, kind, existing, defaults, build) {
  const values = { ...defaults, ...existing };
  const form = formFor(values);
  const error = h('p', { class: 'error small', hidden: true }, kind === 'vendor' ? 'Add a business or a contact name.' : 'Add a name or an address.');
  panel(ctx, existing ? `Edit ${nameOf(existing)}` : `Add ${kind}`, h('div', { class: 'hall-form-grid' }, ...build(form, values), error), {
    submit(close) {
      const changes = form.trimmed();
      const after = { ...values, ...changes };
      if (!after.name && !(kind === 'vendor' ? after.contactName : after.address)) { error.hidden = false; return; }
      const saved = saveRecord(kind, existing ? { ...changes, id: existing.id } : after);
      close();
      if (existing) ctx.refresh();
      else ctx.go(kind, { recordId: saved.id });
    },
    remove: existing ? (close) => {
      if (!confirm(`Delete ${nameOf(existing)}, and its timeline?`)) return;
      deleteRecord(kind, existing.id);
      close();
      ctx.go(`${kind}s`);
    } : null,
  });
}

export function openContact(ctx, kind, r) {
  const open = isOpen(kind, r);
  const { meetingKind } = RECORDS[kind];
  const met = r.meetingOn && r.meetingOn <= todayIso(); // most likely logging how it went
  const v = { kind: met ? meetingKind : 'email', text: '', on: met ? r.meetingOn : todayIso(), nextFollowUp: open ? addDays(todayIso(), FOLLOW_UP_DAYS) : '' };
  const kinds = Object.entries(ACTIVITY_KINDS).filter(([key]) => key !== 'status' && key !== (kind === 'vendor' ? 'tour' : ''));
  panel(ctx, `Log contact with ${nameOf(r)}`, h('div', { class: 'hall-form-grid' },
    field('What happened', choose('What happened', kinds, v.kind, (value) => { v.kind = value; })),
    field('When', dateInput(v.on, (value) => { v.on = value || todayIso(); }, { max: todayIso() })),
    field('Follow up on', dateInput(v.nextFollowUp, (value) => { v.nextFollowUp = value; }, { disabled: !open })),
    field('Notes', h('textarea', { class: 'input', rows: 4, placeholder: 'What you talked about, what they said, and what is next…', oninput: (e) => { v.text = e.target.value; } }), true)), {
    label: 'Log it',
    submit(close) {
      recordContact(kind, r.id, { kind: v.kind, text: v.text.trim(), on: v.on, nextFollowUp: open ? v.nextFollowUp : undefined });
      close();
      ctx.refresh();
    },
  });
}

// A record's page: back link, heading, actions, status bar, then whatever the kind adds.
export function recordPage(ctx, kind, { subtitle, edit, body }) {
  const { store } = RECORDS[kind];
  const r = store.get(ctx.state.recordId);
  const from = ctx.state.from;
  const back = h('button', { class: 'link-btn', onclick: () => ctx.go(from) }, `← ${ctx.tabs[from].label}`);
  if (!r) return view(back, h('p', { class: 'muted' }, `This ${kind} was deleted.`));
  return view(back,
    h('div', { class: 'hall-head' },
      h('div', {}, h('h2', {}, nameOf(r)), h('p', { class: 'muted' }, subtitle(r))),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => openContact(ctx, kind, r) }, 'Log contact'),
        h('button', { class: 'btn', onclick: () => edit(ctx, r) }, 'Edit'))),
    statusBar(kind, r),
    ...body(r),
    timeline(r));
}
