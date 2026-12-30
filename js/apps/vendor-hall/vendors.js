// Vendors: the list and the status board, one vendor's page, and the add/edit form.
import { h } from '../../ui.js';
import { SPOTS, CATEGORIES, VENDOR_STATUSES } from './config.js';
import { vendors, nameOf, used, shortDate, money } from './data.js';
import {
  view, field, choose, seg, opens, statusOptions, statusPicker, nextLabel, detail, section,
  webLink, mailLink, phoneLink, recordEditor, recordPage,
} from './parts.js';
import { openImport } from './import.js';

const SORTS = {
  updated: ['Recently updated', (a, b) => (b.updated ?? 0) - (a.updated ?? 0)],
  name: ['Name', (a, b) => nameOf(a).localeCompare(nameOf(b))],
  category: ['Category', (a, b) => (a.category || '~').localeCompare(b.category || '~') || nameOf(a).localeCompare(nameOf(b))],
  next: ["What's next", (a, b) => (a.meetingOn || a.nextFollowUp || '9999').localeCompare(b.meetingOn || b.nextFollowUp || '9999')],
};

const matches = (v, q) => [v.name, v.contactName, v.category, v.email, v.phone, v.social, v.basedIn, v.needs, v.notes].join(' ').toLowerCase().includes(q);
const social = (handle) => {
  if (!handle) return null;
  return /^@[\w.]+$/.test(handle) ? webLink(`https://www.instagram.com/${handle.slice(1)}`, handle) : /[./]/.test(handle) ? webLink(handle) : handle;
};

export function vendorsView(ctx) {
  const { state } = ctx;
  if (!vendors.all().length) {
    return view(h('div', { class: 'hall-welcome' },
      h('h2', {}, 'Who should be in the hall?'),
      h('p', { class: 'muted' }, 'Add each business you\'d like to have, permanent or temporary, and keep track of who you\'ve talked to and who\'s in. Follow-ups and meetings that come due show up on your sticky note.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => editVendor(ctx) }, '+ Add your first vendor'),
        h('button', { class: 'btn', onclick: () => openImport(ctx) }, 'Import a list'))));
  }

  const categories = used(vendors, 'category');
  if (!categories.includes(state.category)) state.category = '';
  const board = state.vendorView === 'board';
  const results = h('div', { class: 'hall-results' });
  const draw = () => {
    const q = state.query.trim().toLowerCase();
    const all = vendors.all();
    const list = all
      .filter((v) => (board || !state.status || v.status === state.status)
        && (!state.spot || v.spot === state.spot)
        && (!state.category || v.category === state.category)
        && (!q || matches(v, q)))
      .sort((SORTS[state.sort] ?? SORTS.updated)[1]);
    results.replaceChildren(
      h('p', { class: 'muted small hall-empty' }, `${list.length} of ${all.length} vendor${all.length === 1 ? '' : 's'}`),
      board ? boardOf(ctx, list) : list.length ? tableOf(ctx, list) : h('p', { class: 'muted hall-empty' }, 'No vendors match these filters.'));
  };
  const pick = (key) => (value) => { state[key] = value; ctx.refresh(); };
  draw();

  return view(
    h('div', { class: 'hall-toolbar' },
      h('input', { class: 'input', type: 'search', placeholder: 'Search vendors…', 'aria-label': 'Search vendors', value: state.query, oninput: (e) => { state.query = e.target.value; draw(); } }),
      board ? null : choose('Status', [['', 'All statuses'], ...statusOptions('vendor')], state.status, pick('status')),
      choose('Spot', [['', 'Permanent & temporary'], ...Object.entries(SPOTS)], state.spot, pick('spot')),
      choose('Category', [['', 'All categories'], ...categories.map((c) => [c, c])], state.category, pick('category')),
      choose('Sort by', Object.entries(SORTS).map(([key, [label]]) => [key, `Sort: ${label}`]), state.sort, pick('sort')),
      seg({ list: 'List', board: 'Board' }, state.vendorView, pick('vendorView')),
      h('button', { class: 'btn primary', onclick: () => editVendor(ctx) }, '+ Add vendor'),
      h('button', { class: 'btn', title: 'Add vendors from a spreadsheet', onclick: () => openImport(ctx) }, 'Import')),
    results);
}

