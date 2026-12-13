// Data for Card Tracking: binders and the cards in them, synced to Supabase.
//
//   binders  the binders on the shelves, in your order (position)
//            and their layout: rows × cols pockets a page, how many pages.
//            Plus the graded case (kind 'case'): graded cards that aren't in a binder.
//   slots    a card in a pocket (position = pocket number in the binder from 0; gaps allowed): an exact printing, whether you own it yet, copies,
//            what you paid, condition, market price, grading, signed, the deck it's in, on display.
//            Copies of a card that differ (price, condition, finish, grading …) are records of
//            their own, stacked in the same pocket.
//   deals    the ledger: sales, trades, and buys, with the cards that went out and came in
import { createCollection } from '../../cloud.js';
import { loadSetting, saveSetting } from '../../synced.js';
import { uid } from '../../storage.js';
import { PRICE_STALE_DAYS, CONDITION_SHARE } from './config.js';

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
    big: true, // thousands of cards don't fit in localStorage: keep the device copy in IndexedDB
  });
}

export const binders = define('card_binders', 'cards:binders', {
  name: ['name', 'text'],
  position: ['position', 'int'],
  rows: ['rows', 'int'],
  cols: ['cols', 'int'],
  pages: ['pages', 'int'],
  firstRight: ['first_right', 'bool'],
  color: ['color', 'text'],
  notes: ['notes', 'text'],
  kind: ['kind', 'text'],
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
  shippingEach: ['shipping_each', 'num'],
  marketPrice: ['market_price', 'num'],
  marketManual: ['market_manual', 'bool'],
  prices: ['prices', 'obj'],
  pricesAt: ['prices_at', 'ts'],
  grading: ['grading', 'text'],
  grader: ['grader', 'text'],
  grade: ['grade', 'text'],
  signed: ['signed', 'bool'],
  condition: ['condition', 'text'],
  deck: ['deck', 'text'],
  onDisplay: ['on_display', 'bool'],
  notes: ['notes', 'text'],
});

export const deals = define('card_deals', 'cards:deals', {
  kind: ['kind', 'text'],
  date: ['deal_date', 'text'],
  who: ['who', 'text'],
  venue: ['venue', 'text'],
  status: ['status', 'text'],
  cashIn: ['cash_in', 'num'],
  cashOut: ['cash_out', 'num'],
  fees: ['fees', 'num'],
  shipping: ['shipping', 'num'],
  cardsOut: ['cards_out', 'list'],
  cardsIn: ['cards_in', 'list'],
  whenGone: ['when_gone', 'text'],
  applied: ['applied', 'bool'],
  notes: ['notes', 'text'],
});

export const STORES = [binders, slots, deals];

const stamp = (o) => ({ ...o, created: o.created ?? Date.now(), updated: Date.now() });

// ---- Money ---------------------------------------------------------------------
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdRound = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (n, { round = false } = {}) => (n == null || Number.isNaN(n) ? '—' : (round && Math.abs(n) >= 1000 ? usdRound : usd).format(n));
export const signedMoney = (n) => (n == null ? '—' : n > 0 ? `+${money(n)}` : money(n));

// ---- Binders ---------------------------------------------------------------------
// Every place a card can be: the binders in shelf order, then the graded case (if made).
export const allBinders = () => binders.all().sort((a, b) => (a.kind === 'case') - (b.kind === 'case') || a.position - b.position || (a.created ?? 0) - (b.created ?? 0));
// Just the binders on the shelves.
export const shelfBinders = () => allBinders().filter((b) => b.kind !== 'case');

// The graded case: graded cards you keep out of a binder. Made the first time it's needed,
// with a fixed id so two devices can't each make one.
export const CASE_ID = 'graded-case';
export const isCase = (binder) => binder?.kind === 'case';
export function gradedCase() {
  return binders.get(CASE_ID) ?? saveBinder({ id: CASE_ID, kind: 'case', name: 'Graded case', rows: 1, cols: 1, pages: 1, position: 9999 });
}

export function saveBinder(record) {
  const existing = record.id ? binders.get(record.id) : null;
  const position = existing?.position ?? record.position ?? (Math.max(-1, ...binders.all().map((b) => b.position)) + 1);
  const next = stamp({ name: '', color: '', notes: '', rows: 3, cols: 3, pages: 20, firstRight: true, ...existing, ...record, position, id: record.id ?? uid() });
  binders.upsert(next);
  return next;
}

