// Locations: cards, a side-by-side comparison, one location's page, and the add/edit form.
import { h } from '../../ui.js';
import { FEATURES, PLACE_KINDS } from './config.js';
import { locations, nameOf, used, money, byPromise } from './data.js';
import {
  view, field, choose, seg, opens, statusOptions, statusPicker, nextLabel, detail, section,
  webLink, mailLink, phoneLink, mapLink, recordEditor, recordPage,
} from './parts.js';

export const stars = (rating) => (rating ? h('span', { class: 'hall-stars', role: 'img', 'aria-label': `${rating} out of 5` }, '★'.repeat(rating) + '☆'.repeat(5 - rating)) : null);
const count = (n) => (n == null ? '' : n.toLocaleString());
// Commercial rent is usually quoted per square foot per year.
const perFoot = (l) => (l.monthlyRent != null && l.sqft ? `${money(Math.round((l.monthlyRent * 1200) / l.sqft) / 100)} / sq ft / yr` : '');

export function locationsView(ctx) {
  const { state } = ctx;
  const all = locations.all();
  if (!all.length) {
    return view(h('div', { class: 'hall-welcome' },
      h('h2', {}, 'Where could the hall be?'),
      h('p', { class: 'muted' }, 'Add buildings you come across: rent, size, how many vendors and seats would fit, and what you liked. Compare them side by side, and track tours and talks with landlords.'),
      h('button', { class: 'btn primary', onclick: () => editLocation(ctx) }, '+ Add your first location')));
  }
  const list = all.filter((l) => !state.locationStatus || l.status === state.locationStatus).sort(byPromise);
  const pick = (key) => (value) => { state[key] = value; ctx.refresh(); };
  return view(
    h('div', { class: 'hall-toolbar' },
      choose('Status', [['', 'All statuses'], ...statusOptions('location')], state.locationStatus, pick('locationStatus')),
      seg({ cards: 'Cards', compare: 'Compare' }, state.locationView, pick('locationView')),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn primary', onclick: () => editLocation(ctx) }, '+ Add location')),
    !list.length ? h('p', { class: 'muted hall-empty' }, 'No locations have this status.')
      : state.locationView === 'compare' ? compareOf(ctx, list)
        : h('div', { class: 'hall-cards' }, ...list.map((l) => locationCard(ctx, l))));
}

export const locationCard = (ctx, l) => h('article', { class: 'hall-card', ...opens(() => ctx.go('location', { recordId: l.id })) },
  h('div', { class: 'hall-card-head' }, h('strong', {}, nameOf(l)), stars(l.rating)),
  h('span', { class: 'muted small' }, [l.area, l.kind].filter(Boolean).join(' · ') || l.address),
  h('span', { class: 'small' }, [l.sqft != null && `${count(l.sqft)} sq ft`, l.monthlyRent != null && `${money(l.monthlyRent)} / mo`, l.seats != null && `${count(l.seats)} seats`].filter(Boolean).join(' · ')),
  nextLabel('location', l),
  statusPicker('location', l));

// One column per location, so a row reads across them.
function compareOf(ctx, list) {
  const rows = [
    ['Status', (l) => statusPicker('location', l)],
    ['Rating', (l) => stars(l.rating)],
    ['Area', (l) => l.area],
    ['Type', (l) => l.kind],
    ['Size', (l) => (l.sqft == null ? '' : `${count(l.sqft)} sq ft`)],
    ['Rent', (l) => (l.monthlyRent == null ? '' : `${money(l.monthlyRent)} / mo`)],
    ['Rent by size', perFoot],
    ['Permanent spots', (l) => count(l.permanentSpots)],
    ['Temporary spots', (l) => count(l.temporarySpots)],
    ['Seats', (l) => count(l.seats)],
    ...FEATURES.filter((f) => list.some((l) => l.features?.includes(f))).map((f) => [f, (l) => (l.features?.includes(f) ? '✓' : '')]),
    ['Pros', (l) => l.pros],
    ['Cons', (l) => l.cons],
  ];
  return h('div', { class: 'hall-table-wrap' }, h('table', { class: 'hall-table hall-compare' },
    h('thead', {}, h('tr', {}, h('th', {}, ''), ...list.map((l) => h('th', { scope: 'col' }, h('button', { class: 'link-btn', onclick: () => ctx.go('location', { recordId: l.id }) }, nameOf(l)))))),
    h('tbody', {}, ...rows.map(([label, get]) => h('tr', {}, h('th', { scope: 'row' }, label),
      ...list.map((l) => h('td', {}, get(l) || h('span', { class: 'muted' }, '—'))))))));
}

export const locationPage = (ctx) => recordPage(ctx, 'location', {
  subtitle: (l) => [l.area, l.kind].filter(Boolean).join(' · ') || 'Possible location',
  edit: editLocation,
  body: (l) => [
    h('div', { class: 'hall-details' },
      detail('Address', mapLink(l.address)),
      detail('Your rating', stars(l.rating)),
      detail('Size', l.sqft == null ? '' : `${count(l.sqft)} sq ft`),
      detail('Rent', l.monthlyRent == null ? '' : [`${money(l.monthlyRent)} / month`, perFoot(l)].filter(Boolean).join(', ')),
      detail('Permanent spots', count(l.permanentSpots)),
      detail('Temporary spots', count(l.temporarySpots)),
      detail('Seats', count(l.seats)),
      detail('Broker or landlord', l.contactName),
      detail('Email', mailLink(l.email)),
      detail('Phone', phoneLink(l.phone)),
      detail('Listing', webLink(l.link))),
    l.features?.length ? section('What it has', h('div', { class: 'hall-tags' }, ...l.features.map((f) => h('span', { class: 'hall-tag' }, f)))) : null,
    l.pros ? section('Pros', h('p', { class: 'hall-text' }, l.pros)) : null,
    l.cons ? section('Cons', h('p', { class: 'hall-text' }, l.cons)) : null,
    l.notes ? section('Notes', h('p', { class: 'hall-text' }, l.notes)) : null,
  ],
});

export function editLocation(ctx, existing = null) {
  recordEditor(ctx, 'location', existing, { status: 'found', features: [] }, (f, values) => {
    const has = new Set(values.features);
    return [
      field('Name', f.text('name', { placeholder: 'e.g. Old Mill warehouse' })),
      field('Address', f.text('address')),
      field('Neighborhood', f.pick('area', used(locations, 'area'), { placeholder: '' })),
      field('Type', f.pick('kind', [...used(locations, 'kind'), ...PLACE_KINDS])),
      field('Size (sq ft)', f.number('sqft')),
      field('Rent ($ / month)', f.number('monthlyRent', { step: 'any' })),
      field('Permanent spots', f.number('permanentSpots')),
      field('Temporary spots', f.number('temporarySpots')),
      field('Seats', f.number('seats')),
      field('Your rating', choose('Your rating', [['', 'Not rated'], ...[5, 4, 3, 2, 1].map((n) => [String(n), '★'.repeat(n)])], String(values.rating ?? ''), (v) => f.set('rating', v ? Number(v) : null))),
      field('Status', f.select('status', statusOptions('location'))),
      field('Listing link', f.text('link')),
      field('Tour', f.date('meetingOn')),
      field('Next follow-up', f.date('nextFollowUp')),
      field('Broker or landlord', f.text('contactName')),
      field('Email', f.text('email', { type: 'email' })),
      field('Phone', f.text('phone', { type: 'tel' })),
      h('fieldset', { class: 'hall-features' }, h('legend', {}, 'What it has'), ...FEATURES.map((name) => h('label', {},
        h('input', { type: 'checkbox', checked: has.has(name), onchange: (e) => { if (e.target.checked) has.add(name); else has.delete(name); f.set('features', [...has]); } }), name))),
      field('Pros', f.area('pros'), true),
      field('Cons', f.area('cons'), true),
      field('Notes', f.area('notes'), true),
    ];
  });
}
