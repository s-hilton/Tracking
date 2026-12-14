// Pokémon cards from TCGdex (api.tcgdex.net): names, every printing of a card, sets,
// pictures, and market prices, in every language TCGdex has (English, Japanese, French,
// German, Korean, Chinese …). Free, no key, called straight from the browser. Same
// functions as scryfall.js, so the rest of the app doesn't mind which game.
//
// TCGdex lists give only a card's id, number, name, and picture, so the full card (its
// set, rarity, printings, and prices) is fetched for each one, a few at a time.
//
// Languages: each language has its own sets and cards. A card's id is TCGdex's id, with
// the language in front for anything but English ("ja:SV2a-025", "fr:sv03.5-025"), so
// an English and a French copy of a card are different cards here, as they are in a
// binder. setLanguage('all') looks in every language at once.
//
// Prices: TCGplayer's market price (in dollars) where TCGplayer sells the card; otherwise
// (Japanese, Korean, and Chinese cards, and some European ones) Cardmarket's trend price,
// turned from euros into dollars at the current rate (the European Central Bank's, via
// frankfurter.dev), fetched again every time prices are refreshed.
import { GAME_FINISHES } from './config.js';

const BASE = 'https://api.tcgdex.net/v2';
const AT_ONCE = 8;

// Languages TCGdex has, English first, then by how many sets each has.
export const LANGUAGES = {
  en: 'English', ja: 'Japanese (日本語)', fr: 'French (Français)', it: 'Italian (Italiano)', de: 'German (Deutsch)',
  es: 'Spanish (Español)', pt: 'Portuguese (Português)', 'zh-tw': 'Chinese, traditional (繁體中文)', ko: 'Korean (한국어)',
  th: 'Thai (ไทย)', id: 'Indonesian (Bahasa Indonesia)', 'zh-cn': 'Chinese, simplified (简体中文)', 'es-mx': 'Spanish, Mexico',
  'pt-br': 'Portuguese, Brazil', ru: 'Russian (Русский)', nl: 'Dutch (Nederlands)', pl: 'Polish (Polski)',
};
export const langShort = (lang) => (lang && lang !== 'en' ? lang.toUpperCase() : '');
let language = 'en'; // which language lookups use; 'all' = every one
export const getLanguage = () => language;
export const setLanguage = (lang) => { language = lang === 'all' || LANGUAGES[lang] ? lang : 'en'; };
const languages = () => (language === 'all' ? Object.keys(LANGUAGES) : [language]);

// "ja:SV2a-025" ⇄ ['ja', 'SV2a-025']; English ids have no prefix.
const keyOf = (lang, id) => (lang === 'en' ? id : `${lang}:${id}`);
const splitKey = (key) => { const m = /^([a-z]{2}(?:-[a-z]{2})?):(.+)$/.exec(key); return m && LANGUAGES[m[1]] ? [m[1], m[2]] : ['en', key]; };

async function call(lang, path) {
  const res = await fetch(`${BASE}/${lang}${path}`, { headers: { Accept: 'application/json' } });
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
const fullCard = (key) => {
  if (!cardCache.has(key)) {
    const [lang, id] = splitKey(key);
    cardCache.set(key, call(lang, `/cards/${encodeURIComponent(id)}`).then((card) => (card ? { ...card, lang } : null)).catch((err) => { cardCache.delete(key); throw err; }));
  }
  return cardCache.get(key);
};

// ---- Euros to dollars -----------------------------------------------------------------
// The current rate is fetched every time prices are refreshed (fresh = true); searches
// reuse one from the last few minutes. If the rate can't be had, the last one known is used.
const RATE_KEY = 'webtop:cards:eur-usd';
const RATE_FOR = 10 * 60000;
let rateAsk = null;
async function eurToUsd({ fresh = false } = {}) {
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(RATE_KEY) ?? 'null'); } catch { /* ask again */ }
  if (!fresh && kept?.rate && Date.now() - kept.at < RATE_FOR) return kept.rate;
  rateAsk ??= (async () => {
    for (const url of ['https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD', 'https://api.frankfurter.app/latest?from=EUR&to=USD']) {
      try {
        const res = await fetch(url);
        const rate = res.ok ? (await res.json())?.rates?.USD : null;
        if (rate > 0) { try { localStorage.setItem(RATE_KEY, JSON.stringify({ at: Date.now(), rate })); } catch { /* fine */ } return rate; }
      } catch { /* try the next */ }
    }
    return kept?.rate ?? null; // yesterday's rate beats none
  })().finally(() => { rateAsk = null; });
  return rateAsk;
}

