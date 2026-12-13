// Inside a binder: add cards with Scryfall, flip through the pages, or see it as a spreadsheet.
// Cards you don't own yet are grey; they colour in once you own them.
// Drag a card to another pocket to reorder; click a card to edit it.
import { h } from '../../ui.js';
import { FINISHES, GRADING, GRADERS, PER_PAGE, binderColor } from './config.js';
import {
  binders, slots, allBinders, slotsIn, totals, money, signedMoney, saveSlot, removeSlot, moveSlot, moveToBinder,
  duplicates, twinsOf, deckNames, priceFor,
} from './data.js';
import { finder } from './finder.js';
import { sheet } from './sheet.js';
import { panel, field, options, link, cardFace, manaSymbols } from './parts.js';
import { editBinder } from './shelves.js';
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
        stat('Paid', t.paidKnown ? money(t.paid) : '—'),
        t.gain != null ? stat('Gain', signedMoney(t.gain), t.gain >= 0 ? 'up' : 'down') : null,
        stat('To complete', money(t.toComplete))),
      layout === 'sheet' ? sheet(ctx, list, { binder }) : pages(ctx, binder, list)));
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
function pages(ctx, binder, list) {
  if (!list.length) {
    return h('div', { class: 'ct-empty' },
      h('p', {}, 'This binder is empty.'),
      h('p', { class: 'ct-dim' }, 'Type a card name in the box above, or a Scryfall search like “e:dsk r:m” to fill it with a whole set\'s mythics.'));
  }
  const sheets = [];
  const count = Math.max(PER_PAGE, Math.ceil(list.length / PER_PAGE) * PER_PAGE);
  for (let i = 0; i < count; i += PER_PAGE) sheets.push(Array.from({ length: PER_PAGE }, (_, k) => list[i + k] ?? null));
  const spreads = [];
  for (let i = 0; i < sheets.length; i += 2) spreads.push(sheets.slice(i, i + 2));

  return h('div', { class: 'ct-binder' },
    h('p', { class: 'ct-dim small ct-binder-tip' }, 'Grey = still looking for it. Click a card to edit it, drag it to another pocket to move it.'),
    ...spreads.map((spread, s) => h('div', { class: 'ct-spread' },
      ...spread.map((page, p) => h('div', { class: 'ct-page' },
        ...page.map((slot, k) => pocket(ctx, slot, (s * 2 + p) * PER_PAGE + k)),
        h('span', { class: 'ct-page-no' }, `Page ${s * 2 + p + 1}`))))));
}

