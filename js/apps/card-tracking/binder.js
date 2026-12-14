// Inside a binder: add cards (Scryfall for Magic, TCGdex for Pokémon), flip through the pages, or see it as a spreadsheet.
// The pages are laid out like the real binder (its rows × columns, its number of pages,
// page 1 on the right or left). Cards you don't own yet are grey; they colour in once
// you own them. Drag a card onto another pocket to swap them, or into an empty pocket;
// click an empty pocket to add cards from there; click a card to edit it.
import { h } from '../../ui.js';
import { load, save } from '../../storage.js';
import { loadSetting, saveSetting } from '../../synced.js';
import { FINISHES, GRADING, GRADERS, CONDITIONS, GAMES, binderColor, isShiny, gameOf, finishesOf, finishName } from './config.js';
import {
  binders, slots, allBinders, slotsIn, totals, money, signedMoney, saveSlot, removeSlot, placeSlot,
  duplicates, twinsOf, deckNames, priceFor, outLine, overlaps, fixOverlaps, stackOf, addCopy, splitCopies, isCase, gradedCase, CASE_ID, gridOf, pocketMap, lastPocket, pageOf, pocketOnPage, positionOf, placeLabel, dexNo,
} from './data.js';
import { dexPrintings } from './pokemon.js';
import { finder } from './finder.js';
import { sheet } from './sheet.js';
import { panel, field, options, link, fill, cardFace, manaSymbols, photoButton, isOwnPhoto } from './parts.js';
import { editBinder } from './shelves.js';
import { editDeal } from './deals.js';
import { checkOnOpen, dexBar } from './dex.js';
import { refreshPrices, refreshing, sourceFor, sourceName, langTag } from './sources.js';

export function binderView(ctx) {
  const { state } = ctx;
  const binder = binders.get(state.binderId);
  if (!binder) { queueMicrotask(() => ctx.go('room')); return h('div'); }
  if (isCase(binder)) { queueMicrotask(() => ctx.go('graded')); return h('div'); }
  checkOnOpen(ctx, binder);
  const list = slotsIn(binder.id);
  const t = totals(list);
  const layout = state.layout === 'sheet' ? 'sheet' : 'pages';

  const shown = shownStats();
  const stat = (label, value, cls = '') => h('div', { class: `ct-stat ${cls}` }, h('span', {}, label), h('strong', {}, value));
  return h('div', { class: 'ct-inside', style: `--c:${binderColor(binder)}` },
    h('header', { class: 'ct-head' },
      h('div', { class: 'ct-head-title' },
        h('button', { class: 'ct-btn ghost', onclick: () => ctx.go('room') }, '← Shelves'),
        h('h1', {}, binder.name),
        h('button', { class: 'ct-link', onclick: () => editBinder(ctx, binder) }, 'Rename / settings'),
        h('div', { class: 'ct-head-actions' },
          h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'View' },
            h('button', { class: layout === 'pages' ? 'on' : '', 'aria-pressed': String(layout === 'pages'), onclick: () => { state.layout = 'pages'; ctx.refresh(); } }, '📖 Pages'),
            h('button', { class: layout === 'sheet' ? 'on' : '', 'aria-pressed': String(layout === 'sheet'), onclick: () => { state.layout = 'sheet'; ctx.refresh(); } }, '▦ Spreadsheet')),
          refreshButton(ctx))),
      h('p', { class: 'ct-status', 'aria-live': 'polite' }, ctx.note ?? '')),
    h('div', { class: 'ct-body' },
      // On a phone the add-cards box starts folded away, so the pages come first.
      h('details', {
        class: 'ct-finder-fold', open: state.finderOpen ?? !narrow(ctx),
        ontoggle: (e) => { state.finderOpen = e.currentTarget.open; },
      }, h('summary', {}, '＋ Add cards'), finder(ctx, binder)),
      h('div', { class: 'ct-stats' },
        stat('Cards', `${t.owned} / ${t.cards}`),
        stat('Complete', `${t.pct}%`),
        shown.value ? stat('Value (owned)', money(t.value)) : null,
        shown.paid ? stat('Paid (with shipping)', t.paidKnown ? money(t.paid) : '—') : null,
        shown.shipping ? stat('Shipping', money(t.shipping)) : null,
        shown.gain && t.gain != null ? stat('Gain', signedMoney(t.gain), t.gain >= 0 ? 'up' : 'down') : null,
        stat('To complete', money(t.toComplete)),
        statPicker(ctx, shown)),
      dexBar(ctx, binder),
      overlapNote(ctx, binder),
      layout === 'sheet' ? sheet(ctx, list, { binder }) : pages(ctx, binder, list)));
}

// Which money figures the binder stats show. One synced choice for every binder.
const STATS_KEY = 'cards:stats';
const TOGGLES = [['value', 'Value'], ['paid', 'Paid'], ['shipping', 'Shipping'], ['gain', 'Gain']];
const shownStats = () => ({ value: true, paid: true, shipping: true, gain: true, ...loadSetting(STATS_KEY, {}) });

