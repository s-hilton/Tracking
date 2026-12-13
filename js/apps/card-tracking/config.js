// Fixed lists for Card Tracking (Magic only for now).

export const FINISHES = { nonfoil: 'Non-foil', foil: 'Foil', etched: 'Etched foil' };
export const isShiny = (finish) => finish === 'foil' || finish === 'etched';

export const GRADING = { raw: 'Raw', submitted: 'Sent to grade', graded: 'Graded' };
export const GRADERS = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG'];

// A raw card's condition (TCGplayer's scale).
export const CONDITIONS = { NM: 'Near mint', LP: 'Lightly played', MP: 'Moderately played', HP: 'Heavily played', DMG: 'Damaged' };
// What a raw card in each condition is worth, as a share of the near-mint market price.
// Scryfall only gives the near-mint price, so other conditions are worked out from it.
// These are the usual starting points; change them in any card's editor (synced).
export const CONDITION_SHARE = { NM: 1, LP: 0.85, MP: 0.7, HP: 0.5, DMG: 0.35 };

export const RARITIES = { common: 'C', uncommon: 'U', rare: 'R', mythic: 'M', special: 'S', bonus: 'B' };

// Binder colours (leatherette).
export const BINDER_COLORS = ['#1f2937', '#7f1d1d', '#1e3a8a', '#166534', '#4c1d95', '#9a3412', '#115e59', '#831843', '#a16207', '#3f3f46'];
export const binderColor = (binder) => binder.color || BINDER_COLORS[(binder.name?.length ?? 0) % BINDER_COLORS.length];

// Binders per shelf in the room.
export const PER_SHELF = 10;

// Common binder layouts: [rows, cols, name].
export const GRIDS = [[2, 2, '4-pocket'], [3, 3, '9-pocket'], [4, 3, '12-pocket'], [3, 4, '12-pocket (landscape)'], [4, 4, '16-pocket'], [1, 1, 'Toploader / 1-pocket']];

// Prices older than this get a "refresh card prices" to-do on the sticky note.
export const PRICE_STALE_DAYS = 7;
