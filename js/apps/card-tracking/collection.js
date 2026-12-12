// Inside the cabinet: the collection, the wantlist and the ledger.
// Works like Moxfield's collection: a quick-add box, keyword search (see query.js),
// grouping, a table with inline +/− counts and tradelist counts, a card view,
// bulk edits on the selected cards, and import/export.
import { h } from '../../ui.js';
import { GAMES, FINISHES, CONDITIONS, LANGUAGES, PLACE_KINDS, GRADERS, isShiny } from './config.js';
import {
  places, owned, wanted, totals, ledgerTotals, valueOf, whereIs, qtyIn, money, signedMoney, gradeLabel,
  isGraded, moveCopies, prefs, setPref, PRICE_SOURCES, items, saveItem, saveItems, removeItem,
} from './data.js';
import { openWhere, fillPlace } from './where.js';
import { cardFace, panel } from './parts.js';
import { openCard } from './card-editor.js';
import { ledger, openDeal } from './ledger.js';
import { openImport } from './import.js';
import { refreshAllPrices, refreshing } from './sources.js';
import { editPlace } from './room.js';
import { quickAdd } from './quickadd.js';
import { matcher } from './query.js';
import { toMoxfieldCsv, toText, download } from './formats.js';

const PAGE = 300;

// Sorts: [label, compare (the usual way round), how that reads, how the reverse reads].
// The ↓/↑ button next to Sort flips the order.
const SORTS = {
  value: ['Price', (a, b) => (valueOf(b).value ?? -1) - (valueOf(a).value ?? -1), 'highest first', 'lowest first'],
  total: ['Total (qty × price)', (a, b) => (valueOf(b).value ?? 0) * b.quantity - (valueOf(a).value ?? 0) * a.quantity, 'highest first', 'lowest first'],
  name: ['Name', (a, b) => a.name.localeCompare(b.name), 'A → Z', 'Z → A'],
  set: ['Set release', (a, b) => (b.releaseYear || '').localeCompare(a.releaseYear || '') || a.setName.localeCompare(b.setName) || a.collectorNumber.localeCompare(b.collectorNumber, undefined, { numeric: true }), 'newest first', 'oldest first'],
  number: ['Set & number', (a, b) => a.setCode.localeCompare(b.setCode) || a.collectorNumber.localeCompare(b.collectorNumber, undefined, { numeric: true }), 'A → Z', 'Z → A'],
  mv: ['Mana value', (a, b) => (a.cmc ?? 99) - (b.cmc ?? 99) || a.name.localeCompare(b.name), 'lowest first', 'highest first'],
  qty: ['Quantity', (a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name), 'most first', 'fewest first'],
  added: ['Date added', (a, b) => (b.created ?? 0) - (a.created ?? 0), 'newest first', 'oldest first'],
  paid: ['What you paid', (a, b) => (b.paid ?? -1) - (a.paid ?? -1), 'highest first', 'lowest first'],
  gain: ['Gain vs paid', (a, b) => gain(b) - gain(a), 'biggest gain first', 'biggest loss first'],
  rarity: ['Rarity', (a, b) => rarityRank(a) - rarityRank(b) || a.name.localeCompare(b.name), 'rarest first', 'commonest first'],
};
const rarityRank = (i) => { const r = RARITY_ORDER.indexOf((i.rarity || '').toLowerCase()); return r < 0 ? 99 : r; };

// Ways to look at the cards.
const VIEWS = {
  list: ['☰', 'Table', 'Every detail in columns, with −/+ counts'],
  text: ['≡', 'List', 'A compact text list, like a deck list'],
  grid: ['▦', 'Cards', 'Card pictures'],
  binder: ['📖', 'Binder', 'Binder pages, nine pockets a page'],
};
const SIZES = { s: 'Small', m: 'Medium', l: 'Large' };
const gain = (i) => (i.paid == null || valueOf(i).value == null ? -Infinity : valueOf(i).value - i.paid);

const MAIN_TYPES = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land', 'Pokémon', 'Trainer', 'Energy'];
const COLOR_NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
const RARITY_ORDER = ['mythic', 'rare', 'uncommon', 'common', 'special', 'bonus'];
const GROUPS = {
  '': ['No grouping', null],
  set: ['Set', (i) => (i.setName ? `${i.setName}${i.releaseYear ? ` (${i.releaseYear})` : ''}` : 'Unknown set')],
  rarity: ['Rarity', (i) => (i.rarity ? i.rarity[0].toUpperCase() + i.rarity.slice(1) : 'Unknown rarity')],
  type: ['Card type', (i) => MAIN_TYPES.find((t) => (i.typeLine || '').includes(t)) ?? (i.typeLine ? 'Other' : 'Unknown type')],
  color: ['Colour', (i) => (i.game === 'pokemon' ? i.colors || 'Colourless' : !i.colors ? 'Colourless' : i.colors.length > 1 ? 'Multicolour' : COLOR_NAMES[i.colors] ?? i.colors)],
  game: ['Game', (i) => GAMES[i.game]?.label ?? i.game],
  where: ['Where', (i) => { const w = whereIs(items.get(i.id) ?? i); return w.list[0]?.place.name ?? 'Unsorted'; }],
  finish: ['Finish', (i) => FINISHES[i.game]?.[i.finish] ?? i.finish],
};