// Put a binder at a new place in the order (0 = first) and renumber the rest.
export function moveBinder(id, toIndex) {
  const list = shelfBinders();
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

// ---- Layout ----------------------------------------------------------------------
// A binder's grid: rows × cols pockets on each page, and how many pages it has.
export function gridOf(binder) {
  const rows = Math.min(8, Math.max(1, binder?.rows || 3));
  const cols = Math.min(8, Math.max(1, binder?.cols || 3));
  return { rows, cols, per: rows * cols, pages: Math.max(1, binder?.pages || 20), firstRight: binder?.firstRight ?? true };
}
// Pocket number (from 0) ↔ page and pocket on that page (both from 1).
export const pageOf = (binder, position) => Math.floor(position / gridOf(binder).per) + 1;
export const pocketOnPage = (binder, position) => (position % gridOf(binder).per) + 1;
export const positionOf = (binder, page, pocket) => (Math.max(1, page) - 1) * gridOf(binder).per + Math.max(1, Math.min(pocket, gridOf(binder).per)) - 1;
export const placeLabel = (binder, position) => (isCase(binder) ? 'In the case' : `Page ${pageOf(binder, position)}, pocket ${pocketOnPage(binder, position)}`);

// ---- Cards in binders ------------------------------------------------------------
export const slotsIn = (binderId) => slots.all().filter((s) => s.binderId === binderId).sort((a, b) => a.position - b.position || (a.created ?? 0) - (b.created ?? 0));
export const allSlots = () => {
  const order = new Map(allBinders().map((b, i) => [b.id, i]));
  return slots.all().filter((s) => order.has(s.binderId)).sort((a, b) => order.get(a.binderId) - order.get(b.binderId) || a.position - b.position);
};
// Which card is in which pocket: the front one, when copies are stacked there.
export const pocketMap = (binderId) => {
  const map = new Map();
  for (const s of slotsIn(binderId)) if (!map.has(s.position)) map.set(s.position, s);
  return map;
};
// Is this the same card (any printing or finish)? Copies of it can share a pocket.
const sameName = (a, b) => (a.oracleId && b.oracleId ? a.oracleId === b.oracleId : a.name.toLowerCase() === b.name.toLowerCase());
// The copies of this card in its pocket, front first (it included).
export const stackOf = (slot) => slotsIn(slot.binderId).filter((s) => s.position === slot.position && sameName(s, slot));
// Everything in a pocket.
const allAt = (binderId, position) => slotsIn(binderId).filter((s) => s.position === position);
export const lastPocket = (binderId) => Math.max(-1, ...slotsIn(binderId).map((s) => s.position));

export const blankSlot = (extra = {}) => ({
  binderId: '', position: 0, scryfallId: '', oracleId: '', name: '', setCode: '', setName: '', collectorNumber: '', releaseYear: '',
  rarity: '', variant: '', finish: 'nonfoil', finishes: ['nonfoil'], imageUrl: '', typeLine: '', manaCost: '', scryfallUri: '', tcgplayerUrl: '',
  owned: false, copies: 1, purchasePrice: null, shippingEach: null, condition: '', marketPrice: null, marketManual: false, prices: {}, pricesAt: null,
  grading: 'raw', grader: '', grade: '', signed: false, deck: '', onDisplay: false, notes: '',
  ...extra,
});

// What one copy of a card cost you: the price you paid plus its share of the shipping.
// Unknown (null) until you've given the price you paid.
export const costEach = (s) => (s.purchasePrice == null ? null : s.purchasePrice + (s.shippingEach ?? 0));

// The market price of a printing in a finish, from the prices Scryfall gave us.
export const priceFor = (prices, finish) => prices?.[finish] ?? null;

// ---- Condition ------------------------------------------------------------------------
// Scryfall's price is TCGplayer's near-mint market price. A raw card in another condition
// is worth a share of it (CONDITION_SHARE, or your own shares, which sync).
export const conditionShares = () => ({ ...CONDITION_SHARE, ...loadSetting('cards:condition-shares', {}) });
const roundCents = (n) => Math.round(n * 100) / 100;
// What a card is worth at market: its printing and finish, in its condition when it's raw.
// Graded cards keep the plain market price (a slab's price is your own to type in).
export function marketFor(s, finish = s.finish, prices = s.prices) {
  const nm = priceFor(prices, finish);
  if (nm == null) return null;
  if (s.grading === 'graded' || !s.condition || s.condition === 'NM') return nm;
  return roundCents(nm * (conditionShares()[s.condition] ?? 1));
}
// Change the shares, then re-price every raw card with a condition (except prices you typed).
export function setConditionShares(shares) {
  saveSetting('cards:condition-shares', shares);
  const changed = slots.all().filter((s) => !s.marketManual && s.condition && s.condition !== 'NM' && s.grading !== 'graded')
    .map((s) => ({ s, price: marketFor(s) })).filter(({ s, price }) => price != null && price !== s.marketPrice)
    .map(({ s, price }) => stamp({ ...s, marketPrice: price }));
  if (changed.length) slots.upsertMany(changed);
  return changed.length;
}

// Move every card at or after `from` along by `by` pockets (to open up a gap).
function shiftFrom(binderId, from, by) {
  const moved = slotsIn(binderId).filter((s) => s.position >= from).map((s) => stamp({ ...s, position: s.position + by }));
  if (moved.length) slots.upsertMany(moved);
}

// Add printings (drafts from scryfall.js) to a binder. Where they go:
//   'end'     after the last card (default)
//   'empty'   the first empty pockets, from the front
//   'at'      the first empty pockets from pocket `start` on
//   'insert'  into pockets start, start+1 … pushing the cards there (and after) along
export function addToBinder(binderId, drafts, { owned = false, finish = '', place = 'end', start = 0 } = {}) {
  const taken = new Set(slotsIn(binderId).map((s) => s.position));
  let pos = place === 'end' ? lastPocket(binderId) + 1 : place === 'empty' ? 0 : Math.max(0, start);
  if (place === 'insert') { shiftFrom(binderId, pos, drafts.length); taken.clear(); }
  const added = drafts.map((d) => {
    if (place !== 'insert') while (taken.has(pos)) pos += 1;
    taken.add(pos);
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
  // A new finish or condition brings its own market price, unless you typed one in.
  if (!next.marketManual) next.marketPrice = marketFor(next) ?? next.marketPrice;
  slots.upsert(next);
  return next;
}
export const saveSlots = (list) => slots.upsertMany(list.map((s) => stamp({ ...s })));
export const removeSlot = (id) => slots.remove(id);

// Put a card in a pocket (any binder), with the copies stacked behind it (alone: just
// this copy). Into a pocket holding the same card, it joins that stack. Otherwise the
// cards there swap places with it (same binder) or move along one.
// Without a pocket it goes after the last card in that binder.
export function placeSlot(id, binderId, position = null, { alone = false } = {}) {
  const slot = slots.get(id);
  if (!slot) return;
  const pos = position ?? (binderId === slot.binderId ? slot.position : lastPocket(binderId) + 1);
  if (binderId === slot.binderId && pos === slot.position) return;
  const whole = stackOf(slot);
  const stack = alone ? [slot] : whole;
  const ids = new Set(stack.map((s) => s.id));
  const leftBehind = whole.length > stack.length;
  const there = allAt(binderId, pos).filter((s) => !ids.has(s.id));
  const joins = there.length && there.every((s) => sameName(s, slot));
  const swap = there.length && !joins && binderId === slot.binderId && !leftBehind;
  if (there.length && !joins && !swap) shiftFrom(binderId, pos, 1);
  const changes = stack.map((s) => stamp({ ...s, binderId, position: pos }));
  if (swap) changes.push(...there.map((s) => stamp({ ...s, position: slot.position })));
  slots.upsertMany(changes);
}
export const moveToBinder = (id, binderId) => placeSlot(id, binderId);

// Close up the empty pockets in a binder (cards keep their order).
export function closeGaps(binderId) {
  const moved = slotsIn(binderId).map((s, i) => (s.position === i ? null : stamp({ ...s, position: i }))).filter(Boolean);
  if (moved.length) slots.upsertMany(moved);
  return moved.length;
}
// Different cards sharing a pocket (e.g. cards added to a binder while its older cards
// hadn't loaded yet). Copies of the same card stacked in a pocket are fine. Returns the
// cards that aren't the pocket's front card (or copies of it).
export function overlaps(binderId) {
  const front = pocketMap(binderId);
  return slotsIn(binderId).filter((s) => !sameName(s, front.get(s.position)));
}
// Move them to empty pockets after the last card (each card's copies stay together).
export function fixOverlaps(binderId) {
  const extra = overlaps(binderId);
  let next = lastPocket(binderId) + 1;
  const to = new Map(); // pocket + card -> new pocket
  const moved = extra.map((s) => {
    const key = `${s.position}|${(s.oracleId || s.name).toLowerCase()}`;
    if (!to.has(key)) to.set(key, next++);
    return stamp({ ...s, position: to.get(key) });
  });
  if (moved.length) slots.upsertMany(moved);
  return extra.length;
}

// ---- Copies with their own details -------------------------------------------------
// What's yours about a copy (as opposed to the printing): reset for a new copy.
const PERSONAL = { purchasePrice: null, shippingEach: null, condition: '', grading: 'raw', grader: '', grade: '', signed: false, deck: '', onDisplay: false, notes: '' };
// Another copy of this card in the same pocket, owned, with its own (blank) details.
export function addCopy(slot) {
  const copy = stamp({ ...slot, ...PERSONAL, id: uid(), owned: true, copies: 1, created: Date.now() });
  slots.upsert(copy);
  return copy;
}
// "×3" → three copies of their own (same details to start), so each can differ.
export function splitCopies(slot) {
  const n = Math.max(1, slot.copies);
  if (n < 2) return [slot];
  const first = stamp({ ...slot, copies: 1 });
  const rest = Array.from({ length: n - 1 }, (_, i) => stamp({ ...slot, id: uid(), copies: 1, created: Date.now() + i + 1 }));
  slots.upsertMany([first, ...rest]);
  return [first, ...rest];
}

// ---- Graded cards -------------------------------------------------------------------
// Every graded card (or one out being graded), in a binder or in the case, plus anything
// else in the case.
export const gradedSlots = () => allSlots().filter((s) => s.grading === 'graded' || s.grading === 'submitted' || s.binderId === CASE_ID);
// Grade as a number for sorting ("9.5" → 9.5, "Auth" → 0).
export const gradeValue = (s) => (s.grading === 'graded' ? Number.parseFloat(s.grade) || 0 : -1);

// Open (by > 0) or close (by < 0) empty pockets at a pocket.
export function shiftPockets(binderId, from, by) {
  if (by < 0) {
    const map = pocketMap(binderId);
    for (let p = from; p < from - by; p += 1) if (map.has(p)) return false; // only empty pockets can be closed
    shiftFrom(binderId, from - by, by);
    return true;
  }
  shiftFrom(binderId, from, by);
  return true;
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
  // paid includes shipping; shipping is the shipping part on its own.
  const t = { cards: list.length, owned: 0, needed: 0, copies: 0, value: 0, paid: 0, paidKnown: 0, gainBase: 0, toComplete: 0, unpriced: 0, shipping: 0 };
  const pockets = new Map(); // a pocket counts once, however many copies are stacked in it
  for (const s of list) {
    const key = `${s.binderId}|${s.position}`;
    pockets.set(key, Boolean(pockets.get(key)) || s.owned);
    if (s.owned) {
      t.copies += s.copies;
      t.value += (s.marketPrice ?? 0) * s.copies;
      t.shipping += (s.shippingEach ?? 0) * s.copies;
      if (s.purchasePrice != null) { t.paid += costEach(s) * s.copies; t.paidKnown += 1; t.gainBase += (s.marketPrice ?? 0) * s.copies; }
    } else {
      t.toComplete += s.marketPrice ?? 0;
    }
    if (s.marketPrice == null) t.unpriced += 1;
  }
  t.cards = pockets.size;
  for (const owned of pockets.values()) if (owned) t.owned += 1; else t.needed += 1;
  t.gain = t.paidKnown ? t.gainBase - t.paid : null;
  t.pct = t.cards ? Math.round((t.owned / t.cards) * 100) : 0;
  return t;
}

// Cards whose market price is more than a week old (for the sticky note).
export const pricesStale = () => slots.all().filter((s) => s.scryfallId && !s.marketManual && (!s.pricesAt || Date.now() - s.pricesAt > PRICE_STALE_DAYS * 86400000));

// ---- Sales, trades, and buys ------------------------------------------------------
// A deal moves cards out of your binders (sales, trades) and into them (trades, buys).
// Each card in a deal is a snapshot, so the ledger keeps reading right as binders change.
export const today = () => new Date().toISOString().slice(0, 10);
export const allDeals = () => deals.all().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created ?? 0) - (a.created ?? 0));
export const pendingDeals = () => deals.all().filter((d) => d.status === 'waiting');

// A card in a binder → a line in "cards going out".
export const outLine = (slot, qty = 1) => ({
  key: uid(), slotId: slot.id, binderId: slot.binderId,
  place: (() => { const b = binders.get(slot.binderId); return b ? `${b.name} · ${placeLabel(b, slot.position)}` : ''; })(),
  scryfallId: slot.scryfallId, oracleId: slot.oracleId, name: slot.name, setCode: slot.setCode, setName: slot.setName,
  collectorNumber: slot.collectorNumber, finish: slot.finish, imageUrl: slot.imageUrl, variant: slot.variant,
  grading: slot.grading, grader: slot.grader, grade: slot.grade, signed: slot.signed, condition: slot.condition,
  qty, basis: costEach(slot), value: slot.marketPrice, price: slot.marketPrice,
});
// A Scryfall printing → a line in "cards coming in" (or a card going out that isn't in a binder).
export const inLine = (d, finish = '') => {
  const f = finish && d.finishes?.includes(finish) ? finish : d.finishes?.[0] ?? 'nonfoil';
  const value = priceFor(d.prices, f);
  return { key: uid(), ...d, finish: f, qty: 1, value, basis: null, price: value, dest: '', slotId: '' };
};

// Money in a deal. Unknown prices count as 0 (and are counted in unknownBasis).
const each = (list, k) => list.reduce((n, c) => n + (Number(c[k]) || 0) * (Number(c.qty) || 0), 0);
export function dealMath(d) {
  const out = d.cardsOut ?? [];
  const inn = d.cardsIn ?? [];
  const fees = Number(d.fees) || 0;
  const shipping = Number(d.shipping) || 0;
  const outBasis = each(out, 'basis');
  const unknownBasis = out.filter((c) => c.basis == null || c.basis === '').length;
  const outValue = each(out, 'value');
  const inValue = each(inn, 'value');
  const cashIn = d.kind === 'sale' ? each(out, 'price') : Number(d.cashIn) || 0;
  const cashOut = d.kind === 'buy' ? inValue : Number(d.cashOut) || 0;
  const net = cashIn - cashOut - fees - shipping; // money that actually changed hands
  // Postage on a buy or trade becomes part of the cost of the cards that came in (so it
  // counts when they're sold later, not twice); otherwise it's a cost of this deal.
  const shipToCards = d.kind !== 'sale' && inn.length ? shipping : 0;
  const m = { cashIn, cashOut, fees, shipping, shipToCards, net, outBasis, outValue, inValue, unknownBasis, cardsOut: out.reduce((n, c) => n + (Number(c.qty) || 0), 0), cardsIn: inn.reduce((n, c) => n + (Number(c.qty) || 0), 0) };
  if (d.kind === 'sale') m.profit = cashIn - fees - shipping - outBasis;
  if (d.kind === 'trade') {
    m.got = inValue + cashIn;
    m.gave = outValue + cashOut;
    m.balance = m.got - m.gave; // in market value: did you come out ahead?
    m.profit = inValue + cashIn - cashOut - fees - (shipping - shipToCards) - outBasis; // against what you paid for what you gave
  }
  if (d.kind === 'buy') m.spent = inValue + fees + shipping;
  return m;
}

// Each incoming card's share of the postage, per copy: split by price (value × qty),
// or evenly by copies when there are no prices. Map(line key → dollars each).
export function shippingShares(d) {
  const shares = new Map();
  const m = dealMath(d);
  const lines = d.cardsIn ?? [];
  if (!m.shipToCards || !lines.length) return shares;
  const qty = (c) => Math.max(1, Number(c.qty) || 1);
  const byValue = lines.reduce((n, c) => n + (Number(c.value) || 0) * qty(c), 0);
  const weight = (c) => (byValue ? (Number(c.value) || 0) * qty(c) : qty(c));
  const total = byValue || lines.reduce((n, c) => n + qty(c), 0);
  for (const c of lines) shares.set(c.key, Math.round(((m.shipToCards * weight(c)) / total / qty(c)) * 100) / 100);
  return shares;
}

export function dealTotals(list) {
  const t = { count: list.length, sales: 0, sold: 0, trades: 0, buys: 0, spent: 0, profit: 0, net: 0, waiting: 0, cardsOut: 0, cardsIn: 0, shipping: 0 };
  for (const d of list) {
    const m = dealMath(d);
    if (d.kind === 'sale') { t.sales += 1; t.sold += m.cashIn; }
    if (d.kind === 'trade') t.trades += 1;
    if (d.kind === 'buy') { t.buys += 1; t.spent += m.spent; }
    t.profit += m.profit ?? 0;
    t.net += m.net;
    t.shipping += m.shipping;
    t.cardsOut += m.cardsOut;
    t.cardsIn += m.cardsIn;
    if (d.status === 'waiting') t.waiting += 1;
  }
  return t;
}

// Save a deal. The first time, the binders change to match:
//   cards out  fewer copies; when the last copy goes, its pocket empties (or it turns
//              grey as a want again, if whenGone = 'want')
//   cards in   fill the want they were for, or go after the last card in a binder.
//              While a deal is waiting they sit there in grey; they colour in once it's done.
// Later saves only update prices (what incoming cards cost you) and mark incoming cards owned when done.
export function saveDeal(record) {
  const d = stamp({ kind: 'sale', date: today(), who: '', venue: '', status: 'done', cardsOut: [], cardsIn: [], whenGone: 'empty', notes: '', ...record, id: record.id ?? uid() });
  const m = dealMath(d);
  d.cashIn = m.cashIn; d.cashOut = m.cashOut;
  const done = d.status === 'done';
  const ship = shippingShares(d);
  const changes = [];
  if (!d.applied) {
    for (const c of d.cardsOut) {
      const s = c.slotId && slots.get(c.slotId);
      if (!s) continue;
      const qty = Math.max(1, Number(c.qty) || 1);
      if (s.owned && s.copies > qty) changes.push(stamp({ ...s, copies: s.copies - qty }));
      else if (d.whenGone === 'want') changes.push(stamp({ ...s, owned: false, copies: 1, purchasePrice: null, deck: '', onDisplay: false }));
      else slots.remove(s.id);
    }
    d.cardsIn = d.cardsIn.map((c) => {
      const qty = Math.max(1, Number(c.qty) || 1);
      const bits = { owned: done, copies: qty, purchasePrice: c.value ?? null, shippingEach: ship.get(c.key) ?? null };
      const want = c.dest?.startsWith('want:') ? slots.get(c.dest.slice(5)) : null;
      if (want && !want.owned) {
        const f = want.finishes?.includes(c.finish) ? c.finish : want.finish;
        changes.push(stamp({ ...want, ...bits, finish: f, marketPrice: want.marketManual ? want.marketPrice : marketFor(want, f) ?? want.marketPrice }));
        return { ...c, slotId: want.id };
      }
      const binderId = c.dest?.startsWith('binder:') ? c.dest.slice(7) : want?.binderId;
      if (!binderId || !binders.get(binderId)) return c;
      const { key, qty: _q, value, basis, price, dest, slotId, place, ...card } = c; // only the card's own fields go in the pocket
      const [added] = addToBinder(binderId, [card], { owned: done, finish: c.finish });
      changes.push(stamp({ ...added, ...bits }));
      return { ...c, slotId: added.id };
    });
    d.applied = true;
  } else {
    for (const c of d.cardsIn) {
      const s = c.slotId && slots.get(c.slotId);
      if (!s) continue;
      const next = { ...s, purchasePrice: c.value ?? s.purchasePrice, shippingEach: ship.get(c.key) ?? null };
      if (done) next.owned = true;
      if (next.owned !== s.owned || next.purchasePrice !== s.purchasePrice || next.shippingEach !== s.shippingEach) changes.push(stamp(next));
    }
  }
  if (changes.length) slots.upsertMany(changes);
  deals.upsert(d);
  return d;
}
export const removeDeal = (id) => deals.remove(id);

// Owned cards to pick from for "cards going out", best matches first.
export function ownedMatching(text, limit = 30) {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  return allSlots().filter((s) => s.owned && (s.name.toLowerCase().includes(q) || `${s.setCode} ${s.collectorNumber}`.toLowerCase().includes(q)))
    .sort((a, b) => (b.name.toLowerCase().startsWith(q) ? 1 : 0) - (a.name.toLowerCase().startsWith(q) ? 1 : 0))
    .slice(0, limit);
}
// Grey cards (wants) that this card could fill: same card, exact printing first.
export const wantsFor = (c) => allSlots().filter((s) => !s.owned && (s.oracleId && c.oracleId ? s.oracleId === c.oracleId : s.name === c.name))
  .sort((a, b) => (b.scryfallId === c.scryfallId) - (a.scryfallId === c.scryfallId));
