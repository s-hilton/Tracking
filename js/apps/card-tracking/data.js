// Data for Card Tracking: three synced tables, what each card is worth,
// collection totals, the ledger's profit/loss, and the sticky-note lists.
//
//   places  deck boxes, binders and bulk boxes on the shelves
//   items   cards: one row per exact printing + finish + condition/grade, with a quantity.
//           status 'owned' = the collection, 'want' = the wantlist
//   deals   the ledger: buys, sells and trades
import { createCollection } from '../../cloud.js';
import { uid, load, save } from '../../storage.js';
import { PRICE_STALE_DAYS } from './config.js';

// How each JS value is written to / read from its column.
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const KINDS = {
  text: [(v) => v ?? '', (v) => v ?? ''],
  date: [(v) => v || null, (v) => v ?? ''],
  ts: [(v) => (v == null ? null : new Date(v).toISOString()), (v) => (v ? Date.parse(v) : null)],
  list: [(v) => (Array.isArray(v) ? v : []), (v) => (Array.isArray(v) ? v : [])],
  obj: [(v) => (v && typeof v === 'object' ? v : {}), (v) => (v && typeof v === 'object' ? v : {})],
  num: [num, num],
  money: [(v) => num(v) ?? 0, (v) => num(v) ?? 0],
  int: [(v) => Math.max(0, Math.round(num(v) ?? 0)), (v) => num(v) ?? 0],
  bool: [(v) => Boolean(v), (v) => Boolean(v)],
};

const TIMESTAMPS = { created: ['created_at', 'ts'], updated: ['updated_at', 'ts'] };

function define(table, key, fields) {
  const entries = Object.entries({ ...fields, ...TIMESTAMPS });
  return createCollection({
    table,
    key,
    toRow: (o) => Object.fromEntries([['id', o.id], ...entries.map(([k, [col, kind]]) => [col, KINDS[kind][0](o[k])])]),
    fromRow: (r) => Object.fromEntries([['id', r.id], ...entries.map(([k, [col, kind]]) => [k, KINDS[kind][1](r[col])])]),
    order: { column: 'updated_at', ascending: false },
  });
}

export const places = define('card_places', 'cards:places', {
  kind: ['kind', 'text'],
  name: ['name', 'text'],
  game: ['game', 'text'],
  format: ['format', 'text'],
  color: ['color', 'text'],
  notes: ['notes', 'text'],
});

export const items = define('card_items', 'cards:items', {
  status: ['status', 'text'],
  game: ['game', 'text'],
  name: ['name', 'text'],
  setCode: ['set_code', 'text'],
  setName: ['set_name', 'text'],
  releaseYear: ['release_year', 'text'],
  collectorNumber: ['collector_number', 'text'],
  rarity: ['rarity', 'text'],
  finish: ['finish', 'text'],
  variant: ['variant', 'text'],
  language: ['language', 'text'],
  serial: ['serial', 'text'],
  condition: ['condition', 'text'],
  grader: ['grader', 'text'],
  grade: ['grade', 'text'],
  cert: ['cert', 'text'],
  quantity: ['quantity', 'int'],
  tradeQty: ['trade_qty', 'int'], // copies on your tradelist (Moxfield "Tradelist Count")
  alter: ['is_alter', 'bool'],
  proxy: ['is_proxy', 'bool'],
  typeLine: ['type_line', 'text'],
  colors: ['colors', 'text'],
  manaCost: ['mana_cost', 'text'],
  cmc: ['cmc', 'num'],
  placements: ['placements', 'list'], // [{ placeId, qty }]
  paid: ['paid', 'num'],
  acquiredOn: ['acquired_on', 'date'],
  targetPrice: ['target_price', 'num'],
  valueOverride: ['value_override', 'num'],
  prices: ['prices', 'obj'], // { tcgplayer: { [finish]: $ }, manapool: { [finish]: $ }, ebay: { median, low, high, count, at }, links: {} }
  pricesAt: ['prices_at', 'ts'],
  scryfallId: ['scryfall_id', 'text'],
  ptcgId: ['ptcg_id', 'text'],
  tcgplayerId: ['tcgplayer_id', 'text'],
  imageUrl: ['image_url', 'text'],
  photo: ['photo', 'text'],
  tags: ['tags', 'text'],
  notes: ['notes', 'text'],
});