// Quick filter chips: each adds/removes a search keyword.
const CHIPS = [['is:foil', 'Foil'], ['is:graded', 'Graded'], ['is:trade', 'For trade'], ['in:unsorted', 'Unsorted'], ['is:unpriced', 'No price'], ['usd>=10', '$10+']];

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
      place ? h('span') : h('div', { class: 'ct-tabs', role: 'tablist' },
        tab('owned', 'Collection'),
        tab('want', 'Wantlist', wanted().length || null),
        tab('ledger', 'Buys, sells & trades')),
      h('div', { class: 'ct-cab-actions' },
        state.tab === 'ledger' ? h('button', { class: 'ct-btn gold', onclick: () => openDeal(ctx, 'buy') }, '+ Log a deal')
          : h('button', { class: 'ct-btn', title: 'Add a card with every detail (grade, serial, photo…)', onclick: () => openCard(ctx, null, { status: state.tab === 'want' ? 'want' : 'owned', placeId: place?.id }) }, '+ Detailed add'),
        h('button', { class: 'ct-btn', title: 'Moxfield CSV, other sites\' CSVs or a pasted list', onclick: () => openImport(ctx, { placeId: place?.id ?? '', status: state.tab === 'want' ? 'want' : 'owned' }) }, '⤓ Import'),
        state.tab === 'ledger' ? null : h('button', { class: 'ct-btn', onclick: () => openExport(ctx, place) }, '⤒ Export'),
        refresh)),
    status);
}

// The cards on the current tab (wantlist / collection / one place), before the search.
function baseList(ctx, place) {
  const { state } = ctx;
  let base = state.tab === 'want' ? wanted() : owned();
  if (place) base = base.filter((i) => qtyIn(i, place.id) > 0).map((i) => ({ ...i, quantity: qtyIn(i, place.id), fullQty: i.quantity }));
  else if (state.placeId === 'unsorted') base = base.filter((i) => whereIs(i).unsorted > 0).map((i) => ({ ...i, quantity: whereIs(i).unsorted, fullQty: i.quantity }));
  return base.filter((i) => !state.game || i.game === state.game);
}

function visible(ctx, place) {
  const match = matcher(ctx.state.query);
  const list = baseList(ctx, place).filter(match).sort(SORTS[ctx.state.sort]?.[1] ?? SORTS.value[1]);
  return ctx.state.reverse ? list.reverse() : list;
}

function cards(ctx, place) {
  const { state } = ctx;
  const want = state.tab === 'want';
  const list = visible(ctx, place);
  state.selected ??= new Set();
  for (const id of state.selected) if (!items.get(id)) state.selected.delete(id);

  const select = (label, value, opts, onchange) => h('select', { class: 'ct-input ct-select', 'aria-label': label, title: label, onchange }, ...opts.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  const shelfPlaces = places.all().sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  const hasToken = (t) => ` ${state.query} `.includes(` ${t} `);
  const toggleToken = (t) => { state.query = hasToken(t) ? ` ${state.query} `.replace(` ${t} `, ' ').trim() : `${state.query.trim()} ${t}`.trim(); ctx.refresh(); };

  const toolbar = h('div', { class: 'ct-toolbar' },
    h('div', { class: 'ct-searchbox' },
      h('input', {
        class: 'ct-input ct-search', type: 'search', value: state.query,
        placeholder: 'Search… e.g. bolt  t:creature  c:ur  s:mh3  r:m  usd>5  is:foil  in:"trade binder"',
        oninput: (e) => { state.query = e.target.value; state.limit = null; ctx.refresh({ keepFocus: true }); },
      }),
      h('button', { class: 'ct-link ct-syntax', title: 'Search keywords', onclick: () => syntaxHelp(ctx) }, '?')),
    select('Game', state.game, [['', 'Both games'], ...Object.entries(GAMES).map(([k, g]) => [k, g.label])], (e) => { state.game = e.target.value; ctx.refresh(); }),
    want ? null : select('Where', state.placeId, [['', 'Everywhere'], ['unsorted', 'Unsorted'], ...shelfPlaces.map((p) => [p.id, `${PLACE_KINDS[p.kind].label}: ${p.name}`])], (e) => ctx.go('collection', { placeId: e.target.value })),
    select('Group by', state.group ?? '', Object.entries(GROUPS).map(([k, [label]]) => [k, k ? `Group: ${label}` : label]), (e) => { state.group = e.target.value; ctx.refresh(); }),
    h('div', { class: 'ct-sortbox' },
      select('Sort', state.sort, Object.entries(SORTS).map(([k, [label]]) => [k, `Sort: ${label}`]), (e) => { state.sort = e.target.value; state.reverse = false; ctx.refresh(); }),
      (() => { const [, , fwd, back] = SORTS[state.sort] ?? SORTS.value; return h('button', { class: 'ct-btn small ct-dir', title: `Now ${state.reverse ? back : fwd}. Click for ${state.reverse ? fwd : back}.`, 'aria-label': `Order: ${state.reverse ? back : fwd}`, onclick: () => { state.reverse = !state.reverse; ctx.refresh(); } }, state.reverse ? '↑' : '↓', h('small', {}, ` ${state.reverse ? back : fwd}`)); })()),
    select('Price source', prefs().priceSource, Object.entries(PRICE_SOURCES), (e) => setPref('priceSource', e.target.value)),
    h('button', { class: `ct-btn small${state.query.includes(':') || /[<>=]/.test(state.query) ? ' on' : ''}`, title: 'Filter by set, colour, type, price, where it is…', onclick: () => openFilters(ctx) }, '⚲ Filters'),
    h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'View' },
      ...Object.entries(VIEWS).map(([k, [icon, label, tip]]) => h('button', { class: state.layout === k ? 'on' : '', title: tip, 'aria-pressed': String(state.layout === k), onclick: () => { state.layout = k; ctx.refresh(); } }, `${icon} ${label}`))),
    ['grid', 'binder'].includes(state.layout) ? h('div', { class: 'ct-seg small', role: 'group', 'aria-label': 'Card size' },
      ...Object.entries(SIZES).map(([k, label]) => h('button', { class: (state.size ?? 'm') === k ? 'on' : '', title: `${label} cards`, onclick: () => { state.size = k; ctx.refresh(); } }, k.toUpperCase()))) : null);

  const chips = h('div', { class: 'ct-chips' }, ...CHIPS.map(([t, label]) => h('button', { class: `ct-chip${hasToken(t) ? ' on' : ''}`, onclick: () => toggleToken(t) }, label)),
    h('span', { class: 'ct-dim small ct-count' }, `${list.length.toLocaleString()} of ${baseList(ctx, place).length.toLocaleString()} shown`));

  const shown = list.slice(0, state.limit ?? PAGE);
  ctx.visibleIds = list.map((i) => i.id);

  let body;
  if (!items.all().length) body = welcome(ctx);
  else if (!list.length) body = h('p', { class: 'ct-empty' }, want ? 'Your wantlist is empty. Add a card you\'re hunting for with the box above.' : state.placeId === 'unsorted' && !state.query ? 'Nothing to sort: every card is in a deck, binder or box.' : place && !state.query ? `${place.name} is empty. Use "Put cards from your collection" above.` : 'No cards match.');
  else {
    const groupFn = GROUPS[state.group ?? '']?.[1];
    const groups = groupFn ? groupBy(shown, groupFn, state.group) : [[null, shown]];
    body = h('div', { class: 'ct-groups' }, ...groups.map(([title, part]) => {
      const t = totals(part);
      return h('section', { class: 'ct-group' },
        title ? h('h3', { class: 'ct-group-head' }, h('span', {}, title), h('small', {}, `${t.copies} card${t.copies === 1 ? '' : 's'} · ${money(t.value)}`)) : null,
        state.layout === 'grid' ? grid(ctx, part, want)
          : state.layout === 'binder' ? binderPages(ctx, part, want)
            : state.layout === 'text' ? textList(ctx, part, want)
              : table(ctx, part, want));
    }));
  }

  return h('div', { class: 'ct-cards' },
    quickAdd(ctx),
    place ? h('div', { class: 'ct-place-tools' },
      h('button', { class: 'ct-btn gold', onclick: () => fillPlace(ctx, place) }, `+ Put cards from your collection in ${place.name}`),
      h('span', { class: 'ct-dim small' }, 'or type a new card above to buy it straight into here.')) : null,
    want ? wantStrip(list) : statsStrip(list, { place }),
    toolbar,
    chips,
    state.selected.size ? bulkBar(ctx, shelfPlaces, want) : null,
    body,
    list.length > shown.length ? h('button', { class: 'ct-btn ct-more', onclick: () => { state.limit = (state.limit ?? PAGE) + PAGE; ctx.refresh(); } }, `Show more (${(list.length - shown.length).toLocaleString()} left)`) : null);
}

