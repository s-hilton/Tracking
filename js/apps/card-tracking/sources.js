// Where card data and prices come from.
//
//   Scryfall (Magic)          exact printings, images, and TCGplayer market prices (Scryfall's usd prices
//                             are TCGplayer's). Free, no key, called straight from the browser.
//   Pokémon TCG API           exact printings, images, and TCGplayer market prices per finish. Free, no key.
//   Mana Pool (Magic)         ┐ through the `card-prices` Supabase Edge Function (supabase/functions/card-prices),
//   eBay (graded cards)       ┘ because eBay needs secret keys and Mana Pool's price list is one big file.
//
// Every printing found is turned into a "draft": the fields of a card item (see blankItem in data.js).
import { getClient, currentUser } from '../../cloud.js';
import { items, saveItems, isGraded, gradeLabel } from './data.js';
import { FINISHES } from './config.js';

const SCRYFALL = 'https://api.scryfall.com';
const PTCG = 'https://api.pokemontcg.io/v2';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const n = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// Scryfall asks for no more than ~10 requests a second.
let lastScryfall = 0;
async function scryfall(path, init) {
  const gap = 110 - (Date.now() - lastScryfall);
  if (gap > 0) await wait(gap);
  lastScryfall = Date.now();
  const res = await fetch(`${SCRYFALL}${path}`, { ...init, headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Scryfall said ${res.status}`);
  return res.json();
}

async function ptcg(path) {
  const res = await fetch(`${PTCG}${path}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Pokémon TCG API said ${res.status}`);
  return res.json();
}

// ---- Magic (Scryfall) ------------------------------------------------------------
// A printing's "variant" from Scryfall's frame details: Borderless, Showcase, Extended art, ...
function mtgVariant(card) {
  const bits = [];
  if (card.border_color === 'borderless') bits.push('Borderless');
  const fx = card.frame_effects ?? [];
  if (fx.includes('showcase')) bits.push('Showcase');
  if (fx.includes('extendedart')) bits.push('Extended art');
  if (fx.includes('inverted')) bits.push('Inverted');
  if (fx.includes('etched')) bits.push('Etched');
  const promo = card.promo_types ?? [];
  for (const [key, label] of [['serialized', 'Serialized'], ['textured', 'Textured foil'], ['galaxyfoil', 'Galaxy foil'], ['surgefoil', 'Surge foil'], ['halofoil', 'Halo foil'], ['confettifoil', 'Confetti foil'], ['raisedfoil', 'Raised foil'], ['stepandcompleat', 'Step-and-compleat foil'], ['oilslick', 'Oil slick'], ['prerelease', 'Prerelease'], ['buyabox', 'Buy-a-box'], ['boosterfun', ''], ['japanshowcase', 'Japan showcase']]) {
    if (promo.includes(key) && label) bits.push(label);
  }
  if (card.full_art && !bits.includes('Borderless')) bits.push('Full art');
  return bits.join(', ');
}

// Type, colours and mana value, for search and grouping (double-faced cards: the front).
const mtgFacts = (card) => {
  const face = card.card_faces?.[0] ?? {};
  return {
    typeLine: card.type_line ?? face.type_line ?? '',
    colors: (card.colors ?? face.colors ?? []).join(''),
    manaCost: card.mana_cost ?? face.mana_cost ?? '',
    cmc: n(card.cmc),
  };
};
export const FACT_KEYS = ['typeLine', 'colors', 'manaCost', 'cmc', 'rarity'];

const mtgImage = (card) => card.image_uris?.normal ?? card.card_faces?.[0]?.image_uris?.normal ?? '';

export function draftFromScryfall(card) {
  const finishes = card.finishes?.length ? card.finishes : ['nonfoil'];
  return {
    game: 'mtg',
    name: card.name,
    setCode: card.set ?? '',
    setName: card.set_name ?? '',
    releaseYear: (card.released_at ?? '').slice(0, 4),
    collectorNumber: card.collector_number ?? '',
    rarity: card.rarity ?? '',
    finish: finishes[0],
    finishes,
    variant: mtgVariant(card),
    language: card.lang ?? 'en',
    ...mtgFacts(card),
    scryfallId: card.id,
    tcgplayerId: card.tcgplayer_id ? String(card.tcgplayer_id) : '',
    imageUrl: mtgImage(card),
    prices: {
      tcgplayer: { nonfoil: n(card.prices?.usd), foil: n(card.prices?.usd_foil), etched: n(card.prices?.usd_etched) },
      links: { tcgplayer: card.purchase_uris?.tcgplayer ?? '', scryfall: card.scryfall_uri ?? '' },
    },
    pricesAt: Date.now(),
  };
}

// "Sol Ring", "mh3 123" or "mh3/123".
async function searchMtg(query) {
  const exact = query.match(/^([a-z0-9]{2,6})\s*[/#\s]\s*([a-z0-9★-]+)$/i);
  if (exact) {
    const card = await scryfall(`/cards/${encodeURIComponent(exact[1].toLowerCase())}/${encodeURIComponent(exact[2].toLowerCase())}`);
    if (card) return [draftFromScryfall(card)];
  }
  const q = `!"${query.replace(/"/g, '')}" include:extras`;
  let found = await scryfall(`/cards/search?unique=prints&order=released&dir=desc&q=${encodeURIComponent(q)}`);
  if (!found) found = await scryfall(`/cards/search?unique=prints&order=released&dir=desc&q=${encodeURIComponent(query)}`);
  return (found?.data ?? []).slice(0, 120).map(draftFromScryfall);
}

