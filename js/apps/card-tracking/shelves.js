// The room: shelves of binders. Make, name, rename, and reorder binders here.
// Drag a binder to a new spot (any shelf), or use Move left / right in its settings.
import { h } from '../../ui.js';
import { BINDER_COLORS, PER_SHELF, GRIDS, GAMES, binderColor, gameOf } from './config.js';
import { allBinders, shelfBinders, gradedSlots, allSlots, slotsIn, totals, money, signedMoney, saveBinder, moveBinder, removeBinder, gridOf, lastPocket, closeGaps, pendingDeals, dexNo } from './data.js';
import { panel, field } from './parts.js';
import { nextDexStart, dexFits } from './dex.js';
import { refreshButton } from './binder.js';

export function room(ctx) {
  const list = shelfBinders();
  const every = allSlots();
  const t = totals(every);
  const perGame = Object.keys(GAMES).map((g) => [g, totals(every.filter((s) => gameOf(s) === g))]).filter(([, x]) => x.cards);

  const plaque = h('div', { class: 'ct-plaque' },
    h('span', {}, h('b', {}, String(list.length)), ` binder${list.length === 1 ? '' : 's'}`),
    // Owned and wanted, for each game on its own (a game with no cards yet is left out).
    ...(perGame.length ? perGame : [['', t]]).map(([g, x]) => h('span', { class: 'ct-plaque-game' },
      g ? `${GAMES[g].name}: ` : '',
      h('b', {}, x.owned.toLocaleString()), ' owned · ', h('b', {}, x.needed.toLocaleString()), ' wanted')),
    h('span', {}, h('b', {}, money(t.value, { round: true })), ' value'),
    t.gain != null ? h('span', { class: t.gain >= 0 ? 'up' : 'down' }, signedMoney(Math.round(t.gain)), ' vs paid') : null);

  const top = h('div', { class: 'ct-room-top' },
    h('h1', { class: 'ct-room-title' }, 'The Manavault'),
    plaque,
    h('div', { class: 'ct-room-actions' },
      h('button', { class: 'ct-btn', title: 'Sales, trades, and buys: profit and loss', onclick: () => ctx.go('deals') }, '📒 Sales & trades'),
      h('button', { class: 'ct-btn', title: 'Every card in every binder, as a spreadsheet', onclick: () => ctx.go('sheet', { binderId: '' }) }, '▦ Spreadsheet'),
      refreshButton(ctx)));

  // Shelves of PER_SHELF binders; the last one also holds "+ New binder".
  const things = list.map((b, i) => binderSpine(ctx, b, i));
  things.push(ledgerBook(ctx));
  things.push(slabCase(ctx));
  things.push(h('button', { class: 'ct-shelf-add', title: 'Make a new binder', onclick: () => editBinder(ctx) }, '+', h('span', {}, 'New binder')));
  const rows = [];
  for (let i = 0; i < things.length; i += PER_SHELF) rows.push(things.slice(i, i + PER_SHELF));

  return h('div', { class: 'ct-room' },
    h('div', { class: 'ct-lamp', 'aria-hidden': 'true' }),
    top,
    portrait(),
    list.length ? null : h('p', { class: 'ct-room-hint' }, 'Start with a binder: tap “+ New binder” on the shelf.'),
    ...rows.map((row, r) => h('section', { class: 'ct-shelf' },
      h('div', { class: 'ct-shelf-items' }, ...row),
      h('div', { class: 'ct-plank', 'aria-hidden': 'true' }, r === 0 ? h('span', { class: 'ct-shelf-sign' }, 'Binders') : null))),
    h('div', { class: 'ct-floor', 'aria-hidden': 'true' }));
}

// The dog's portrait, hanging under the picture lamp in a gilt frame.
const DOG = new URL('./dog.webp', import.meta.url).href;
function portrait() {
  return h('figure', { class: 'ct-portrait', 'aria-label': 'Framed portrait of the dog' },
    h('div', { class: 'ct-portrait-wire', 'aria-hidden': 'true' }),
    h('div', { class: 'ct-portrait-frame' },
      h('div', { class: 'ct-portrait-mat' },
        h('div', { class: 'ct-portrait-canvas' }, h('img', { src: DOG, alt: 'The dog', draggable: 'false' })))));
}