function groupBy(list, fn, kind) {
  const map = new Map();
  for (const i of list) { const k = fn(i); if (!map.has(k)) map.set(k, []); map.get(k).push(i); }
  const entries = [...map.entries()];
  if (kind === 'rarity') entries.sort((a, b) => (RARITY_ORDER.indexOf(a[0].toLowerCase()) + 99) % 99 - (RARITY_ORDER.indexOf(b[0].toLowerCase()) + 99) % 99);
  else if (kind === 'type') entries.sort((a, b) => (MAIN_TYPES.indexOf(a[0]) + 99) % 99 - (MAIN_TYPES.indexOf(b[0]) + 99) % 99);
  else if (kind === 'set') entries.sort((a, b) => (b[1][0].releaseYear || '').localeCompare(a[1][0].releaseYear || '') || a[0].localeCompare(b[0]));
  else entries.sort((a, b) => a[0].localeCompare(b[0]));
  return entries;
}

function statsStrip(list, { place }) {
  const t = totals(list);
  const led = ledgerTotals();
  const stat = (label, value, cls = '') => h('div', { class: `ct-stat ${cls}` }, h('span', {}, label), h('strong', {}, value));
  const unrealized = t.costKnown ? t.value - t.cost : null;
  const trade = list.reduce((n, i) => n + Math.min(i.tradeQty ?? 0, i.quantity), 0);
  return h('div', { class: 'ct-stats' },
    stat('Cards', t.copies.toLocaleString()),
    stat('Unique', t.cards.toLocaleString()),
    stat('Value', money(t.value)),
    stat('Cost', t.costKnown ? money(t.cost) : '—'),
    unrealized != null ? stat('Unrealized', signedMoney(unrealized), unrealized >= 0 ? 'up' : 'down') : null,
    place ? null : stat('Realized (ledger)', led.count ? signedMoney(led.realized) : '—', led.realized >= 0 ? 'up' : 'down'),
    trade ? stat('For trade', trade.toLocaleString()) : null,
    t.unpriced ? stat('No price', String(t.unpriced), 'muted') : null);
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
    return h('span', { class: `ct-price${hit ? ' hit' : ''}` }, money(value), item.targetPrice != null ? h('small', {}, ` / ≤ ${money(item.targetPrice)}`) : null);
  }
  const up = item.paid != null && value != null ? value - item.paid : null;
  return h('span', { class: 'ct-price' }, money(value), up != null && Math.abs(up) >= 0.01 ? h('small', { class: up >= 0 ? 'up' : 'down' }, ` ${up >= 0 ? '▲' : '▼'}${money(Math.abs(up))}`) : null);
}

