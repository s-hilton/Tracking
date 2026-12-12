// Inside the cabinet: the collection, the wantlist and the ledger, with totals,
// search, filters, grid/list views and "put selected cards in a binder/deck/box".
import { h } from '../../ui.js';
import { GAMES, FINISHES, PLACE_KINDS } from './config.js';
import {
  places, owned, wanted, totals, ledgerTotals, valueOf, whereIs, qtyIn, money, signedMoney, gradeLabel,
  isGraded, placeCopies, prefs, setPref, PRICE_SOURCES, items,
} from './data.js';
import { cardFace } from './parts.js';
import { openCard } from './card-editor.js';
import { ledger, openDeal } from './ledger.js';
import { openImport } from './import.js';
import { refreshAllPrices, refreshing } from './sources.js';
import { editPlace } from './room.js';

const PAGE = 240;

const SORTS = {
  value: ['Value (high → low)', (a, b) => (valueOf(b).value ?? -1) - (valueOf(a).value ?? -1)],
  total: ['Total value (qty × value)', (a, b) => (valueOf(b).value ?? 0) * b.quantity - (valueOf(a).value ?? 0) * a.quantity],
  name: ['Name', (a, b) => a.name.localeCompare(b.name)],
  set: ['Set, newest first', (a, b) => (b.releaseYear || '').localeCompare(a.releaseYear || '') || a.setName.localeCompare(b.setName) || a.collectorNumber.localeCompare(b.collectorNumber, undefined, { numeric: true })],
  added: ['Recently added', (a, b) => (b.created ?? 0) - (a.created ?? 0)],
  gain: ['Gain vs paid', (a, b) => gain(b) - gain(a)],
};
const gain = (i) => (i.paid == null || valueOf(i).value == null ? -Infinity : valueOf(i).value - i.paid);

const searchText = (i) => [i.name, i.setName, i.setCode, i.collectorNumber, i.variant, i.rarity, i.serial, i.grader, i.grade, i.cert, i.tags, i.notes].join(' ').toLowerCase();

export function cabinet(ctx) {
  const { state } = ctx;
  const place = state.placeId && state.placeId !== 'unsorted' ? places.get(state.placeId) : null;
  return h('div', { class: 'ct-cabinet-view' },
    header(ctx, place),
    state.tab === 'ledger' ? ledger(ctx) : cards(ctx, place));
}

function header(ctx, place) {
  const { state } = ctx;
  const tab = (key, label, count) => h('button', {
    class: `ct-tab${state.tab === key ? ' on' : ''}`, role: 'tab', 'aria-selected': String(state.tab === key),
    onclick: () => ctx.go('collection', { tab: key }),
  }, label, count != null ? h('span', { class: 'ct-tab-count' }, String(count)) : null);

  const status = h('span', { class: 'ct-refresh-status', 'aria-live': 'polite' }, ctx.refreshNote ?? '');
  const refresh = h('button', {
    class: 'ct-btn', disabled: refreshing(), title: 'Get the latest prices from TCGplayer (via Scryfall / Pokémon TCG API), Mana Pool and eBay',
    onclick: async () => {
      refresh.disabled = true;
      try {
        const res = await refreshAllPrices((text) => { status.textContent = text; });
        ctx.refreshNote = `Updated ${res.updated} card${res.updated === 1 ? '' : 's'}.${res.notes.length ? ` ${res.notes.join(' ')}` : ''}`;
      } catch (err) {
        ctx.refreshNote = `Couldn't refresh prices: ${err.message}`;
      }
      ctx.refresh();
    },
  }, refreshing() ? 'Refreshing…' : '↻ Prices');

  return h('header', { class: 'ct-cab-head' },
    h('div', { class: 'ct-cab-title' },
      h('button', { class: 'ct-btn ghost', onclick: () => ctx.go('room') }, '← Room'),
      h('h1', {}, place ? place.name : state.placeId === 'unsorted' ? 'Unsorted cards' : 'The Collection'),
      place ? h('span', { class: 'ct-place-kind' }, PLACE_KINDS[place.kind].label) : null,
      place ? h('button', { class: 'ct-link', onclick: () => editPlace(ctx, place) }, 'Edit') : null,
      place || state.placeId === 'unsorted' ? h('button', { class: 'ct-link', onclick: () => ctx.go('collection', { placeId: '' }) }, 'Show everything') : null),
    h('div', { class: 'ct-cab-bar' },
      place ? null : h('div', { class: 'ct-tabs', role: 'tablist' },
        tab('owned', 'Collection'),
        tab('want', 'Wantlist', wanted().length || null),
        tab('ledger', 'Buys, sells & trades')),
      h('div', { class: 'ct-cab-actions' },
        state.tab === 'ledger' ? null : h('button', { class: 'ct-btn gold', onclick: () => openCard(ctx, null, { status: state.tab === 'want' ? 'want' : 'owned', placeId: place?.id }) }, state.tab === 'want' ? '+ Want a card' : '+ Add card'),
        state.tab === 'ledger' ? h('button', { class: 'ct-btn gold', onclick: () => openDeal(ctx, 'buy') }, '+ Log a deal') : null,
        h('button', { class: 'ct-btn', title: 'Upload your Moxfield collection (.csv) or paste a card list', onclick: () => openImport(ctx, { placeId: place?.id, status: state.tab === 'want' ? 'want' : 'owned' }) }, 'Import'),
        refresh)),
    status);
}