// ---- Sets ------------------------------------------------------------------------------
// Every set in a language, oldest first (TCGdex lists them in release order). Fetched
// once a day and kept on this device. Release dates come from each set's own page.
const setsKey = (lang) => `webtop:cards:pokemon-sets:${lang}`;
const DATES_KEY = 'webtop:cards:pokemon-set-dates';
const setCache = new Map(); // lang → sets
const dates = (() => { try { return JSON.parse(localStorage.getItem(DATES_KEY) ?? '{}'); } catch { return {}; } })();
const keepDates = () => { try { localStorage.setItem(DATES_KEY, JSON.stringify(dates)); } catch { /* storage full: fine */ } };

// TCGdex also lists Pokémon TCG Pocket, a phone game whose cards aren't printed: those
// sets are left out everywhere.
const digital = new Map(); // lang → Set of set ids
const setOfCard = (id) => id.slice(0, id.lastIndexOf('-'));
const paper = (lang, briefs) => (briefs ?? []).filter((c) => !digital.get(lang)?.has(setOfCard(c.id)) && !c.image?.includes('/tcgp/'));

export async function allSets(lang = 'en') {
  if (setCache.has(lang)) return setCache.get(lang);
  try {
    const kept = JSON.parse(localStorage.getItem(setsKey(lang)) ?? 'null');
    if (kept && Date.now() - kept.at < 86400000 && kept.digital) { digital.set(lang, new Set(kept.digital)); setCache.set(lang, kept.sets); return kept.sets; }
  } catch { /* fetch fresh */ }
  const [all, pocket] = await Promise.all([call(lang, '/sets'), call(lang, '/series/tcgp').catch(() => null)]);
  const pocketIds = new Set((pocket?.sets ?? []).map((s) => s.id));
  digital.set(lang, pocketIds);
  const sets = (all ?? []).filter((s) => !pocketIds.has(s.id)).map((s, order) => {
    const code = keyOf(lang, s.id);
    return { code, lang, name: s.name, order, count: s.cardCount?.total ?? 0, icon: s.symbol ? `${s.symbol}.png` : '', year: (dates[code] ?? '').slice(0, 4), released: dates[code] ?? '' };
  });
  try { localStorage.setItem(setsKey(lang), JSON.stringify({ at: Date.now(), sets, digital: [...pocketIds] })); } catch { /* storage full: fine */ }
  setCache.set(lang, sets);
  return sets;
}
// A set's release date ("2023-09-22"), from its page the first time.
async function releaseOf(code) {
  if (dates[code] != null) return dates[code];
  const [lang, id] = splitKey(code);
  const set = await call(lang, `/sets/${encodeURIComponent(id)}`).catch(() => null);
  dates[code] = set?.releaseDate ?? '';
  keepDates();
  return dates[code];
}
const orderOf = async (lang) => new Map((await allSets(lang)).map((s) => [s.code, s.order]));