export const deals = define('card_deals', 'cards:deals', {
  kind: ['kind', 'text'],
  on: ['happened_on', 'date'],
  counterparty: ['counterparty', 'text'],
  platform: ['platform', 'text'],
  cashIn: ['cash_in', 'money'],
  cashOut: ['cash_out', 'money'],
  fees: ['fees', 'money'],
  giving: ['giving', 'list'], // [{ itemId, label, qty, cost, value }]
  getting: ['getting', 'list'], // [{ itemId, label, qty, value }]
  pnl: ['pnl', 'money'],
  notes: ['notes', 'text'],
});

export const STORES = [places, items, deals];

// ---- Preferences (this device) ---------------------------------------------------
// Which market price counts as "the" value of a raw card.
export const PRICE_SOURCES = {
  tcgplayer: 'TCGplayer market',
  manapool: 'Mana Pool (Magic)',
  lowest: 'Lowest of the two',
  highest: 'Highest of the two',
};
export const prefs = () => ({ priceSource: 'tcgplayer', ...load('cards:prefs', {}) });
export const setPref = (key, value) => { save('cards:prefs', { ...prefs(), [key]: value }); window.dispatchEvent(new Event('cards-prefs')); };

// ---- Dates -----------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => isoOf(new Date());
export const shortDate = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const daysAgo = (ms) => (ms ? Math.floor((Date.now() - ms) / 86400000) : Infinity);

// ---- Money -----------------------------------------------------------------------
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdRound = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (n, { round = false } = {}) => (n == null || Number.isNaN(n) ? '—' : (round && Math.abs(n) >= 1000 ? usdRound : usd).format(n));
export const signedMoney = (n) => (n > 0 ? `+${money(n)}` : money(n));
const cents = (n) => Math.round(n * 100) / 100;

// ---- One card --------------------------------------------------------------------
export const isGraded = (item) => Boolean(item.grader);
export const gradeLabel = (item) => (item.grader ? `${item.grader} ${item.grade}`.trim() : '');

// What one copy is worth right now, and where that number came from.
export function valueOf(item) {
  if (item.valueOverride != null) return { value: item.valueOverride, source: 'Your value' };
  if (item.proxy) return { value: 0, source: 'Proxy' };
  const p = item.prices ?? {};
  if (isGraded(item) && p.ebay?.median != null) return { value: p.ebay.median, source: 'eBay listings' };
  const tcg = p.tcgplayer?.[item.finish];
  const mp = p.manapool?.[item.finish];
  const source = prefs().priceSource;
  let value = null;
  let from = '';
  if (source === 'manapool' && mp != null) [value, from] = [mp, 'Mana Pool'];
  else if (source === 'lowest' && tcg != null && mp != null) [value, from] = tcg <= mp ? [tcg, 'TCGplayer'] : [mp, 'Mana Pool'];
  else if (source === 'highest' && tcg != null && mp != null) [value, from] = tcg >= mp ? [tcg, 'TCGplayer'] : [mp, 'Mana Pool'];
  if (value == null && tcg != null) [value, from] = [tcg, 'TCGplayer'];
  if (value == null && mp != null) [value, from] = [mp, 'Mana Pool'];
  if (value != null && isGraded(item)) from += ' (raw price; no graded price yet)';
  return { value, source: from };
}
export const unitValue = (item) => valueOf(item).value;

// Where the copies are: [{ place, qty }] plus how many aren't in any deck/binder/box.
export function whereIs(item) {
  const list = (item.placements ?? [])
    .map((p) => ({ place: places.get(p.placeId), qty: p.qty }))
    .filter((p) => p.place && p.qty > 0);
  const placed = list.reduce((n, p) => n + p.qty, 0);
  return { list, unsorted: Math.max(0, item.quantity - placed) };
}
export const qtyIn = (item, placeId) => (item.placements ?? []).find((p) => p.placeId === placeId)?.qty ?? 0;