function statsStrip(list, { place }) {
  const t = totals(list);
  const led = ledgerTotals();
  const stat = (label, value, cls = '') => h('div', { class: `ct-stat ${cls}` }, h('span', {}, label), h('strong', {}, value));
  const unrealized = t.costKnown ? t.value - t.cost : null;
  return h('div', { class: 'ct-stats' },
    stat('Cards', t.copies.toLocaleString()),
    stat('Unique', t.cards.toLocaleString()),
    stat('Value', money(t.value)),
    stat('Cost', t.costKnown ? money(t.cost) : '—'),
    unrealized != null ? stat('Unrealized', signedMoney(unrealized), unrealized >= 0 ? 'up' : 'down') : null,
    place ? null : stat('Realized (ledger)', led.count ? signedMoney(led.realized) : '—', led.realized >= 0 ? 'up' : 'down'),
    t.unpriced ? stat('No price', String(t.unpriced), 'muted') : null);
}

function cards(ctx, place) {
  const { state } = ctx;
  const want = state.tab === 'want';
  let base = want ? wanted() : owned();
  if (place) base = base.filter((i) => qtyIn(i, place.id) > 0).map((i) => ({ ...i, quantity: qtyIn(i, place.id), fullQty: i.quantity }));
  else if (state.placeId === 'unsorted') base = base.filter((i) => whereIs(i).unsorted > 0).map((i) => ({ ...i, quantity: whereIs(i).unsorted, fullQty: i.quantity }));

  const q = state.query.trim().toLowerCase();
  const list = base
    .filter((i) => (!state.game || i.game === state.game)
      && (!state.graded || (state.graded === 'graded' ? isGraded(i) : !isGraded(i)))
      && (!q || searchText(i).includes(q)))
    .sort(SORTS[state.sort]?.[1] ?? SORTS.value[1]);

  if (!items.all().length) return welcome(ctx);

  const shelfPlaces = places.all().sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  const select = (label, value, opts, onchange) => h('select', { class: 'ct-input ct-select', 'aria-label': label, onchange }, ...opts.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));

  const toolbar = h('div', { class: 'ct-toolbar' },
    h('input', {
      class: 'ct-input ct-search', type: 'search', placeholder: 'Search name, set, number, variant, notes…', value: state.query,
      oninput: (e) => { state.query = e.target.value; ctx.refresh({ keepFocus: true }); },
    }),
    select('Game', state.game, [['', 'Both games'], ...Object.entries(GAMES).map(([k, g]) => [k, g.label])], (e) => { state.game = e.target.value; ctx.refresh(); }),
    want ? null : select('Where', state.placeId, [['', 'Everywhere'], ['unsorted', 'Unsorted'], ...shelfPlaces.map((p) => [p.id, `${PLACE_KINDS[p.kind].label}: ${p.name}`])], (e) => ctx.go('collection', { placeId: e.target.value })),
    select('Raw or graded', state.graded, [['', 'Raw + graded'], ['raw', 'Raw only'], ['graded', 'Graded only']], (e) => { state.graded = e.target.value; ctx.refresh(); }),
    select('Sort', state.sort, Object.entries(SORTS).map(([k, [label]]) => [k, label]), (e) => { state.sort = e.target.value; ctx.refresh(); }),
    select('Price source', prefs().priceSource, Object.entries(PRICE_SOURCES), (e) => setPref('priceSource', e.target.value)),
    h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Layout' },
      h('button', { class: state.layout === 'grid' ? 'on' : '', title: 'Cards', onclick: () => { state.layout = 'grid'; ctx.refresh(); } }, '▦'),
      h('button', { class: state.layout === 'list' ? 'on' : '', title: 'List', onclick: () => { state.layout = 'list'; ctx.refresh(); } }, '☰')),
    want ? null : h('button', { class: `ct-btn ghost${state.selecting ? ' on' : ''}`, onclick: () => { state.selecting = !state.selecting; state.selected = new Set(); ctx.refresh(); } }, state.selecting ? 'Done selecting' : 'Select'));

  const shown = list.slice(0, state.limit ?? PAGE);
  ctx.visibleIds = shown.map((i) => i.id);
  const body = !list.length
    ? h('p', { class: 'ct-empty' }, want ? 'Your wantlist is empty. Add a card you\'re hunting for.' : 'No cards match.')
    : state.layout === 'list' ? table(ctx, shown, want) : grid(ctx, shown, want);

  return h('div', { class: 'ct-cards' },
    want ? wantStrip(list) : statsStrip(list, { place }),
    toolbar,
    state.selecting ? selectionBar(ctx, shelfPlaces) : null,
    body,
    list.length > shown.length ? h('button', { class: 'ct-btn ct-more', onclick: () => { state.limit = (state.limit ?? PAGE) + PAGE; ctx.refresh(); } }, `Show more (${list.length - shown.length} left)`) : null);
}

