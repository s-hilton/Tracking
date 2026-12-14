// The spreadsheet: every card in one binder, or in every binder, with each detail
// in its own cell. Edit right in the cells (Enter / ↑ ↓ move between rows), click a
// column heading to sort, filter with the box and the Show menu, select rows for
// bulk changes, and download it as a CSV for Excel / Google Sheets.
import { h } from '../../ui.js';
import { GRADING, GRADERS, RARITIES, CONDITIONS, GAMES, gameOf, finishesOf, finishName, rarityShort, isShiny } from './config.js';
import {
  binders, slots, allBinders, slotsIn, totals, money, signedMoney, saveSlot, saveSlots, removeSlot, moveToBinder, placeSlot,
  duplicates, twinsOf, deckNames, priceFor, costEach, pageOf, pocketOnPage, positionOf, gridOf, isCase,
} from './data.js';
import { refreshButton, editSlot } from './binder.js';

const PAGE = 400;

// Gain against what the card cost you (price paid plus its share of the shipping).
const gainOf = (s) => (s.owned && s.purchasePrice != null && s.marketPrice != null ? (s.marketPrice - costEach(s)) * s.copies : null);
// The shelf order of the binders, worked out once per draw.
let shelfOrder = new Map();
function measure() { shelfOrder = new Map(allBinders().map((b, i) => [b.id, i])); }
const binderOf = (s) => binders.get(s.binderId);
const binderName = (s) => binders.get(s.binderId)?.name ?? '';

// Show menu: what each choice keeps.
const SHOW = {
  '': ['Every card', () => true],
  owned: ['Owned', (s) => s.owned],
  missing: ['Looking for (grey)', (s) => !s.owned],
  dupes: ['Duplicates', (s) => duplicates(s) > 0],
  deck: ['In a deck', (s) => Boolean(s.deck)],
  display: ['On display', (s) => s.onDisplay],
  graded: ['Graded', (s) => s.grading === 'graded'],
  submitted: ['Sent to grade', (s) => s.grading === 'submitted'],
  signed: ['Signed', (s) => s.signed],
  foil: ['Foil, etched, or holo', (s) => isShiny(s.finish)],
  unpriced: ['No market price', (s) => s.marketPrice == null],
};

// Columns: [key, heading, sort value, numeric?]. Which ones show depends on the scope.
const cmpText = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
const COLUMNS = [
  ['binder', 'Binder', (s) => (shelfOrder.get(s.binderId) ?? 0) * 1e7 + s.position, false, 'all'],
  ['page', 'Page', (s) => (shelfOrder.get(s.binderId) ?? 0) * 1e7 + s.position, true],
  ['pocket', 'Pocket', (s) => pocketOnPage(binderOf(s), s.position) * 1e7 + s.position, true],
  ['name', 'Card', (s) => s.name],
  ['set', 'Set', (s) => `${s.setCode} ${String(s.collectorNumber).padStart(5, '0')}`],
  ['year', 'Year', (s) => s.releaseYear],
  ['finish', 'Finish', (s) => s.finish],
  ['rarity', 'R', (s) => `${Object.keys(RARITIES).includes(s.rarity) ? Object.keys(RARITIES).indexOf(s.rarity) : 9}${s.rarity}`],
  ['owned', 'Owned', (s) => (s.owned ? 1 : 0), true],
  ['copies', 'Copies', (s) => (s.owned ? s.copies : 0), true],
  ['dupes', 'Dupes', (s) => duplicates(s), true],
  ['condition', 'Cond.', (s) => (s.condition ? Object.keys(CONDITIONS).indexOf(s.condition) : 9)],
  ['paid', 'Paid (each)', (s) => s.purchasePrice ?? -1, true],
  ['shipping', 'Shipping (each)', (s) => s.shippingEach ?? -1, true],
  ['market', 'Market', (s) => s.marketPrice ?? -1, true],
  ['gain', 'Gain', (s) => gainOf(s) ?? -Infinity, true],
  ['grading', 'Grading', (s) => `${s.grading === 'graded' ? 0 : s.grading === 'submitted' ? 1 : 2}${s.grader}${String(s.grade).padStart(4, '0')}`],
  ['signed', 'Signed', (s) => (s.signed ? 1 : 0), true],
  ['deck', 'Deck', (s) => s.deck || '￿'],
  ['display', 'On display', (s) => (s.onDisplay ? 1 : 0), true],
  ['notes', 'Notes', (s) => s.notes || '￿'],
];

