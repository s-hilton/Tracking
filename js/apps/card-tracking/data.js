// Data for Card Tracking: binders and the cards in them, synced to Supabase.
//
//   binders  the binders on the shelves, in your order (position)
//   slots    one pocket each: an exact printing, whether you own it yet, copies,
//            what you paid, market price, grading, signed, the deck it's in, on display
import { createCollection } from '../../cloud.js';
import { uid } from '../../storage.js';
import { PRICE_STALE_DAYS } from './config.js';

// How each JS value is written to / read from its column.
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const KINDS = {
  text: [(v) => v ?? '', (v) => v ?? ''],
  ts: [(v) => (v == null ? null : new Date(v).toISOString()), (v) => (v ? Date.parse(v) : null)],
  list: [(v) => (Array.isArray(v) ? v : []), (v) => (Array.isArray(v) ? v : [])],
  obj: [(v) => (v && typeof v === 'object' ? v : {}), (v) => (v && typeof v === 'object' ? v : {})],
  num: [num, num],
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

export const binders = define('card_binders', 'cards:binders', {
  name: ['name', 'text'],
  position: ['position', 'int'],
  color: ['color', 'text'],
  notes: ['notes', 'text'],
});

export const slots = define('card_slots', 'cards:slots', {
  binderId: ['binder_id', 'text'],
  position: ['position', 'int'],
  scryfallId: ['scryfall_id', 'text'],
  oracleId: ['oracle_id', 'text'],
  name: ['name', 'text'],
  setCode: ['set_code', 'text'],
  setName: ['set_name', 'text'],
  collectorNumber: ['collector_number', 'text'],
  releaseYear: ['release_year', 'text'],
  rarity: ['rarity', 'text'],
  variant: ['variant', 'text'],
  finish: ['finish', 'text'],
  finishes: ['finishes', 'list'],
  imageUrl: ['image_url', 'text'],
  typeLine: ['type_line', 'text'],
  manaCost: ['mana_cost', 'text'],
  scryfallUri: ['scryfall_uri', 'text'],
  tcgplayerUrl: ['tcgplayer_url', 'text'],
  owned: ['owned', 'bool'],
  copies: ['copies', 'int'],
  purchasePrice: ['purchase_price', 'num'],
  marketPrice: ['market_price', 'num'],
  marketManual: ['market_manual', 'bool'],
  prices: ['prices', 'obj'],
  pricesAt: ['prices_at', 'ts'],
  grading: ['grading', 'text'],
  grader: ['grader', 'text'],
  grade: ['grade', 'text'],
  signed: ['signed', 'bool'],
  deck: ['deck', 'text'],
  onDisplay: ['on_display', 'bool'],
  notes: ['notes', 'text'],
});

export const STORES = [binders, slots];

const stamp = (o) => ({ ...o, created: o.created ?? Date.now(), updated: Date.now() });

// ---- Money ---------------------------------------------------------------------
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdRound = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (n, { round = false } = {}) => (n == null || Number.isNaN(n) ? '—' : (round && Math.abs(n) >= 1000 ? usdRound : usd).format(n));
export const signedMoney = (n) => (n == null ? '—' : n > 0 ? `+${money(n)}` : money(n));

// ---- Binders ---------------------------------------------------------------------
export const allBinders = () => binders.all().sort((a, b) => a.position - b.position || (a.created ?? 0) - (b.created ?? 0));

export function saveBinder(record) {
  const existing = record.id ? binders.get(record.id) : null;
  const position = existing?.position ?? record.position ?? (Math.max(-1, ...binders.all().map((b) => b.position)) + 1);
  const next = stamp({ name: '', color: '', notes: '', ...existing, ...record, position, id: record.id ?? uid() });
  binders.upsert(next);
  return next;
}

// Put a binder at a new place in the order (0 = first) and renumber the rest.
export function moveBinder(id, toIndex) {
  const list = allBinders();
  const from = list.findIndex((b) => b.id === id);
  if (from < 0) return;
  const [moved] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, moved);
  binders.upsertMany(list.map((b, i) => (b.position === i ? null : stamp({ ...b, position: i }))).filter(Boolean));
}

export function removeBinder(id) {
  slotsIn(id).forEach((s) => slots.remove(s.id));
  binders.remove(id);
}

// ---- Cards in binders ------------------------------------------------------------
export const slotsIn = (binderId) => slots.all().filter((s) => s.binderId === binderId).sort((a, b) => a.position - b.position || (a.created ?? 0) - (b.created ?? 0));
export const allSlots = () => {
  const order = new Map(allBinders().map((b, i) => [b.id, i]));
  return slots.all().filter((s) => order.has(s.binderId)).sort((a, b) => order.get(a.binderId) - order.get(b.binderId) || a.position - b.position);
};

