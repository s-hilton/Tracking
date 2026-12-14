// Fixed lists for The Manavault: Magic: The Gathering and Pokémon.

// The games. A binder holds one game's cards; the graded case can hold both.
//   source  where its cards, sets, pictures, and TCGplayer prices come from
export const GAMES = {
  mtg: { name: 'Magic', long: 'Magic: The Gathering', short: 'MTG', source: 'Scryfall' },
  pokemon: { name: 'Pokémon', long: 'Pokémon', short: 'PKMN', source: 'TCGdex' },
};
// A binder's or card's game ('' from before Pokémon = Magic).
export const gameOf = (x) => (x?.game === 'pokemon' ? 'pokemon' : 'mtg');

// Finishes. Magic: non-foil, foil, etched. Pokémon: TCGplayer's printings (normal, holo,
// reverse holo, and the 1st Edition and Unlimited versions of old cards).
export const FINISHES = {
  nonfoil: 'Non-foil', foil: 'Foil', etched: 'Etched foil',
  normal: 'Normal', holofoil: 'Holo', 'reverse-holofoil': 'Reverse holo',
  '1st-edition-normal': '1st Edition', '1st-edition-holofoil': '1st Edition holo',
  'unlimited-normal': 'Unlimited', 'unlimited-holofoil': 'Unlimited holo',
};
export const GAME_FINISHES = {
  mtg: ['nonfoil', 'foil', 'etched'],
  pokemon: ['normal', 'holofoil', 'reverse-holofoil', '1st-edition-normal', '1st-edition-holofoil', 'unlimited-normal', 'unlimited-holofoil'],
};
export const finishesOf = (game) => Object.fromEntries(GAME_FINISHES[game === 'pokemon' ? 'pokemon' : 'mtg'].map((f) => [f, FINISHES[f]]));
export const finishName = (f) => FINISHES[f] ?? f.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
// Foils and holos shimmer.
// Foil, etched, holo, and reverse holo shine; non-foil and normal don't ("nonfoil" contains "foil", so it's checked first).
export const isShiny = (finish) => Boolean(finish) && finish !== 'nonfoil' && /foil|etched/.test(finish);

export const GRADING = { raw: 'Raw', submitted: 'Sent to grade', graded: 'Graded' };
export const GRADERS = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG'];

// A raw card's condition (TCGplayer's scale).
export const CONDITIONS = { NM: 'Near mint', LP: 'Lightly played', MP: 'Moderately played', HP: 'Heavily played', DMG: 'Damaged' };

export const RARITIES = { common: 'C', uncommon: 'U', rare: 'R', mythic: 'M', special: 'S', bonus: 'B' };
// Pokémon rarities are spelled out ("Special illustration rare"): a short form for the
// spreadsheet's R column, else the initials.
const POKEMON_RARITY = {
  Common: 'C', Uncommon: 'U', Rare: 'R', 'Rare Holo': 'RH', 'Holo Rare': 'RH', 'Double rare': 'RR', 'Ultra Rare': 'UR', 'Illustration rare': 'IR',
  'Special illustration rare': 'SIR', 'Hyper rare': 'HR', 'Secret Rare': 'SR', 'ACE SPEC Rare': 'ACE', Promo: 'P', None: '', 'Shiny rare': 'SHR', 'Shiny Ultra Rare': 'SUR',
};
export const rarityShort = (r) => RARITIES[r] ?? POKEMON_RARITY[r] ?? (r ? r.split(/\s+/).map((w) => w[0]).join('').toUpperCase() : '');

// Binder colours (leatherette).
export const BINDER_COLORS = ['#1f2937', '#7f1d1d', '#1e3a8a', '#166534', '#4c1d95', '#9a3412', '#115e59', '#831843', '#a16207', '#3f3f46'];
export const binderColor = (binder) => binder.color || BINDER_COLORS[(binder.name?.length ?? 0) % BINDER_COLORS.length];

// Binders per shelf in the room.
export const PER_SHELF = 10;

// Common binder layouts: [rows, cols, name].
export const GRIDS = [[2, 2, '4-pocket'], [3, 3, '9-pocket'], [4, 3, '12-pocket'], [3, 4, '12-pocket (landscape)'], [4, 4, '16-pocket'], [1, 1, 'Toploader / 1-pocket']];

// Prices older than this get a "refresh card prices" to-do on the sticky note.
export const PRICE_STALE_DAYS = 7;
