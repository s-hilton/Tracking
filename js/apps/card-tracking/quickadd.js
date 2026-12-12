// Quick add, like Moxfield's "Add cards" box. Start typing a name: matching names
// drop down, and the printings of the highlighted name appear as pictures underneath,
// with their set, number and price. Arrow keys move between names; click a printing
// (or keep the one picked for you), set finish / condition / language / how many /
// where it goes, and press Enter. The box stays ready for the next card; recent adds
// can be undone. A whole line also works: "4 Lightning Bolt (M10) 146 *F*".
import { h } from '../../ui.js';
import { GAMES, FINISHES, CONDITIONS, LANGUAGES, PLACE_KINDS } from './config.js';
import { addCopies, saveItem, items, places, money, todayIso, describe } from './data.js';
import { cardNames, printingsOf, lookupMtg, lookupPokemon } from './sources.js';
import { fromText } from './formats.js';
import { load, save } from '../../storage.js';
import { fill, options } from './parts.js';

const isLine = (text) => /^\d+\s*x?\s+\S/.test(text) || /\([A-Za-z0-9]{2,6}\)/.test(text);
const cache = new Map(); // "game|name" -> printings

async function printingsFor(game, name) {
  const key = `${game}|${name.toLowerCase()}`;
  if (!cache.has(key)) cache.set(key, printingsOf(game, name).catch((err) => { cache.delete(key); throw err; }));
  return cache.get(key);
}