// Names for the quick-add box.
export async function cardNames(game, prefix) {
  if (prefix.trim().length < 2) return [];
  if (game === 'mtg') return mtgNames(prefix);
  const q = `name:"${prefix.replace(/["*]/g, '').trim()}*"`;
  const res = await ptcg(`/cards?q=${encodeURIComponent(q)}&select=name&pageSize=60&orderBy=name`);
  return [...new Set((res?.data ?? []).map((c) => c.name))].slice(0, 20);
}

// Every printing of exactly this card name, newest first.
export async function printingsOf(game, name) {
  if (game === 'pokemon') {
    const res = await ptcg(`/cards?q=${encodeURIComponent(`name:"${name.replace(/"/g, '')}"`)}&orderBy=-set.releaseDate&pageSize=250`);
    return (res?.data ?? []).map(draftFromPtcg);
  }
  const found = await scryfall(`/cards/search?unique=prints&order=released&dir=desc&q=${encodeURIComponent(`!"${name.replace(/"/g, '')}" include:extras`)}`);
  return (found?.data ?? []).map(draftFromScryfall);
}

export async function mtgNames(prefix) {
  if (prefix.trim().length < 2) return [];
  const res = await scryfall(`/cards/autocomplete?q=${encodeURIComponent(prefix)}`);
  return res?.data ?? [];
}

// Look up many printings at once (Moxfield import): [{ set, number } | { id } | { name }] → drafts (null = not found).
export async function lookupMtg(identifiers, onProgress = () => {}) {
  const out = [];
  for (let i = 0; i < identifiers.length; i += 75) {
    const batch = identifiers.slice(i, i + 75).map((x) => {
      if (x.id) return { id: x.id };
      if (x.set && x.number) return { set: x.set.toLowerCase(), collector_number: String(x.number) };
      return x.set ? { name: x.name, set: x.set.toLowerCase() } : { name: x.name };
    });
    const res = await scryfall('/cards/collection', { method: 'POST', body: JSON.stringify({ identifiers: batch }) });
    const cards = res?.data ?? [];
    // Results come back in order, minus the ones not found: match them up again.
    const key = (c) => [c.id, `${c.set}|${c.collector_number}`, c.name.toLowerCase(), c.name.split(' // ')[0].toLowerCase()];
    const byKey = new Map(cards.flatMap((c) => key(c).map((k) => [k, c])));
    for (const ident of batch) {
      const card = byKey.get(ident.id) ?? byKey.get(`${ident.set}|${ident.collector_number}`) ?? byKey.get(ident.name?.toLowerCase()) ?? byKey.get(ident.name?.split(' // ')[0].toLowerCase());
      out.push(card ? draftFromScryfall(card) : null);
    }
    onProgress(Math.min(i + 75, identifiers.length), identifiers.length);
  }
  return out;
}