function statPicker(ctx, shown) {
  const open = Boolean(ctx.state.statPick);
  return h('div', { class: `ct-stat-pick${open ? ' open' : ''}` },
    h('button', {
      class: 'ct-stat-pick-btn', 'aria-expanded': String(open), title: 'Choose which figures to show',
      onclick: () => { ctx.state.statPick = !open; ctx.refresh(); },
    }, open ? 'Done' : 'Show…'),
    open ? h('div', { class: 'ct-stat-pick-menu', role: 'group', 'aria-label': 'Figures to show' },
      TOGGLES.map(([key, label]) => h('label', {},
        h('input', {
          type: 'checkbox', checked: shown[key],
          onchange: (e) => { saveSetting(STATS_KEY, { ...shownStats(), [key]: e.currentTarget.checked }); ctx.refresh(); },
        }),
        label))) : null);
}

// Two cards in one pocket: offer to move the extras to the end.
function overlapNote(ctx, binder) {
  const extra = overlaps(binder.id);
  if (!extra.length) return null;
  return h('div', { class: 'ct-overlap', role: 'status' },
    h('span', {}, `${extra.length} card${extra.length === 1 ? ' shares a pocket' : 's share pockets'} with another card, so ${extra.length === 1 ? 'it' : 'they'} can't all show on the pages.`),
    h('button', { class: 'ct-btn small gold', onclick: () => { const n = fixOverlaps(binder.id); ctx.note = `Moved ${n} card${n === 1 ? '' : 's'} to empty pockets after the last card.`; ctx.refresh(); } }, 'Move them after the last card'));
}

// "↻ Prices": today's TCGplayer market prices for every card (from Scryfall and TCGdex).
export function refreshButton(ctx) {
  const btn = h('button', {
    class: 'ct-btn', disabled: refreshing(), title: 'Get today\'s TCGplayer market prices for every card (from Scryfall for Magic, TCGdex for Pokémon)',
    onclick: async () => {
      btn.disabled = true;
      const status = ctx.host.querySelector('.ct-status');
      try {
        const res = await refreshPrices((text) => { btn.textContent = text; });
        ctx.note = `Prices updated for ${res.updated} card${res.updated === 1 ? '' : 's'}.`;
      } catch (err) {
        ctx.note = `Couldn't get prices: ${err.message}`;
      }
      if (status) status.textContent = ctx.note;
      ctx.refresh();
    },
  }, refreshing() ? 'Getting prices…' : '↻ Prices');
  return btn;
}

const narrow = (ctx) => (ctx.host?.clientWidth || window.innerWidth) < 760;

// ---- Zoom ---------------------------------------------------------------------------
// The open binder can be zoomed: pinch with two fingers (or ctrl + scroll, or − / +), and
// drag or scroll to move around. "Fit" shows the whole spread in the window. The zoom is
// kept per device (a phone and a big screen want different sizes).
const ZOOM_KEY = 'cards:zoom';
let zoomPref = load(ZOOM_KEY, 'fit'); // 'fit' or a scale (1 = full size)
const clampZoom = (z) => Math.min(3, Math.max(0.25, z));