// Sets whose name or code matches what you typed, newest first (exact code first).
export async function findSets(text) {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const lists = await Promise.all(languages().map((lang) => allSets(lang).catch(() => [])));
  const idOf = (s) => splitKey(s.code)[1].toLowerCase();
  const found = lists.flat()
    .filter((s) => idOf(s) === q || words.every((w) => s.name.toLowerCase().includes(w)))
    .sort((a, b) => (idOf(b) === q) - (idOf(a) === q) || (b.lang === 'en') - (a.lang === 'en') || b.order - a.order)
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
// (Other languages name the everyday ones in their own words.)
const PLAIN = new Set(['Common', 'Uncommon', 'Rare', 'Rare Holo', 'Holo Rare', 'None', 'Promo', '',
  'Commune', 'Peu Commune', 'Häufig', 'Nicht so häufig', 'Selten', 'Comune', 'Non Comune', 'Rara', 'Común', 'Poco común', 'Comum', 'Incomum']);
const styleOf = (rarity) => (PLAIN.has(rarity ?? '') ? '' : (rarity ?? '').replace(/^./, (c) => c.toUpperCase()));
export const stylesOf = (printing) => (printing.variant ? [printing.variant] : ['Regular']);

// "Pokémon · Basic · Lightning", "Trainer · Supporter": in the card's own language.
function typeLine(card) {
  if (card.hp || card.types?.length) return [card.category, [card.stage, card.suffix].filter(Boolean).join(' '), (card.types ?? []).join('/')].filter(Boolean).join(' · ');
  return [card.category, card.trainerType ?? card.energyType].filter(Boolean).join(' · ');
}

const isHolo = (finish) => finish !== 'normal' && !finish.endsWith('-normal');
// Prices by printing: TCGplayer's (dollars), or else Cardmarket's (euros → dollars).
function pricesOf(card, tcg, finishes, rate) {
  const fromTcg = Object.fromEntries(Object.entries(tcg).filter(([, v]) => v && typeof v === 'object').map(([k, v]) => [k, v.marketPrice ?? v.midPrice ?? null]));
  if (Object.values(fromTcg).some((v) => v != null)) return fromTcg;
  const cm = card.pricing?.cardmarket;
  if (!cm || !rate) return fromTcg;
  const usd = (eur) => (eur > 0 ? Math.round(eur * rate * 100) / 100 : null);
  // Cardmarket gives 0 where it has no figure, so 0 falls through to the next one.
  return Object.fromEntries(finishes.map((f) => [f, isHolo(f) ? usd(cm['trend-holo'] || cm['avg-holo'] || cm.trend || cm.avg) : usd(cm.trend || cm.avg)]));
}
const productOf = (tcg) => Object.values(tcg).find((v) => v && typeof v === 'object' && v.productId)?.productId;

// A TCGdex card → the fields of a binder pocket.
export function draft(card, released = '', rate = null) {
  const lang = card.lang ?? 'en';
  const tcg = card.pricing?.tcgplayer ?? {};
  const product = productOf(tcg);
  const finishes = finishesOf(card, tcg);
  // Pictures live at assets.tcgdex.net/<lang>/<series>/<set>/<number>; TCGdex's own page
  // for the card follows the same path.
  const path = card.image?.split(`/${lang}/`)[1] ?? '';
  return {
    game: 'pokemon',
    lang,
    scryfallId: keyOf(lang, card.id), // the card's id at its source (TCGdex here)
    oracleId: '',
    name: card.name,
    setCode: card.set?.id ?? '',
    setName: card.set?.name ?? '',
    collectorNumber: card.localId ?? '',
    releaseYear: released.slice(0, 4),
    rarity: card.rarity ?? '',
    variant: styleOf(card.rarity),
    finishes,
    imageUrl: card.image ? `${card.image}/high.webp` : '',
    typeLine: typeLine(card),
    manaCost: '',
    scryfallUri: path ? `https://www.tcgdex.net/database/${path}` : '',
    tcgplayerUrl: product ? `https://www.tcgplayer.com/product/${product}` : '',
    prices: pricesOf(card, tcg, finishes, rate),
  };
}

// Full cards for a list of keys → drafts, newest first (then by number).
async function drafts(keys, onProgress) {
  const [cards, rate] = await Promise.all([eachAtOnce(keys, fullCard, onProgress), eurToUsd()]);
  const found = cards.filter(Boolean);
  const setKey = (c) => keyOf(c.lang, c.set?.id ?? '');
  await eachAtOnce([...new Set(found.map(setKey))], releaseOf);
  const num = (c) => parseInt(c.localId, 10) || 0;
  found.sort((a, b) => (dates[setKey(b)] ?? '').localeCompare(dates[setKey(a)] ?? '') || (a.lang === 'en' ? 0 : 1) - (b.lang === 'en' ? 0 : 1) || num(a) - num(b));
  return found.map((c) => draft(c, dates[setKey(c)] ?? '', rate));
}

// Cards in each language whose name matches (ask = 'Pikachu' or 'eq:Pikachu') → [lang, brief].
async function named(ask) {
  const lists = await Promise.all(languages().map(async (lang) => {
    const [list] = await Promise.all([call(lang, `/cards?name=${encodeURIComponent(ask)}`).catch(() => []), allSets(lang).catch(() => [])]);
    return paper(lang, list).map((c) => [lang, c]);
  }));
  return lists.flat();
}

// ---- Looking cards up ----------------------------------------------------------------
// Card names containing what you've typed (names starting with it first).
const nameCache = new Map();
export async function cardNames(prefix) {
  const q = prefix.trim();
  if (q.length < 2) return [];
  const key = `${language}|${q.toLowerCase()}`;
  if (!nameCache.has(key)) nameCache.set(key, named(q).then((list) => [...new Set(list.map(([, c]) => c.name))]).catch((err) => { nameCache.delete(key); throw err; }));
  const names = await nameCache.get(key);
  const low = q.toLowerCase();
  return names.slice().sort((a, b) => (b.toLowerCase().startsWith(low) - a.toLowerCase().startsWith(low)) || a.length - b.length || a.localeCompare(b)).slice(0, 20);
}

// Every printing of exactly this name, newest first: every set, and every special version
// (illustration rares, full arts, promos …), in the language you're looking in.
export async function printingsOf(name, onProgress) {
  const list = await named(`eq:${name}`);
  return drafts(list.map(([lang, c]) => keyOf(lang, c.id)), onProgress);
}

// Typing anything else and pressing Enter: every card whose name contains it (the newest
// `max` of them). Returns { cards, total }.
export async function search(text, { max = 120 } = {}, onProgress) {
  const list = await named(text.trim());
  const orders = new Map(await Promise.all([...new Set(list.map(([lang]) => lang))].map(async (lang) => [lang, await orderOf(lang)])));
  const rank = ([lang, c]) => orders.get(lang)?.get(keyOf(lang, setOfCard(c.id))) ?? -1;
  const newest = list.slice().sort((a, b) => rank(b) - rank(a)).slice(0, max);
  return { cards: await drafts(newest.map(([lang, c]) => keyOf(lang, c.id)), onProgress), total: list.length };
}

// Every card in a set, in number order.
export async function setCards(code, onProgress) {
  const [lang, id] = splitKey(code);
  const set = await call(lang, `/sets/${encodeURIComponent(id)}`);
  if (!set) return { cards: [], total: 0 };
  dates[code] = set.releaseDate ?? ''; keepDates();
  const cards = await drafts((set.cards ?? []).map((c) => keyOf(lang, c.id)), onProgress);
  const num = (c) => [parseInt(c.collectorNumber, 10) || 99999, c.collectorNumber];
  cards.sort((a, b) => num(a)[0] - num(b)[0] || num(a)[1].localeCompare(num(b)[1]));
  return { cards, total: cards.length };
}

// ---- Prices -----------------------------------------------------------------------------
// Today's prices (and picture and TCGplayer link) for these cards: Map(id → fields).
export async function latest(ids, onProgress) {
  cardCache.clear(); // fresh prices, not the ones from earlier in this visit
  const [cards, rate] = await Promise.all([eachAtOnce(ids, fullCard, onProgress), eurToUsd({ fresh: true })]);
  const found = new Map();
  cards.forEach((card, i) => {
    if (!card) return;
    const d = draft(card, '', rate);
    found.set(ids[i], { prices: d.prices, imageUrl: d.imageUrl, tcgplayerUrl: d.tcgplayerUrl, finishes: d.finishes });
  });
  return found;
}

// ---- Pokédex ------------------------------------------------------------------------------
// How many Pokémon the Pokédex has: the highest Pokédex number with cards. It's kept on this
// device, and each check asks TCGdex about the next few numbers, so new Pokémon show up as soon
// as their cards are out. TCGdex can't be asked for "everything above N", so it goes one by one.
const DEX_KEY = 'webtop:cards:pokedex-size';
const DEX_FLOOR = 1025; // Pecharunt, the last of Scarlet and Violet
export const dexKnown = () => {
  try { return Math.max(DEX_FLOOR, JSON.parse(localStorage.getItem(DEX_KEY) ?? '0') || 0); } catch { return DEX_FLOOR; }
};
let dexAsk = null;
export function dexSize() {
  dexAsk ??= (async () => {
    let size = dexKnown();
    // Two numbers in a row with no cards means we've reached the end.
    for (let n = size + 1, misses = 0; misses < 2; n += 1) {
      const list = await call('en', `/cards?dexId=eq:${n}`);
      if (list?.length) { size = n; misses = 0; } else misses += 1;
    }
    try { localStorage.setItem(DEX_KEY, JSON.stringify(size)); } catch { /* fine */ }
    return size;
  })().finally(() => { dexAsk = null; });
  return dexAsk;
}

// The printed cards of one Pokémon, by Pokédex number → [lang, brief].
async function dexBriefs(n, langs) {
  const lists = await Promise.all(langs.map(async (lang) => {
    const [list] = await Promise.all([call(lang, `/cards?dexId=eq:${n}`).catch(() => []), allSets(lang).catch(() => [])]);
    return paper(lang, list).map((c) => [lang, c]);
  }));
  return lists.flat();
}

// A random English card of each Pokémon, for filling a Pokédex binder: onCard(n, draft) as
// each arrives (draft is null when TCGdex has none for that number).
export async function dexFill(numbers, onCard, onProgress) {
  const rate = await eurToUsd();
  await eachAtOnce(numbers, async (n) => {
    const briefs = (await dexBriefs(n, ['en'])).filter(([, c]) => c.image);
    let card = null;
    // A few tries, in case a card's page is missing.
    for (let i = 0; i < 3 && !card && briefs.length; i += 1) {
      const [lang, c] = briefs[Math.floor(Math.random() * briefs.length)];
      card = await fullCard(keyOf(lang, c.id)).catch(() => null);
    }
    if (card) await releaseOf(keyOf('en', card.set?.id ?? ''));
    onCard(n, card ? { ...draft(card, dates[keyOf('en', card.set?.id ?? '')] ?? '', rate), dex: n } : null);
  }, onProgress);
}

// Every card of one Pokémon, in the languages you're looking in, newest first (for choosing
// the exact card for a Pokédex pocket).
export async function dexPrintings(n, onProgress) {
  const list = await dexBriefs(n, languages());
  return drafts(list.map(([lang, c]) => keyOf(lang, c.id)), onProgress);
}