function wantStrip(list) {
  const value = list.reduce((n, i) => n + (valueOf(i).value ?? 0) * i.quantity, 0);
  const atPrice = list.filter((i) => i.targetPrice != null && valueOf(i).value != null && valueOf(i).value <= i.targetPrice).length;
  return h('div', { class: 'ct-stats' },
    h('div', { class: 'ct-stat' }, h('span', {}, 'Wanted'), h('strong', {}, String(list.length))),
    h('div', { class: 'ct-stat' }, h('span', {}, 'Cost to complete'), h('strong', {}, money(value))),
    h('div', { class: `ct-stat ${atPrice ? 'up' : ''}` }, h('span', {}, 'At or under your price'), h('strong', {}, String(atPrice))));
}

const finishLabel = (i) => FINISHES[i.game]?.[i.finish] ?? i.finish;
const conditionLabel = (i) => (isGraded(i) ? gradeLabel(i) : i.condition);

function priceTag(item, want) {
  const { value } = valueOf(item);
  if (want) {
    const hit = item.targetPrice != null && value != null && value <= item.targetPrice;
    return h('span', { class: `ct-price${hit ? ' hit' : ''}` }, money(value), item.targetPrice != null ? h('small', {}, ` / want ≤ ${money(item.targetPrice)}`) : null);
  }
  const up = item.paid != null && value != null ? value - item.paid : null;
  return h('span', { class: 'ct-price' }, money(value), up != null && Math.abs(up) >= 0.01 ? h('small', { class: up >= 0 ? 'up' : 'down' }, ` ${up >= 0 ? '▲' : '▼'}${money(Math.abs(up))}`) : null);
}

function toggleSelect(ctx, id) {
  const sel = ctx.state.selected;
  if (sel.has(id)) sel.delete(id); else sel.add(id);
  ctx.refresh();
}

function grid(ctx, list, want) {
  const { state } = ctx;
  return h('div', { class: 'ct-grid' }, ...list.map((item) => h('button', {
    class: `ct-tile${state.selecting && state.selected.has(item.id) ? ' selected' : ''}`,
    onclick: () => (state.selecting ? toggleSelect(ctx, item.id) : openCard(ctx, items.get(item.id))),
  },
  h('div', { class: 'ct-tile-card' }, cardFace(item), item.quantity > 1 ? h('span', { class: 'ct-qty' }, `×${item.quantity}`) : null, item.serial ? h('span', { class: 'ct-serial' }, item.serial) : null),
  h('span', { class: 'ct-tile-name' }, item.name),
  h('span', { class: 'ct-tile-meta' }, [item.setCode?.toUpperCase(), item.collectorNumber && `#${item.collectorNumber}`].filter(Boolean).join(' '), ' · ', [finishLabel(item), item.variant].filter(Boolean).join(', ')),
  h('span', { class: 'ct-tile-foot' }, h('span', { class: 'ct-cond' }, conditionLabel(item)), priceTag(item, want)),
  want ? h('span', { class: 'ct-got', role: 'button', tabindex: 0, title: 'You got it: log the buy and move it to your collection', onclick: (e) => { e.stopPropagation(); openDeal(ctx, 'buy', { want: items.get(item.id) }); } }, '✓ Got it') : null)));
}