function zoomable(content) {
  const inner = h('div', { class: 'ct-zoom-inner' }, ...content);
  const box = h('div', { class: 'ct-zoombox' }, inner);
  const pct = h('button', { type: 'button', class: 'ct-zoom-pct', title: 'Back to full size', onclick: () => setZoom(1) });
  const bar = h('div', { class: 'ct-zoom', role: 'group', 'aria-label': 'Zoom' },
    h('button', { type: 'button', class: 'ct-btn small', 'aria-label': 'Zoom out', onclick: () => setZoom(cur / 1.25) }, '−'),
    pct,
    h('button', { type: 'button', class: 'ct-btn small', 'aria-label': 'Zoom in', onclick: () => setZoom(cur * 1.25) }, '+'),
    h('button', { type: 'button', class: 'ct-btn small', title: 'Show the whole spread', onclick: () => { zoomPref = 'fit'; save(ZOOM_KEY, zoomPref); apply(); } }, 'Fit'));
  let cur = 1;
  let natural = 0; // the spread's width at full size
  let naturalH = 0; // and height
  // Fit: the whole spread across the window's width and, when the window is short (a phone
  // on its side, an unfolded iPhone Duo), its height too, so both pages show at once.
  const fit = () => {
    const wide = (box.clientWidth - 2) / (natural || 1);
    const scroller = box.closest('.ct-content');
    const tall = scroller && innerHeight < 760 ? (scroller.clientHeight - 16) / (naturalH || 1) : Infinity;
    return Math.min(1, Math.max(0.25, Math.min(wide, tall)));
  };
  function apply() {
    // One spread's size at full size (with every page showing, the fit is still one spread tall).
    if (!natural) { inner.style.zoom = 1; natural = inner.offsetWidth; naturalH = (inner.firstElementChild ?? inner).offsetHeight; }
    const next = zoomPref === 'fit' ? fit() : clampZoom(zoomPref);
    // Only lay the pages out again when the zoom really changes.
    if (next !== cur || String(inner.style.zoom) !== String(next)) inner.style.zoom = next;
    cur = next;
    pct.textContent = `${Math.round(cur * 100)}%`;
    bar.classList.toggle('fitted', zoomPref === 'fit');
  }
  // Zoom keeping the point under (x, y) on the screen where it is.
  function setZoom(z, x, y) {
    const r = box.getBoundingClientRect();
    const ax = x ?? r.left + box.clientWidth / 2;
    const scroller = box.closest('.ct-content') ?? document.scrollingElement;
    const ay = y ?? (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
    const before = inner.getBoundingClientRect();
    const px = (ax - before.left) / cur;
    const py = (ay - before.top) / cur;
    zoomPref = clampZoom(z);
    save(ZOOM_KEY, zoomPref);
    apply();
    const after = inner.getBoundingClientRect();
    box.scrollLeft += after.left + px * cur - ax;
    scroller.scrollTop += after.top + py * cur - ay;
  }
  // Two fingers: pinch to zoom (one finger still scrolls, which moves you around). While the
  // fingers move, the spread is only magnified on screen (a transform, quick even with hundreds
  // of cards); when they lift, it's laid out afresh at the new size, around the same spot.
  // iPhone Safari's own pinch events (scale) are used where there are any, since they keep
  // coming even when the pinch starts during a scroll; touches work everywhere else.
  let pinch = null;
  const spread = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  const startPinch = (x, y) => {
    const r = inner.getBoundingClientRect();
    pinch = { z: cur, x, y, ox: x - r.left, oy: y - r.top, scale: 1 };
    inner.style.transformOrigin = `${pinch.ox / cur}px ${pinch.oy / cur}px`;
  };
  const movePinch = (scale) => {
    if (!pinch) return;
    pinch.scale = clampZoom(pinch.z * scale) / pinch.z;
    inner.style.transform = `scale(${pinch.scale})`;
  };
  const endPinch = () => {
    if (!pinch) return;
    const { z, scale, x, y } = pinch;
    pinch = null;
    inner.style.transform = '';
    inner.style.transformOrigin = '';
    if (Math.abs(scale - 1) > 0.01) setZoom(z * scale, x, y);
  };
  let gestures = false; // Safari's pinch events seen: let them drive
  box.addEventListener('gesturestart', (e) => { e.preventDefault(); gestures = true; startPinch(e.clientX, e.clientY); });
  box.addEventListener('gesturechange', (e) => { e.preventDefault(); movePinch(e.scale); });
  box.addEventListener('gestureend', (e) => { e.preventDefault(); endPinch(); });
  // The finger-move listener is only there while two fingers are down: a blocking listener
  // makes every one-finger scroll wait on the page.
  let touchFrom = 0;
  const onPinchMove = (e) => {
    if (!pinch || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    movePinch(spread(e.touches) / touchFrom);
  };
  box.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 2 || gestures) return;
    touchFrom = spread(e.touches);
    startPinch(...mid(e.touches));
    box.addEventListener('touchmove', onPinchMove, { passive: false });
  }, { passive: true });
  const touchDone = (e) => {
    if (gestures || e.touches.length >= 2) return;
    box.removeEventListener('touchmove', onPinchMove);
    endPinch();
  };
  box.addEventListener('touchend', touchDone);
  box.addEventListener('touchcancel', touchDone);
  // ctrl + scroll (and a trackpad pinch) zooms too.
  box.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(cur * Math.exp(-e.deltaY / 300), e.clientX, e.clientY); }, { passive: false });
  new ResizeObserver(() => { if (box.isConnected && zoomPref === 'fit') apply(); }).observe(box);
  requestAnimationFrame(() => { if (box.isConnected) apply(); });
  return { bar, box };
}

// ---- Pages -------------------------------------------------------------------------
const POCKET_WIDTH = { 1: 230, 2: 175, 3: 140, 4: 112, 5: 94, 6: 80, 7: 70, 8: 62 };