// ---- Pokémon (Pokémon TCG API) ----------------------------------------------------
export function draftFromPtcg(card) {
  const prices = card.tcgplayer?.prices ?? {};
  const finishes = Object.keys(prices).filter((k) => FINISHES.pokemon[k]);
  return {
    game: 'pokemon',
    name: card.name,
    setCode: card.set?.ptcgoCode || card.set?.id || '',
    setName: card.set?.name ?? '',
    releaseYear: (card.set?.releaseDate ?? '').slice(0, 4),
    collectorNumber: card.set?.printedTotal ? `${card.number}/${card.set.printedTotal}` : card.number ?? '',
    rarity: card.rarity ?? '',
    finish: finishes[0] ?? 'normal',
    finishes: finishes.length ? finishes : ['normal'],
    variant: '',
    language: 'en',
    typeLine: [card.supertype, (card.subtypes ?? []).join(' ')].filter(Boolean).join(' — '),
    colors: (card.types ?? []).join(' '),
    manaCost: '',
    cmc: null,
    ptcgId: card.id,
    imageUrl: card.images?.large ?? card.images?.small ?? '',
    prices: {
      tcgplayer: Object.fromEntries(Object.entries(prices).map(([k, p]) => [k, n(p?.market) ?? n(p?.mid)])),
      links: { tcgplayer: card.tcgplayer?.url ?? '' },
    },
    pricesAt: Date.now(),
  };
}

