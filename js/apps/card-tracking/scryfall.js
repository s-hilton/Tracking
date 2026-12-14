// Scryfall: card names, every printing of a card, Scryfall searches, and
// TCGplayer market prices (Scryfall's usd / usd_foil / usd_etched are TCGplayer's).
// Free, no key, called straight from the browser. pokemon.js has the same functions for
// Pokémon; sources.js picks one by game.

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

// The art style of a printing: Borderless, Showcase, Extended art, Galaxy foil, Poster …
// Every special treatment Scryfall marks (frame effects and promo types) shows up, including
// ones new sets bring that aren't in these lists yet (they get a tidied-up name).
// No label means the regular version.
const FRAME_NAMES = {
  showcase: 'Showcase', extendedart: 'Extended art', inverted: 'Inverted', shatteredglass: 'Shattered glass',
  fullart: 'Full art', textless: 'Textless', etched: '',
};
// Frame effects that are about the rules or the card type, not the art style.
const FRAME_SKIP = new Set(['legendary', 'miracle', 'nyxtouched', 'draft', 'devoid', 'tombstone', 'colorshifted', 'companion', 'lesson', 'spree', 'enchantment', 'snow',
  'sunmoondfc', 'compasslanddfc', 'originpwdfc', 'mooneldrazidfc', 'waxingandwaningmoondfc', 'convertdfc', 'fandfc', 'upsidedowndfc', 'etched']);
const PROMO_NAMES = {
  serialized: 'Serialized', textured: 'Textured foil', galaxyfoil: 'Galaxy foil', surgefoil: 'Surge foil', halofoil: 'Halo foil', confettifoil: 'Confetti foil',
  raisedfoil: 'Raised foil', stepandcompleat: 'Step-and-compleat', oilslick: 'Oil slick', prerelease: 'Prerelease', buyabox: 'Buy-a-box', japanshowcase: 'Japan showcase',
  poster: 'Poster', neonink: 'Neon ink', ripplefoil: 'Ripple foil', fracturefoil: 'Fracture foil', manafoil: 'Mana foil', firstplacefoil: 'First-place foil',
  doublerainbow: 'Double rainbow', embossed: 'Embossed', invisibleink: 'Invisible ink', gilded: 'Gilded foil', silverfoil: 'Silver foil', rainbowfoil: 'Rainbow foil',
  cosmicfoil: 'Cosmic foil', singularityfoil: 'Singularity foil', dragonscalefoil: 'Dragonscale foil', chocobotrackfoil: 'Chocobo track foil', headliner: 'Headliner',
  concept: 'Concept art', thick: 'Thick', datestamped: 'Date stamped', promopack: 'Promo pack', bundle: 'Bundle', boxtopper: 'Box topper',
  stamped: 'Stamped', playerrewards: 'Player rewards', judgegift: 'Judge gift', fnm: 'FNM', release: 'Release', storechampionship: 'Store championship',
  duels: 'Duels', convention: 'Convention', resale: 'Resale', glossy: 'Glossy', scroll: 'Scroll', ampersand: 'Ampersand', dossier: 'Dossier', vault: 'Vault',
};
// Promo types every collector-booster card has, which say nothing about the art.
const PROMO_SKIP = new Set(['boosterfun', 'setpromo', 'startercollection', 'intropack', 'planeswalkerdeck', 'league', 'instore', 'event', 'universesbeyond', 'sldbonus']);
const tidy = (word) => word.replace(/foil$/, ' foil').replace(/^./, (c) => c.toUpperCase());

function variantOf(card) {
  const bits = [];
  const add = (label) => { if (label && !bits.includes(label)) bits.push(label); };
  if (card.border_color === 'borderless') add('Borderless');
  for (const fx of card.frame_effects ?? []) if (!FRAME_SKIP.has(fx)) add(FRAME_NAMES[fx] ?? tidy(fx));
  for (const promo of card.promo_types ?? []) if (!PROMO_SKIP.has(promo)) add(PROMO_NAMES[promo] ?? tidy(promo));
  if (card.full_art && !bits.includes('Borderless')) add('Full art');
  if (card.textless) add('Textless');
  return bits.join(', ');
}
// ---- Languages ------------------------------------------------------------------
// Scryfall has Magic cards in every language they were printed in. English is the
// default; another language (or 'all') adds lang: to every search, so names, printings,
// and sets come back in that language. (Scryfall's prices are mostly for English cards,
// so a card in another language often has none: type in your own.)
export const LANGUAGES = {
  en: 'English', ja: 'Japanese (日本語)', fr: 'French (Français)', de: 'German (Deutsch)', it: 'Italian (Italiano)',
  es: 'Spanish (Español)', pt: 'Portuguese (Português)', ko: 'Korean (한국어)', ru: 'Russian (Русский)',
  zhs: 'Chinese, simplified (简体中文)', zht: 'Chinese, traditional (繁體中文)', ph: 'Phyrexian',
};
let language = 'en';
export const getLanguage = () => language;
export const setLanguage = (lang) => { language = lang === 'all' || LANGUAGES[lang] ? lang : 'en'; };
const langFilter = () => (language === 'en' ? '' : language === 'all' ? ' lang:any' : ` lang:${language}`);
const multi = () => (language === 'en' ? '' : '&include_multilingual=true');