// Built once per window and reused on every redraw, so typing is never interrupted.
export function quickAdd(ctx) {
  if (ctx.quickEl) { ctx.quickEl.sync(); return ctx.quickEl; }
  const last = load('cards:quick', {});
  const q = {
    game: last.game ?? 'mtg', name: '', printings: [], printing: null, setFilter: '',
    finish: '', condition: last.condition ?? 'NM', language: last.language ?? 'en',
    names: [], active: -1, recent: [], placeId: null,
  };

  const input = h('input', { class: 'ct-input ct-qa-name', type: 'text', placeholder: 'Add a card: start typing a name…', autocomplete: 'off', spellcheck: false, 'aria-label': 'Card name', role: 'combobox', 'aria-expanded': 'false' });
  const suggest = h('ul', { class: 'ct-qa-suggest', role: 'listbox', hidden: true });
  const where = h('select', { class: 'ct-input ct-qa-where', 'aria-label': 'Put it in', title: 'Where the new copies go' });
  const finish = h('select', { class: 'ct-input ct-qa-small', 'aria-label': 'Finish' });
  const cond = h('select', { class: 'ct-input ct-qa-small', 'aria-label': 'Condition' }, ...options(Object.fromEntries(Object.keys(CONDITIONS).map((k) => [k, k])), q.condition));
  const lang = h('select', { class: 'ct-input ct-qa-small', 'aria-label': 'Language' }, ...options(Object.fromEntries(Object.keys(LANGUAGES).map((k) => [k, k.toUpperCase()])), q.language));
  const qty = h('input', { class: 'ct-input ct-qa-qty', type: 'number', min: 1, value: 1, 'aria-label': 'How many' });
  const addBtn = h('button', { type: 'button', class: 'ct-btn gold', disabled: true }, 'Add');
  const note = h('span', { class: 'ct-qa-note ct-dim' });
  const recent = h('div', { class: 'ct-qa-recent' });
  const gameSeg = h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Game' });
  const stripHead = h('div', { class: 'ct-qa-strip-head' });
  const strip = h('div', { class: 'ct-qa-strip', role: 'listbox', 'aria-label': 'Printings' });
  const stripBox = h('div', { class: 'ct-qa-stripbox', hidden: true }, stripHead, strip);

  const el = h('section', { class: 'ct-quickadd' },
    h('div', { class: 'ct-qa-row' },
      gameSeg,
      h('div', { class: 'ct-qa-namebox' }, input, suggest),
      finish, cond, lang, qty, where, addBtn),
    stripBox,
    h('div', { class: 'ct-qa-row small' }, note, recent));

  const remember = () => save('cards:quick', { ...load('cards:quick', {}), game: q.game, condition: q.condition, language: q.language });

  function drawGame() {
    fill(gameSeg, Object.entries(GAMES).map(([k, g]) => h('button', {
      type: 'button', class: q.game === k ? 'on' : '', title: g.label,
      onclick: () => { q.game = k; remember(); reset(); drawGame(); input.focus(); },
    }, g.icon)));
    input.placeholder = `Add a ${GAMES[q.game].label} card: start typing a name…`;
  }

  function drawWhere() {
    const want = ctx.state.tab === 'want';
    where.hidden = want;
    if (want) return;
    const fromView = ctx.state.placeId && ctx.state.placeId !== 'unsorted' ? ctx.state.placeId : '';
    if (q.placeId == null || q.viewPlace !== fromView) { q.placeId = fromView; q.viewPlace = fromView; }
    const list = places.all().sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
    fill(where, h('option', { value: '', selected: !q.placeId }, '→ Unsorted'),
      ...Object.keys(PLACE_KINDS).map((kind) => {
        const group = list.filter((p) => p.kind === kind);
        return group.length ? h('optgroup', { label: PLACE_KINDS[kind].plural }, ...group.map((p) => h('option', { value: p.id, selected: p.id === q.placeId }, `→ ${p.name}`))) : null;
      }));
  }
  where.addEventListener('change', () => { q.placeId = where.value; });

  function reset() {
    q.name = ''; q.printings = []; q.printing = null; q.names = []; q.active = -1; q.setFilter = '';
    input.value = ''; closeSuggest();
    stripBox.hidden = true;
    drawFinishes(); addBtn.disabled = true;
  }

  function drawFinishes() {
    const all = FINISHES[q.game];
    const avail = q.printing?.finishes ?? Object.keys(all);
    if (!avail.includes(q.finish)) q.finish = avail[0];
    fill(finish, Object.entries(all).filter(([k]) => avail.includes(k)).map(([k, label]) => h('option', { value: k, selected: k === q.finish }, label)));
    note.textContent = q.printing
      ? `${q.printing.name} · ${q.printing.setName} #${q.printing.collectorNumber}${q.printing.variant ? ` · ${q.printing.variant}` : ''} · ${money(q.printing.prices?.tcgplayer?.[q.finish])} — press Enter to add`
      : 'Start typing a name; its printings show up below. Or type a whole line like "4 Lightning Bolt (M10) 146 *F*".';
  }

  // ---- Names as you type ----
  let timer; let asked = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const text = input.value;
    if (isLine(text) || text.trim().length < 2) { closeSuggest(); if (!text.trim()) reset(); return; }
    timer = setTimeout(async () => {
      const mine = ++asked;
      let names = [];
      try { names = await cardNames(q.game, text); } catch { names = []; }
      if (mine !== asked) return;
      q.names = names;
      q.active = names.length ? 0 : -1;
      drawSuggest();
      if (names.length) preview(names[0]);
      else { note.textContent = 'No card by that name.'; stripBox.hidden = true; }
    }, 200);
  });

  function closeSuggest() { suggest.hidden = true; input.setAttribute('aria-expanded', 'false'); }
  function drawSuggest() {
    suggest.hidden = !q.names.length;
    input.setAttribute('aria-expanded', String(!suggest.hidden));
    fill(suggest, q.names.map((name, i) => h('li', {
      role: 'option', class: i === q.active ? 'on' : '', 'aria-selected': String(i === q.active),
      onmousedown: (e) => { e.preventDefault(); q.active = i; drawSuggest(); preview(name, { focusQty: true }); },
      onmouseenter: () => { if (q.active !== i) { q.active = i; drawSuggest(); preview(name); } },
    }, name)));
  }
  input.addEventListener('blur', () => setTimeout(closeSuggest, 150));
  input.addEventListener('focus', () => { if (q.names.length && !q.printing) drawSuggest(); });

  input.addEventListener('keydown', (e) => {
    if (!suggest.hidden && q.names.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      q.active = (q.active + (e.key === 'ArrowDown' ? 1 : -1) + q.names.length) % q.names.length;
      drawSuggest();
      preview(q.names[q.active]);
    } else if (e.key === 'ArrowRight' && q.printings.length && input.selectionStart === input.value.length && q.printing) {
      e.preventDefault(); stepPrinting(1);
    } else if (e.key === 'ArrowLeft' && q.printings.length && q.printing && input.selectionStart === input.value.length) {
      e.preventDefault(); stepPrinting(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isLine(input.value)) addLines(input.value);
      else if (q.printing && q.printing.name.toLowerCase() === (q.names[q.active] ?? q.name).toLowerCase()) add();
      else if (q.names[q.active]) preview(q.names[q.active], { thenAdd: true });
      else if (input.value.trim()) preview(input.value.trim(), { thenAdd: true });
    } else if (e.key === 'Escape') { closeSuggest(); }
  });

  // Show every printing of a name; the newest (or the set you used last) is picked.
  let previewing = 0;
  async function preview(name, { focusQty = false, thenAdd = false } = {}) {
    const mine = ++previewing;
    stripBox.hidden = false;
    fill(stripHead, h('span', {}, `Finding printings of ${name}…`));
    if (!q.printings.length || q.name !== name) fill(strip, Array.from({ length: 6 }, () => h('div', { class: 'ct-qa-print loading' })));
    let list;
    try { list = await printingsFor(q.game, name); } catch (err) { if (mine === previewing) fill(stripHead, h('span', { class: 'ct-error' }, `Couldn't search: ${err.message}`)); return; }
    if (mine !== previewing) return;
    if (!list.length) { fill(stripHead, h('span', {}, `No printings found for ${name}.`)); fill(strip); return; }
    if (q.name !== name) {
      q.name = name; q.printings = list; q.setFilter = '';
      const lastSet = load('cards:quick', {}).lastSet;
      q.printing = list.find((p) => p.setCode === lastSet) ?? list[0];
    }
    addBtn.disabled = false;
    drawStrip();
    drawFinishes();
    if (thenAdd) add();
    else if (focusQty) { input.value = name; closeSuggest(); qty.focus(); qty.select(); }
  }

  function stepPrinting(d) {
    const list = shownPrintings();
    const i = list.indexOf(q.printing);
    q.printing = list[(i + d + list.length) % list.length];
    drawStrip(); drawFinishes();
    strip.querySelector('.ct-qa-print.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  const shownPrintings = () => {
    const f = q.setFilter.trim().toLowerCase();
    return f ? q.printings.filter((p) => `${p.setCode} ${p.setName} ${p.collectorNumber} ${p.releaseYear} ${p.variant}`.toLowerCase().includes(f)) : q.printings;
  };

  function drawStrip() {
    const list = shownPrintings();
    const filterBox = q.printings.length > 10 ? h('input', {
      class: 'ct-input ct-qa-setfilter', type: 'search', placeholder: 'Filter printings: set, year, variant…', value: q.setFilter,
      oninput: (e) => { q.setFilter = e.target.value; const pos = e.target.selectionStart; drawStrip(); const box = stripHead.querySelector('input'); box?.focus(); box?.setSelectionRange(pos, pos); },
    }) : null;
    fill(stripHead,
      h('span', {}, h('b', {}, q.name), ` · ${q.printings.length} printing${q.printings.length === 1 ? '' : 's'}`, h('small', { class: 'ct-dim' }, ' — click one, or use ← → keys')),
      filterBox);
    fill(strip, list.slice(0, 80).map((p) => h('button', {
      type: 'button', class: `ct-qa-print${p === q.printing ? ' on' : ''}`, role: 'option', 'aria-selected': String(p === q.printing),
      title: `${p.setName} #${p.collectorNumber} (${p.releaseYear})${p.variant ? ` · ${p.variant}` : ''}`,
      onclick: () => { q.printing = p; input.value = q.name; closeSuggest(); drawStrip(); drawFinishes(); qty.focus(); qty.select(); },
      ondblclick: () => { q.printing = p; add(); },
    },
    h('img', { src: p.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
    h('span', { class: 'ct-qa-print-set' }, `${p.setCode.toUpperCase()} #${p.collectorNumber}`),
    h('span', { class: 'ct-qa-print-name' }, p.setName),
    p.variant ? h('span', { class: 'ct-qa-print-variant' }, p.variant) : null,
    h('span', { class: 'ct-qa-print-price' }, money(p.prices?.tcgplayer?.[p.finishes?.includes(q.finish) ? q.finish : p.finish])))));
    if (!list.length) fill(strip, h('p', { class: 'ct-dim' }, 'No printing matches that filter.'));
  }

  finish.addEventListener('change', () => { q.finish = finish.value; drawFinishes(); drawStrip(); });
  cond.addEventListener('change', () => { q.condition = cond.value; remember(); });
  lang.addEventListener('change', () => { q.language = lang.value; remember(); });
  for (const box of [qty, finish, cond, lang, where]) box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && q.printing) { e.preventDefault(); add(); } });
  addBtn.addEventListener('click', () => (isLine(input.value) ? addLines(input.value) : add()));

  const target = () => {
    const want = ctx.state.tab === 'want';
    return { status: want ? 'want' : 'owned', placeId: want ? '' : q.placeId ?? '' };
  };

  function add() {
    if (!q.printing) return;
    const n = Math.max(1, Math.round(Number(qty.value) || 1));
    const { finishes: _f, ...draft } = q.printing;
    const { status, placeId } = target();
    const item = addCopies({ ...draft, finish: q.finish, condition: q.condition, language: q.language, status, acquiredOn: status === 'owned' ? todayIso() : '' }, n, placeId);
    save('cards:quick', { ...load('cards:quick', {}), lastSet: draft.setCode });
    pushRecent(item, n, placeId);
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
      const missing = [];
      rows.forEach((row, i) => {
        const d = drafts[i];
        if (!d) { missing.push(row.name); return; }
        const { finishes = [], ...draft } = d;
        const fin = row.finish && finishes.includes(row.finish) ? row.finish : draft.finish;
        pushRecent(addCopies({ ...draft, finish: fin, condition: q.condition, language: q.language, status, acquiredOn: status === 'owned' ? todayIso() : '' }, row.qty, placeId), row.qty, placeId);
      });
      reset();
      if (missing.length) note.textContent = `Couldn't find: ${missing.join(', ')}`;
      setTimeout(() => input.focus(), 60);
    } catch (err) { note.textContent = `Couldn't search: ${err.message}`; }
  }

  function pushRecent(item, n, placeId) {
    q.recent.unshift({ id: item.id, n, placeId, label: `${describe(item)}${placeId ? ` → ${places.get(placeId)?.name ?? ''}` : ''}` });
    q.recent = q.recent.slice(0, 6);
    drawRecent();
  }
  function drawRecent() {
    fill(recent, q.recent.map((r, index) => h('span', { class: 'ct-qa-chip' }, `+${r.n} ${r.label}`,
      h('button', {
        type: 'button', title: 'Undo', onclick: () => {
          const item = items.get(r.id);
          if (item) {
            if (item.quantity > r.n) {
              const placements = (item.placements ?? []).map((p) => (p.placeId === r.placeId ? { ...p, qty: p.qty - r.n } : p)).filter((p) => p.qty > 0);
              saveItem({ ...item, quantity: item.quantity - r.n, placements });
            } else items.remove(item.id);
          }
          q.recent.splice(index, 1); drawRecent();
        },
      }, '↶'))));
  }

  drawGame();
  reset();
  el.sync = () => { addBtn.textContent = ctx.state.tab === 'want' ? 'Want it' : 'Add'; drawWhere(); };
  el.sync();
  ctx.quickEl = el;
  return el;
}
