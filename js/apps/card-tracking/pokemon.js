// Pokémon cards from TCGdex (api.tcgdex.net): names, every printing of a card, sets,
// pictures, and TCGplayer market prices (TCGdex passes on TCGplayer's, by printing:
// normal, holo, reverse holo, 1st Edition …). Free, no key, called straight from the
// browser. Same functions as scryfall.js, so the rest of the app doesn't mind which game.
//
// TCGdex lists give only a card's id, number, name, and picture, so the full card (its
// set, rarity, printings, and prices) is fetched for each one, a few at a time.
import { GAME_FINISHES } from './config.js';

const API = 'https://api.tcgdex.net/v2/en';
const AT_ONCE = 8;

async function call(path) {
  const res = await fetch(`${API}${path}`, { headers: { Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TCGdex said ${res.status}`);
  return res.json();
}
// Run fn over a list, AT_ONCE at a time, keeping the order.
async function eachAtOnce(list, fn, onProgress) {
  const out = new Array(list.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      try { out[i] = await fn(list[i]); } catch { out[i] = null; }
      done += 1;
      onProgress?.(done, list.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, list.length) }, worker));
  return out;
}
// Full cards are kept for the visit: printings, sets, and prices ask for the same ones.
const cardCache = new Map();
const fullCard = (id) => {
  if (!cardCache.has(id)) cardCache.set(id, call(`/cards/${encodeURIComponent(id)}`).catch((err) => { cardCache.delete(id); throw err; }));
  return cardCache.get(id);
};

// ---- Sets ------------------------------------------------------------------------------
// Every set, oldest first (TCGdex lists them in release order). Fetched once a day and
// kept on this device. Release dates come from each set's own page (also kept).
const SETS_KEY = 'webtop:cards:pokemon-sets';
const DATES_KEY = 'webtop:cards:pokemon-set-dates';
let setCache = null;
const dates = (() => { try { return JSON.parse(localStorage.getItem(DATES_KEY) ?? '{}'); } catch { return {}; } })();
const keepDates = () => { try { localStorage.setItem(DATES_KEY, JSON.stringify(dates)); } catch { /* storage full: fine */ } };

// TCGdex also lists Pokémon TCG Pocket, a phone game whose cards aren't printed: those
// sets are left out everywhere (digital holds their ids).
let digital = new Set();
const setOfCard = (id) => id.slice(0, id.lastIndexOf('-'));
const paper = (briefs) => (briefs ?? []).filter((c) => !digital.has(setOfCard(c.id)) && !c.image?.includes('/tcgp/'));
export async function allSets() {
  if (setCache) return setCache;
  try {
    const kept = JSON.parse(localStorage.getItem(SETS_KEY) ?? 'null');
    if (kept && Date.now() - kept.at < 86400000 && kept.digital) { digital = new Set(kept.digital); return (setCache = kept.sets); }
  } catch { /* fetch fresh */ }
  const [all, pocket] = await Promise.all([call('/sets'), call('/series/tcgp').catch(() => null)]);
  digital = new Set((pocket?.sets ?? []).map((s) => s.id));
  const list = (all ?? []).filter((s) => !digital.has(s.id));
  const sets = list.map((s, order) => ({
    code: s.id, name: s.name, order, count: s.cardCount?.total ?? 0, icon: s.symbol ? `${s.symbol}.png` : '', year: (dates[s.id] ?? '').slice(0, 4), released: dates[s.id] ?? '',
  }));
  try { localStorage.setItem(SETS_KEY, JSON.stringify({ at: Date.now(), sets, digital: [...digital] })); } catch { /* storage full: fine */ }
  return (setCache = sets);
}
// A set's release date ("2023-09-22"), from its page the first time.
async function releaseOf(id) {
  if (dates[id] != null) return dates[id];
  const set = await call(`/sets/${encodeURIComponent(id)}`).catch(() => null);
  dates[id] = set?.releaseDate ?? '';
  keepDates();
  return dates[id];
}
const orderOf = async () => new Map((await allSets()).map((s) => [s.code, s.order]));

// Sets whose name or code matches what you typed, newest first (exact code first).
export async function findSets(text) {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const found = (await allSets())
    .filter((s) => s.code.toLowerCase() === q || words.every((w) => s.name.toLowerCase().includes(w)))
    .sort((a, b) => (b.code.toLowerCase() === q) - (a.code.toLowerCase() === q) || b.order - a.order)
    .slice(0, 40);
  await eachAtOnce(found, async (s) => { s.released = await releaseOf(s.code); s.year = s.released.slice(0, 4); });
  return found;
}

// ---- One card --------------------------------------------------------------------------
const PRINTING_OF = { normal: 'normal', holo: 'holofoil', reverse: 'reverse-holofoil' };
const ORDER = GAME_FINISHES.pokemon;

// The printings a card comes in: TCGplayer's priced ones, plus any others TCGdex knows of.
function finishesOf(card, tcg) {
  const priced = Object.keys(tcg).filter((k) => tcg[k] && typeof tcg[k] === 'object');
  const known = Object.entries(card.variants ?? {}).filter(([, on]) => on).map(([k]) => (k === 'firstEdition' ? (card.variants.holo ? '1st-edition-holofoil' : '1st-edition-normal') : PRINTING_OF[k])).filter(Boolean);
  // TCGplayer calls an old card's regular printing "unlimited": don't list it twice.
  const covered = (k) => priced.includes(k) || priced.includes(`unlimited-${k}`);
  const all = [...new Set([...priced, ...known.filter((k) => !covered(k))])];
  all.sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
  return all.length ? all : ['normal'];
}

// The everyday rarities have no special art; the rest are what collectors look for
// (Illustration rare, Special illustration rare, Hyper rare …), so they label the version.
const PLAIN = new Set(['Common', 'Uncommon', 'Rare', 'Rare Holo', 'Holo Rare', 'None', 'Promo', '']);
const styleOf = (rarity) => (PLAIN.has(rarity ?? '') ? '' : rarity.replace(/^./, (c) => c.toUpperCase()));
export const stylesOf = (printing) => (printing.variant ? [printing.variant] : ['Regular']);

function typeLine(card) {
  if (card.category === 'Trainer') return ['Trainer', card.trainerType].filter(Boolean).join(' · ');
  if (card.category === 'Energy') return ['Energy', card.energyType].filter(Boolean).join(' · ');
  return ['Pokémon', [card.stage, card.suffix].filter(Boolean).join(' '), (card.types ?? []).join('/')].filter(Boolean).join(' · ');
}

const pricesOf = (tcg) => Object.fromEntries(Object.entries(tcg).filter(([, v]) => v && typeof v === 'object').map(([k, v]) => [k, v.marketPrice ?? v.midPrice ?? null]));
const productOf = (tcg) => Object.values(tcg).find((v) => v && typeof v === 'object' && v.productId)?.productId;

// A TCGdex card → the fields of a binder pocket.
export function draft(card, released = '') {
  const tcg = card.pricing?.tcgplayer ?? {};
  const product = productOf(tcg);
  // Pictures live at assets.tcgdex.net/en/<series>/<set>/<number>; TCGdex's own page
  // for the card follows the same path.
  const path = card.image?.split('/en/')[1] ?? '';
  return {
    game: 'pokemon',
    scryfallId: card.id, // the card's id at its source (TCGdex here)
    oracleId: '',
    name: card.name,
    setCode: card.set?.id ?? '',
    setName: card.set?.name ?? '',
    collectorNumber: card.localId ?? '',
    releaseYear: released.slice(0, 4),
    rarity: card.rarity ?? '',
    variant: styleOf(card.rarity),
    finishes: finishesOf(card, tcg),
    imageUrl: card.image ? `${card.image}/high.webp` : '',
    typeLine: typeLine(card),
    manaCost: '',
    scryfallUri: path ? `https://www.tcgdex.net/database/${path}` : '',
    tcgplayerUrl: product ? `https://www.tcgplayer.com/product/${product}` : '',
    prices: pricesOf(tcg),
  };
}

// Full cards for a list of ids → drafts, newest set first (then by number).
async function drafts(ids, onProgress) {
  const cards = (await eachAtOnce(ids, fullCard, onProgress)).filter(Boolean);
  const order = await orderOf();
  const sets = [...new Set(cards.map((c) => c.set?.id).filter(Boolean))];
  await eachAtOnce(sets, releaseOf);
  const num = (c) => parseInt(c.localId, 10) || 0;
  cards.sort((a, b) => (order.get(b.set?.id) ?? -1) - (order.get(a.set?.id) ?? -1) || num(a) - num(b));
  return cards.map((c) => draft(c, dates[c.set?.id] ?? ''));
}

// ---- Looking cards up ----------------------------------------------------------------
// Card names containing what you've typed (names starting with it first).
const nameCache = new Map();
export async function cardNames(prefix) {
  const q = prefix.trim();
  if (q.length < 2) return [];
  const key = q.toLowerCase();
  if (!nameCache.has(key)) nameCache.set(key, Promise.all([call(`/cards?name=${encodeURIComponent(q)}`), allSets()]).then(([list]) => [...new Set(paper(list).map((c) => c.name))]).catch((err) => { nameCache.delete(key); throw err; }));
  const names = await nameCache.get(key);
  return names.slice().sort((a, b) => (b.toLowerCase().startsWith(key) - a.toLowerCase().startsWith(key)) || a.length - b.length || a.localeCompare(b)).slice(0, 20);
}

// Every printing of exactly this name, newest first: every set, and every special version
// (illustration rares, full arts, promos …).
export async function printingsOf(name, onProgress) {
  const [found] = await Promise.all([call(`/cards?name=${encodeURIComponent(`eq:${name}`)}`), allSets()]);
  const list = paper(found);
  return drafts(list.map((c) => c.id), onProgress);
}

// Typing anything else and pressing Enter: every card whose name contains it (the newest
// `max` of them). Returns { cards, total }.
export async function search(text, { max = 120 } = {}, onProgress) {
  const [found, order] = await Promise.all([call(`/cards?name=${encodeURIComponent(text.trim())}`), orderOf()]);
  const list = paper(found);
  const newest = list.slice().sort((a, b) => (order.get(setOfCard(b.id)) ?? -1) - (order.get(setOfCard(a.id)) ?? -1)).slice(0, max);
  return { cards: await drafts(newest.map((c) => c.id), onProgress), total: list.length };
}

// Every card in a set, in number order.
export async function setCards(code, onProgress) {
  const set = await call(`/sets/${encodeURIComponent(code)}`);
  if (!set) return { cards: [], total: 0 };
  dates[code] = set.releaseDate ?? ''; keepDates();
  const cards = await drafts((set.cards ?? []).map((c) => c.id), onProgress);
  const num = (c) => [parseInt(c.collectorNumber, 10) || 99999, c.collectorNumber];
  cards.sort((a, b) => num(a)[0] - num(b)[0] || num(a)[1].localeCompare(num(b)[1]));
  return { cards, total: cards.length };
}

// ---- Prices -----------------------------------------------------------------------------
// Today's prices (and picture and TCGplayer link) for these cards: Map(id → fields).
export async function latest(ids, onProgress) {
  cardCache.clear(); // fresh prices, not the ones from earlier in this visit
  const cards = await eachAtOnce(ids, fullCard, onProgress);
  const found = new Map();
  for (const card of cards) {
    if (!card) continue;
    const d = draft(card);
    found.set(card.id, { prices: d.prices, imageUrl: d.imageUrl, tcgplayerUrl: d.tcgplayerUrl, finishes: d.finishes });
  }
  return found;
}