function toggleSelect(ctx, id) {
  const sel = ctx.state.selected;
  if (sel.has(id)) sel.delete(id); else sel.add(id);
  ctx.refresh();
}

// −/+ right in the list. Going below 1 asks before removing the card.
function qtyStepper(ctx, item, key = 'quantity') {
  const full = items.get(item.id);
  const step = (d) => (e) => {
    e.stopPropagation();
    const cur = items.get(item.id);
    if (!cur) return;
    if (key === 'tradeQty') { saveItem({ ...cur, tradeQty: Math.max(0, Math.min(cur.quantity, (cur.tradeQty ?? 0) + d)) }); return; }
    const next = cur.quantity + d;
    if (next < 1) { if (confirm(`Remove ${cur.name} from your ${cur.status === 'want' ? 'wantlist' : 'collection'}?`)) removeItem(cur.id); return; }
    // Taking one away from a deck/binder view takes it out of that place too.
    let placements = cur.placements;
    if (d < 0 && whereIs(cur).unsorted === 0) {
      const from = ctx.state.placeId && cur.placements.find((p) => p.placeId === ctx.state.placeId) ? ctx.state.placeId : cur.placements.at(-1)?.placeId;
      placements = cur.placements.map((p) => (p.placeId === from ? { ...p, qty: p.qty - 1 } : p)).filter((p) => p.qty > 0);
    }
    if (d > 0 && ctx.state.placeId && ctx.state.placeId !== 'unsorted') placements = cur.placements.map((p) => (p.placeId === ctx.state.placeId ? { ...p, qty: p.qty + 1 } : p));
    saveItem({ ...cur, quantity: next, tradeQty: Math.min(cur.tradeQty ?? 0, next), placements });
  };
  const value = key === 'tradeQty' ? full?.tradeQty ?? 0 : item.quantity;
  return h('span', { class: `ct-stepper${key === 'tradeQty' && !value ? ' zero' : ''}`, onclick: (e) => e.stopPropagation() },
    h('button', { type: 'button', title: 'One fewer', onclick: step(-1) }, '−'),
    h('b', {}, String(value)),
    h('button', { type: 'button', title: 'One more', onclick: step(1) }, '+'));
}

function grid(ctx, list, want) {
  const { state } = ctx;
  return h('div', { class: `ct-grid size-${state.size ?? 'm'}` }, ...list.map((item) => h('div', {
    class: `ct-tile${state.selected.has(item.id) ? ' selected' : ''}`, tabindex: 0, role: 'button',
    onclick: (e) => ((e.shiftKey || e.metaKey || e.ctrlKey || state.selected.size) ? toggleSelect(ctx, item.id) : openCard(ctx, items.get(item.id))),
    onkeydown: (e) => { if (e.key === 'Enter') openCard(ctx, items.get(item.id)); },
  },
  h('div', { class: 'ct-tile-card' },
    cardFace(item),
    h('input', { type: 'checkbox', class: 'ct-tile-check', checked: state.selected.has(item.id), title: 'Select', 'aria-label': `Select ${item.name}`, onclick: (e) => { e.stopPropagation(); toggleSelect(ctx, item.id); } }),
    item.quantity > 1 ? h('span', { class: 'ct-qty' }, `×${item.quantity}`) : null,
    item.serial ? h('span', { class: 'ct-serial' }, item.serial) : null,
    item.proxy ? h('span', { class: 'ct-flag' }, 'PROXY') : item.alter ? h('span', { class: 'ct-flag' }, 'ALTER') : null),
  h('span', { class: 'ct-tile-name' }, item.name),
  h('span', { class: 'ct-tile-meta' }, [item.setCode?.toUpperCase(), item.collectorNumber && `#${item.collectorNumber}`].filter(Boolean).join(' '), ' · ', [finishLabel(item), item.variant].filter(Boolean).join(', ')),
  h('span', { class: 'ct-tile-foot' }, h('span', { class: 'ct-cond' }, conditionLabel(item), item.language !== 'en' ? ` · ${item.language.toUpperCase()}` : ''), priceTag(item, want)),
  want ? null : whereButton(ctx, item, 'ct-tile-where'),
  want ? h('button', { class: 'ct-got', title: 'You got it: log the buy and move it to your collection', onclick: (e) => { e.stopPropagation(); openDeal(ctx, 'buy', { want: items.get(item.id) }); } }, '✓ Got it') : null)));
}

