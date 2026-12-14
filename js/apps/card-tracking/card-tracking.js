// The Manavault (app id card-tracking): Magic cards kept in binders on the shelves of a card room.
// Self-contained: this folder + supabase/migrations/*_card_binders.sql.
//
//   config.js     finishes, grading, binder colours
//   data.js       synced tables (binders, slots), duplicates, totals, ordering
//   scryfall.js   Magic: names, printings, Scryfall searches, TCGplayer market prices
//   pokemon.js    Pokémon: the same from TCGdex
//   sources.js    picks Scryfall or TCGdex by game; refreshes prices for both
//   shelves.js    the room: shelves of binders; make, rename, reorder, delete binders
//   binder.js     inside a binder: pages of pockets (grey until owned), the card editor
//                 (copies stacked in one pocket each get their own details)
//   graded.js     the graded case: every graded card, from binders and the case
//   finder.js     adding cards (a name → its printings, a search, or a set's checklist)
//   sheet.js      the spreadsheet, for one binder or every binder
//   deals.js      the ledger: sales, trades, and buys (profit and loss; binders update to match)
//   textures.js   the room's wood, wallpaper, leather, and felt (drawn as SVG)
//   parts.js      panels, fields, and the card picture
import { h, loadStyles } from '../../ui.js';
import { loadSetting as load, saveSetting as save } from '../../synced.js';
import { STORES, deals, pricesStale, pendingDeals } from './data.js';
import { onIntent } from '../../intents.js';
import { ledgerView, editDeal, markDone, KINDS } from './deals.js';
import { room } from './shelves.js';
import { binderView } from './binder.js';
import { gradedView } from './graded.js';
import { allView, wireHoverImages } from './sheet.js';
import { applyTextures } from './textures.js';
import { refreshPrices, refreshing } from './sources.js';

loadStyles(new URL('./card-tracking.css', import.meta.url));

// Let the desktop (sticky note) know when anything changes.
let badgeTimer;
const announce = () => { clearTimeout(badgeTimer); badgeTimer = setTimeout(() => window.dispatchEvent(new Event('badges-changed')), 300); };
STORES.forEach((store) => store.subscribe(announce));

export default {
  id: 'card-tracking',
  name: 'The Manavault',
  icon: '🃏',
  color: '#3b2314',
  size: { w: 1100, h: 740 },

  // On the sticky note:
  //   - each sale, trade, or buy that's still waiting (not paid, or cards not here yet):
  //     tap to open it, tick when it's done (the cards that came in become owned)
  //   - refresh market prices when they're more than a week old (tick = refresh now)
  todos: () => {
    const items = pendingDeals().sort((a, b) => (a.date || '').localeCompare(b.date || '')).map((d) => {
      const days = d.date ? Math.floor((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(d.date)) / 86400000) : 0;
      const cards = d.cardsIn.reduce((n, c) => n + (Number(c.qty) || 0), 0);
      return {
        id: `cards-deal-${d.id}`,
        text: `Finish ${KINDS[d.kind]?.toLowerCase() ?? 'deal'}${d.who ? ` with ${d.who}` : ''}`,
        detail: [days > 0 ? `waiting ${days} day${days === 1 ? '' : 's'}` : 'waiting', cards ? `${cards} card${cards === 1 ? '' : 's'} to come` : ''].filter(Boolean).join(' · '),
        tone: days >= 14 ? 'overdue' : undefined,
        open: { deal: d.id },
        done: () => markDone({ note: '', refresh: () => {} }, d),
      };
    });
    const stale = pricesStale();
    if (stale.length && !refreshing()) items.push({
      id: 'cards-prices',
      text: 'Refresh card prices',
      detail: `${stale.length} card${stale.length === 1 ? '' : 's'} not priced in a week`,
      done: () => { refreshPrices().catch((err) => console.warn('Card price refresh failed', err)); },
    });
    return items;
  },

  mount(root) {
    const saved = load('cards:ui2', {});
    const state = {
      view: ['binder', 'sheet', 'deals', 'graded'].includes(saved.view) ? saved.view : 'room',
      binderId: saved.binderId ?? '',
      layout: saved.layout ?? 'pages',
      sheets: Object.fromEntries(Object.entries(saved.sheets ?? {}).map(([k, v]) => [k, { ...v, query: '', limit: null }])),
      selected: new Set(),
      dealBinder: saved.dealBinder,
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
        ctx.dexChecked = null; // a Pokédex binder checks for new Pokémon each time it's opened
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
      save('cards:ui2', { view: state.view, binderId: state.binderId, layout: state.layout, sheets: state.sheets, dealBinder: state.dealBinder });
      // Keep the cursor in the same cell (spreadsheet) or box across redraws.
      const active = document.activeElement;
      const cell = content.contains(active) ? active.dataset?.cell : null;
      const caret = cell && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
      const scroll = content.scrollTop;
      const wrap = content.querySelector('.ct-sheet-wrap');
      const sideways = wrap?.scrollLeft ?? 0;
      content.replaceChildren(state.view === 'binder' ? binderView(ctx) : state.view === 'sheet' ? allView(ctx) : state.view === 'deals' ? ledgerView(ctx) : state.view === 'graded' ? gradedView(ctx) : room(ctx));
      fitSheet();
      content.scrollTop = scroll;
      const newWrap = content.querySelector('.ct-sheet-wrap');
      if (newWrap) newWrap.scrollLeft = sideways;
      if (cell) {
        const el = content.querySelector(`[data-cell="${CSS.escape(cell)}"]`);
        el?.focus({ preventScroll: true });
        if (el && caret) try { el.setSelectionRange(...caret); } catch { /* not a text box */ }
      }
    }

    // Size spreadsheets to the window, less the sticky top bar and whatever sits under the
    // table (totals, "show more"), so the table never slides under the top bar and its
    // frozen headings are always in view while the rows scroll.
    function fitSheet() {
      const wrap = content.querySelector('.ct-sheet-wrap, .ct-ledger .ct-table-wrap');
      if (!wrap) return;
      const head = content.querySelector('.ct-head')?.offsetHeight ?? 0;
      const below = content.scrollHeight - content.scrollTop - (wrap.getBoundingClientRect().bottom - content.getBoundingClientRect().top);
      app.style.setProperty('--sheet-h', `${Math.max(240, content.clientHeight - head - below - 12)}px`);
    }
    const sizer = new ResizeObserver(fitSheet);
    sizer.observe(content);

    let frame = 0;
    const scheduleRender = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(render); };
    const unsubscribes = STORES.map((store) => store.subscribe(scheduleRender));

    applyTextures(app);
    wireHoverImages(app);
    app.append(content);
    root.append(app);
    render();

    // The sticky note opens a waiting deal.
    const offIntent = onIntent('card-tracking', (intent) => {
      const d = intent?.deal && deals.get(intent.deal);
      if (!d) return;
      app.querySelectorAll('.ct-overlay').forEach((o) => o.remove());
      ctx.go('deals');
      editDeal(ctx, d);
    });

    return () => {
      offIntent();
      sizer.disconnect();
      cancelAnimationFrame(frame);
      unsubscribes.forEach((off) => off());
    };
  },
};