export const owned = () => items.all().filter((i) => i.status !== 'want');
export const wanted = () => items.all().filter((i) => i.status === 'want');
export const itemsIn = (placeId) => owned().filter((i) => qtyIn(i, placeId) > 0);

// ---- Totals ----------------------------------------------------------------------
export function totals(list = owned()) {
  let copies = 0; let value = 0; let cost = 0; let costKnown = 0; let unpriced = 0;
  for (const item of list) {
    const q = item.quantity || 0;
    copies += q;
    const v = unitValue(item);
    if (v == null) unpriced += q; else value += v * q;
    if (item.paid != null) { cost += item.paid * q; costKnown += q; }
  }
  return { cards: list.length, copies, value: cents(value), cost: cents(cost), costKnown, unpriced };
}

export function ledgerTotals() {
  const all = deals.all();
  const sum = (kind, f) => cents(all.filter((d) => !kind || d.kind === kind).reduce((n, d) => n + f(d), 0));
  return {
    spent: sum('', (d) => d.cashOut),
    received: sum('', (d) => d.cashIn),
    fees: sum('', (d) => d.fees),
    realized: sum('', (d) => d.pnl),
    sells: sum('sell', (d) => d.pnl),
    trades: sum('trade', (d) => d.pnl),
    count: all.length,
  };
}

// ---- Sticky-note lists -----------------------------------------------------------
// Wanted cards whose market price has dropped to (or under) your target.
export const wantDeals = () => wanted()
  .filter((i) => i.targetPrice != null && unitValue(i) != null && unitValue(i) <= i.targetPrice);

// Cards that can be priced automatically but haven't been for a while.
export const pricesStale = () => items.all()
  .filter((i) => (i.scryfallId || i.ptcgId) && daysAgo(i.pricesAt) >= PRICE_STALE_DAYS);

// ---- Changes ---------------------------------------------------------------------
const stamp = (o) => ({ ...o, updated: Date.now(), created: o.created ?? Date.now() });

export const blankItem = (extra = {}) => ({
  status: 'owned', game: 'mtg', name: '', setCode: '', setName: '', releaseYear: '', collectorNumber: '', rarity: '',
  finish: 'nonfoil', variant: '', language: 'en', serial: '', condition: 'NM', grader: '', grade: '', cert: '',
  quantity: 1, tradeQty: 0, alter: false, proxy: false, typeLine: '', colors: '', manaCost: '', cmc: null, placements: [], paid: null, acquiredOn: '', targetPrice: null, valueOverride: null, prices: {},
  pricesAt: null, scryfallId: '', ptcgId: '', tcgplayerId: '', imageUrl: '', photo: '', tags: '', notes: '',
  ...extra,
});

// Keep placements sensible: positive, at known places, never more than the quantity.
function tidyPlacements(item) {
  let left = item.quantity;
  const merged = new Map();
  for (const p of item.placements ?? []) {
    if (!p.placeId || !(p.qty > 0)) continue;
    merged.set(p.placeId, (merged.get(p.placeId) ?? 0) + p.qty);
  }
  const out = [];
  for (const [placeId, qty] of merged) {
    const take = Math.min(qty, left);
    if (take > 0) out.push({ placeId, qty: take });
    left -= take;
  }
  return out;
}

export function saveItem(record) {
  const existing = record.id ? items.get(record.id) : null;
  const next = stamp({ ...blankItem(), ...existing, ...record, id: record.id ?? uid() });
  next.quantity = Math.max(next.status === 'want' ? 1 : 0, Math.round(next.quantity || 0));
  next.placements = next.status === 'want' ? [] : tidyPlacements(next);
  items.upsert(next);
  return next;
}

export const saveItems = (list) => items.upsertMany(list.map((r) => {
  const next = stamp({ ...blankItem(), ...items.get(r.id), ...r, id: r.id ?? uid() });
  next.placements = tidyPlacements(next);
  return next;
}));

