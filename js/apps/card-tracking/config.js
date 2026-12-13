// Fixed lists for Card Tracking (Magic only for now).

export const FINISHES = { nonfoil: 'Non-foil', foil: 'Foil', etched: 'Etched foil' };
export const isShiny = (finish) => finish === 'foil' || finish === 'etched';

export const GRADING = { raw: 'Raw', submitted: 'Sent to grade', graded: 'Graded' };
export const GRADERS = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG'];

export const RARITIES = { common: 'C', uncommon: 'U', rare: 'R', mythic: 'M', special: 'S', bonus: 'B' };

// Binder colours (leatherette).
export const BINDER_COLORS = ['#1f2937', '#7f1d1d', '#1e3a8a', '#166534', '#4c1d95', '#9a3412', '#115e59', '#831843', '#a16207', '#3f3f46'];
export const binderColor = (binder) => binder.color || BINDER_COLORS[(binder.name?.length ?? 0) % BINDER_COLORS.length];

// Pockets per binder page, and binders per shelf in the room.
export const PER_PAGE = 9;
export const PER_SHELF = 10;

// Prices older than this get a "refresh card prices" to-do on the sticky note.
export const PRICE_STALE_DAYS = 7;