const tableOf = (ctx, list) => h('div', { class: 'hall-table-wrap' }, h('table', { class: 'hall-table' },
  h('thead', {}, h('tr', {}, ...['Vendor', 'Status', 'Category', 'Spot', 'Contact', 'Last contacted', "What's next"].map((t) => h('th', {}, t)))),
  h('tbody', {}, ...list.map((v) => h('tr', opens(() => ctx.go('vendor', { recordId: v.id })),
    h('td', { class: 'hall-strong' }, nameOf(v)),
    h('td', {}, statusPicker('vendor', v)),
    h('td', {}, v.category),
    h('td', {}, SPOTS[v.spot] ?? v.spot),
    h('td', {}, v.contactName),
    h('td', { class: 'hall-nowrap' }, v.lastContacted ? shortDate(v.lastContacted) : h('span', { class: 'muted' }, 'never')),
    h('td', { class: 'hall-nowrap' }, nextLabel('vendor', v) ?? ''))))));

const boardOf = (ctx, list) => h('div', { class: 'hall-board' }, ...Object.entries(VENDOR_STATUSES).map(([key, s]) => {
  const column = list.filter((v) => v.status === key);
  return h('section', { class: `hall-col ${s.tone}` },
    h('header', {}, h('strong', {}, s.label), h('span', { class: 'muted small' }, String(column.length))),
    ...column.map((v) => h('article', { class: 'hall-card', ...opens(() => ctx.go('vendor', { recordId: v.id })) },
      h('strong', {}, nameOf(v)),
      h('span', { class: 'muted small' }, [v.category, SPOTS[v.spot]].filter(Boolean).join(' · ')),
      nextLabel('vendor', v),
      statusPicker('vendor', v))));
}));

export const vendorPage = (ctx) => recordPage(ctx, 'vendor', {
  subtitle: (v) => [v.category, `${SPOTS[v.spot] ?? v.spot} spot`].filter(Boolean).join(' · '),
  edit: editVendor,
  body: (v) => [
    h('div', { class: 'hall-details' },
      detail('Contact', v.contactName),
      detail('Email', mailLink(v.email)),
      detail('Phone', phoneLink(v.phone)),
      detail('Social', social(v.social)),
      detail('Website', webLink(v.website)),
      detail('Where they sell now', v.basedIn),
      detail('How you found them', v.source),
      detail('Rent they\'d pay', v.monthlyRent == null ? '' : `${money(v.monthlyRent)} / month`),
      detail('What they need', v.needs)),
    v.notes ? section('Notes', h('p', { class: 'hall-text' }, v.notes)) : null,
  ],
});

export function editVendor(ctx, existing = null) {
  recordEditor(ctx, 'vendor', existing, { status: 'not_contacted', spot: 'permanent' }, (f) => [
    field('Business', f.text('name', { placeholder: 'e.g. Golden Hour Coffee' })),
    field('Category', f.pick('category', [...used(vendors, 'category'), ...CATEGORIES])),
    field('Spot', f.select('spot', Object.entries(SPOTS))),
    field('Contact name', f.text('contactName')),
    field('Email', f.text('email', { type: 'email' })),
    field('Phone', f.text('phone', { type: 'tel' })),
    field('Social', f.text('social', { placeholder: '@instagram, or a link' })),
    field('Website', f.text('website')),
    field('Where they sell now', f.text('basedIn', { placeholder: 'e.g. Saturday farmers market' })),
    field('Status', f.select('status', statusOptions('vendor'))),
    field('Meeting', f.date('meetingOn')),
    field('Next follow-up', f.date('nextFollowUp')),
    field('Rent they\'d pay ($ / month)', f.number('monthlyRent', { step: 'any' })),
    field('How you found them', f.text('source')),
    field('What they need', f.text('needs', { placeholder: 'Space, power, water, venting…' }), true),
    field('Notes', f.area('notes', { rows: 4 }), true),
  ]);
}