function pages(ctx, binder, list) {
  const { state } = ctx;
  const g = gridOf(binder);
  const map = pocketMap(binder.id);
  const totalPages = Math.max(g.pages, Math.ceil((lastPocket(binder.id) + 1) / g.per));
  // How the pages lie when the binder is open: [left, right]; 0 = the inside of a cover.
  const spreads = [];
  let p = 1;
  if (g.firstRight) { spreads.push([0, 1]); p = 2; }
  for (; p <= totalPages; p += 2) spreads.push([p, p + 1 <= totalPages ? p + 1 : 0]);
  state.spreads ??= {};
  const all = state.pageMode === 'all';
  const at = Math.min(state.spreads[binder.id] ?? 0, spreads.length - 1);
  const go = (i) => { state.spreads[binder.id] = Math.max(0, Math.min(i, spreads.length - 1)); ctx.refresh(); };
  const spreadOfPage = (page) => spreads.findIndex((sp) => sp.includes(page));
  const filled = (page) => { let n = 0; for (let k = 0; k < g.per; k += 1) if (map.has((page - 1) * g.per + k)) n += 1; return n; };
  const label = ([l, r]) => [l, r].filter(Boolean).join('–');

  // Hovering a dragged card over ‹ or › turns the page.
  const flipOnDrag = (d) => {
    let timer = 0;
    return {
      ondragenter: (e) => { if (e.dataTransfer.types.includes('text/x-slot')) timer = setTimeout(() => go(at + d), 450); },
      ondragover: (e) => { if (e.dataTransfer.types.includes('text/x-slot')) e.preventDefault(); },
      ondragleave: () => clearTimeout(timer),
      ondrop: () => clearTimeout(timer),
    };
  };
  const pageJump = h('input', {
    class: 'ct-input ct-mini', type: 'number', min: 1, max: totalPages, placeholder: 'Page', 'aria-label': 'Go to page',
    onkeydown: (e) => { if (e.key === 'Enter') { const i = spreadOfPage(Number(e.target.value)); if (i >= 0) go(i); } },
  });
  const nav = h('div', { class: 'ct-pagenav' },
    all ? h('span', { class: 'ct-dim' }, `${totalPages} page${totalPages === 1 ? "" : "s"} · ${g.rows} × ${g.cols} pockets`) : [
      h('button', { class: 'ct-btn', disabled: at <= 0, title: 'Previous pages', onclick: () => go(at - 1), ...flipOnDrag(-1) }, '‹'),
      h('strong', { class: 'ct-pagenav-label' }, `${spreads[at].filter(Boolean).length > 1 ? 'Pages' : 'Page'} ${label(spreads[at])} of ${totalPages}`),
      h('button', { class: 'ct-btn', disabled: at >= spreads.length - 1, title: 'Next pages', onclick: () => go(at + 1), ...flipOnDrag(1) }, '›'),
      pageJump],
    h('div', { class: 'ct-seg small ct-push', role: 'group', 'aria-label': 'Pages' },
      h('button', { class: all ? '' : 'on', onclick: () => { state.pageMode = 'flip'; ctx.refresh(); } }, 'Open binder'),
      h('button', { class: all ? 'on' : '', onclick: () => { state.pageMode = 'all'; ctx.refresh(); } }, 'All pages')),
    h('button', { class: 'ct-link small', onclick: () => editBinder(ctx, binder) }, `${g.rows}×${g.cols}, ${g.pages} page${g.pages === 1 ? "" : "s"}: change`));

  // Little page tabs: how full each page is; click to open there.
  const tabs = all ? null : h('div', { class: 'ct-pagetabs', role: 'tablist', 'aria-label': 'Pages' }, ...spreads.map((sp, i) => h('button', {
    class: `ct-pagetab${i === at ? ' on' : ''}`, role: 'tab', 'aria-selected': String(i === at), title: `Pages ${label(sp)}`,
    onclick: () => go(i), ...(i === at ? {} : { ondragenter: (e) => { if (e.dataTransfer.types.includes('text/x-slot')) setTimeout(() => go(i), 450); }, ondragover: (e) => e.preventDefault() }),
  }, ...sp.filter(Boolean).map((page) => h('i', { class: page > g.pages ? 'extra' : '', style: `--fill:${Math.round((filled(page) / g.per) * 100)}%` })))));

  const side = (page) => {
    if (!page) return h('div', { class: 'ct-cover' }, h('span', {}, binder.name));
    return h('div', { class: `ct-page${page > g.pages ? ' extra' : ''}` },
      ...Array.from({ length: g.per }, (_, k) => pocket(ctx, binder, map.get((page - 1) * g.per + k) ?? null, (page - 1) * g.per + k)),
      h('span', { class: 'ct-page-no' }, page > g.pages ? `Page ${page} · doesn't fit: add pages in settings` : `Page ${page}`));
  };
  const spreadEl = (sp) => h('div', { class: 'ct-spread' }, side(sp[0]), side(sp[1]));
  const zoom = zoomable((all ? spreads : [spreads[at]]).map(spreadEl));
  nav.append(zoom.bar);

  return h('div', { class: 'ct-binder', style: `--cols:${g.cols};--pocket:${POCKET_WIDTH[Math.max(g.cols, g.rows)] ?? 62}px` },
    nav,
    tabs,
    h('p', { class: 'ct-dim small ct-binder-tip' }, list.length
      ? (matchMedia('(hover: none)').matches
        ? 'Grey = still looking for it. Tap a card to edit it, or an empty pocket to add cards there. Pinch to zoom, and drag to move around.'
        : 'Grey = still looking for it. Click a card to edit it. Drag a card onto another to swap them, or into an empty pocket. Click an empty pocket to add cards there.')
      : 'This binder is empty. Click any pocket to start adding cards there, or use the box above.'),
    zoom.box);
}

