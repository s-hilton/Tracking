// Inside a binder: add cards with Scryfall, flip through the pages, or see it as a spreadsheet.
// The pages are laid out like the real binder (its rows × columns, its number of pages,
// page 1 on the right or left). Cards you don't own yet are grey; they colour in once
// you own them. Drag a card onto another pocket to swap them, or into an empty pocket;
// click an empty pocket to add cards from there; click a card to edit it.
import { h } from '../../ui.js';
import { FINISHES, GRADING, GRADERS, binderColor, isShiny } from './config.js';
import {
  binders, slots, allBinders, slotsIn, totals, money, signedMoney, saveSlot, removeSlot, placeSlot,
  duplicates, twinsOf, deckNames, priceFor, outLine, overlaps, fixOverlaps, gridOf, pocketMap, lastPocket, pageOf, pocketOnPage, positionOf, placeLabel,
} from './data.js';
import { finder } from './finder.js';
import { sheet } from './sheet.js';
import { panel, field, options, link, fill, cardFace, manaSymbols } from './parts.js';
import { editBinder } from './shelves.js';
import { editDeal } from './deals.js';
import { refreshPrices, refreshing, printingsOf } from './scryfall.js';

export function binderView(ctx) {
  const { state } = ctx;
  const binder = binders.get(state.binderId);
  if (!binder) { queueMicrotask(() => ctx.go('room')); return h('div'); }
  const list = slotsIn(binder.id);
  const t = totals(list);
  const layout = state.layout === 'sheet' ? 'sheet' : 'pages';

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
      finder(ctx, binder),
      h('div', { class: 'ct-stats' },
        stat('Cards', `${t.owned} / ${t.cards}`),
        stat('Complete', `${t.pct}%`),
        stat('Value (owned)', money(t.value)),
        stat('Paid (with shipping)', t.paidKnown ? money(t.paid) : '—'),
        stat('Shipping', money(t.shipping)),
        t.gain != null ? stat('Gain', signedMoney(t.gain), t.gain >= 0 ? 'up' : 'down') : null,
        stat('To complete', money(t.toComplete))),
      overlapNote(ctx, binder),
      layout === 'sheet' ? sheet(ctx, list, { binder }) : pages(ctx, binder, list)));
}

// Two cards in one pocket: offer to move the extras to the end.
function overlapNote(ctx, binder) {
  const extra = overlaps(binder.id);
  if (!extra.length) return null;
  return h('div', { class: 'ct-overlap', role: 'status' },
    h('span', {}, `${extra.length} card${extra.length === 1 ? ' shares a pocket' : 's share pockets'} with another card, so ${extra.length === 1 ? 'it' : 'they'} can't all show on the pages.`),
    h('button', { class: 'ct-btn small gold', onclick: () => { const n = fixOverlaps(binder.id); ctx.note = `Moved ${n} card${n === 1 ? '' : 's'} to empty pockets after the last card.`; ctx.refresh(); } }, 'Move them after the last card'));
}