export function sheet(ctx, list, { binder = null } = {}) {
  const { state } = ctx;
  // Sort, filter, and paging are kept per binder (and for the all-binders sheet).
  state.sheets ??= {};
  const sh = (state.sheets[binder?.id ?? 'all'] ??= { sort: '', dir: 1, query: '', show: '', limit: PAGE });
  measure();
  state.selected ??= new Set();
  for (const id of state.selected) if (!slots.get(id)) state.selected.delete(id);

  const cols = COLUMNS.filter(([, , , , scope]) => !scope || (scope === 'binder' ? binder : !binder));
  const q = sh.query.trim().toLowerCase();
  let rows = list.filter(SHOW[sh.show]?.[1] ?? (() => true))
    .filter((s) => !q || `${s.name} ${s.setName} ${s.setCode} ${s.collectorNumber} ${s.deck} ${s.notes} ${s.variant} ${binderName(s)} ${s.grader}`.toLowerCase().includes(q));
  const col = cols.find(([k]) => k === sh.sort);
  if (col) {
    const get = col[2];
    rows = rows.map((s) => [get(s), s]).sort((a, b) => (col[3] ? a[0] - b[0] : cmpText(a[0], b[0])) * sh.dir).map(([, s]) => s);
  }
  const shown = rows.slice(0, sh.limit ?? PAGE);
  ctx.sheetRows = rows.map((s) => s.id);

  const sortBy = (key, numeric) => () => {
    if (sh.sort === key) sh.dir = -sh.dir; else { sh.sort = key; sh.dir = numeric ? -1 : 1; }
    ctx.refresh();
  };
  const allOn = shown.length && shown.every((s) => state.selected.has(s.id));
  const t = totals(rows);

  const toolbar = h('div', { class: 'ct-toolbar' },
    h('input', {
      class: 'ct-input ct-search', type: 'search', value: sh.query, 'data-cell': 'sheet-search',
      placeholder: binder ? 'Filter: name, set, deck, notes…' : 'Filter: name, set, binder, deck, notes…',
      oninput: (e) => { sh.query = e.target.value; sh.limit = PAGE; ctx.refresh(); },
    }),
    h('select', { class: 'ct-input ct-select', 'aria-label': 'Show', onchange: (e) => { sh.show = e.target.value; sh.limit = PAGE; ctx.refresh(); } },
      ...Object.entries(SHOW).map(([k, [label]]) => h('option', { value: k, selected: sh.show === k }, `Show: ${label}`))),
    sh.sort ? h('button', { class: 'ct-link small', onclick: () => { sh.sort = ''; ctx.refresh(); } }, binder ? 'Back to binder order' : 'Back to shelf order') : null,
    h('span', { class: 'ct-dim small ct-push' }, `${rows.length.toLocaleString()} of ${list.length.toLocaleString()} cards`),
    h('button', { class: 'ct-btn small', onclick: () => downloadCsv(rows, binder) }, '⤓ CSV'));

  const datalist = h('datalist', { id: 'ct-deck-names' }, ...deckNames().map((n) => h('option', { value: n })));

  const table = h('div', { class: 'ct-table-wrap ct-sheet-wrap' }, h('table', { class: 'ct-table ct-sheet' },
    h('thead', {}, h('tr', {},
      h('th', { class: 'ct-sel' }, h('input', { type: 'checkbox', checked: allOn, title: 'Select all shown', 'aria-label': 'Select all shown', onchange: (e) => { shown.forEach((s) => (e.target.checked ? state.selected.add(s.id) : state.selected.delete(s.id))); ctx.refresh(); } })),
      ...cols.map(([key, label, , numeric]) => h('th', { class: numeric ? 'ct-num' : '', 'aria-sort': sh.sort === key ? (sh.dir > 0 ? 'ascending' : 'descending') : 'none' },
        h('button', { class: 'ct-sort', onclick: sortBy(key, numeric) }, label, sh.sort === key ? (sh.dir > 0 ? ' ▲' : ' ▼') : ''))))),
    h('tbody', {}, ...shown.map((s) => row(ctx, s, cols)))));

  const totalsBar = h('div', { class: 'ct-sheet-totals' },
    h('span', {}, h('b', {}, `${t.owned} / ${t.cards}`), ` owned (${t.pct}%)`),
    h('span', {}, h('b', {}, t.copies.toLocaleString()), ' copies'),
    h('span', {}, 'Paid (with shipping) ', h('b', {}, t.paidKnown ? money(t.paid) : '—')),
    h('span', {}, 'Shipping ', h('b', {}, money(t.shipping))),
    h('span', {}, 'Market value ', h('b', {}, money(t.value))),
    t.gain != null ? h('span', { class: t.gain >= 0 ? 'up' : 'down' }, 'Gain ', h('b', {}, signedMoney(t.gain))) : null,
    h('span', {}, 'To complete ', h('b', {}, money(t.toComplete))),
    t.unpriced ? h('span', { class: 'ct-dim' }, `${t.unpriced} without a price`) : null);

  return h('div', { class: 'ct-sheet-view' },
    toolbar,
    state.selected.size ? bulkBar(ctx) : null,
    datalist,
    list.length ? table : h('p', { class: 'ct-empty' }, binder ? 'No cards in this binder yet.' : 'No cards yet. Open a binder and add some.'),
    list.length ? totalsBar : null,
    rows.length > shown.length ? h('button', { class: 'ct-btn ct-more', onclick: () => { sh.limit = (sh.limit ?? PAGE) + PAGE; ctx.refresh(); } }, `Show ${Math.min(PAGE, rows.length - shown.length)} more`) : null);
}

