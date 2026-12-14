// Where each game's cards come from: Scryfall for Magic, TCGdex for Pokémon. Both modules
// offer the same functions (cardNames, printingsOf, search, findSets, setCards, stylesOf,
// latest), so the finder, the card editor, and the ledger just ask for the game's source.
import * as scryfall from './scryfall.js';
import * as pokemon from './pokemon.js';
import { gameOf, GAMES } from './config.js';
import { slots, saveSlots, priceFor } from './data.js';
import { loadSetting, saveSetting, onSetting } from '../../synced.js';

export const sourceFor = (game) => (gameOf({ game }) === 'pokemon' ? pokemon : scryfall);
export const sourceName = (game) => GAMES[gameOf({ game })].source;

// ---- Languages -----------------------------------------------------------------------
// Which language each game's lookups use ('en', 'ja' …, or 'all'). Synced, so it's the same
// on every device.
const LANG_KEY = 'cards:lang';
const applyLangs = (saved) => { scryfall.setLanguage(saved?.mtg ?? 'en'); pokemon.setLanguage(saved?.pokemon ?? 'en'); };
applyLangs(loadSetting(LANG_KEY, {}));
onSetting(LANG_KEY, applyLangs);
export const languageOf = (game) => sourceFor(game).getLanguage();
export function setLanguageFor(game, lang) {
  sourceFor(game).setLanguage(lang);
  saveSetting(LANG_KEY, { ...loadSetting(LANG_KEY, {}), [gameOf({ game })]: sourceFor(game).getLanguage() });
}
// "JA", "FR" … for a card that isn't in English.
export const langTag = (x) => (x?.lang && x.lang !== 'en' ? x.lang.toUpperCase() : '');

// ---- Prices ------------------------------------------------------------------------
let running = false;
export const refreshing = () => running;

// Today's TCGplayer market prices for every card, from each game's source. Prices you
// typed in yourself are left alone.
export async function refreshPrices(onProgress = () => {}) {
  if (running) return { updated: 0 };
  running = true;
  try {
    const list = slots.all().filter((s) => s.scryfallId);
    const changed = [];
    for (const game of Object.keys(GAMES)) {
      const mine = list.filter((s) => gameOf(s) === game);
      const ids = [...new Set(mine.map((s) => s.scryfallId))];
      if (!ids.length) continue;
      const found = await sourceFor(game).latest(ids, (done, total) => onProgress(`${GAMES[game].name} prices… ${done} of ${total}`));
      for (const s of mine) {
        const card = found.get(s.scryfallId);
        if (!card) continue;
        changed.push({
          ...s,
          prices: card.prices,
          pricesAt: Date.now(),
          marketPrice: s.marketManual ? s.marketPrice : priceFor(card.prices, s.finish),
          imageUrl: s.imageUrl || card.imageUrl,
          tcgplayerUrl: card.tcgplayerUrl || s.tcgplayerUrl,
          ...(card.finishes ? { finishes: card.finishes } : {}),
        });
      }
    }
    saveSlots(changed);
    return { updated: changed.length };
  } finally {
    running = false;
  }
}