function table(ctx, list, want) {
  const { state } = ctx;
  const allOn = list.length && list.every((i) => state.selected.has(i.id));
  const heads = want
    ? ['Qty', 'Name', 'Set', '#', 'Finish', 'Lang', 'Price', 'Want ≤', '']
    : ['Qty', 'Trade', 'Name', 'Set', '#', 'Finish', 'Cond.', 'Lang', 'Where', 'Paid', 'Price', 'Total'];
  return h('div', { class: 'ct-table-wrap' }, h('table', { class: 'ct-table ct-coll' },
    h('thead', {}, h('tr', {},
      h('th', {}, h('input', { type: 'checkbox', checked: allOn, title: 'Select all in this list', onchange: (e) => { list.forEach((i) => (e.target.checked ? state.selected.add(i.id) : state.selected.delete(i.id))); ctx.refresh(); } })),
      ...heads.map((t) => h('th', { class: ['Qty', 'Trade', 'Paid', 'Price', 'Total', 'Want ≤'].includes(t) ? 'ct-num' : '' }, t)))),
    h('tbody', {}, ...list.map((item) => {
      const { value } = valueOf(item);
      const full = items.get(item.id) ?? item;
      const where = whereIs(full);
      return h('tr', {
        tabindex: 0,
        class: state.selected.has(item.id) ? 'selected' : '',
        onclick: (e) => ((e.shiftKey || e.metaKey || e.ctrlKey) ? toggleSelect(ctx, item.id) : openCard(ctx, full)),
        onkeydown: (e) => { if (e.key === 'Enter') openCard(ctx, full); },
      },
      h('td', { onclick: (e) => e.stopPropagation() }, h('input', { type: 'checkbox', checked: state.selected.has(item.id), 'aria-label': `Select ${item.name}`, onchange: () => toggleSelect(ctx, item.id) })),
      h('td', { class: 'ct-num' }, qtyStepper(ctx, item)),
      want ? null : h('td', { class: 'ct-num' }, qtyStepper(ctx, item, 'tradeQty')),
      h('td', { class: 'ct-name-cell' },
        h('span', { class: 'ct-hover-card' }, h('span', { class: 'ct-name' }, `${item.name}`), item.imageUrl ? h('img', { class: 'ct-hover-img', 'data-src': item.imageUrl, alt: '', referrerPolicy: 'no-referrer' }) : null),
        item.manaCost ? h('span', { class: 'ct-mana' }, manaSymbols(item.manaCost)) : null,
        item.proxy ? h('span', { class: 'ct-flag inline' }, 'Proxy') : null,
        item.alter ? h('span', { class: 'ct-flag inline' }, 'Alter') : null,
        item.serial ? h('span', { class: 'ct-flag inline gold' }, item.serial) : null,
        item.typeLine ? h('small', { class: 'ct-dim ct-type' }, item.typeLine) : null),
      h('td', {}, h('span', { class: 'ct-setcode' }, (item.setCode || '').toUpperCase()), h('small', { class: 'ct-dim' }, ` ${item.setName}`)),
      h('td', {}, item.collectorNumber),
      h('td', { class: isShiny(item.finish) ? 'ct-foiltext' : '' }, [finishLabel(item), item.variant].filter(Boolean).join(' · ')),
      want ? null : h('td', {}, conditionLabel(item)),
      h('td', {}, item.language.toUpperCase()),
      want ? null : h('td', { class: 'ct-where-cell' }, whereButton(ctx, full)),
      want ? null : h('td', { class: 'ct-num' }, money(item.paid)),
      h('td', { class: 'ct-num' }, priceTag(item, want)),
      want ? h('td', { class: 'ct-num' }, money(item.targetPrice)) : h('td', { class: 'ct-num' }, money(value == null ? null : value * item.quantity)),
      want ? h('td', {}, h('button', { class: 'ct-got', onclick: (e) => { e.stopPropagation(); openDeal(ctx, 'buy', { want: full }); } }, '✓ Got it')) : null);
    }))));
}

// "Binder ×2, Unsorted" as a button that opens the where-is-it editor.
function whereButton(ctx, item, cls = '') {
  const full = items.get(item.id) ?? item;
  const where = whereIs(full);
  const parts = [...where.list.map((p) => h('span', { class: `ct-where-tag ${p.place.kind}` }, p.place.name, p.qty > 1 && p.qty !== full.quantity ? ` ×${p.qty}` : '')),
    where.unsorted ? h('span', { class: 'ct-where-tag unsorted' }, 'Unsorted', where.list.length ? ` ×${where.unsorted}` : '') : null].filter(Boolean);
  return h('button', {
    type: 'button', class: `ct-where-btn ${cls}`, title: 'Say which deck, binder or box these copies are in',
    onclick: (e) => { e.stopPropagation(); openWhere(ctx, full); },
  }, ...parts, h('span', { class: 'ct-where-edit', 'aria-hidden': 'true' }, '✎'));
}

// Compact text list, like a deck list: "4 Lightning Bolt (M10) 146 *F*  NM  $1.20".
function textList(ctx, list, want) {
  const { state } = ctx;
  return h('ul', { class: 'ct-textlist' }, ...list.map((item) => {
    const full = items.get(item.id) ?? item;
    const { value } = valueOf(item);
    return h('li', {
      tabindex: 0, class: state.selected.has(item.id) ? 'selected' : '',
      onclick: (e) => ((e.shiftKey || e.metaKey || e.ctrlKey) ? toggleSelect(ctx, item.id) : openCard(ctx, full)),
      onkeydown: (e) => { if (e.key === 'Enter') openCard(ctx, full); },
    },
    h('input', { type: 'checkbox', checked: state.selected.has(item.id), 'aria-label': `Select ${item.name}`, onclick: (e) => e.stopPropagation(), onchange: () => toggleSelect(ctx, item.id) }),
    h('b', { class: 'ct-tl-qty' }, String(item.quantity)),
    h('span', { class: 'ct-hover-card ct-tl-name' }, h('span', { class: `ct-name${isShiny(item.finish) ? ' ct-foiltext' : ''}` }, item.name), item.imageUrl ? h('img', { class: 'ct-hover-img', 'data-src': item.imageUrl, alt: '', referrerPolicy: 'no-referrer' }) : null),
    item.manaCost ? h('span', { class: 'ct-mana' }, manaSymbols(item.manaCost)) : null,
    h('span', { class: 'ct-tl-set' }, `(${(item.setCode || '?').toUpperCase()}) ${item.collectorNumber}`, isShiny(item.finish) ? ` · ${finishLabel(item)}` : ''),
    h('span', { class: 'ct-tl-cond' }, want ? '' : conditionLabel(item), item.language !== 'en' ? ` ${item.language.toUpperCase()}` : ''),
    want ? null : whereButton(ctx, full, 'small'),
    h('span', { class: 'ct-tl-price' }, money(value == null ? null : value * item.quantity)));
  }));
}

