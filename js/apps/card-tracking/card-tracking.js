// Card Tracking: Magic cards kept in binders on the shelves of a card room.
// Self-contained: this folder + supabase/migrations/*_card_binders.sql.
//
//   config.js     finishes, grading, binder colours
//   data.js       synced tables (binders, slots), duplicates, totals, ordering
//   scryfall.js   names, printings, Scryfall searches, TCGplayer market prices
//   shelves.js    the room: shelves of binders; make, rename, reorder, delete binders
//   binder.js     inside a binder: pages of pockets (grey until owned), the card editor
//   finder.js     adding cards with Scryfall (a name → its printings, or any search)
//   sheet.js      the spreadsheet, for one binder or every binder
//   textures.js   the room's wood, wallpaper, leather and felt (drawn as SVG)
//   parts.js      panels, fields and the card picture
import { h, loadStyles } from '../../ui.js';
import { load, save } from '../../storage.js';
import { STORES, pricesStale } from './data.js';
import { room } from './shelves.js';
import { binderView } from './binder.js';
import { allView, wireHoverImages } from './sheet.js';
import { applyTextures } from './textures.js';
import { refreshPrices, refreshing } from './scryfall.js';

loadStyles(new URL('./card-tracking.css', import.meta.url));

// Let the desktop (sticky note) know when anything changes.
let badgeTimer;
const announce = () => { clearTimeout(badgeTimer); badgeTimer = setTimeout(() => window.dispatchEvent(new Event('badges-changed')), 300); };
STORES.forEach((store) => store.subscribe(announce));

export default {
  id: 'card-tracking',
  name: 'Card Tracking',
  icon: '🃏',
  color: '#3b2314',
  size: { w: 1100, h: 740 },

  // On the sticky note: refresh market prices when they're more than a week old
  // (tick = refresh now). Nothing else in the app has a due date.
  todos: () => {
    const stale = pricesStale();
    if (!stale.length || refreshing()) return [];
    return [{
      id: 'cards-prices',
      text: 'Refresh card prices',
      detail: `${stale.length} card${stale.length === 1 ? '' : 's'} not priced in a week`,
      done: () => { refreshPrices().catch((err) => console.warn('Card price refresh failed', err)); },
    }];
  },

  mount(root) {
    const saved = load('cards:ui2', {});
    const state = {
      view: ['binder', 'sheet'].includes(saved.view) ? saved.view : 'room',
      binderId: saved.binderId ?? '',
      layout: saved.layout ?? 'pages',
      sheets: Object.fromEntries(Object.entries(saved.sheets ?? {}).map(([k, v]) => [k, { ...v, query: '', limit: null }])),
      selected: new Set(),
    };
    const app = h('div', { class: 'app ct' });
    const content = h('div', { class: 'ct-content' });

    const ctx = {
      host: app,
      state,
      go(view, extra = {}) {
        Object.assign(state, { selected: new Set() }, extra);
        Object.values(state.sheets).forEach((sh) => { sh.limit = null; });
        state.view = view;
        ctx.note = '';
        render();
        content.scrollTop = 0;
      },
      refresh: () => render(),
      afterPanel: () => { if (pending) render(); },
    };

    let pending = false;
    function render() {
      // Never redraw under an open panel; catch up when it closes.
      if (app.querySelector('.ct-overlay')) { pending = true; return; }
      pending = false;
      save('cards:ui2', { view: state.view, binderId: state.binderId, layout: state.layout, sheets: state.sheets });
      // Keep the cursor in the same cell (spreadsheet) or box across redraws.
      const active = document.activeElement;
      const cell = content.contains(active) ? active.dataset?.cell : null;
      const caret = cell && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
      const scroll = content.scrollTop;
      const wrap = content.querySelector('.ct-sheet-wrap');
      const sideways = wrap?.scrollLeft ?? 0;
      content.replaceChildren(state.view === 'binder' ? binderView(ctx) : state.view === 'sheet' ? allView(ctx) : room(ctx));
      content.scrollTop = scroll;
      const newWrap = content.querySelector('.ct-sheet-wrap');
      if (newWrap) newWrap.scrollLeft = sideways;
      if (cell) {
        const el = content.querySelector(`[data-cell="${CSS.escape(cell)}"]`);
        el?.focus({ preventScroll: true });
        if (el && caret) try { el.setSelectionRange(...caret); } catch { /* not a text box */ }
      }
    }

    let frame = 0;
    const scheduleRender = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(render); };
    const unsubscribes = STORES.map((store) => store.subscribe(scheduleRender));

    applyTextures(app);
    wireHoverImages(app);
    app.append(content);
    root.append(app);
    render();

    return () => {
      cancelAnimationFrame(frame);
      unsubscribes.forEach((off) => off());
    };
  },
};