function pocket(ctx, binder, slot, pos) {
  const where = placeLabel(binder, pos);
  const drop = {
    ondragover: (e) => { if (e.dataTransfer.types.includes('text/x-slot')) { e.preventDefault(); e.currentTarget.classList.add('drop'); } },
    ondragleave: (e) => e.currentTarget.classList.remove('drop'),
    ondrop: (e) => {
      e.currentTarget.classList.remove('drop');
      const id = e.dataTransfer.getData('text/x-slot');
      if (id && id !== slot?.id) { e.preventDefault(); placeSlot(id, binder.id, pos); }
    },
  };
  if (!slot) {
    const target = ctx.finders?.get(binder.id)?.target === pos;
    return h('button', {
      type: 'button', class: `ct-pocket empty${target ? ' target' : ''}`, 'data-pos': pos, title: `${where}: empty. Click to add cards from here.`, 'aria-label': `${where}, empty`,
      onclick: () => ctx.finders?.get(binder.id)?.aimAt(pos),
      ...drop,
    }, h('span', { class: 'ct-pocket-no' }, String(pocketOnPage(binder, pos))));
  }

  const dupes = duplicates(slot);
  // Copies stacked in this pocket (each can have its own details), and how many in all.
  const stack = stackOf(slot);
  const count = stack.reduce((n, s) => n + (s.owned ? s.copies : 0), 0);
  const badges = [
    count > 1 ? h('span', { class: 'ct-badge copies', title: stack.length > 1 ? `${count} copies in this pocket, each with its own details: click to see them` : `${count} copies (${count - 1} duplicate${count > 2 ? 's' : ''})` }, `×${count}`) : null,
    count <= 1 && slot.owned && dupes ? h('span', { class: 'ct-badge copies', title: `Also in: ${twinsOf(slot).map((s) => binders.get(s.binderId)?.name).join(', ')}` }, 'Dupe') : null,
    slot.dex ? h('span', { class: 'ct-badge dex', title: `Pokédex ${dexNo(slot.dex)}` }, dexNo(slot.dex)) : null,
    slot.signed ? h('span', { class: 'ct-badge signed', title: 'Signed' }, '✍') : null,
    slot.onDisplay ? h('span', { class: 'ct-badge display', title: 'On display' }, '★') : null,
    slot.grading === 'submitted' ? h('span', { class: 'ct-badge grading', title: `Sent to ${slot.grader || 'grading'}` }, `⏳ ${slot.grader}`.trim()) : null,
  ].filter(Boolean);

  return h('div', {
    class: `ct-pocket${slot.owned ? '' : ' missing'}${stack.length > 1 ? ' stacked' : ''}`, 'data-pos': pos, tabindex: 0, role: 'button', draggable: 'true',
    title: `${where} · ${slot.name} · ${slot.setName} #${slot.collectorNumber} · ${finishName(slot.finish)}${slot.owned ? '' : ' · looking for it'} · ${money(slot.marketPrice)}`,
    onclick: () => editSlot(ctx, slots.get(slot.id)),
    onkeydown: (e) => { if (e.key === 'Enter') editSlot(ctx, slots.get(slot.id)); },
    ondragstart: (e) => { e.dataTransfer.setData('text/x-slot', slot.id); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('dragging'); },
    ondragend: (e) => e.currentTarget.classList.remove('dragging'),
    ...drop,
  },
  cardFace(slot),
  badges.length ? h('span', { class: 'ct-badges' }, ...badges) : null,
  slot.deck ? h('span', { class: 'ct-deck-tag', title: `In the deck: ${slot.deck}` }, `🗃 ${slot.deck}`) : null,
  h('span', { class: 'ct-pocket-price' }, money(slot.marketPrice)),
  h('button', {
    type: 'button', class: 'ct-own-toggle', title: slot.owned ? 'Mark as not owned' : 'I own it now',
    'aria-label': slot.owned ? `Mark ${slot.name} as not owned` : `I own ${slot.name}`,
    onclick: (e) => { e.stopPropagation(); saveSlot({ ...slots.get(slot.id), owned: !slot.owned }); },
  }, slot.owned ? '✓' : '+'),
  foilToggle(slot));
}

// The foil button next to the owned button: steps through the finishes this printing
// comes in (non-foil → foil → etched). Hidden when there's only one finish.
function foilToggle(slot) {
  const finishes = slot.finishes?.length ? slot.finishes : [slot.finish || 'nonfoil'];
  if (finishes.length < 2) return null;
  const next = finishes[(finishes.indexOf(slot.finish) + 1) % finishes.length];
  const shiny = isShiny(slot.finish);
  return h('button', {
    type: 'button', class: `ct-foil-toggle${shiny ? ' on' : ''}`,
    title: `${finishName(slot.finish)}: click for ${finishName(next).toLowerCase()}`,
    'aria-label': `${slot.name} is ${finishName(slot.finish)}; make it ${finishName(next).toLowerCase()}`,
    onclick: (e) => { e.stopPropagation(); saveSlot({ ...slots.get(slot.id), finish: next }); },
  }, slot.finish === 'etched' ? 'E' : '✦');
}