export const removeItem = (id) => items.remove(id);

// Move `qty` copies of a card into a place (from the unsorted pile first).
export function placeCopies(item, placeId, qty) {
  const current = items.get(item.id) ?? item;
  const others = (current.placements ?? []).filter((p) => p.placeId !== placeId);
  return saveItem({ ...current, placements: qty > 0 ? [...others, { placeId, qty }] : others });
}

export function savePlace(record) {
  const existing = record.id ? places.get(record.id) : null;
  const next = stamp({ kind: 'binder', name: '', game: '', format: '', color: '', notes: '', ...existing, ...record, id: record.id ?? uid() });
  places.upsert(next);
  return next;
}

// Removing a deck/binder/box puts its cards back in the unsorted pile.
export function removePlace(id) {
  const touched = owned().filter((i) => qtyIn(i, id) > 0)
    .map((i) => ({ ...i, placements: i.placements.filter((p) => p.placeId !== id), updated: Date.now() }));
  if (touched.length) items.upsertMany(touched);
  places.remove(id);
}

// Take `qty` copies out of the collection (sold or traded away). Copies leave
// the unsorted pile first, then the places they were in. Returns false if
// there aren't that many.
function takeCopies(itemId, qty) {
  const item = items.get(itemId);
  if (!item || item.quantity < qty) return false;
  const quantity = item.quantity - qty;
  if (quantity === 0) { items.remove(itemId); return true; }
  let remove = Math.max(0, qty - whereIs(item).unsorted);
  const placements = (item.placements ?? []).map((p) => {
    const take = Math.min(p.qty, remove);
    remove -= take;
    return { ...p, qty: p.qty - take };
  }).filter((p) => p.qty > 0);
  saveItem({ ...item, quantity, placements });
  return true;
}

// Record a buy, sell or trade and update the collection to match.
//   giving:  [{ itemId, qty, price }]          price = what each copy sold/traded for
//   getting: [{ draft, qty, price, wantId? }]  draft = the printing (see blankItem); price = paid / trade value per copy
// Buys fold fees (shipping, tax) into what each new card cost you.
export function recordDeal({ kind, on, counterparty = '', platform = '', cashIn = 0, cashOut = 0, fees = 0, giving = [], getting = [], notes = '', placeId = '' }) {
  cashIn = Number(cashIn) || 0; cashOut = Number(cashOut) || 0; fees = Number(fees) || 0;
  const givingLines = giving.filter((l) => l.qty > 0).map((l) => {
    const item = items.get(l.itemId);
    return { itemId: l.itemId, label: describe(item), qty: l.qty, cost: item?.paid ?? 0, value: Number(l.price) || 0, unknownCost: item?.paid == null };
  });
  for (const l of givingLines) {
    if ((items.get(l.itemId)?.quantity ?? 0) < l.qty) throw new Error(`You only have ${items.get(l.itemId)?.quantity ?? 0} of ${l.label}.`);
  }

  let gettingLines = getting.filter((l) => l.qty > 0);
  const gettingValue = gettingLines.reduce((n, l) => n + l.qty * (Number(l.price) || 0), 0);
  // Buys: spread fees over the cards by price, so cost basis includes them.
  const feeShare = kind === 'buy' && fees && gettingValue ? fees / gettingValue : 0;
  const costBasisOut = givingLines.reduce((n, l) => n + l.qty * l.cost, 0);

  let pnl = 0;
  if (kind === 'sell') pnl = cashIn - fees - costBasisOut;
  else if (kind === 'trade') pnl = gettingValue + cashIn - costBasisOut - cashOut - fees;
  if (kind === 'buy' && !cashOut) cashOut = gettingValue + fees;

  // What the new cards cost you, per copy: buys = price (+ fee share); trades = their trade value.
  gettingLines = gettingLines.map((l) => {
    const price = Number(l.price) || 0;
    const paid = cents(kind === 'buy' ? price * (1 + feeShare) : price);
    const item = saveItem({
      ...l.draft,
      id: undefined,
      created: undefined,
      status: 'owned',
      targetPrice: null,
      quantity: l.qty,
      paid,
      acquiredOn: on || todayIso(),
      placements: placeId ? [{ placeId, qty: l.qty }] : [],
    });
    if (l.wantId) items.remove(l.wantId);
    return { itemId: item.id, label: describe(item), qty: l.qty, value: price, paid };
  });
  givingLines.forEach((l) => takeCopies(l.itemId, l.qty));

  const deal = stamp({ id: uid(), kind, on: on || todayIso(), counterparty, platform, cashIn: cents(cashIn), cashOut: cents(cashOut), fees: cents(fees), giving: givingLines, getting: gettingLines, pnl: cents(pnl), notes });
  deals.upsert(deal);
  return deal;
}