// "↻ Prices": today's TCGplayer market prices from Scryfall for every card.
export function refreshButton(ctx) {
  const btn = h('button', {
    class: 'ct-btn', disabled: refreshing(), title: 'Get today\'s TCGplayer market prices (from Scryfall) for every card',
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

  return h('div', { class: 'ct-binder', style: `--cols:${g.cols};--pocket:${POCKET_WIDTH[Math.max(g.cols, g.rows)] ?? 62}px` },
    nav,
    tabs,
    h('p', { class: 'ct-dim small ct-binder-tip' }, list.length
      ? 'Grey = still looking for it. Click a card to edit it. Drag a card onto another to swap them, or into an empty pocket. Click an empty pocket to add cards there.'
      : 'This binder is empty. Click any pocket to start adding cards there, or use the box above.'),
    ...(all ? spreads : [spreads[at]]).map(spreadEl));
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
  const badges = [
    slot.owned && slot.copies > 1 ? h('span', { class: 'ct-badge copies', title: `${slot.copies} copies (${slot.copies - 1} duplicate${slot.copies > 2 ? 's' : ''})` }, `×${slot.copies}`) : null,
    slot.owned && slot.copies === 1 && dupes ? h('span', { class: 'ct-badge copies', title: `Also in: ${twinsOf(slot).map((s) => binders.get(s.binderId)?.name).join(', ')}` }, 'Dupe') : null,
    slot.signed ? h('span', { class: 'ct-badge signed', title: 'Signed' }, '✍') : null,
    slot.onDisplay ? h('span', { class: 'ct-badge display', title: 'On display' }, '★') : null,
    slot.grading === 'submitted' ? h('span', { class: 'ct-badge grading', title: `Sent to ${slot.grader || 'grading'}` }, `⏳ ${slot.grader}`.trim()) : null,
  ].filter(Boolean);

  return h('div', {
    class: `ct-pocket${slot.owned ? '' : ' missing'}`, 'data-pos': pos, tabindex: 0, role: 'button', draggable: 'true',
    title: `${where} · ${slot.name} · ${slot.setName} #${slot.collectorNumber} · ${FINISHES[slot.finish] ?? slot.finish}${slot.owned ? '' : ' · looking for it'} · ${money(slot.marketPrice)}`,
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
  const finishes = (slot.finishes?.length ? slot.finishes : ['nonfoil']).filter((f) => FINISHES[f]);
  if (finishes.length < 2) return null;
  const next = finishes[(finishes.indexOf(slot.finish) + 1) % finishes.length];
  const shiny = isShiny(slot.finish);
  return h('button', {
    type: 'button', class: `ct-foil-toggle${shiny ? ' on' : ''}`,
    title: `${FINISHES[slot.finish] ?? slot.finish}: click for ${FINISHES[next].toLowerCase()}`,
    'aria-label': `${slot.name} is ${FINISHES[slot.finish] ?? slot.finish}; make it ${FINISHES[next].toLowerCase()}`,
    onclick: (e) => { e.stopPropagation(); saveSlot({ ...slots.get(slot.id), finish: next }); },
  }, slot.finish === 'etched' ? 'E' : '✦');
}

// ---- One card ---------------------------------------------------------------------
export function editSlot(ctx, slot) {
  if (!slot) return;
  const d = { ...slot };
  const preview = h('div', { class: 'ct-edit-card' });
  const drawPreview = () => preview.replaceChildren(cardFace(d));
  drawPreview();

  const num = (key, attrs = {}) => h('input', { class: 'ct-input', type: 'number', step: '0.01', min: 0, value: d[key] ?? '', ...attrs, oninput: (e) => { d[key] = e.target.value === '' ? null : Number(e.target.value); } });
  const text = (key, attrs = {}) => h('input', { class: 'ct-input', value: d[key] ?? '', ...attrs, oninput: (e) => { d[key] = e.target.value; } });
  const check = (key, label, after) => h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', checked: Boolean(d[key]), onchange: (e) => { d[key] = e.target.checked; after?.(); } }), label);

  const finishSel = h('select', { class: 'ct-input', onchange: (e) => { d.finish = e.target.value; if (!d.marketManual) { d.marketPrice = priceFor(d.prices, d.finish); market.value = d.marketPrice ?? ''; } drawPreview(); } },
    ...options(Object.fromEntries((d.finishes?.length ? d.finishes : Object.keys(FINISHES)).map((f) => [f, FINISHES[f] ?? f])), d.finish));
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
  const here = binders.get(slot.binderId);
  let toBinder = here;
  const pageIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, value: pageOf(here, slot.position), 'aria-label': 'Page' });
  const pocketIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, max: gridOf(here).per, value: pocketOnPage(here, slot.position), 'aria-label': 'Pocket' });
  const whereNote = h('span', { class: 'ct-dim small' });
  const drawWhere = () => {
    const pos = positionOf(toBinder, Number(pageIn.value) || 1, Number(pocketIn.value) || 1);
    const other = pocketMap(toBinder.id).get(pos);
    const g = gridOf(toBinder);
    whereNote.textContent = `(${g.rows}×${g.cols} pockets a page${other && other.id !== slot.id ? `; ${other.name} is there now: ${toBinder.id === slot.binderId ? 'they will swap' : 'it moves along one'}` : ''})`;
  };
  pageIn.addEventListener('input', drawWhere);
  pocketIn.addEventListener('input', drawWhere);
  drawWhere();
  const where = h('div', { class: 'ct-row' },
    h('select', { class: 'ct-input ct-mini', 'aria-label': 'Binder', onchange: (e) => {
      toBinder = binders.get(e.target.value);
      const next = toBinder.id === slot.binderId ? slot.position : lastPocket(toBinder.id) + 1;
      pageIn.value = pageOf(toBinder, next); pocketIn.value = pocketOnPage(toBinder, next); pocketIn.max = gridOf(toBinder).per;
      drawWhere();
    } }, ...others.map((b) => h('option', { value: b.id, selected: b.id === slot.binderId }, b.name))),
    h('span', { class: 'ct-dim small' }, 'page'), pageIn,
    h('span', { class: 'ct-dim small' }, 'pocket'), pocketIn,
    whereNote);

  // Pick a different printing of the same card.
  const printBox = h('div', { class: 'ct-print-pick', hidden: true });
  const changePrinting = h('button', { type: 'button', class: 'ct-link small', onclick: async () => {
    printBox.hidden = false;
    printBox.replaceChildren(h('p', { class: 'ct-dim small' }, 'Loading printings…'));
    try {
      const list = await printingsOf(d.name);
      printBox.replaceChildren(...list.map((p) => h('button', {
        type: 'button', class: `ct-find-card small${p.scryfallId === d.scryfallId ? ' on' : ''}`, title: `${p.setName} #${p.collectorNumber}${p.variant ? ` · ${p.variant}` : ''}`,
        onclick: () => {
          Object.assign(d, p);
          if (!p.finishes.includes(d.finish)) d.finish = p.finishes[0];
          if (!d.marketManual) d.marketPrice = priceFor(p.prices, d.finish);
          d.pricesAt = Date.now();
          printBox.querySelectorAll('.ct-find-card').forEach((b) => b.classList.toggle('on', b === printBox.children[list.indexOf(p)]));
          fill(finishSel, options(Object.fromEntries(p.finishes.map((f) => [f, FINISHES[f] ?? f])), d.finish));
          market.value = d.marketPrice ?? '';
          setLine.textContent = setText();
          drawPreview();
        },
      }, h('img', { src: p.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }), h('span', { class: 'ct-find-set' }, `${p.setCode.toUpperCase()} #${p.collectorNumber}`), h('span', { class: `ct-find-variant${p.variant ? '' : ' regular'}` }, p.variant || 'Regular'), h('span', { class: 'ct-find-price' }, money(priceFor(p.prices, p.finishes[0]))))));
    } catch (err) { printBox.replaceChildren(h('p', { class: 'ct-error' }, `Couldn't reach Scryfall: ${err.message}`)); }
  } }, 'Change printing');
  const setText = () => `${d.setName} · ${d.setCode.toUpperCase()} #${d.collectorNumber}${d.releaseYear ? ` · ${d.releaseYear}` : ''}${d.variant ? ` · ${d.variant}` : ''}`;
  const setLine = h('span', {}, setText());
  const twins = twinsOf(slot);

  panel(ctx, slot.name, h('div', { class: 'ct-edit' },
    h('div', { class: 'ct-edit-side' },
      preview,
      h('label', { class: 'ct-own-big' }, h('input', { type: 'checkbox', checked: d.owned, onchange: (e) => { d.owned = e.target.checked; drawPreview(); } }), h('span', {}, 'I own this card')),
      h('div', { class: 'ct-links' }, link(d.tcgplayerUrl, 'TCGplayer'), link(d.scryfallUri, 'Scryfall'))),
    h('div', { class: 'ct-form' },
      h('div', { class: 'ct-field wide' }, h('span', {}, 'Printing'), h('div', { class: 'ct-row' }, setLine, d.manaCost ? h('span', { class: 'ct-mana' }, manaSymbols(d.manaCost)) : null, changePrinting), printBox),
      field('Finish', finishSel),
      field('Copies you own', h('input', { class: 'ct-input', type: 'number', min: 1, step: 1, value: d.copies, oninput: (e) => { d.copies = Number(e.target.value) || 1; } })),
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
      saveSlot({ ...d, binderId: slot.binderId, position: slot.position });
      const pos = positionOf(toBinder, Number(pageIn.value) || 1, Number(pocketIn.value) || 1);
      if (toBinder.id !== slot.binderId || pos !== slot.position) placeSlot(slot.id, toBinder.id, pos);
      close();
    },
    remove(close) {
      if (!confirm(`Take ${slot.name} out of this binder?`)) return;
      removeSlot(slot.id);
      close();
    },
    removeLabel: 'Remove from binder',
    extra: slot.owned ? h('button', {
      type: 'button', class: 'ct-btn', title: 'Record a sale or trade of this card (the ledger updates the binder)',
      onclick: () => { ctx.host.querySelector('.ct-overlay')?.remove(); editDeal(ctx, { kind: 'sale', cardsOut: [outLine(slot)] }); },
    }, '💵 Sell or trade…') : null,
  }, { wide: true });
}
