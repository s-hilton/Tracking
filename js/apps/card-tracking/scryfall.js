// Scryfall: card names, every printing of a card, Scryfall searches, and
// TCGplayer market prices (Scryfall's usd / usd_foil / usd_etched are TCGplayer's).
// Free, no key, called straight from the browser.
import { slots, saveSlots, priceFor } from './data.js';

const API = 'https://api.scryfall.com';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const n = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// Scryfall asks for no more than ~10 requests a second.
let last = 0;
async function call(path, init) {
  const gap = 110 - (Date.now() - last);
  if (gap > 0) await wait(gap);
  last = Date.now();
  const res = await fetch(path.startsWith('http') ? path : `${API}${path}`, { ...init, headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.details || `Scryfall said ${res.status}`);
  }
  return res.json();
}

// Borderless, Showcase, Extended art, special foils …
function variantOf(card) {
  const bits = [];
  if (card.border_color === 'borderless') bits.push('Borderless');
  const fx = card.frame_effects ?? [];
  if (fx.includes('showcase')) bits.push('Showcase');
  if (fx.includes('extendedart')) bits.push('Extended art');
  if (fx.includes('inverted')) bits.push('Inverted');
  const promo = card.promo_types ?? [];
  for (const [key, label] of [['serialized', 'Serialized'], ['textured', 'Textured foil'], ['galaxyfoil', 'Galaxy foil'], ['surgefoil', 'Surge foil'], ['halofoil', 'Halo foil'], ['confettifoil', 'Confetti foil'], ['raisedfoil', 'Raised foil'], ['stepandcompleat', 'Step-and-compleat'], ['oilslick', 'Oil slick'], ['prerelease', 'Prerelease'], ['buyabox', 'Buy-a-box'], ['japanshowcase', 'Japan showcase']]) {
    if (promo.includes(key)) bits.push(label);
  }
  if (card.full_art && !bits.includes('Borderless')) bits.push('Full art');
  return bits.join(', ');
}

const pricesOf = (card) => ({ nonfoil: n(card.prices?.usd), foil: n(card.prices?.usd_foil), etched: n(card.prices?.usd_etched) });

// A Scryfall card → the fields of a binder pocket.
export function draft(card) {
  const face = card.card_faces?.[0] ?? {};
  const finishes = card.finishes?.length ? card.finishes.filter((f) => ['nonfoil', 'foil', 'etched'].includes(f)) : ['nonfoil'];
  return {
    scryfallId: card.id,
    oracleId: card.oracle_id ?? face.oracle_id ?? '',
    name: card.name,
    setCode: card.set ?? '',
    setName: card.set_name ?? '',
    collectorNumber: card.collector_number ?? '',
    releaseYear: (card.released_at ?? '').slice(0, 4),
    rarity: card.rarity ?? '',
    variant: variantOf(card),
    finishes: finishes.length ? finishes : ['nonfoil'],
    imageUrl: card.image_uris?.normal ?? face.image_uris?.normal ?? '',
    typeLine: card.type_line ?? face.type_line ?? '',
    manaCost: card.mana_cost ?? face.mana_cost ?? '',
    scryfallUri: card.scryfall_uri ?? '',
    tcgplayerUrl: card.purchase_uris?.tcgplayer ?? '',
    prices: pricesOf(card),
  };
}

// Card names starting with what you've typed.
export async function cardNames(prefix) {
  if (prefix.trim().length < 2) return [];
  return (await call(`/cards/autocomplete?q=${encodeURIComponent(prefix)}`))?.data ?? [];
}

// Every printing of exactly this name, newest first.
export async function printingsOf(name) {
  const q = `!"${name.replace(/"/g, '')}" include:extras`;
  return ((await call(`/cards/search?unique=prints&order=released&dir=desc&q=${encodeURIComponent(q)}`))?.data ?? []).map(draft);
}

// Any Scryfall search (e.g. "e:dsk r:m", "t:dragon is:showcase"). Follows up to
// `maxPages` pages of 175. Returns { cards, total }.
export async function search(query, { maxPages = 4, unique = 'prints' } = {}) {
  let page = await call(`/cards/search?unique=${unique}&order=set&q=${encodeURIComponent(query)}`);
  const cards = [];
  let pages = 0;
  while (page) {
    cards.push(...page.data.map(draft));
    pages += 1;
    if (!page.has_more || pages >= maxPages) break;
    page = await call(page.next_page);
  }
  return { cards, total: page?.total_cards ?? cards.length };
}

// ---- Prices ----------------------------------------------------------------------
let running = false;
export const refreshing = () => running;

// Fetch today's prices for every card in every binder (75 cards a request).
// Prices you typed in yourself are left alone.
export async function refreshPrices(onProgress = () => {}) {
  if (running) return { updated: 0 };
  running = true;
  try {
    const list = slots.all().filter((s) => s.scryfallId);
    const ids = [...new Set(list.map((s) => s.scryfallId))];
    const found = new Map();
    for (let i = 0; i < ids.length; i += 75) {
      onProgress(`Getting prices… ${Math.min(i + 75, ids.length)} of ${ids.length}`);
      const res = await call('/cards/collection', { method: 'POST', body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map((id) => ({ id })) }) });
      for (const card of res?.data ?? []) found.set(card.id, card);
    }
    const changed = [];
    for (const s of list) {
      const card = found.get(s.scryfallId);
      if (!card) continue;
      const prices = pricesOf(card);
      changed.push({
        ...s,
        prices,
        pricesAt: Date.now(),
        marketPrice: s.marketManual ? s.marketPrice : priceFor(prices, s.finish),
        imageUrl: s.imageUrl || draft(card).imageUrl,
        tcgplayerUrl: card.purchase_uris?.tcgplayer ?? s.tcgplayerUrl,
      });
    }
    saveSlots(changed);
    return { updated: changed.length };
  } finally {
    running = false;
  }
}
