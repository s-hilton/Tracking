// Quick add, like Moxfield's "Add cards" box: type a name, pick it from the
// suggestions, choose the printing, finish, condition, language and how many,
// press Enter. The box stays ready for the next card; recent adds can be undone.
// A whole line also works: "4 Lightning Bolt (M10) 146 *F*".
import { h } from '../../ui.js';
import { GAMES, FINISHES, CONDITIONS, LANGUAGES } from './config.js';
import { addCopies, saveItem, items, money, todayIso, describe } from './data.js';
import { cardNames, printingsOf, lookupMtg, lookupPokemon } from './sources.js';
import { fromText } from './formats.js';
import { load, save } from '../../storage.js';
import { fill, options } from './parts.js';

// Built once per window and reused on every redraw, so typing is never interrupted.
export function quickAdd(ctx) {
  if (ctx.quickEl) { ctx.quickEl.sync(); return ctx.quickEl; }
  const last = load('cards:quick', {});
  const q = {
    game: last.game ?? 'mtg', name: '', printings: [], printing: null,
    finish: '', condition: last.condition ?? 'NM', language: last.language ?? 'en', qty: 1,
    names: [], active: -1, recent: [],
  };

  const input = h('input', { class: 'ct-input ct-qa-name', type: 'text', placeholder: 'Add a card: type a name…', autocomplete: 'off', spellcheck: false, 'aria-label': 'Card name' });
  const suggest = h('ul', { class: 'ct-qa-suggest', role: 'listbox', hidden: true });
  const printing = h('select', { class: 'ct-input ct-qa-printing', 'aria-label': 'Printing', disabled: true }, h('option', {}, 'Printing'));
  const finish = h('select', { class: 'ct-input ct-qa-small', 'aria-label': 'Finish' });
  const cond = h('select', { class: 'ct-input ct-qa-small', 'aria-label': 'Condition' }, ...options(Object.fromEntries(Object.keys(CONDITIONS).map((k) => [k, k])), q.condition));
  const lang = h('select', { class: 'ct-input ct-qa-small', 'aria-label': 'Language' }, ...options(Object.fromEntries(Object.keys(LANGUAGES).map((k) => [k, k.toUpperCase()])), q.language));
  const qty = h('input', { class: 'ct-input ct-qa-qty', type: 'number', min: 1, value: 1, 'aria-label': 'How many' });
  const addBtn = h('button', { type: 'button', class: 'ct-btn gold', disabled: true }, 'Add');
  const thumb = h('img', { class: 'ct-qa-thumb', alt: '', hidden: true, referrerPolicy: 'no-referrer' });
  const note = h('span', { class: 'ct-qa-note ct-dim' });
  const recent = h('div', { class: 'ct-qa-recent' });
  const gameSeg = h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Game' });

  const el = h('section', { class: 'ct-quickadd' },
    h('div', { class: 'ct-qa-row' },
      gameSeg,
      h('div', { class: 'ct-qa-namebox' }, input, suggest),
      printing, finish, cond, lang, qty, addBtn, thumb),
    h('div', { class: 'ct-qa-row small' }, note, recent));

  const remember = () => save('cards:quick', { game: q.game, condition: q.condition, language: q.language });

  function drawGame() {
    fill(gameSeg, Object.entries(GAMES).map(([k, g]) => h('button', {
      type: 'button', class: q.game === k ? 'on' : '', title: g.label,
      onclick: () => { q.game = k; remember(); reset(); drawGame(); input.focus(); },
    }, g.icon)));
    input.placeholder = `Add a ${GAMES[q.game].label} card: type a name…`;
  }

  function reset() {
    q.name = ''; q.printings = []; q.printing = null; q.names = []; q.active = -1;
    input.value = ''; suggest.hidden = true;
    fill(printing, h('option', {}, 'Printing')); printing.disabled = true;
    drawFinishes(); addBtn.disabled = true; thumb.hidden = true;
  }

  function drawFinishes() {
    const all = FINISHES[q.game];
    const avail = q.printing?.finishes ?? Object.keys(all);
    if (!avail.includes(q.finish)) q.finish = avail[0];
    fill(finish, Object.entries(all).filter(([k]) => avail.includes(k)).map(([k, label]) => h('option', { value: k, selected: k === q.finish }, label)));
    thumb.hidden = !q.printing?.imageUrl;
    if (q.printing?.imageUrl) thumb.src = q.printing.imageUrl;
    note.textContent = q.printing ? `${q.printing.setName} #${q.printing.collectorNumber} · ${money(q.printing.prices?.tcgplayer?.[q.finish])}` : 'Tip: paste a line like "4 Lightning Bolt (M10) 146 *F*" and press Enter.';
  }

  // ---- Name suggestions ----
  let timer; let asked = 0;
  input.addEventListener('input', () => {
    q.printing = null; addBtn.disabled = true;
    clearTimeout(timer);
    const text = input.value;
    if (/^\d+\s*x?\s+\S/.test(text) || /\([A-Za-z0-9]{2,6}\)/.test(text)) { suggest.hidden = true; return; } // a whole line
    timer = setTimeout(async () => {
      const mine = ++asked;
      try { q.names = await cardNames(q.game, text); } catch { q.names = []; }
      if (mine !== asked) return;
      q.active = q.names.length ? 0 : -1;
      drawSuggest();
    }, 180);
  });
  function drawSuggest() {
    suggest.hidden = !q.names.length;
    fill(suggest, q.names.map((name, i) => h('li', {
      role: 'option', class: i === q.active ? 'on' : '', 'aria-selected': String(i === q.active),
      onmousedown: (e) => { e.preventDefault(); pickName(name); },
    }, name)));
  }
  input.addEventListener('blur', () => setTimeout(() => { suggest.hidden = true; }, 120));
  input.addEventListener('keydown', (e) => {
    if (!suggest.hidden && q.names.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      q.active = (q.active + (e.key === 'ArrowDown' ? 1 : -1) + q.names.length) % q.names.length;
      drawSuggest();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (q.printing) add();
      else if (/^\d+\s*x?\s+\S/.test(input.value) || /\([A-Za-z0-9]{2,6}\)/.test(input.value)) addLines(input.value);
      else if (!suggest.hidden && q.names[q.active]) pickName(q.names[q.active]);
      else if (input.value.trim()) pickName(input.value.trim());
    } else if (e.key === 'Escape') { suggest.hidden = true; }
  });

  async function pickName(name) {
    suggest.hidden = true;
    input.value = name;
    q.name = name;
    note.textContent = 'Finding printings…';
    try { q.printings = await printingsOf(q.game, name); } catch (err) { note.textContent = `Couldn't search: ${err.message}`; return; }
    if (!q.printings.length) { note.textContent = 'No printings found for that name.'; return; }
    const lastSet = load('cards:quick', {}).lastSet;
    q.printing = q.printings.find((p) => p.setCode === lastSet) ?? q.printings[0];
    fill(printing, q.printings.map((p, i) => h('option', { value: String(i), selected: p === q.printing },
      `${p.setCode.toUpperCase()} · ${p.setName} #${p.collectorNumber} (${p.releaseYear})${p.variant ? ` · ${p.variant}` : ''}`)));
    printing.disabled = false;
    addBtn.disabled = false;
    drawFinishes();
    qty.focus(); qty.select();
  }
  printing.addEventListener('change', () => { q.printing = q.printings[Number(printing.value)]; drawFinishes(); });
  finish.addEventListener('change', () => { q.finish = finish.value; drawFinishes(); });
  cond.addEventListener('change', () => { q.condition = cond.value; remember(); });
  lang.addEventListener('change', () => { q.language = lang.value; remember(); });
  for (const box of [qty, printing, finish, cond, lang]) box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && q.printing) { e.preventDefault(); add(); } });
  addBtn.addEventListener('click', () => add());

  const target = () => ({ status: ctx.state.tab === 'want' ? 'want' : 'owned', placeId: ctx.state.tab === 'want' ? '' : ctx.state.placeId && ctx.state.placeId !== 'unsorted' ? ctx.state.placeId : '' });

  function add() {
    if (!q.printing) return;
    const n = Math.max(1, Math.round(Number(qty.value) || 1));
    const { finishes: _f, ...draft } = q.printing;
    const { status, placeId } = target();
    const item = addCopies({ ...draft, finish: q.finish, condition: q.condition, language: q.language, status, acquiredOn: status === 'owned' ? todayIso() : '' }, n, placeId);
    save('cards:quick', { ...load('cards:quick', {}), lastSet: draft.setCode });
    pushRecent(item, n);
    qty.value = 1;
    reset();
    setTimeout(() => input.focus(), 60); // after the list redraws
  }

  // "4 Lightning Bolt (M10) 146 *F*" typed or pasted straight in.
  async function addLines(text) {
    const rows = fromText(text, q.game);
    if (!rows.length) return;
    note.textContent = 'Matching…';
    try {
      const drafts = q.game === 'mtg' ? await lookupMtg(rows) : await lookupPokemon(rows);
      const { status, placeId } = target();
      rows.forEach((row, i) => {
        const d = drafts[i];
        if (!d) { note.textContent = `Couldn't find "${row.name}".`; return; }
        const { finishes = [], ...draft } = d;
        const fin = row.finish && finishes.includes(row.finish) ? row.finish : draft.finish;
        pushRecent(addCopies({ ...draft, finish: fin, condition: q.condition, language: q.language, status, acquiredOn: status === 'owned' ? todayIso() : '' }, row.qty, placeId), row.qty);
      });
      reset();
      setTimeout(() => input.focus(), 60);
    } catch (err) { note.textContent = `Couldn't search: ${err.message}`; }
  }

  function pushRecent(item, n) {
    q.recent.unshift({ id: item.id, n, label: describe(item) });
    q.recent = q.recent.slice(0, 6);
    drawRecent();
  }
  function drawRecent() {
    fill(recent, q.recent.map((r, index) => h('span', { class: 'ct-qa-chip' }, `+${r.n} ${r.label}`,
      h('button', {
        type: 'button', title: 'Undo', onclick: () => {
          const item = items.get(r.id);
          if (item) { if (item.quantity > r.n) saveItem({ ...item, quantity: item.quantity - r.n }); else items.remove(item.id); }
          q.recent.splice(index, 1); drawRecent();
        },
      }, '↶'))));
  }

  drawGame();
  reset();
  el.sync = () => { addBtn.textContent = ctx.state.tab === 'want' ? 'Want' : 'Add'; };
  el.sync();
  ctx.quickEl = el;
  return el;
}