// One spreadsheet row. Every editable cell saves as soon as it changes.
function row(ctx, s, cols) {
  const { state } = ctx;
  const put = (changes) => saveSlot({ ...slots.get(s.id), ...changes });
  const id = (key) => `${s.id}:${key}`;
  const nav = (key) => (e) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (e.target.tagName === 'SELECT' && e.key !== 'Enter') return;
    e.preventDefault();
    const at = ctx.sheetRows.indexOf(s.id);
    const next = ctx.sheetRows[at + (e.key === 'ArrowUp' ? -1 : 1)];
    e.target.dispatchEvent(new Event('change'));
    const target = next && ctx.host.querySelector(`[data-cell="${next}:${key}"]`);
    if (target) { target.focus(); target.select?.(); }
  };
  const textCell = (key, value, onsave, attrs = {}) => h('input', {
    class: 'ct-cell', value: value ?? '', 'data-cell': id(key), ...attrs,
    onkeydown: nav(key),
    onchange: (e) => { if (e.target.value !== String(value ?? '')) onsave(e.target.value); },
  });
  const moneyCell = (key, value, onsave, attrs = {}) => textCell(key, value == null ? '' : value.toFixed(2), (v) => {
    const clean = v.replace(/[$,\s]/g, '');
    onsave(clean === '' ? null : Number(clean));
  }, { inputmode: 'decimal', class: 'ct-cell ct-num', ...attrs });
  const boxCell = (key, value, onsave, label) => h('input', { type: 'checkbox', class: 'ct-cell-check', checked: Boolean(value), 'data-cell': id(key), 'aria-label': `${label}: ${s.name}`, onkeydown: nav(key), onchange: (e) => onsave(e.target.checked) });
  const selectCell = (key, map, value, onsave) => h('select', { class: 'ct-cell', 'data-cell': id(key), onkeydown: nav(key), onchange: (e) => onsave(e.target.value) },
    ...Object.entries(map).map(([k, v]) => h('option', { value: k, selected: k === value }, v)));

  const cell = {
    // Page and pocket: type a new one to move the card there (a card already there swaps with it).
    page: () => (isCase(binderOf(s)) ? h('td', { class: 'ct-dim', colspan: 2 }, 'In the case') : h('td', {}, textCell('page', pageOf(binderOf(s), s.position), (v) => {
      const page = Math.max(1, Math.round(Number(v) || 1));
      placeSlot(s.id, s.binderId, positionOf(binderOf(s), page, pocketOnPage(binderOf(s), s.position)));
    }, { inputmode: 'numeric', class: 'ct-cell ct-num ct-narrow', title: 'Page in the binder. Type a new page to move it.' }))),
    pocket: () => (isCase(binderOf(s)) ? null : h('td', {}, textCell('pocket', pocketOnPage(binderOf(s), s.position), (v) => {
      const pocket = Math.max(1, Math.min(gridOf(binderOf(s)).per, Math.round(Number(v) || 1)));
      placeSlot(s.id, s.binderId, positionOf(binderOf(s), pageOf(binderOf(s), s.position), pocket));
    }, { inputmode: 'numeric', class: 'ct-cell ct-num ct-narrow', title: `Pocket on the page, 1 to ${gridOf(binderOf(s)).per}, left to right, top to bottom` }))),
    binder: () => h('td', {}, selectCell('binder', Object.fromEntries(allBinders().map((b) => [b.id, b.name])), s.binderId, (v) => moveToBinder(s.id, v))),
    name: () => h('td', { class: 'ct-sheet-name' },
      h('button', { class: `ct-hover-card ct-name-btn${s.owned ? '' : ' missing'}`, title: 'Open the card', onclick: () => editSlot(ctx, slots.get(s.id)) },
        h('img', { class: 'ct-sheet-thumb', src: s.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
        h('span', { class: 'ct-name' }, s.name),
        s.imageUrl ? h('img', { class: 'ct-hover-img', 'data-src': s.imageUrl, alt: '', referrerPolicy: 'no-referrer' }) : null),
      s.variant ? h('small', { class: 'ct-dim ct-variant' }, s.variant) : null),
    set: () => h('td', { title: s.setName }, h('span', { class: 'ct-setcode' }, s.setCode.toUpperCase()), ` #${s.collectorNumber}`, h('small', { class: 'ct-dim ct-setname' }, s.setName)),
    year: () => h('td', { class: 'ct-dim' }, s.releaseYear),
    finish: () => h('td', {}, selectCell('finish', Object.fromEntries((s.finishes?.length ? s.finishes : Object.keys(finishesOf(gameOf(s)))).map((f) => [f, finishName(f)])), s.finish, (v) => put({ finish: v }))),
    rarity: () => h('td', { class: `ct-rarity ${s.rarity}`, title: s.rarity }, rarityShort(s.rarity)),
    owned: () => h('td', { class: 'ct-center' }, boxCell('owned', s.owned, (v) => put({ owned: v }), 'Owned')),
    copies: () => h('td', {}, textCell('copies', s.copies, (v) => put({ copies: Math.max(1, Math.round(Number(v) || 1)) }), { inputmode: 'numeric', class: 'ct-cell ct-num ct-narrow' })),
    dupes: () => {
      const n = duplicates(s);
      const twins = twinsOf(s);
      return h('td', { class: `ct-num${n ? ' ct-dupe' : ' ct-dim'}`, title: twins.length ? `Also in: ${twins.map((x) => `${binders.get(x.binderId)?.name}${x.copies > 1 ? ` ×${x.copies}` : ''}`).join(', ')}` : '' }, n ? String(n) : '—');
    },
    condition: () => h('td', {}, selectCell('condition', { '': '—', ...Object.fromEntries(Object.keys(CONDITIONS).map((k) => [k, k])) }, s.condition, (v) => put({ condition: v }))),
    paid: () => h('td', {}, moneyCell('paid', s.purchasePrice, (v) => put({ purchasePrice: v }), { placeholder: '—' })),
    shipping: () => h('td', {}, moneyCell('shipping', s.shippingEach, (v) => put({ shippingEach: v }), { placeholder: '—', title: 'This card\'s share of the postage, per copy (added to what it cost you)' })),
    market: () => h('td', { class: s.marketManual ? 'ct-manual' : '' }, moneyCell('market', s.marketPrice, (v) => put({ marketPrice: v ?? priceFor(s.prices, s.finish), marketManual: v != null }), {
      placeholder: '—', title: s.marketManual ? 'Your own price (clear it to go back to TCGplayer\'s)' : `TCGplayer market price, from ${GAMES[gameOf(s)].source}. Type over it to use your own.`,
    })),
    gain: () => { const g = gainOf(s); return h('td', { class: `ct-num ${g == null ? 'ct-dim' : g >= 0 ? 'up' : 'down'}` }, g == null ? '—' : signedMoney(g)); },
    grading: () => h('td', { class: 'ct-grading' },
      selectCell('grading', GRADING, s.grading, (v) => put({ grading: v })),
      s.grading === 'raw' ? null : selectCell('grader', { '': 'Company', ...Object.fromEntries(GRADERS.map((g) => [g, g])) }, s.grader, (v) => put({ grader: v })),
      s.grading === 'graded' ? textCell('grade', s.grade, (v) => put({ grade: v.trim() }), { class: 'ct-cell ct-narrow', placeholder: 'Grade' }) : null),
    signed: () => h('td', { class: 'ct-center' }, boxCell('signed', s.signed, (v) => put({ signed: v }), 'Signed')),
    deck: () => h('td', {}, (() => { const el = textCell('deck', s.deck, (v) => put({ deck: v.trim() }), { placeholder: '—' }); el.setAttribute('list', 'ct-deck-names'); return el; })()),
    display: () => h('td', { class: 'ct-center' }, boxCell('display', s.onDisplay, (v) => put({ onDisplay: v }), 'On display')),
    notes: () => h('td', {}, textCell('notes', s.notes, (v) => put({ notes: v }), { class: 'ct-cell ct-wide', placeholder: '' })),
  };

  return h('tr', { class: `${s.owned ? '' : 'missing'}${state.selected.has(s.id) ? ' selected' : ''}` },
    h('td', { class: 'ct-sel' }, h('input', { type: 'checkbox', checked: state.selected.has(s.id), 'aria-label': `Select ${s.name}`, onchange: () => { if (state.selected.has(s.id)) state.selected.delete(s.id); else state.selected.add(s.id); ctx.refresh(); } })),
    ...cols.map(([key]) => cell[key]()));
}

// Changes to every selected row at once.
function bulkBar(ctx) {
  const { state } = ctx;
  const chosen = () => [...state.selected].map((id) => slots.get(id)).filter(Boolean);
  const apply = (changes) => { saveSlots(chosen().map((s) => ({ ...s, ...changes }))); ctx.refresh(); };
  const menu = (label, opts, onpick) => h('select', { class: 'ct-input ct-select', 'aria-label': label, onchange: (e) => { if (e.target.value) onpick(e.target.value); e.target.value = ''; } },
    h('option', { value: '' }, label), ...opts.map(([v, t]) => h('option', { value: v }, t)));
  const n = state.selected.size;
  return h('div', { class: 'ct-selbar' },
    h('strong', {}, `${n} selected`),
    h('button', { class: 'ct-link', onclick: () => { (ctx.sheetRows ?? []).forEach((id) => state.selected.add(id)); ctx.refresh(); } }, `Select all ${ctx.sheetRows?.length ?? ''}`),
    h('button', { class: 'ct-link', onclick: () => { state.selected.clear(); ctx.refresh(); } }, 'Clear'),
    h('button', { class: 'ct-btn small', onclick: () => apply({ owned: true }) }, '✓ Owned'),
    h('button', { class: 'ct-btn small', onclick: () => apply({ owned: false }) }, 'Not owned'),
    menu('Move to binder…', allBinders().map((b) => [b.id, b.name]), (id) => { chosen().forEach((s) => moveToBinder(s.id, id)); ctx.refresh(); }),
    menu('Deck…', [['__new', 'Type a deck name…'], ...deckNames().map((d) => [d, d]), ['__none', 'Not in a deck']], (v) => {
      const deck = v === '__none' ? '' : v === '__new' ? prompt('Deck name:')?.trim() : v;
      if (deck != null) apply({ deck });
    }),
    menu('More…', [['display', 'Put on display'], ['undisplay', 'Take off display'], ['signed', 'Mark signed'], ['unsigned', 'Not signed'], ['foil', 'Finish: foil'], ['nonfoil', 'Finish: non-foil'],
      // Pokémon printings, when there are Pokémon cards (each card changes only if it comes in that printing).
      ...(slots.all().some((x) => gameOf(x) === 'pokemon') ? [['holofoil', 'Finish: holo'], ['reverse-holofoil', 'Finish: reverse holo'], ['normal', 'Finish: normal']] : [])], (v) => {
      if (v === 'display' || v === 'undisplay') apply({ onDisplay: v === 'display' });
      else if (v === 'signed' || v === 'unsigned') apply({ signed: v === 'signed' });
      else { saveSlots(chosen().map((s) => (s.finishes?.includes(v) ? { ...s, finish: v, marketPrice: s.marketManual ? s.marketPrice : priceFor(s.prices, v) } : s))); ctx.refresh(); }
    }),
    h('button', {
      class: 'ct-btn small danger', onclick: () => {
        if (!confirm(`Remove ${n} card${n === 1 ? '' : 's'} from ${n === 1 ? 'its binder' : 'their binders'}?`)) return;
        chosen().forEach((s) => removeSlot(s.id));
        state.selected.clear();
        ctx.refresh();
      },
    }, 'Remove'));
}

// ---- CSV -----------------------------------------------------------------------------
function downloadCsv(rows, binder) {
  const head = ['Binder', 'Page', 'Pocket', 'Name', 'Set', 'Set name', 'Number', 'Year', 'Rarity', 'Variant', 'Finish', 'Owned', 'Copies', 'Duplicates',
    'Condition', 'Purchase price', 'Shipping (each)', 'Market price', 'Market price is mine', 'Gain', 'Grading', 'Grader', 'Grade', 'Signed', 'Deck', 'On display', 'Notes', 'Game', 'Card ID (Scryfall or TCGdex)'];
  const q = (v) => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const lines = rows.map((s) => {
    const inCase = isCase(binderOf(s));
    return [binderName(s), inCase ? '' : pageOf(binderOf(s), s.position), inCase ? '' : pocketOnPage(binderOf(s), s.position), s.name, s.setCode.toUpperCase(), s.setName, s.collectorNumber, s.releaseYear, s.rarity, s.variant,
      finishName(s.finish), s.owned ? 'yes' : 'no', s.owned ? s.copies : 0, duplicates(s), s.condition, s.purchasePrice ?? '', s.shippingEach ?? '', s.marketPrice ?? '', s.marketManual ? 'yes' : '', gainOf(s)?.toFixed(2) ?? '',
      GRADING[s.grading] ?? s.grading, s.grader, s.grade, s.signed ? 'yes' : '', s.deck, s.onDisplay ? 'yes' : '', s.notes, GAMES[gameOf(s)].name, s.scryfallId].map(q).join(',');
  });
  const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(binder?.name ?? 'all-binders').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// The whole-app spreadsheet: every card in every binder.
export function allView(ctx) {
  const list = allBinders().flatMap((b) => slotsIn(b.id));
  const t = totals(list);
  return h('div', { class: 'ct-inside' },
    h('header', { class: 'ct-head' },
      h('div', { class: 'ct-head-title' },
        h('button', { class: 'ct-btn ghost', onclick: () => ctx.go('room') }, '← Shelves'),
        h('h1', {}, 'Every binder'),
        h('span', { class: 'ct-dim' }, `${t.owned} of ${t.cards} owned · ${money(t.value)}`),
        h('div', { class: 'ct-head-actions' }, refreshButton(ctx))),
      h('p', { class: 'ct-status', 'aria-live': 'polite' }, ctx.note ?? '')),
    h('div', { class: 'ct-body' }, sheet(ctx, list)));
}

// Card picture on hover over a name (loaded only when hovered).
export function wireHoverImages(root) {
  root.addEventListener('mouseover', (e) => {
    const img = e.target.closest?.('.ct-hover-card')?.querySelector('.ct-hover-img');
    if (img && !img.getAttribute('src')) img.src = img.dataset.src;
  });
}