function table(ctx, list, want) {
  const { state } = ctx;
  return h('div', { class: 'ct-table-wrap' }, h('table', { class: 'ct-table' },
    h('thead', {}, h('tr', {},
      state.selecting ? h('th', {}, '') : null,
      ...['Card', 'Set', '#', 'Finish / variant', want ? 'Language' : 'Cond. / grade', 'Qty', want ? 'Want ≤' : 'Where', want ? '' : 'Paid', 'Value', want ? '' : 'Total'].map((t) => h('th', {}, t)))),
    h('tbody', {}, ...list.map((item) => {
      const { value } = valueOf(item);
      const where = whereIs(items.get(item.id) ?? item);
      return h('tr', {
        tabindex: 0,
        class: state.selecting && state.selected.has(item.id) ? 'selected' : '',
        onclick: () => (state.selecting ? toggleSelect(ctx, item.id) : openCard(ctx, items.get(item.id))),
        onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); },
      },
      state.selecting ? h('td', {}, h('input', { type: 'checkbox', checked: state.selected.has(item.id), tabindex: -1 })) : null,
      h('td', { class: 'ct-strong' }, `${GAMES[item.game]?.icon ?? ''} ${item.name}`),
      h('td', {}, item.setName || item.setCode, item.releaseYear ? h('span', { class: 'ct-dim' }, ` ${item.releaseYear}`) : null),
      h('td', {}, item.collectorNumber),
      h('td', {}, [finishLabel(item), item.variant, item.serial].filter(Boolean).join(' · ')),
      h('td', {}, want ? item.language : conditionLabel(item)),
      h('td', { class: 'ct-num' }, String(item.quantity)),
      h('td', {}, want ? money(item.targetPrice) : [...where.list.map((p) => `${p.place.name}${p.qty > 1 ? ` ×${p.qty}` : ''}`), where.unsorted ? `Unsorted${where.list.length ? ` ×${where.unsorted}` : ''}` : ''].filter(Boolean).join(', ')),
      h('td', { class: 'ct-num' }, want ? '' : money(item.paid)),
      h('td', { class: 'ct-num' }, priceTag(item, want)),
      h('td', { class: 'ct-num' }, want ? '' : money(value == null ? null : value * item.quantity)));
    }))));
}

// Put every selected card (all its unsorted copies) into one place.
function selectionBar(ctx, shelfPlaces) {
  const { state } = ctx;
  const n = state.selected.size;
  let target = '';
  return h('div', { class: 'ct-selbar' },
    h('span', {}, n ? `${n} selected` : 'Tap cards to select them'),
    h('select', { class: 'ct-input ct-select', onchange: (e) => { target = e.target.value; } },
      h('option', { value: '' }, 'Put in…'),
      ...shelfPlaces.map((p) => h('option', { value: p.id }, `${PLACE_KINDS[p.kind].label}: ${p.name}`))),
    h('button', {
      class: 'ct-btn gold', disabled: !n,
      onclick: () => {
        if (!target) { alert('Pick a deck, binder or box first.'); return; }
        for (const id of state.selected) {
          const item = items.get(id);
          if (!item) continue;
          const { unsorted } = whereIs(item);
          placeCopies(item, target, qtyIn(item, target) + (unsorted || 0));
        }
        state.selected = new Set();
        state.selecting = false;
        ctx.refresh();
      },
    }, 'Move unsorted copies'),
    h('button', { class: 'ct-btn ghost', onclick: () => { (ctx.visibleIds ?? []).forEach((id) => state.selected.add(id)); ctx.refresh(); } }, 'Select all shown'));
}

function welcome(ctx) {
  return h('div', { class: 'ct-welcome' },
    h('h2', {}, 'An empty cabinet'),
    h('p', {}, 'Add cards one at a time (search any Magic or Pokémon printing), upload your Moxfield collection export, or paste a list.'),
    h('div', { class: 'ct-row' },
      h('button', { class: 'ct-btn gold', onclick: () => openCard(ctx, null, { status: 'owned' }) }, '+ Add a card'),
      h('button', { class: 'ct-btn', onclick: () => openImport(ctx, {}) }, 'Import from Moxfield')));
}