// ---- One card ---------------------------------------------------------------------
// Copies stacked in one pocket show as tabs; each copy has its own details. Changes to
// every copy you've opened are kept until Save (or dropped on Cancel).
export function editSlot(ctx, slot, { drafts = new Map() } = {}) {
  if (!slot) return;
  const d = drafts.get(slot.id) ?? { ...slot };
  drafts.set(slot.id, d);
  const stack = stackOf(slot);
  let panelRef = null;
  const switchTo = (other) => { panelRef?.close(); editSlot(ctx, slots.get(other.id), { drafts }); };
  const preview = h('div', { class: 'ct-edit-card' });
  const drawPreview = () => preview.replaceChildren(cardFace(d));
  drawPreview();

  const num = (key, attrs = {}) => h('input', { class: 'ct-input', type: 'number', step: '0.01', min: 0, value: d[key] ?? '', ...attrs, oninput: (e) => { d[key] = e.target.value === '' ? null : Number(e.target.value); } });
  const text = (key, attrs = {}) => h('input', { class: 'ct-input', value: d[key] ?? '', ...attrs, oninput: (e) => { d[key] = e.target.value; } });
  const check = (key, label, after) => h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', checked: Boolean(d[key]), onchange: (e) => { d[key] = e.target.checked; after?.(); } }), label);

  const finishSel = h('select', { class: 'ct-input', onchange: (e) => { d.finish = e.target.value; if (!d.marketManual) { d.marketPrice = priceFor(d.prices, d.finish); market.value = d.marketPrice ?? ''; } drawPreview(); } },
    ...options(Object.fromEntries((d.finishes?.length ? d.finishes : Object.keys(finishesOf(gameOf(d)))).map((f) => [f, finishName(f)])), d.finish));
  const market = h('input', { class: 'ct-input', type: 'number', step: '0.01', min: 0, value: d.marketPrice ?? '', placeholder: 'from TCGplayer',
    oninput: (e) => { d.marketManual = e.target.value !== ''; d.marketPrice = e.target.value === '' ? priceFor(d.prices, d.finish) : Number(e.target.value); } });

  const gradeBox = h('div', { class: 'ct-row' });
  const drawGrade = () => fill(gradeBox,
    h('select', { class: 'ct-input ct-mini', 'aria-label': 'Grading', onchange: (e) => { d.grading = e.target.value; drawGrade(); drawPreview(); } }, ...options(GRADING, d.grading)),
    d.grading === 'raw' ? null : h('select', { class: 'ct-input ct-mini', 'aria-label': 'Grader', onchange: (e) => { d.grader = e.target.value; drawPreview(); } }, ...options(Object.fromEntries(GRADERS.map((g) => [g, g])), d.grader, { blank: 'Company…' })),
    d.grading === 'graded' ? h('input', { class: 'ct-input ct-mini', placeholder: 'Grade, e.g. 10', value: d.grade, 'aria-label': 'Grade', oninput: (e) => { d.grade = e.target.value; drawPreview(); } }) : null);
  drawGrade();

  const decks = `ct-decks-${slot.id}`;
  const deckInput = text('deck', { placeholder: 'Not in a deck', 'aria-label': 'Deck' });
  deckInput.setAttribute('list', decks);

  // Exactly where it goes: binder, page, pocket. If another card is in that pocket they swap.
  const others = allBinders();
  const caseStub = { id: CASE_ID, kind: 'case', name: 'Graded case', rows: 1, cols: 1, pages: 1 };
  if (!others.some(isCase)) others.push(caseStub);
  const here = binders.get(slot.binderId) ?? (slot.binderId === CASE_ID ? caseStub : null);
  let toBinder = here;
  const pageIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, value: pageOf(here, slot.position), 'aria-label': 'Page' });
  const pocketIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, max: gridOf(here).per, value: pocketOnPage(here, slot.position), 'aria-label': 'Pocket' });
  const whereNote = h('span', { class: 'ct-dim small' });
  const pocketBits = h('span', { class: 'ct-row' }, h('span', { class: 'ct-dim small' }, 'page'), pageIn, h('span', { class: 'ct-dim small' }, 'pocket'), pocketIn);
  const drawWhere = () => {
    pocketBits.hidden = isCase(toBinder);
    const just = stack.length > 1 ? ' Moves just this copy; drag the card in the binder to move them all.' : '';
    if (isCase(toBinder)) { whereNote.textContent = `Kept in the graded case, out of any binder.${just}`; return; }
    const pos = positionOf(toBinder, Number(pageIn.value) || 1, Number(pocketIn.value) || 1);
    const other = pocketMap(toBinder.id).get(pos);
    const g = gridOf(toBinder);
    whereNote.textContent = `(${g.rows}×${g.cols} pockets a page${other && !stack.some((x) => x.id === other.id) ? `; ${other.name} is there now: ${toBinder.id === slot.binderId ? 'they will swap' : 'it moves along one'}` : ''})${just}`;
  };
  pageIn.addEventListener('input', drawWhere);
  pocketIn.addEventListener('input', drawWhere);
  drawWhere();
  const where = h('div', { class: 'ct-row' },
    h('select', { class: 'ct-input ct-mini', 'aria-label': 'Binder', onchange: (e) => {
      toBinder = others.find((b) => b.id === e.target.value);
      const next = toBinder.id === slot.binderId ? slot.position : lastPocket(toBinder.id) + 1;
      pageIn.value = pageOf(toBinder, next); pocketIn.value = pocketOnPage(toBinder, next); pocketIn.max = gridOf(toBinder).per;
      drawWhere();
    } }, ...others.map((b) => h('option', { value: b.id, selected: b.id === slot.binderId }, isCase(b) ? 'Graded case (not in a binder)' : b.name))),
    pocketBits,
    whereNote);

  // Pick a different printing of the same card.
  const printBox = h('div', { class: 'ct-print-pick', hidden: true });
  const changePrinting = h('button', { type: 'button', class: 'ct-link small', onclick: async () => {
    printBox.hidden = false;
    printBox.replaceChildren(h('p', { class: 'ct-dim small' }, 'Loading printings…'));
    try {
      // A Pokédex card: every card of that Pokémon (any name: Pikachu, Pikachu V, Pikachu ex …).
      const list = d.dex ? await dexPrintings(d.dex) : await sourceFor(gameOf(d)).printingsOf(d.name);
      if (!list.length) { printBox.replaceChildren(h('p', { class: 'ct-dim small' }, 'No other printings found.')); return; }
      printBox.replaceChildren(...list.map((p) => h('button', {
        type: 'button', class: `ct-find-card small${p.scryfallId === d.scryfallId ? ' on' : ''}`, title: `${p.setName} #${p.collectorNumber}${p.variant ? ` · ${p.variant}` : ''}`,
        onclick: () => {
          Object.assign(d, p);
          if (!p.finishes.includes(d.finish)) d.finish = p.finishes[0];
          if (!d.marketManual) d.marketPrice = priceFor(p.prices, d.finish);
          d.pricesAt = Date.now();
          printBox.querySelectorAll('.ct-find-card').forEach((b) => b.classList.toggle('on', b === printBox.children[list.indexOf(p)]));
          fill(finishSel, options(Object.fromEntries(p.finishes.map((f) => [f, finishName(f)])), d.finish));
          market.value = d.marketPrice ?? '';
          setLine.textContent = setText();
          drawPreview();
        },
      }, h('img', { src: p.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }), h('span', { class: 'ct-find-set' }, `${p.setCode.toUpperCase()} #${p.collectorNumber}`), h('span', { class: `ct-find-variant${p.variant ? '' : ' regular'}` }, p.variant || 'Regular'), h('span', { class: 'ct-find-price' }, money(priceFor(p.prices, p.finishes[0]))))));
    } catch (err) { printBox.replaceChildren(h('p', { class: 'ct-error' }, `Couldn't reach ${sourceName(gameOf(d))}: ${err.message}`)); }
  } }, d.dex ? `Choose the exact card (every ${dexNo(d.dex)} card)` : 'Change printing');
  const setText = () => [
    d.setName, d.setCode || d.collectorNumber ? `${(d.setCode ?? '').toUpperCase()} #${d.collectorNumber}`.trim() : '', d.releaseYear, d.variant, langTag(d),
    d.scryfallId ? '' : 'added by hand',
  ].filter((x) => x && x !== '#').join(' · ');
  const setLine = h('span', {}, setText());
  const inStack = new Set(stack.map((s) => s.id));
  const twins = twinsOf(slot).filter((s) => !inStack.has(s.id));

  // The copies in this pocket, as tabs.
  const summary = (x) => [
    x.owned ? '' : 'Looking for it',
    finishName(x.finish),
    x.condition,
    x.grading === 'graded' ? `${x.grader} ${x.grade}`.trim() : x.grading === 'submitted' ? `At ${x.grader || 'grading'}` : '',
    x.signed ? 'Signed' : '',
    x.purchasePrice != null ? `paid ${money(x.purchasePrice)}` : '',
    x.copies > 1 ? `×${x.copies}` : '',
  ].filter(Boolean).join(' · ');
  const copyTabs = stack.length > 1 ? h('div', { class: 'ct-copy-tabs wide', role: 'tablist', 'aria-label': 'Copies in this pocket' },
    ...stack.map((s, i) => {
      const x = drafts.get(s.id) ?? s;
      const on = s.id === slot.id;
      return h('button', { type: 'button', role: 'tab', class: `ct-copy-tab${on ? ' on' : ''}`, 'aria-selected': String(on), onclick: () => { if (!on) switchTo(s); } },
        h('b', {}, `Copy ${i + 1}`), h('span', {}, summary(x)));
    })) : null;
  const copiesIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, step: 1, value: d.copies, 'aria-label': 'Identical copies', oninput: (e) => { d.copies = Number(e.target.value) || 1; } });
  const copies = h('div', { class: 'ct-field wide' }, h('span', {}, 'Copies'),
    h('div', { class: 'ct-row' },
      copiesIn, h('span', { class: 'ct-dim small' }, 'identical'),
      d.copies > 1 ? h('button', { type: 'button', class: 'ct-btn small', title: 'Make each copy a record of its own (same details to start), so each can have its own price, condition, finish, grading, and signature. Done right away.',
        onclick: () => { splitCopies({ ...d }); d.copies = 1; switchTo(slot); } }, `Split ×${d.copies} into separate copies`) : null,
      h('button', { type: 'button', class: 'ct-btn small', title: 'Another copy of this card in the same pocket, with its own price, condition, finish, grading, and signature. Added right away.',
        onclick: () => switchTo(addCopy({ ...d })) }, '+ Another copy with its own details')));

  // Your own photo of the card (or back to the standard picture).
  const photoNote = h('span', { class: 'ct-dim small' });
  const photoBox = h('div', { class: 'ct-row ct-photo-row' });
  const drawPhoto = () => fill(photoBox,
    photoButton(isOwnPhoto(d.imageUrl) ? '📷 New photo' : '📷 Use my photo', (url) => { d.imageUrl = url; drawPreview(); drawPhoto(); }, (err) => { photoNote.textContent = err.message; }),
    isOwnPhoto(d.imageUrl) && d.scryfallId ? h('button', { type: 'button', class: 'ct-link small', onclick: async () => {
      photoNote.textContent = 'Getting the standard picture…';
      try {
        const found = (await sourceFor(gameOf(d)).latest([d.scryfallId])).get(d.scryfallId);
        d.imageUrl = found?.imageUrl ?? '';
        photoNote.textContent = '';
      } catch (err) { photoNote.textContent = `Couldn't reach ${sourceName(gameOf(d))}: ${err.message}`; }
      drawPreview(); drawPhoto();
    } }, 'Use the standard picture') : null,
    photoNote);
  drawPhoto();
  // A card added by hand: its details can be typed in.
  const byHand = d.scryfallId ? null : h('div', { class: 'ct-field wide' }, h('span', {}, 'Card details'),
    h('div', { class: 'ct-hand-grid' },
      text('name', { placeholder: 'Name', 'aria-label': 'Name', oninput: (e) => { d.name = e.target.value; setLine.textContent = setText(); } }),
      text('setName', { placeholder: 'Set name', 'aria-label': 'Set name', oninput: (e) => { d.setName = e.target.value; setLine.textContent = setText(); } }),
      text('setCode', { placeholder: 'Set code', 'aria-label': 'Set code', oninput: (e) => { d.setCode = e.target.value; setLine.textContent = setText(); } }),
      text('collectorNumber', { placeholder: 'Number', 'aria-label': 'Number', oninput: (e) => { d.collectorNumber = e.target.value; setLine.textContent = setText(); } }),
      text('rarity', { placeholder: 'Rarity', 'aria-label': 'Rarity' }),
      text('releaseYear', { placeholder: 'Year', 'aria-label': 'Year', inputmode: 'numeric' })));

  panelRef = panel(ctx, stack.length > 1 ? `${slot.name} · copy ${stack.findIndex((s) => s.id === slot.id) + 1} of ${stack.length}` : slot.name, h('div', { class: 'ct-edit' },
    h('div', { class: 'ct-edit-side' },
      preview,
      photoBox,
      h('label', { class: 'ct-own-big' }, h('input', { type: 'checkbox', checked: d.owned, onchange: (e) => { d.owned = e.target.checked; drawPreview(); } }), h('span', {}, 'I own this card')),
      h('div', { class: 'ct-links' }, link(d.tcgplayerUrl, 'TCGplayer'), link(d.scryfallUri, sourceName(gameOf(d))))),
    h('div', { class: 'ct-form' },
      copyTabs,
      byHand,
      h('div', { class: 'ct-field wide' }, h('span', {}, 'Printing'), h('div', { class: 'ct-row' }, setLine, d.manaCost ? h('span', { class: 'ct-mana' }, manaSymbols(d.manaCost)) : null, changePrinting), printBox),
      field('Finish', finishSel),
      copies,
      field('Condition', h('select', { class: 'ct-input', onchange: (e) => { d.condition = e.target.value; } }, ...options(CONDITIONS, d.condition, { blank: 'Not set' }))),
      field('Purchase price (each)', num('purchasePrice', { placeholder: '0.00' })),
      field('Shipping (each)', num('shippingEach', { placeholder: '0.00', title: 'This card\'s share of the postage on the order it came in, per copy. Logging a buy or trade fills it in; it\'s added to what the card cost you.' })),
      field('Market price', market),
      field('Grading', gradeBox, 'wide'),
      field('Deck it\'s in', h('div', {}, deckInput, h('datalist', { id: decks }, ...deckNames().map((n) => h('option', { value: n }))))),
      h('div', { class: 'ct-field' }, h('span', {}, 'Also'), h('div', { class: 'ct-checks' }, check('signed', 'Signed'), check('onDisplay', 'On display'))),
      twins.length ? h('p', { class: 'ct-dim small wide' }, `You also have this card in: ${twins.map((s) => `${binders.get(s.binderId)?.name ?? '?'}${s.copies > 1 ? ` (×${s.copies})` : ''}`).join(', ')}.`) : null,
      field('Binder and pocket', where, 'wide'),
      field('Notes', h('textarea', { class: 'ct-input', rows: 2, oninput: (e) => { d.notes = e.target.value; } }, d.notes), 'wide'))), {
    submit(close) {
      // Every copy you opened, then the move (the copies in the pocket move together).
      for (const [id, x] of drafts) {
        const now = slots.get(id);
        if (now) saveSlot({ ...x, binderId: now.binderId, position: now.position });
      }
      if (isCase(toBinder)) {
        gradedCase();
        if (slot.binderId !== CASE_ID) placeSlot(slot.id, CASE_ID, null, { alone: true });
      } else {
        const pos = positionOf(toBinder, Number(pageIn.value) || 1, Number(pocketIn.value) || 1);
        if (toBinder.id !== slot.binderId || pos !== slot.position) placeSlot(slot.id, toBinder.id, pos, { alone: true });
      }
      close();
    },
    remove(close) {
      const one = stack.length > 1;
      if (!confirm(one ? `Remove this copy of ${slot.name}? The other copies stay.` : `Take ${slot.name} out of ${slot.binderId === CASE_ID ? 'the case' : 'this binder'}?`)) return;
      removeSlot(slot.id);
      close();
      if (one) editSlot(ctx, slots.get(stack.find((s) => s.id !== slot.id).id), { drafts });
    },
    removeLabel: stack.length > 1 ? 'Remove this copy' : slot.binderId === CASE_ID ? 'Remove from the case' : 'Remove from binder',
    extra: slot.owned ? h('button', {
      type: 'button', class: 'ct-btn', title: 'Record a sale or trade of this card (the ledger updates the binder)',
      onclick: () => { ctx.host.querySelector('.ct-overlay')?.remove(); editDeal(ctx, { kind: 'sale', cardsOut: [outLine(slot)] }); },
    }, '💵 Sell or trade…') : null,
  }, { wide: true });
  // A Pokédex spot you haven't filled yet: show every card of that Pokémon to choose from.
  if (d.dex && !d.owned) changePrinting.click();
}
