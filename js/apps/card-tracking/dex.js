// Pokédex binders: each pocket holds one Pokémon, in Pokédex order from binder.dexStart.
// Opening one asks TCGdex whether new Pokémon have come out, and fills every empty spot with a
// random card of that Pokémon (as a card you're looking for). Choose the exact card in its
// editor. When the Pokédex outgrows the binder, it can carry on in another binder.

import { h } from '../../ui.js';
import { binders, slotsIn, addToBinder, saveBinder, isDex, dexEnd, dexBinders, dexNo, gridOf, pocketsIn } from './data.js';
import * as pokemon from './pokemon.js';

// The binder that carries on after this one, if there is one.
const nextOf = (binder) => dexBinders().find((b) => b.dexStart === dexEnd(binder) + 1);

// Checked once each time a binder is opened (ctx.dexChecked is cleared on every ctx.go).
export function checkOnOpen(ctx, binder) {
  if (!isDex(binder) || ctx.dexChecked === binder.id) return;
  ctx.dexChecked = binder.id;
  sync(ctx, binder);
}

let running = null;
async function sync(ctx, binder) {
  if (running) return;
  running = binder.id;
  const say = (text) => { ctx.note = text; const el = ctx.host.querySelector('.ct-status'); if (el) el.textContent = text; };
  try {
    say('Checking for new Pokémon…');
    const before = pokemon.dexKnown();
    const size = await pokemon.dexSize();
    const fresh = binders.get(binder.id) ?? binder;
    const last = Math.min(dexEnd(fresh), size);
    const have = new Set(slotsIn(fresh.id).map((s) => s.dex).filter(Boolean));
    const need = [];
    for (let n = fresh.dexStart; n <= last; n += 1) if (!have.has(n)) need.push(n);
    const news = size > before ? `${size - before} new Pokémon in the Pokédex (now ${size}). ` : '';
    if (!need.length) { say(news); ctx.refresh(); return; }
    let added = 0;
    let missing = 0;
    await pokemon.dexFill(need, (n, card) => {
      if (!card) { missing += 1; return; }
      // Its own pocket if that's free, else the next empty one after it.
      addToBinder(fresh.id, [card], { place: 'at', start: n - fresh.dexStart });
      added += 1;
      if (added % gridOf(fresh).per === 0) ctx.refresh();
    }, (done, all) => say(`${news}Filling the Pokédex: ${done} of ${all}…`));
    say(`${news}Filled ${added} spot${added === 1 ? '' : 's'} with a card of each Pokémon. Click one to choose the exact card.${missing ? ` TCGdex has no cards yet for ${missing}.` : ''}`);
  } catch (err) {
    say(`Couldn't check the Pokédex on TCGdex: ${err.message}`);
  } finally {
    running = null;
    ctx.refresh();
  }
}

// Under the figures: which Pokémon this binder holds, and what to do when more don't fit.
export function dexBar(ctx, binder) {
  if (!isDex(binder)) return null;
  const size = pokemon.dexKnown();
  const end = dexEnd(binder);
  const next = nextOf(binder);
  const over = size - end;
  if (binder.dexStart > size) return h('div', { class: 'ct-dex-bar' }, h('span', {}, `Pokédex from ${dexNo(binder.dexStart)}: waiting for new Pokémon (the Pokédex has ${size} so far). Each time you open it, it checks for new ones.`));
  const range = h('span', {}, `Pokédex ${dexNo(binder.dexStart)}–${dexNo(Math.min(end, size))}`
    + (next ? `, carrying on in “${next.name}”.` : over > 0 ? '.' : ` (the whole Pokédex has ${size}).`));
  if (next || over <= 0) return h('div', { class: 'ct-dex-bar' }, range);
  const { per } = gridOf(binder);
  const morePages = Math.ceil((size - binder.dexStart + 1) / per);
  return h('div', { class: 'ct-dex-bar over', role: 'status' },
    range,
    h('span', {}, `${over} more Pokémon (${dexNo(end + 1)}–${dexNo(size)}) don't fit.`),
    h('button', { class: 'ct-btn small gold', onclick: () => {
      const made = saveBinder({
        name: nextName(binder.name), game: 'pokemon', color: binder.color, rows: binder.rows, cols: binder.cols,
        pages: binder.pages, firstRight: binder.firstRight, dexStart: end + 1,
      });
      ctx.go('binder', { binderId: made.id });
    } }, 'Continue in a new binder'),
    h('button', { class: 'ct-btn small', onclick: () => {
      saveBinder({ ...binder, pages: morePages });
      ctx.dexChecked = null;
      ctx.refresh();
    } }, `Add pages instead (${morePages} in all)`));
}

// "Pokédex" → "Pokédex 2", "Pokédex 2" → "Pokédex 3".
function nextName(name) {
  const m = /^(.*?)\s*(\d+)$/.exec(name);
  return m ? `${m[1]} ${Number(m[2]) + 1}` : `${name} 2`;
}

// For the new-binder form: where a new Pokédex binder starts (after the last one), and what fits.
export const nextDexStart = () => {
  const list = dexBinders();
  return list.length ? Math.max(...list.map(dexEnd)) + 1 : 1;
};
export function dexFits(draft) {
  const size = pokemon.dexKnown();
  const end = draft.dexStart + pocketsIn(draft) - 1;
  return end >= size
    ? `Holds ${dexNo(draft.dexStart)}–${dexNo(size)}, the rest of the Pokédex, with ${end - size} pocket${end - size === 1 ? '' : 's'} to spare for new Pokémon.`
    : `Holds ${dexNo(draft.dexStart)}–${dexNo(end)}. The other ${size - end} can carry on in another binder.`;
}
