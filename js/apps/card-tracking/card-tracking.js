// Card Tracking: Pokémon and Magic cards, kept in a room with shelves.
// Self-contained: this folder + supabase/migrations/*_card_tracking.sql
// + supabase/functions/card-prices (Mana Pool and eBay prices).
//
//   config.js       games, finishes, conditions, graders, deck formats
//   data.js         synced tables (places, items, deals), values, totals, sticky-note lists
//   sources.js      Scryfall, Pokémon TCG API, and the card-prices Edge Function
//   photos.js       photos of your own cards (private storage bucket)
//   room.js         the room: display cabinet, wantlist note, ledger book, and the
//                   Decks (by format), Binders and Bulk shelves
//   collection.js   inside the cabinet: collection / wantlist / ledger tabs, totals, filters
//   card-editor.js  one card: exact printing, details, prices, photo, where the copies are
//   ledger.js       buys, sells and trades with profit/loss
//   import.js       the importer: Moxfield (and other sites') CSVs or a pasted list, check & fix, import
//   formats.js      reading those CSV/text formats; Moxfield CSV and text export
//   quickadd.js     the Moxfield-style "type a name, pick the printing, Enter" add box
//   query.js        search keywords (t:creature c:ur usd>5 is:foil in:"trade binder" …)
//   textures.js     the room's wood, wallpaper, leather, felt and cardboard (drawn as SVG)
//   parts.js        shared panels, fields and the card picture
import { h, loadStyles } from '../../ui.js';
import { onIntent } from '../../intents.js';
import { load, save } from '../../storage.js';
import { STORES, wantDeals, pricesStale, valueOf, money, items } from './data.js';
import { room } from './room.js';
import { cabinet, wireHoverImages } from './collection.js';
import { importer } from './import.js';
import { applyTextures } from './textures.js';
import { openCard } from './card-editor.js';
import { refreshAllPrices, refreshing } from './sources.js';

loadStyles(new URL('./card-tracking.css', import.meta.url));

// Let the desktop (sticky note, badge) know when anything changes.
let badgeTimer;
const announce = () => { clearTimeout(badgeTimer); badgeTimer = setTimeout(() => window.dispatchEvent(new Event('badges-changed')), 300); };
STORES.forEach((store) => store.subscribe(announce));

export default {
  id: 'card-tracking',
  name: 'Card Tracking',
  icon: '🃏',
  color: '#3b2314',
  size: { w: 1100, h: 740 },

  // Red number on the icon: wanted cards that are now at or under your price.
  badge: () => wantDeals().length,

  // On the sticky note: wanted cards at your price (tap to see it; tick = you
  // bought it, which opens the card so you can log it), and a price refresh when
  // prices are more than a week old (tick = refresh now).
  todos: () => {
    const list = wantDeals().map((item) => ({
      id: `cards-want:${item.id}`,
      text: `Buy ${item.name}`,
      detail: `${money(valueOf(item).value)} now · your price ${money(item.targetPrice)}`,
      tone: 'today',
      open: { item: item.id },
    }));
    const stale = pricesStale();
    if (stale.length && !refreshing()) {
      list.push({
        id: 'cards-prices',
        text: 'Refresh card prices',
        detail: `${stale.length} card${stale.length === 1 ? '' : 's'} not priced in a week`,
        done: () => { refreshAllPrices().catch((err) => console.warn('Card price refresh failed', err)); },
      });
    }
    return list;
  },

  reminder: () => {
    const n = wantDeals().length;
    return n ? `${n} card${n === 1 ? ' on your wantlist is' : 's on your wantlist are'} at or under your price.` : null;
  },

  mount(root) {
    const saved = load('cards:ui', {});
    const state = {
      view: saved.view === 'collection' ? 'collection' : 'room',
      group: saved.group ?? '',
      tab: saved.tab ?? 'owned',
      placeId: saved.placeId ?? '',
      game: saved.game ?? '',
      sort: saved.sort ?? 'value',
      layout: saved.layout ?? 'list',
      reverse: Boolean(saved.reverse),
      size: saved.size ?? 'm',
      query: '',
      selected: new Set(),
      limit: null,
    };
    const app = h('div', { class: 'app ct' });
    const content = h('div', { class: 'ct-content' });

    const ctx = {
      host: app,
      state,
      go(view, extra = {}) {
        Object.assign(state, { limit: null, selected: new Set() }, extra);
        state.view = view;
        render();
        content.scrollTop = 0;
      },
      refresh({ keepFocus = false } = {}) {
        const active = keepFocus ? document.activeElement : null;
        const caret = active?.selectionStart;
        render();
        if (active?.type === 'search') {
          const box = content.querySelector('input[type=search]');
          box?.focus();
          box?.setSelectionRange(caret, caret);
        }
      },
      afterPanel: () => { if (pending) render(); },
    };

    let pending = false;
    function render() {
      // Never redraw under an open panel; catch up when it closes.
      if (app.querySelector('.ct-overlay')) { pending = true; return; }
      pending = false;
      save('cards:ui', { view: state.view === 'import' ? 'collection' : state.view, tab: state.tab, placeId: state.placeId, game: state.game, sort: state.sort, layout: state.layout, group: state.group, reverse: state.reverse, size: state.size });
      const scroll = content.scrollTop;
      content.replaceChildren(state.view === 'room' ? room(ctx) : state.view === 'import' ? importer(ctx) : cabinet(ctx));
      content.scrollTop = scroll;
    }

    let frame = 0;
    const scheduleRender = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(render); };
    const unsubscribes = STORES.map((store) => store.subscribe(scheduleRender));
    window.addEventListener('cards-prefs', scheduleRender);

    // Opened from the sticky note: show that card.
    const offIntent = onIntent('card-tracking', (intent) => {
      const item = intent?.item && items.get(intent.item);
      if (!item) return;
      ctx.go('collection', { tab: item.status === 'want' ? 'want' : 'owned', placeId: '' });
      openCard(ctx, item);
    });

    applyTextures(app);
    wireHoverImages(app);
    app.append(content);
    root.append(app);
    render();

    return () => {
      offIntent();
      cancelAnimationFrame(frame);
      unsubscribes.forEach((off) => off());
      window.removeEventListener('cards-prefs', scheduleRender);
    };
  },
};