export const blankSlot = (extra = {}) => ({
  binderId: '', position: 0, scryfallId: '', oracleId: '', name: '', setCode: '', setName: '', collectorNumber: '', releaseYear: '',
  rarity: '', variant: '', finish: 'nonfoil', finishes: ['nonfoil'], imageUrl: '', typeLine: '', manaCost: '', scryfallUri: '', tcgplayerUrl: '',
  owned: false, copies: 1, purchasePrice: null, marketPrice: null, marketManual: false, prices: {}, pricesAt: null,
  grading: 'raw', grader: '', grade: '', signed: false, deck: '', onDisplay: false, notes: '',
  ...extra,
});

// The market price of a printing in a finish, from the prices Scryfall gave us.
export const priceFor = (prices, finish) => prices?.[finish] ?? null;

// Add printings (drafts from scryfall.js) to the end of a binder.
export function addToBinder(binderId, drafts, { owned = false, finish = '' } = {}) {
  let pos = Math.max(-1, ...slotsIn(binderId).map((s) => s.position)) + 1;
  const added = drafts.map((d) => {
    const f = finish && d.finishes?.includes(finish) ? finish : d.finishes?.[0] ?? 'nonfoil';
    return stamp(blankSlot({ ...d, id: uid(), binderId, position: pos++, owned, finish: f, marketPrice: priceFor(d.prices, f), pricesAt: Date.now() }));
  });
  slots.upsertMany(added);
  return added;
}

export function saveSlot(record) {
  const next = stamp({ ...record });
  next.copies = Math.max(1, Math.round(Number(next.copies) || 1));
  if (next.grading === 'raw') { next.grader = ''; next.grade = ''; }
  // A new finish brings its own market price, unless you typed one in.
  if (!next.marketManual) next.marketPrice = priceFor(next.prices, next.finish) ?? next.marketPrice;
  slots.upsert(next);
  return next;
}
export const saveSlots = (list) => slots.upsertMany(list.map((s) => stamp({ ...s })));
export const removeSlot = (id) => slots.remove(id);

// Move a card to another pocket in its binder (0 = first) and renumber.
export function moveSlot(id, toIndex) {
  const slot = slots.get(id);
  if (!slot) return;
  const list = slotsIn(slot.binderId);
  const from = list.findIndex((s) => s.id === id);
  const [moved] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, moved);
  slots.upsertMany(list.map((s, i) => (s.position === i ? null : stamp({ ...s, position: i }))).filter(Boolean));
}

// Move a card to the end of another binder.
export function moveToBinder(id, binderId) {
  const slot = slots.get(id);
  if (!slot || slot.binderId === binderId) return;
  const pos = Math.max(-1, ...slotsIn(binderId).map((s) => s.position)) + 1;
  slots.upsert(stamp({ ...slot, binderId, position: pos }));
}

// ---- Duplicates, decks, totals ----------------------------------------------------
// The same printing in the same finish counts as the same card.
const sameCard = (s) => `${s.scryfallId || s.name.toLowerCase()}|${s.finish}`;

// Other owned pockets holding this same card (in this binder or others).
export function twinsOf(slot) {
  const key = sameCard(slot);
  return slots.all().filter((s) => s.id !== slot.id && s.owned && sameCard(s) === key);
}
// Extra copies you own of this card: copies beyond the first here, plus any in other pockets.
export function duplicates(slot) {
  if (!slot.owned) return 0;
  return slot.copies - 1 + twinsOf(slot).reduce((n, s) => n + s.copies, 0);
}

export const deckNames = () => [...new Set(slots.all().map((s) => s.deck.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function totals(list) {
  const t = { cards: list.length, owned: 0, needed: 0, copies: 0, value: 0, paid: 0, paidKnown: 0, gainBase: 0, toComplete: 0, unpriced: 0 };
  for (const s of list) {
    if (s.owned) {
      t.owned += 1;
      t.copies += s.copies;
      t.value += (s.marketPrice ?? 0) * s.copies;
      if (s.purchasePrice != null) { t.paid += s.purchasePrice * s.copies; t.paidKnown += 1; t.gainBase += (s.marketPrice ?? 0) * s.copies; }
    } else {
      t.needed += 1;
      t.toComplete += s.marketPrice ?? 0;
    }
    if (s.marketPrice == null) t.unpriced += 1;
  }
  t.gain = t.paidKnown ? t.gainBase - t.paid : null;
  t.pct = t.cards ? Math.round((t.owned / t.cards) * 100) : 0;
  return t;
}

// Cards whose market price is more than a week old (for the sticky note).
export const pricesStale = () => slots.all().filter((s) => s.scryfallId && !s.marketManual && (!s.pricesAt || Date.now() - s.pricesAt > PRICE_STALE_DAYS * 86400000));