// Binder pages: two 3×3 pages side by side, one pocket per copy (up to 4 of a card).
function binderPages(ctx, list, want) {
  const { state } = ctx;
  const pockets = list.flatMap((item) => Array.from({ length: Math.min(item.quantity, 4) }, (_, n) => ({ item, n })));
  const pages = [];
  for (let i = 0; i < pockets.length; i += 9) pages.push(pockets.slice(i, i + 9));
  const spreads = [];
  for (let i = 0; i < pages.length; i += 2) spreads.push(pages.slice(i, i + 2));
  return h('div', { class: `ct-binder size-${state.size ?? 'm'}` }, ...spreads.map((spread, s) => h('div', { class: 'ct-binder-spread' },
    ...spread.map((page, p) => h('div', { class: 'ct-page' },
      ...Array.from({ length: 9 }, (_, k) => {
        const pocket = page[k];
        if (!pocket) return h('div', { class: 'ct-pocket empty' });
        const { item, n } = pocket;
        return h('div', {
          class: `ct-pocket${state.selected.has(item.id) ? ' selected' : ''}`, tabindex: 0, role: 'button', title: `${item.name} · ${money(valueOf(item).value)}`,
          onclick: (e) => ((e.shiftKey || e.metaKey || e.ctrlKey || state.selected.size) ? toggleSelect(ctx, item.id) : openCard(ctx, items.get(item.id))),
          onkeydown: (e) => { if (e.key === 'Enter') openCard(ctx, items.get(item.id)); },
        }, cardFace(item), n === 0 && item.quantity > 4 ? h('span', { class: 'ct-qty' }, `×${item.quantity}`) : null);
      }),
      h('span', { class: 'ct-page-no' }, String(s * 2 + p + 1)))))));
}