// The ledger lying on the shelf: sales, trades, and buys.
function ledgerBook(ctx) {
  const waiting = pendingDeals().length;
  return h('button', { class: 'ct-ledger-book', title: 'Sales & trades ledger', onclick: () => ctx.go('deals') },
    h('span', { class: 'ct-ledger-book-label' }, 'Ledger'),
    h('span', { class: 'ct-ledger-book-sub' }, 'Sales & trades'),
    waiting ? h('span', { class: 'ct-ledger-book-flag', title: `${waiting} waiting` }, String(waiting)) : null);
}

// The graded case on the shelf: a little stand of slabs. Every graded card, in a binder
// or not.
function slabCase(ctx) {
  const list = gradedSlots();
  const graded = list.filter((s) => s.grading === 'graded').length;
  const out = list.filter((s) => s.grading === 'submitted').length;
  return h('button', { class: 'ct-slab-case', title: `Graded cards: ${graded} graded${out ? `, ${out} out being graded` : ''}`, onclick: () => ctx.go('graded') },
    h('span', { class: 'ct-slab-case-slabs', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
    h('span', { class: 'ct-slab-case-label' }, 'Graded'),
    h('span', { class: 'ct-slab-case-sub' }, `${graded} slab${graded === 1 ? '' : 's'}`),
    out ? h('span', { class: 'ct-ledger-book-flag', title: `${out} out being graded` }, String(out)) : null);
}

// One binder standing on the shelf: leather spine, name, how full it is.
function binderSpine(ctx, binder, index) {
  const t = totals(slotsIn(binder.id));
  const el = h('button', {
    class: 'ct-binder-spine', draggable: 'true', 'data-index': index,
    style: `--c:${binderColor(binder)}`,
    title: `${binder.name} (${GAMES[gameOf(binder)].name}): ${t.owned} of ${t.cards} owned · ${money(t.value)}. Drag to reorder.`,
    onclick: () => ctx.go('binder', { binderId: binder.id }),
    ondragstart: (e) => { e.dataTransfer.setData('text/x-binder', binder.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); },
    ondragend: () => el.classList.remove('dragging'),
    ondragover: (e) => {
      if (!e.dataTransfer.types.includes('text/x-binder')) return;
      e.preventDefault();
      const after = e.offsetX > el.offsetWidth / 2;
      el.classList.toggle('drop-before', !after);
      el.classList.toggle('drop-after', after);
    },
    ondragleave: () => el.classList.remove('drop-before', 'drop-after'),
    ondrop: (e) => {
      const id = e.dataTransfer.getData('text/x-binder');
      el.classList.remove('drop-before', 'drop-after');
      if (!id || id === binder.id) return;
      e.preventDefault();
      const from = shelfBinders().findIndex((b) => b.id === id);
      let to = index + (e.offsetX > el.offsetWidth / 2 ? 1 : 0);
      if (from < to) to -= 1;
      moveBinder(id, to);
    },
  },
  gameOf(binder) === 'pokemon' ? h('span', { class: 'ct-spine-game', 'aria-hidden': 'true' }, GAMES.pokemon.short) : null,
  h('span', { class: 'ct-spine-name' }, binder.name || 'Untitled'),
  h('span', { class: 'ct-spine-fill', 'aria-hidden': 'true' }, h('i', { style: `height:${t.pct}%` })),
  h('span', { class: 'ct-spine-count' }, `${t.owned}/${t.cards}`));
  return el;
}

// Make or edit a binder: name, colour, its layout (pockets per page, pages, which side
// page 1 is on), notes, its place on the shelf, delete.
export function editBinder(ctx, existing = null) {
  const draft = { name: '', color: '', notes: '', ...existing, ...(existing ? {} : { rows: 3, cols: 3, pages: 20, firstRight: true }) };
  Object.assign(draft, (({ rows, cols, pages, firstRight }) => ({ rows, cols, pages, firstRight }))(gridOf(draft)));
  const name = h('input', { class: 'ct-input', value: draft.name, required: true, maxlength: 60, placeholder: 'e.g. Commander staples, Dominaria set, Trade binder', oninput: (e) => { draft.name = e.target.value; } });
  const swatches = h('div', { class: 'ct-swatches', role: 'radiogroup', 'aria-label': 'Colour' }, ...BINDER_COLORS.map((c) => h('button', {
    type: 'button', class: `ct-swatch${(draft.color || binderColor(draft)) === c ? ' on' : ''}`, style: `--c:${c}`, title: c, 'aria-label': `Colour ${c}`,
    onclick: (e) => { draft.color = c; swatches.querySelectorAll('.ct-swatch').forEach((s) => s.classList.toggle('on', s === e.currentTarget)); },
  })));
  const list = shelfBinders();
  let pos = existing ? list.findIndex((b) => b.id === existing.id) : -1;
  const note = h('span', { class: 'ct-dim small' });
  const left = h('button', { type: 'button', class: 'ct-btn small', onclick: () => shift(-1) }, '← Move left');
  const right = h('button', { type: 'button', class: 'ct-btn small', onclick: () => shift(1) }, 'Move right →');
  const showPos = () => { left.disabled = pos <= 0; right.disabled = pos >= list.length - 1; note.textContent = `Number ${pos + 1} of ${list.length} on the shelves. You can also drag binders around.`; };
  const shift = (d) => { pos += d; moveBinder(existing.id, pos); showPos(); };
  showPos();
  const order = existing && list.length > 1 ? h('div', { class: 'ct-row' }, left, right, note) : null;
  const count = existing ? slotsIn(existing.id).length : 0;

  // Which game the binder holds: it decides where its cards are looked up (Scryfall or TCGdex).
  // Fixed once it has cards in it.
  draft.game = gameOf(draft);
  const gameSeg = h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Game' });
  const drawGame = () => gameSeg.replaceChildren(...Object.entries(GAMES).map(([g, x]) => h('button', {
    type: 'button', class: draft.game === g ? 'on' : '', 'aria-pressed': String(draft.game === g), disabled: count > 0 && draft.game !== g,
    onclick: () => { draft.game = g; drawGame(); drawDex(); },
  }, x.name)));
  drawGame();
  const gameBox = h('div', { class: 'ct-row' }, gameSeg,
    h('span', { class: 'ct-dim small' }, count ? 'It has cards in it, so its game is set.' : 'Magic cards come from Scryfall, and Pokémon cards from TCGdex.'));

  // A Pokédex binder: one Pokémon a pocket, in Pokédex order, each filled with a random card
  // of that Pokémon until you choose the exact one. Chosen when it's made (or while it's empty).
  draft.dexStart = draft.dexStart || 0;
  const dexBox = h('div', { class: 'ct-dex-pick' });
  const dexField = h('div', { class: 'ct-field wide' }, h('span', {}, 'Pokédex'), dexBox);
  function drawDex() {
    dexBox.hidden = false;
    if (draft.game !== 'pokemon') { draft.dexStart = 0; dexBox.replaceChildren(); dexBox.hidden = true; }
    else if (count && draft.dexStart) { dexField.hidden = false; return void dexBox.replaceChildren(h('span', { class: 'ct-dim small' }, `A Pokédex binder from ${dexNo(draft.dexStart)}. ${dexFits(draft)}`)); }
    else if (count) { dexBox.replaceChildren(); dexBox.hidden = true; }
    dexField.hidden = dexBox.hidden;
    if (dexBox.hidden) return;
    const on = draft.dexStart > 0;
    dexBox.replaceChildren(
      h('button', {
        type: 'button', class: `ct-btn small${on ? ' gold' : ''}`, 'aria-pressed': String(on),
        onclick: () => { draft.dexStart = on ? 0 : nextDexStart(); if (!on && !draft.name.trim()) { draft.name = draft.dexStart === 1 ? 'Pokédex' : `Pokédex from ${dexNo(draft.dexStart)}`; name.value = draft.name; } drawDex(); },
      }, on ? '✓ Pokédex binder' : 'Make it a Pokédex binder'),
      on ? h('label', { class: 'ct-check' }, 'starting at #', h('input', {
        class: 'ct-input ct-mini', type: 'number', min: 1, value: draft.dexStart, 'aria-label': 'First Pokédex number',
        oninput: (e) => { draft.dexStart = Math.max(1, Math.round(Number(e.target.value) || 1)); fits.textContent = dexFits(draft); },
      })) : null,
      h('p', { class: 'ct-dim small wide' }, on ? '' : 'Each pocket holds one Pokémon in Pokédex order, filled with a random card of it to start. Click one to choose the exact card.'),
    );
    const fits = h('p', { class: 'ct-dim small ct-dex-fits' }, on ? dexFits(draft) : '');
    dexBox.append(fits);
  }

  // Layout: a preset or your own rows × columns, and the number of pages.
  const layoutNote = h('p', { class: 'ct-dim small ct-layout-note' });
  const preview = h('div', { class: 'ct-grid-preview', 'aria-hidden': 'true' });
  const rowsIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, max: 8, value: draft.rows, 'aria-label': 'Rows', oninput: (e) => { draft.rows = Number(e.target.value) || 1; drawLayout(); } });
  const colsIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, max: 8, value: draft.cols, 'aria-label': 'Columns', oninput: (e) => { draft.cols = Number(e.target.value) || 1; drawLayout(); } });
  const pagesIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, max: 500, value: draft.pages, 'aria-label': 'Pages', oninput: (e) => { draft.pages = Number(e.target.value) || 1; drawLayout(); } });
  const presets = h('div', { class: 'ct-presets' }, ...GRIDS.map(([r, c, label]) => h('button', {
    type: 'button', class: 'ct-chip', 'data-grid': `${r}x${c}`,
    onclick: () => { draft.rows = r; draft.cols = c; rowsIn.value = r; colsIn.value = c; drawLayout(); },
  }, label)));
  function drawLayout() {
    const { rows, cols, per, pages } = gridOf(draft);
    presets.querySelectorAll('.ct-chip').forEach((b) => b.classList.toggle('on', b.dataset.grid === `${rows}x${cols}`));
    preview.style.setProperty('--rows', rows);
    preview.style.setProperty('--cols', cols);
    preview.replaceChildren(...Array.from({ length: per }, () => h('i')));
    const last = existing ? lastPocket(existing.id) : -1;
    const needs = Math.ceil((last + 1) / per);
    layoutNote.textContent = `${per} pockets a page × ${pages} page${pages === 1 ? '' : 's'} = ${(per * pages).toLocaleString()} cards.`
      + (needs > pages ? ` The cards already in it reach page ${needs}: the extra pages will show as “doesn't fit”.` : '');
    const fits = dexBox.querySelector('.ct-dex-fits');
    if (fits && draft.dexStart) fits.textContent = dexFits(draft);
  }
  drawLayout();
  drawDex();
  const layout = h('div', { class: 'ct-layout' },
    presets,
    h('div', { class: 'ct-row' },
      preview,
      h('label', { class: 'ct-check' }, rowsIn, ' rows'),
      h('span', {}, '×'),
      h('label', { class: 'ct-check' }, colsIn, ' columns'),
      h('label', { class: 'ct-check' }, pagesIn, ' pages')),
    h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', checked: draft.firstRight, onchange: (e) => { draft.firstRight = e.target.checked; } }),
      'Page 1 is on the right (the inside cover is on the left, like opening a real binder)'),
    layoutNote,
    existing && count ? h('div', { class: 'ct-row' },
      h('button', { type: 'button', class: 'ct-btn small', onclick: (e) => { const n = closeGaps(existing.id); e.target.nextSibling.textContent = n ? `Moved ${n} card${n === 1 ? '' : 's'} up.` : 'No gaps to close.'; drawLayout(); } }, 'Close up empty pockets'),
      h('span', { class: 'ct-dim small' })) : null);

  panel(ctx, existing ? 'Binder settings' : 'New binder', h('div', { class: 'ct-form' },
    field('Name', name, 'wide'),
    field('Game', gameBox, 'wide'),
    dexField,
    field('Colour', swatches, 'wide'),
    field('Pages and pockets', layout, 'wide'),
    field('Notes', h('textarea', { class: 'ct-input', rows: 2, oninput: (e) => { draft.notes = e.target.value; } }, draft.notes), 'wide'),
    order ? field('Place on the shelf', order, 'wide') : null), {
    label: existing ? 'Save' : 'Make binder',
    submit(close) {
      if (!draft.name.trim()) { name.focus(); return; }
      const saved = saveBinder({ ...draft, name: draft.name.trim() });
      close();
      if (!existing) ctx.go('binder', { binderId: saved.id });
    },
    remove: existing ? (close) => {
      if (!confirm(`Delete “${existing.name}”${count ? ` and the ${count} card${count === 1 ? '' : 's'} in it` : ''}? This can't be undone.`)) return;
      removeBinder(existing.id);
      close();
      ctx.go('room');
    } : null,
    removeLabel: 'Delete binder',
  });
}
