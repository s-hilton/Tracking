// Fixed lists for Card Tracking: games, finishes, conditions, graders, deck formats.

export const GAMES = {
  mtg: { label: 'Magic', short: 'MTG', icon: '🪄' },
  pokemon: { label: 'Pokémon', short: 'PKMN', icon: '⚡' },
};

// Finishes per game. For Pokémon the keys match the TCGplayer price keys that
// the Pokémon TCG API returns, so the right market price can be picked.
export const FINISHES = {
  mtg: { nonfoil: 'Non-foil', foil: 'Foil', etched: 'Etched foil' },
  pokemon: {
    normal: 'Normal',
    holofoil: 'Holo',
    reverseHolofoil: 'Reverse holo',
    '1stEditionHolofoil': '1st Edition holo',
    '1stEditionNormal': '1st Edition',
    unlimitedHolofoil: 'Unlimited holo',
  },
};
export const isShiny = (finish) => finish && !['nonfoil', 'normal', '1stEditionNormal'].includes(finish);

export const CONDITIONS = {
  NM: 'Near Mint',
  LP: 'Lightly Played',
  MP: 'Moderately Played',
  HP: 'Heavily Played',
  DMG: 'Damaged',
};

export const GRADERS = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG'];

export const LANGUAGES = {
  en: 'English', ja: 'Japanese', de: 'German', fr: 'French', it: 'Italian', es: 'Spanish',
  pt: 'Portuguese', ko: 'Korean', zhs: 'Chinese (Simplified)', zht: 'Chinese (Traditional)', ru: 'Russian', ph: 'Phyrexian',
};

// What sits on the shelves.
export const PLACE_KINDS = {
  deck: { label: 'Deck box', plural: 'Decks', shelf: 'Decks' },
  binder: { label: 'Binder', plural: 'Binders', shelf: 'Binders' },
  bulk: { label: 'Bulk box', plural: 'Bulk', shelf: 'Bulk' },
};

// Deck formats, the dividers on the Decks shelf.
export const FORMATS = {
  commander: { label: 'Commander', game: 'mtg' },
  standard: { label: 'Standard', game: 'mtg' },
  pioneer: { label: 'Pioneer', game: 'mtg' },
  modern: { label: 'Modern', game: 'mtg' },
  legacy: { label: 'Legacy', game: 'mtg' },
  vintage: { label: 'Vintage', game: 'mtg' },
  pauper: { label: 'Pauper', game: 'mtg' },
  cedh: { label: 'cEDH', game: 'mtg' },
  oathbreaker: { label: 'Oathbreaker', game: 'mtg' },
  cube: { label: 'Cube', game: 'mtg' },
  pokemon_standard: { label: 'Standard', game: 'pokemon' },
  pokemon_expanded: { label: 'Expanded', game: 'pokemon' },
  pokemon_unlimited: { label: 'Unlimited', game: 'pokemon' },
  pokemon_glc: { label: 'Gym Leader Challenge', game: 'pokemon' },
  other: { label: 'Other', game: '' },
};

// Colours offered for deck boxes and binders.
export const PLACE_COLORS = ['#7f1d1d', '#9a3412', '#a16207', '#166534', '#115e59', '#1e3a8a', '#4c1d95', '#831843', '#1f2937', '#e7e5e4'];
export const LIGHT_COLOR = PLACE_COLORS.at(-1);
// A place's colour: the one you picked, or a dark one chosen by its name.
export const placeColor = (place) => place.color || PLACE_COLORS[(place.name?.length ?? 0) % (PLACE_COLORS.length - 1)];

// Prices older than this get a "refresh prices" to-do on the sticky note.
export const PRICE_STALE_DAYS = 7;