function pocket(ctx, slot, index) {
  const drop = {
    ondragover: (e) => { if (e.dataTransfer.types.includes('text/x-slot')) { e.preventDefault(); e.currentTarget.classList.add('drop'); } },
    ondragleave: (e) => e.currentTarget.classList.remove('drop'),
    ondrop: (e) => {
      e.currentTarget.classList.remove('drop');
      const id = e.dataTransfer.getData('text/x-slot');
      if (id && id !== slot?.id) { e.preventDefault(); moveSlot(id, index); }
    },
  };
  if (!slot) return h('div', { class: 'ct-pocket empty', ...drop });

  const dupes = duplicates(slot);
  const badges = [
    slot.owned && slot.copies > 1 ? h('span', { class: 'ct-badge copies', title: `${slot.copies} copies (${slot.copies - 1} duplicate${slot.copies > 2 ? 's' : ''})` }, `×${slot.copies}`) : null,
    slot.owned && slot.copies === 1 && dupes ? h('span', { class: 'ct-badge copies', title: `Also in: ${twinsOf(slot).map((s) => binders.get(s.binderId)?.name).join(', ')}` }, 'Dupe') : null,
    slot.signed ? h('span', { class: 'ct-badge signed', title: 'Signed' }, '✍') : null,
    slot.onDisplay ? h('span', { class: 'ct-badge display', title: 'On display' }, '★') : null,
    slot.grading === 'submitted' ? h('span', { class: 'ct-badge grading', title: `Sent to ${slot.grader || 'grading'}` }, `⏳ ${slot.grader}`.trim()) : null,
  ].filter(Boolean);

  return h('div', {
    class: `ct-pocket${slot.owned ? '' : ' missing'}`, tabindex: 0, role: 'button', draggable: 'true',
    title: `${slot.name} · ${slot.setName} #${slot.collectorNumber} · ${FINISHES[slot.finish] ?? slot.finish}${slot.owned ? '' : ' · looking for it'} · ${money(slot.marketPrice)}`,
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
  }, slot.owned ? '✓' : '+'));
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
  const drawGrade = () => gradeBox.replaceChildren(
    h('select', { class: 'ct-input ct-mini', 'aria-label': 'Grading', onchange: (e) => { d.grading = e.target.value; drawGrade(); drawPreview(); } }, ...options(GRADING, d.grading)),
    d.grading === 'raw' ? null : h('select', { class: 'ct-input ct-mini', 'aria-label': 'Grader', onchange: (e) => { d.grader = e.target.value; drawPreview(); } }, ...options(Object.fromEntries(GRADERS.map((g) => [g, g])), d.grader, { blank: 'Company…' })),
    d.grading === 'graded' ? h('input', { class: 'ct-input ct-mini', placeholder: 'Grade, e.g. 10', value: d.grade, 'aria-label': 'Grade', oninput: (e) => { d.grade = e.target.value; drawPreview(); } }) : null);
  drawGrade();

  const decks = `ct-decks-${slot.id}`;
  const deckInput = text('deck', { placeholder: 'Not in a deck', 'aria-label': 'Deck' });
  deckInput.setAttribute('list', decks);

  const others = allBinders();
  const index = slotsIn(slot.binderId).findIndex((s) => s.id === slot.id);
  const where = h('div', { class: 'ct-row' },
    h('select', { class: 'ct-input ct-mini', 'aria-label': 'Binder', onchange: (e) => { d.binderId = e.target.value; } }, ...others.map((b) => h('option', { value: b.id, selected: b.id === slot.binderId }, b.name))),
    h('span', { class: 'ct-dim small' }, 'pocket'),
    h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, value: index + 1, 'aria-label': 'Pocket number', oninput: (e) => { d.pocket = Number(e.target.value); } }),
    h('span', { class: 'ct-dim small' }, `(page ${Math.floor(index / PER_PAGE) + 1})`));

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
          finishSel.replaceChildren(...options(Object.fromEntries(p.finishes.map((f) => [f, FINISHES[f] ?? f])), d.finish));
          market.value = d.marketPrice ?? '';
          setLine.textContent = setText();
          drawPreview();
        },
      }, h('img', { src: p.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }), h('span', { class: 'ct-find-set' }, `${p.setCode.toUpperCase()} #${p.collectorNumber}`), h('span', { class: 'ct-find-price' }, money(priceFor(p.prices, p.finishes[0]))))));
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
      field('Market price', market),
      field('Grading', gradeBox, 'wide'),
      field('Deck it\'s in', h('div', {}, deckInput, h('datalist', { id: decks }, ...deckNames().map((n) => h('option', { value: n }))))),
      h('div', { class: 'ct-field' }, h('span', {}, 'Also'), h('div', { class: 'ct-checks' }, check('signed', 'Signed'), check('onDisplay', 'On display'))),
      twins.length ? h('p', { class: 'ct-dim small wide' }, `You also have this card in: ${twins.map((s) => `${binders.get(s.binderId)?.name ?? '?'}${s.copies > 1 ? ` (×${s.copies})` : ''}`).join(', ')}.`) : null,
      field('Binder and pocket', where, 'wide'),
      field('Notes', h('textarea', { class: 'ct-input', rows: 2, oninput: (e) => { d.notes = e.target.value; } }, d.notes), 'wide'))), {
    submit(close) {
      const { pocket: pocketNo, ...rest } = d;
      const moved = rest.binderId !== slot.binderId;
      saveSlot({ ...rest, binderId: slot.binderId });
      if (moved) moveToBinder(slot.id, rest.binderId);
      else if (pocketNo && pocketNo - 1 !== index) moveSlot(slot.id, pocketNo - 1);
      close();
    },
    remove(close) {
      if (!confirm(`Take ${slot.name} out of this binder?`)) return;
      removeSlot(slot.id);
      close();
    },
    removeLabel: 'Remove from binder',
  }, { wide: true });
}