// "Charizard", "charizard base", "4/102" or "charizard 4/102".
async function searchPokemon(query) {
  const clean = query.replace(/["()]/g, ' ').trim();
  const num = clean.match(/(\S+)\s*\/\s*(\d+)\s*$/);
  const words = (num ? clean.slice(0, num.index) : clean).trim();
  const parts = [];
  if (words) parts.push(`name:"${words}*"`);
  if (num) parts.push(`number:${num[1]}`, `set.printedTotal:${num[2]}`);
  if (!parts.length) return [];
  const res = await ptcg(`/cards?q=${encodeURIComponent(parts.join(' '))}&orderBy=-set.releaseDate&pageSize=120`);
  return (res?.data ?? []).map(draftFromPtcg);
}

// ---- Search -------------------------------------------------------------------------
export const searchPrintings = (game, query) => (game === 'pokemon' ? searchPokemon(query) : searchMtg(query));

// ---- Links for checking prices by hand ------------------------------------------------
const searchQuery = (item) => [item.name, item.setName, item.collectorNumber?.split('/')[0], item.variant, gradeLabel(item)].filter(Boolean).join(' ');
export function priceLinks(item) {
  const q = encodeURIComponent(searchQuery(item));
  const plain = encodeURIComponent(item.name ?? '');
  return {
    tcgplayer: item.prices?.links?.tcgplayer
      || (item.tcgplayerId ? `https://www.tcgplayer.com/product/${item.tcgplayerId}` : `https://www.tcgplayer.com/search/${item.game === 'pokemon' ? 'pokemon' : 'magic'}/product?q=${plain}`),
    manapool: item.game === 'mtg' ? `https://manapool.com/search?q=${plain}` : '',
    ebaySold: `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1`,
    scryfall: item.prices?.links?.scryfall ?? '',
  };
}

// ---- Mana Pool + eBay (Edge Function) -------------------------------------------------
async function edge(body) {
  const client = await getClient();
  if (!client || !currentUser()) throw new Error('Sign in to get Mana Pool and eBay prices.');
  const { data, error } = await client.functions.invoke('card-prices', { body });
  if (error) throw new Error(error.message || 'Price service unavailable');
  if (data?.error) throw new Error(data.error);
  return data;
}

// eBay: active listings for a graded card (median asking price).
export async function ebayPrice(item) {
  const query = searchQuery(item);
  const data = await edge({ action: 'ebay', query });
  return { median: n(data.median), low: n(data.low), high: n(data.high), count: data.count ?? 0, query, at: Date.now(), listings: (data.items ?? []).slice(0, 5) };
}

// ---- Refresh every price ------------------------------------------------------------------
let running = null;
export const refreshing = () => Boolean(running);

// Updates prices for every card (collection and wantlist). onProgress(text).
// Resolves to { updated, notes: [...] } — notes say what couldn't be reached.
export function refreshAllPrices(onProgress = () => {}) {
  running ??= (async () => {
    const all = items.all();
    const updates = new Map(); // id -> prices
    const facts = new Map(); // id -> { typeLine, colors, ... } for cards added before these were kept
    const notes = [];
    const learn = (item, d) => { if (!item.typeLine && d.typeLine) facts.set(item.id, Object.fromEntries(FACT_KEYS.map((k) => [k, d[k] ?? item[k]]))); };
    const patch = (item, key, value) => {
      const prev = updates.get(item.id) ?? { ...item.prices };
      prev[key] = value;
      updates.set(item.id, prev);
    };

    // Magic: Scryfall (TCGplayer market), 75 at a time.
    const mtg = all.filter((i) => i.game === 'mtg' && i.scryfallId);
    const ids = [...new Set(mtg.map((i) => i.scryfallId))];
    const byId = new Map();
    try {
      for (let i = 0; i < ids.length; i += 75) {
        onProgress(`Magic prices ${i}/${ids.length}…`);
        const res = await scryfall('/cards/collection', { method: 'POST', body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map((id) => ({ id })) }) });
        (res?.data ?? []).forEach((c) => byId.set(c.id, draftFromScryfall(c)));
      }
      mtg.forEach((item) => { const d = byId.get(item.scryfallId); if (d) { patch(item, 'tcgplayer', d.prices.tcgplayer); patch(item, 'links', d.prices.links); learn(item, d); } });
    } catch (err) { notes.push(`Scryfall: ${err.message}`); }

    // Pokémon: the Pokémon TCG API, 40 ids per request.
    const pk = all.filter((i) => i.game === 'pokemon' && i.ptcgId);
    const pkIds = [...new Set(pk.map((i) => i.ptcgId))];
    const byPk = new Map();
    try {
      for (let i = 0; i < pkIds.length; i += 40) {
        onProgress(`Pokémon prices ${i}/${pkIds.length}…`);
        const q = pkIds.slice(i, i + 40).map((id) => `id:"${id}"`).join(' OR ');
        const res = await ptcg(`/cards?q=${encodeURIComponent(q)}&pageSize=250`);
        (res?.data ?? []).forEach((c) => byPk.set(c.id, draftFromPtcg(c)));
      }
      pk.forEach((item) => { const d = byPk.get(item.ptcgId); if (d) { patch(item, 'tcgplayer', d.prices.tcgplayer); patch(item, 'links', d.prices.links); learn(item, d); } });
    } catch (err) { notes.push(`Pokémon TCG API: ${err.message}`); }

    // Mana Pool (Magic) and eBay (graded), through the Edge Function when signed in.
    if (currentUser()) {
      try {
        if (ids.length) {
          onProgress('Mana Pool prices…');
          const data = await edge({ action: 'manapool', ids });
          mtg.forEach((item) => { const p = data.prices?.[item.scryfallId]; if (p) patch(item, 'manapool', p); });
        }
      } catch (err) { notes.push(`Mana Pool: ${err.message}`); }
      const graded = all.filter(isGraded);
      for (const [index, item] of graded.entries()) {
        onProgress(`eBay graded prices ${index}/${graded.length}…`);
        try { patch(item, 'ebay', await ebayPrice(item)); } catch (err) { notes.push(`eBay: ${err.message}`); break; }
      }
    } else if (all.some((i) => i.game === 'mtg' || isGraded(i))) {
      notes.push('Sign in to also get Mana Pool and eBay (graded) prices.');
    }

    const now = Date.now();
    const changed = all.filter((i) => updates.has(i.id)).map((i) => ({ ...i, ...facts.get(i.id), prices: updates.get(i.id), pricesAt: now }));
    saveItems(changed);
    return { updated: changed.length, notes };
  })().finally(() => { running = null; });
  return running;
}

// Look up Pokémon cards from a list (Pokémon TCG Live export: "4 Pikachu ex SVI 57").
// [{ name, set, number }] → drafts (null = not found).
export async function lookupPokemon(lines, onProgress = () => {}) {
  const out = [];
  for (const [index, line] of lines.entries()) {
    const parts = [];
    if (line.set) parts.push(`(set.ptcgoCode:${line.set} OR set.id:${line.set.toLowerCase()})`);
    if (line.number) parts.push(`number:${line.number}`);
    if (!parts.length || !line.number) parts.push(`name:"${line.name.replace(/"/g, '')}"`);
    try {
      const res = await ptcg(`/cards?q=${encodeURIComponent(parts.join(' '))}&orderBy=-set.releaseDate&pageSize=1`);
      out.push(res?.data?.[0] ? draftFromPtcg(res.data[0]) : null);
    } catch {
      out.push(null);
    }
    onProgress(index + 1, lines.length);
  }
  return out;
}