// A form that writes search keywords for you.
function openFilters(ctx) {
  const { state } = ctx;
  const val = {};
  const input = (key, attrs = {}) => h('input', { class: 'ct-input', ...attrs, oninput: (e) => { val[key] = e.target.value; } });
  const sel = (key, opts) => h('select', { class: 'ct-input', onchange: (e) => { val[key] = e.target.value; } }, h('option', { value: '' }, 'Any'), ...opts.map(([v, t]) => h('option', { value: v }, t)));
  const colours = new Set();
  const colourBox = h('div', { class: 'ct-colour-pick' }, ...['W', 'U', 'B', 'R', 'G', 'C'].map((c) => h('label', { class: 'ct-check' },
    h('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) colours.add(c); else colours.delete(c); } }), h('i', { class: `ct-pip ${c.toLowerCase()}` }, c))));
  let exact = false;
  const quote = (v) => (/\s/.test(v) ? `"${v}"` : v);
  const allPlaces = places.all().sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  const textField = input('text', { value: state.query, placeholder: 'Name or any words' });
  val.text = state.query;

  panel(ctx, 'Filters', h('div', { class: 'ct-form ct-filters' },
    h('label', { class: 'ct-field wide' }, h('span', {}, 'Search text'), textField),
    h('label', { class: 'ct-field' }, h('span', {}, 'Game'), sel('game', Object.entries(GAMES).map(([k, g]) => [k, g.label]))),
    h('label', { class: 'ct-field' }, h('span', {}, 'Set (code or name)'), input('set', { placeholder: 'mh3, Base Set…' })),
    h('label', { class: 'ct-field' }, h('span', {}, 'Type contains'), input('type', { placeholder: 'creature, legendary, trainer…' })),
    h('label', { class: 'ct-field' }, h('span', {}, 'Rarity'), sel('rarity', [['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['mythic', 'Mythic'], ['special', 'Special']])),
    h('div', { class: 'ct-field wide' }, h('span', {}, 'Colours (Magic)'), h('div', { class: 'ct-row' }, colourBox,
      h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', onchange: (e) => { exact = e.target.checked; } }), ' exactly these'))),
    h('label', { class: 'ct-field' }, h('span', {}, 'Finish'), sel('finish', [['foil', 'Any foil / holo'], ['nonfoil', 'Non-foil / normal'], ['etched', 'Etched'], ['holo', 'Holo'], ['reverse', 'Reverse holo']])),
    h('label', { class: 'ct-field' }, h('span', {}, 'Condition'), sel('cond', Object.entries(CONDITIONS).map(([k, v]) => [k, v]))),
    h('label', { class: 'ct-field' }, h('span', {}, 'Language'), sel('lang', Object.entries(LANGUAGES))),
    h('label', { class: 'ct-field' }, h('span', {}, 'Graded'), sel('graded', [['graded', 'Graded only'], ['raw', 'Raw only'], ...GRADERS.map((g) => [`grader:${g.toLowerCase()}`, `${g} only`])])),
    h('label', { class: 'ct-field' }, h('span', {}, 'Price at least $'), input('min', { type: 'number', min: 0, step: '0.01' })),
    h('label', { class: 'ct-field' }, h('span', {}, 'Price at most $'), input('max', { type: 'number', min: 0, step: '0.01' })),
    h('label', { class: 'ct-field' }, h('span', {}, 'Where'), sel('in', [['unsorted', 'Unsorted'], ...allPlaces.map((p) => [p.name, `${PLACE_KINDS[p.kind].label}: ${p.name}`])])),
    h('label', { class: 'ct-field' }, h('span', {}, 'Tag'), input('tag', { placeholder: 'pc, trade…' })),
    h('label', { class: 'ct-field' }, h('span', {}, 'Other'), sel('flag', [['is:trade', 'On my tradelist'], ['is:proxy', 'Proxies'], ['is:alter', 'Altered'], ['is:serial', 'Serial numbered'], ['is:photo', 'Has a photo'], ['is:unpriced', 'No price yet'], ['not:proxy', 'No proxies']])),
    h('p', { class: 'ct-dim small wide' }, 'Filters turn into search keywords in the search box, so you can see and tweak them. Tap ? next to the box for the full list.')), {
    label: 'Apply',
    submit(close) {
      const t = [val.text?.trim()];
      if (val.game) t.push(`game:${val.game}`);
      if (val.set?.trim()) t.push(`s:${quote(val.set.trim())}`);
      if (val.type?.trim()) t.push(`t:${quote(val.type.trim())}`);
      if (val.rarity) t.push(`r:${val.rarity}`);
      if (colours.size) t.push(colours.has('C') ? 'c:c' : `c${exact ? '=' : ':'}${[...colours].join('').toLowerCase()}`);
      if (val.finish) t.push(`is:${val.finish}`);
      if (val.cond) t.push(`cond:${val.cond.toLowerCase()}`);
      if (val.lang) t.push(`lang:${val.lang}`);
      if (val.graded) t.push(val.graded.startsWith('grader:') ? val.graded : `is:${val.graded}`);
      if (val.min) t.push(`usd>=${val.min}`);
      if (val.max) t.push(`usd<=${val.max}`);
      if (val.in) t.push(`in:${quote(val.in.toLowerCase())}`);
      if (val.tag?.trim()) t.push(`tag:${quote(val.tag.trim())}`);
      if (val.flag) t.push(val.flag);
      state.query = t.filter(Boolean).join(' ');
      state.limit = null;
      close();
      ctx.refresh();
    },
    extra: h('button', { type: 'button', class: 'ct-btn', onclick: (e) => { state.query = ''; e.target.closest('.ct-overlay').remove(); ctx.refresh(); } }, 'Clear search'),
  }, { wide: true });
}

// "{2}{U}{R}" → little coloured pips.
function manaSymbols(cost) {
  return (cost.match(/\{[^}]+\}/g) ?? []).map((s) => {
    const sym = s.slice(1, -1).toUpperCase();
    const cls = /^[WUBRGC]$/.test(sym) ? sym.toLowerCase() : sym.includes('/') ? 'hybrid' : 'generic';
    return h('i', { class: `ct-pip ${cls}`, title: s }, sym.length > 2 ? sym[0] : sym);
  });
}

// Bulk edits on the selected cards, like Moxfield's "Bulk edit".
function bulkBar(ctx, shelfPlaces, want) {
  const { state } = ctx;
  const chosen = () => [...state.selected].map((id) => items.get(id)).filter(Boolean);
  const n = state.selected.size;
  const apply = (fn) => { saveItems(chosen().map(fn)); ctx.refresh(); };
  const here = state.placeId && state.placeId !== 'unsorted' ? places.get(state.placeId) : null;
  const unsortedView = state.placeId === 'unsorted';
  const menu = (label, opts, onpick) => h('select', { class: 'ct-input ct-select', onchange: (e) => { if (e.target.value) onpick(e.target.value); e.target.value = ''; } },
    h('option', { value: '' }, label), ...opts.map(([v, t]) => h('option', { value: v }, t)));
  return h('div', { class: 'ct-selbar' },
    h('strong', {}, `${n} selected`),
    h('button', { class: 'ct-link', onclick: () => { (ctx.visibleIds ?? []).forEach((id) => state.selected.add(id)); ctx.refresh(); } }, `Select all ${ctx.visibleIds?.length ?? ''}`),
    h('button', { class: 'ct-link', onclick: () => { state.selected.clear(); ctx.refresh(); } }, 'Clear'),
    want ? null : menu(here ? `Move out of ${here.name} to…` : 'Move all copies to…', [['', ''], ...shelfPlaces.filter((p) => p.id !== here?.id).map((p) => [p.id, `${PLACE_KINDS[p.kind].label}: ${p.name}`]), ['unsorted', 'Unsorted (no place)']].slice(1), (to) => {
      // In a place view only the copies in that place move; elsewhere every copy does.
      const from = here ? here.id : unsortedView ? 'unsorted' : null;
      chosen().forEach((item) => moveCopies(item, from, to === 'unsorted' ? '' : to));
      ctx.refresh();
    }),
    here && !want ? h('button', { class: 'ct-btn small', title: `The copies go back to the unsorted pile`, onclick: () => { chosen().forEach((item) => moveCopies(item, here.id, '')); state.selected.clear(); ctx.refresh(); } }, `Take out of ${here.name}`) : null,
    want ? null : menu('Condition…', Object.entries(CONDITIONS), (c) => apply((i) => ({ ...i, condition: c }))),
    menu('Language…', Object.entries(LANGUAGES), (l) => apply((i) => ({ ...i, language: l }))),
    menu('Finish…', [['nonfoil', 'Non-foil (Magic)'], ['foil', 'Foil (Magic)'], ['etched', 'Etched (Magic)'], ['normal', 'Normal (Pokémon)'], ['holofoil', 'Holo (Pokémon)'], ['reverseHolofoil', 'Reverse holo (Pokémon)']], (f) => {
      const ok = (i) => Object.keys(FINISHES[i.game]).includes(f);
      apply((i) => (ok(i) ? { ...i, finish: f } : i));
    }),
    want ? null : menu('Tradelist…', [['all', 'All copies for trade'], ['none', 'None for trade']], (v) => apply((i) => ({ ...i, tradeQty: v === 'all' ? i.quantity : 0 }))),
    want ? null : menu('Proxy / alter…', [['proxy', 'Mark as proxy'], ['real', 'Not a proxy'], ['alter', 'Mark as altered'], ['unalter', 'Not altered']], (v) => apply((i) => ({ ...i, ...(v === 'proxy' ? { proxy: true } : v === 'real' ? { proxy: false } : v === 'alter' ? { alter: true } : { alter: false }) }))),
    h('button', {
      class: 'ct-btn small', onclick: () => {
        const tag = prompt('Tag to add to the selected cards:');
        if (tag?.trim()) apply((i) => ({ ...i, tags: [...new Set([...(i.tags ? i.tags.split(/\s*,\s*/) : []), tag.trim()])].filter(Boolean).join(', ') }));
      },
    }, '+ Tag'),
    h('button', {
      class: 'ct-btn small danger', onclick: () => {
        if (!confirm(`Delete ${n} card entr${n === 1 ? 'y' : 'ies'}? (To record a sale, use Log a deal instead.)`)) return;
        chosen().forEach((i) => removeItem(i.id));
        state.selected.clear();
        ctx.refresh();
      },
    }, 'Delete'));
}

function openExport(ctx, place) {
  const shown = (ctx.visibleIds ?? []).map((id) => items.get(id)).filter(Boolean);
  const scope = { shown, all: ctx.state.tab === 'want' ? wanted() : owned() };
  let which = ctx.state.selected?.size ? 'selected' : 'shown';
  scope.selected = [...(ctx.state.selected ?? [])].map((id) => items.get(id)).filter(Boolean);
  const name = (place?.name ?? (ctx.state.tab === 'want' ? 'wantlist' : 'collection')).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const pick = h('select', { class: 'ct-input', onchange: (e) => { which = e.target.value; } },
    scope.selected.length ? h('option', { value: 'selected', selected: which === 'selected' }, `Selected (${scope.selected.length})`) : null,
    h('option', { value: 'shown', selected: which === 'shown' }, `What's shown (${shown.length})`),
    h('option', { value: 'all' }, `Everything on this tab (${scope.all.length})`));
  panel(ctx, 'Export', h('div', { class: 'ct-form' },
    h('label', { class: 'ct-field wide' }, h('span', {}, 'Which cards'), pick),
    h('div', { class: 'ct-field wide' }, h('span', {}, 'Format'),
      h('div', { class: 'ct-row' },
        h('button', { type: 'button', class: 'ct-btn gold', onclick: () => download(`${name}-moxfield.csv`, toMoxfieldCsv(scope[which])) }, 'Moxfield CSV'),
        h('button', { type: 'button', class: 'ct-btn', onclick: () => download(`${name}.txt`, toText(scope[which]), 'text/plain') }, 'Text list'),
        h('button', { type: 'button', class: 'ct-btn', onclick: async () => { await navigator.clipboard?.writeText(toText(scope[which])); alert('Copied.'); } }, 'Copy text'))),
    h('p', { class: 'ct-dim small wide' }, 'Moxfield CSV imports on Moxfield (Collection → Import → CSV) and back in here, and keeps counts, tradelist counts, foil/etched, condition, language, tags, alters, proxies and what you paid.')));
}

function syntaxHelp(ctx) {
  const rows = [
    ['bolt', 'name, set, type, tags or notes contain it'], ['"lightning bolt"', 'exact phrase'],
    ['s:mh3', 'set code (or s:"modern horizons")'], ['r:m  r:rare', 'rarity'], ['t:creature  t:legendary', 'type line'],
    ['c:ur  c=u  c:c  c:m', 'colours: has / exactly / colourless / multicolour (Pokémon: c:fire)'], ['mv>=4', 'mana value'],
    ['usd>5  total>20  paid<1', 'price per copy / qty × price / what you paid'], ['qty>1  trade>0', 'copies / tradelist copies'],
    ['is:foil  is:etched  is:holo  is:reverse', 'finish'], ['is:graded  is:raw  grader:psa  grade:10', 'slabs'],
    ['is:proxy  is:alter  is:serial  is:photo  is:unpriced', 'flags'], ['cond:lp  lang:ja  tag:pc  year:1999', ''],
    ['in:"trade binder"  in:unsorted', 'where the copies are'], ['game:pokemon', 'one game'], ['-t:land', 'put - in front to exclude'],
  ];
  panel(ctx, 'Search keywords', h('table', { class: 'ct-table ct-syntax-table' }, h('tbody', {}, ...rows.map(([k, d]) => h('tr', {}, h('td', {}, h('code', {}, k)), h('td', { class: 'ct-dim' }, d))))));
}

function welcome(ctx) {
  return h('div', { class: 'ct-welcome' },
    h('h2', {}, 'An empty cabinet'),
    h('p', {}, 'Type a card name in the box above to add it, or bring your whole collection over from Moxfield.'),
    h('div', { class: 'ct-row' },
      h('button', { class: 'ct-btn gold', onclick: () => openImport(ctx, {}) }, '⤓ Import from Moxfield'),
      h('button', { class: 'ct-btn', onclick: () => openCard(ctx, null, { status: 'owned' }) }, '+ Detailed add')));
}

// Card image on hover over a name in the table (loaded only when hovered).
export function wireHoverImages(root) {
  root.addEventListener('mouseover', (e) => {
    const img = e.target.closest?.('.ct-hover-card')?.querySelector('.ct-hover-img');
    if (img && !img.getAttribute('src')) img.src = img.dataset.src;
  });
}