// The separate style tags in a printing's label ("Borderless, Galaxy foil" → two tags).
export const stylesOf = (printing) => (printing.variant ? printing.variant.split(', ') : ['Regular']);

const pricesOf = (card) => ({ nonfoil: n(card.prices?.usd), foil: n(card.prices?.usd_foil), etched: n(card.prices?.usd_etched) });

// A Scryfall card → the fields of a binder pocket.
export function draft(card) {
  const face = card.card_faces?.[0] ?? {};
  const finishes = card.finishes?.length ? card.finishes.filter((f) => ['nonfoil', 'foil', 'etched'].includes(f)) : ['nonfoil'];
  return {
    game: 'mtg',
    lang: card.lang && card.lang !== 'en' ? card.lang : '',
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
  return (await call(`/cards/autocomplete?q=${encodeURIComponent(prefix)}${multi()}`))?.data ?? [];
}

// Every printing of exactly this name, newest first: every set, and every art style in
// each set (regular, borderless, showcase, galaxy foil, poster …). Cards printed hundreds of
// times come in several pages; all of them are followed.
export async function printingsOf(name) {
  const clean = name.replace(/"/g, '');
  // In another language the name may be the printed one (ピカチュウ …), so match that too.
  const q = language === 'en' ? `!"${clean}" include:extras` : `(!"${clean}" or "${clean}") include:extras${langFilter()}`;
  let page = await call(`/cards/search?unique=prints&order=released&dir=desc${multi()}&q=${encodeURIComponent(q)}`);
  const cards = [];
  for (let pages = 0; page && pages < 8; pages += 1) {
    cards.push(...page.data.map(draft));
    page = page.has_more ? await call(page.next_page) : null;
  }
  return cards;
}

// Any Scryfall search (e.g. "e:dsk r:m", "t:dragon is:showcase"). Follows up to
// `maxPages` pages of 175. Returns { cards, total }.
export async function search(query, { maxPages = 4, unique = 'prints' } = {}) {
  const q = /\blang:/.test(query) ? query : `${query}${langFilter()}`;
  let page = await call(`/cards/search?unique=${unique}&order=set${multi()}&q=${encodeURIComponent(q)}`);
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
// Today's prices (and picture and TCGplayer link) for these cards, 75 a request:
// Map(id → fields).
export async function latest(ids, onProgress) {
  const found = new Map();
  for (let i = 0; i < ids.length; i += 75) {
    onProgress?.(Math.min(i + 75, ids.length), ids.length);
    const res = await call('/cards/collection', { method: 'POST', body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map((id) => ({ id })) }) });
    for (const card of res?.data ?? []) {
      const d = draft(card);
      found.set(card.id, { prices: d.prices, imageUrl: d.imageUrl, tcgplayerUrl: d.tcgplayerUrl });
    }
  }
  return found;
}

// ---- Sets --------------------------------------------------------------------------
// Every Magic set (name, code, year, size, icon). Fetched once a day and kept locally.
const SET_TYPES_HIDDEN = new Set(['token', 'memorabilia', 'minigame', 'alchemy', 'treasure_chest', 'vanguard']);
let setCache = null;
export async function allSets() {
  if (setCache) return setCache;
  try {
    const kept = JSON.parse(localStorage.getItem('webtop:cards:sets') ?? 'null');
    if (kept && Date.now() - kept.at < 86400000) return (setCache = kept.sets);
  } catch { /* fetch fresh */ }
  const res = await call('/sets');
  const sets = (res?.data ?? []).map((s) => ({
    code: s.code, name: s.name, year: (s.released_at ?? '').slice(0, 4), released: s.released_at ?? '', count: s.card_count ?? 0,
    type: s.set_type ?? '', icon: s.icon_svg_uri ?? '', digital: Boolean(s.digital), extra: SET_TYPES_HIDDEN.has(s.set_type), parent: s.parent_set_code ?? '',
  }));
  try { localStorage.setItem('webtop:cards:sets', JSON.stringify({ at: Date.now(), sets })); } catch { /* storage full: fine */ }
  return (setCache = sets);
}

// Sets whose name or code matches what you typed, newest first (exact code first).
export async function findSets(text, { extras = false } = {}) {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  return (await allSets())
    .filter((s) => (extras || (!s.digital && !s.extra)) && (s.code === q || words.every((w) => s.name.toLowerCase().includes(w))))
    .sort((a, b) => (b.code === q) - (a.code === q) || b.released.localeCompare(a.released))
    .slice(0, 40);
}

// Every card in a set, in collector-number order.
export async function setCards(code) {
  const { cards, total } = await search(`e:${code}`, { maxPages: 12 });
  const num = (c) => [parseInt(c.collectorNumber, 10) || 99999, c.collectorNumber];
  cards.sort((a, b) => num(a)[0] - num(b)[0] || num(a)[1].localeCompare(num(b)[1]));
  return { cards, total };
}