export const saveDealNotes = (deal, changes) => deals.upsert(stamp({ ...deal, ...changes }));
export const removeDeal = (id) => deals.remove(id);

// "Lightning Bolt · M10 #133 · Foil · PSA 10"
export function describe(item) {
  if (!item) return 'Removed card';
  return [item.name || 'Unnamed card', [item.setCode?.toUpperCase(), item.collectorNumber && `#${item.collectorNumber}`].filter(Boolean).join(' '), item.variant, gradeLabel(item)]
    .filter(Boolean).join(' · ');
}

// Two entries are "the same card" (and get merged) when printing, finish, condition,
// language, alter/proxy and grade all match.
export const entryKey = (x) => [x.status, x.game, x.scryfallId || x.ptcgId || x.name.toLowerCase(), x.finish, x.condition, x.language, Boolean(x.alter), Boolean(x.proxy), x.grader || '', x.grade || ''].join('|');

// Quick add: put `qty` more copies of a card in, joining an entry you already have.
export function addCopies(record, qty, placeId = '') {
  const next = { ...blankItem(), ...record };
  const existing = items.all().find((i) => entryKey(i) === entryKey(next));
  if (existing) {
    const placements = [...(existing.placements ?? [])];
    if (placeId) { const at = placements.find((p) => p.placeId === placeId); if (at) at.qty += qty; else placements.push({ placeId, qty }); }
    return saveItem({ ...existing, quantity: existing.quantity + qty, placements });
  }
  return saveItem({ ...next, id: undefined, quantity: qty, placements: placeId ? [{ placeId, qty }] : [] });
}

// Move copies of a card between places.
//   from: a place id, 'unsorted', or null = every copy wherever it is
//   to:   a place id, or '' = back to unsorted
// Returns how many copies moved.
export function moveCopies(item, from, to, qty = Infinity) {
  const cur = items.get(item.id) ?? item;
  const map = new Map((cur.placements ?? []).map((p) => [p.placeId, p.qty]));
  let unsorted = whereIs(cur).unsorted;
  let moving = 0;
  const takeUnsorted = (n) => { const t = Math.min(n, unsorted); unsorted -= t; moving += t; return n - t; };
  const takeFrom = (id, n) => { const have = map.get(id) ?? 0; const t = Math.min(n, have); map.set(id, have - t); moving += t; return n - t; };
  if (from === null) {
    let left = Math.min(qty, cur.quantity - (to ? map.get(to) ?? 0 : unsorted));
    left = takeUnsorted(left);
    for (const id of [...map.keys()]) if (id !== to && left > 0) left = takeFrom(id, left);
  } else if (from === 'unsorted') takeUnsorted(qty);
  else if (from !== to) takeFrom(from, qty);
  if (to && moving) map.set(to, (map.get(to) ?? 0) + moving);
  const placements = [...map.entries()].filter(([, n]) => n > 0).map(([placeId, n]) => ({ placeId, qty: n }));
  if (moving) saveItem({ ...cur, placements });
  return moving;
}

// Copies not in any deck, binder or box, across the whole collection.
export const unsortedCopies = () => owned().reduce((n, i) => n + whereIs(i).unsorted, 0);
