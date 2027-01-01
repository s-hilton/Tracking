// New Year's Bingo Cards app: fill a bingo card with what you hope to do in the year, then
// mark squares off as they happen. Lives in the Planning folder (js/apps/planning/planning.js).
// Self-contained: this folder + supabase/migrations/*_bingo_cards.sql.
import { h, loadStyles } from '../../ui.js';
import { createCollection } from '../../cloud.js';
import { loadSetting, saveSetting } from '../../synced.js';
import { onIntent } from '../../intents.js';
import { SIZES, MAX_TEXT, newCard, fillCells, freeIndex, isDone, capacity, filled, emptyCount, nextEmpty, setText, setDone, reshape, shuffle, bingos } from './card.js';
import { IDEAS } from './ideas.js';
import { savePicture } from './picture.js';

loadStyles(new URL('./new-years-bingo.css', import.meta.url));

const ID = 'new-years-bingo';
const store = createCollection({
  table: 'bingo_cards',
  key: 'bingo_cards',
  toRow: (c) => ({
    id: c.id, title: c.title, year: c.year, size: c.size, free: c.free, cells: c.cells,
    created_at: new Date(c.created ?? Date.now()).toISOString(), updated_at: new Date(c.updated ?? Date.now()).toISOString(),
  }),
  fromRow: (r) => ({
    id: r.id, title: r.title ?? '', year: r.year, size: r.size, free: r.free, cells: fillCells(r.cells, r.size),
    created: Date.parse(r.created_at) || 0, updated: Date.parse(r.updated_at) || 0,
  }),
  order: { column: 'created_at', ascending: false },
});
store.subscribe(() => window.dispatchEvent(new Event('badges-changed')));

const save = (card) => store.upsert({ ...card, created: card.created ?? Date.now(), updated: Date.now() });
// Newest year first, then newest card.
const sorted = () => [...store.all()].sort((a, b) => b.year - a.year || (b.created ?? 0) - (a.created ?? 0));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
function today() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
const niceDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default {
  id: ID,
  name: 'New Year’s Bingo Cards',
  icon: '🎉',
  color: '#1e2a5a',
  size: { w: 660, h: 820 },

  // On the sticky note: cards for this year or later that still have empty squares. The
  // squares themselves stay off it, since they have all year and nothing comes due.
  todos: () => sorted()
    .filter((c) => c.year >= new Date().getFullYear() && emptyCount(c) > 0)
    .map((c) => ({ id: c.id, text: `Finish filling in “${c.title || 'Untitled'}” (${c.year})`, detail: `${plural(emptyCount(c), 'empty square')}`, open: { card: c.id } })),

  mount(root) {
    let cardId = loadSetting(`${ID}:ui`, {}).card;
    let mode = null; // 'fill' (write in the squares) or 'mark' (tick them off)
    let sel = -1;    // the square being written in
    let allIdeas = false;
    let built = '';  // what the current screen was built for; anything else is patched in place
    let ui = {};

    const host = h('div', { class: 'app bingo' });
    root.append(host);
    const card = () => store.get(cardId);

    function show(id, nextMode) {
      cardId = id;
      const c = card();
      mode = nextMode ?? (c && emptyCount(c) ? 'fill' : 'mark');
      sel = c && mode === 'fill' ? nextEmpty(c) : -1;
      saveSetting(`${ID}:ui`, { card: id });
      update();
    }
    function create() {
      const c = newCard();
      save(c);
      show(c.id, 'fill');
      ui.text?.focus();
    }
    function setMode(next, square) {
      mode = next;
      sel = next === 'fill' ? square ?? nextEmpty(card()) : -1;
      update();
      if (square != null) ui.text.focus();
    }
    function tap(i) {
      const c = card();
      if (i === freeIndex(c)) return;
      if (mode === 'fill') { sel = i; update(); ui.text.focus(); ui.text.select(); return; }
      if (!c.cells[i].text.trim()) { setMode('fill', i); return; }
      save(setDone(c, i, c.cells[i].done ? '' : today()));
    }
    function next(event) {
      event.preventDefault();
      sel = nextEmpty(card(), sel);
      update();
      if (sel >= 0) ui.text.focus();
    }
    function addIdea(text) {
      const c = card();
      const spot = sel >= 0 && !c.cells[sel].text.trim() ? sel : nextEmpty(c);
      if (spot < 0) return;
      const filledIn = setText(c, spot, text);
      sel = nextEmpty(filledIn, spot);
      save(filledIn);
    }

    // ---- Building the screen ------------------------------------------------------
    function build(c) {
      ui = {};
      ui.tabs = h('div', { class: 'bingo-tabs' });
      const bar = h('div', { class: 'bingo-bar' }, ui.tabs, h('button', { class: 'btn primary', onclick: create }, '＋ New card'));
      if (!c) {
        host.replaceChildren(h('div', { class: 'bingo-empty' },
          h('div', { class: 'bingo-empty-icon', 'aria-hidden': 'true' }, '🎉'),
          h('h2', {}, 'Make your New Year’s bingo card'),
          h('p', { class: 'muted' }, 'Fill the squares with things you hope to do this year, then mark them off as they happen. Five in a row is a bingo!'),
          h('button', { class: 'btn primary', onclick: create }, 'Make a card')));
        return;
      }

      const modeBtn = (key, label) => h('button', { class: mode === key ? 'on' : '', 'aria-pressed': String(mode === key), onclick: () => setMode(key) }, label);
      const tools = h('div', { class: 'bingo-bar' },
        h('div', { class: 'seg' }, modeBtn('fill', 'Fill in'), modeBtn('mark', 'Mark off')),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn', title: 'Download the card as a picture to print or share', onclick: () => savePicture(card()) }, 'Save picture'),
        h('button', {
          class: 'btn ghost danger',
          onclick: () => {
            if (!confirm(`Delete “${card().title || 'Untitled'}” (${card().year})? This can't be undone.`)) return;
            const id = cardId;
            cardId = null;
            store.remove(id);
          },
        }, 'Delete'));

      ui.year = h('div', { class: 'bingo-year' });
      ui.title = h('div', { class: 'bingo-title' });
      ui.cells = c.cells.map((_, i) => h('button', { type: 'button', class: 'bingo-cell', onclick: () => tap(i) }));
      const board = h('section', { class: 'bingo-card', 'aria-label': 'Bingo card' },
        ui.year, ui.title,
        h('div', { class: 'bingo-grid', style: `--n:${c.size}` },
          ...(c.size === 5 ? [...'BINGO'].map((l) => h('span', { class: 'bingo-letter', 'aria-hidden': 'true' }, l)) : []),
          ...ui.cells));
      ui.status = h('p', { class: 'bingo-status', role: 'status' });

      host.replaceChildren(bar, tools, ...(mode === 'fill' ? buildEditor(c) : []), ui.status, board, ...(mode === 'fill' ? [buildIdeas()] : []));
    }

    function buildEditor(c) {
      ui.titleInput = h('input', { class: 'input', 'aria-label': 'Card title', placeholder: 'Card title', maxLength: 60, oninput: (e) => save({ ...card(), title: e.target.value }) });
      ui.yearInput = h('input', {
        class: 'input bingo-year-input', type: 'number', min: 2000, max: 2100, 'aria-label': 'Year',
        onchange: (e) => {
          const year = Math.round(Number(e.target.value));
          if (year >= 2000 && year <= 2100) save({ ...card(), year });
          else e.target.value = card().year;
        },
      });
      const change = (size, free) => {
        const shaped = reshape(card(), size, free);
        if (!shaped) return;
        sel = nextEmpty(shaped);
        save(shaped);
      };
      ui.sizes = SIZES.map((n) => h('button', { class: n === c.size ? 'on' : '', 'aria-pressed': String(n === c.size), onclick: () => change(n, card().free) }, `${n} × ${n}`));
      ui.free = h('input', { type: 'checkbox', checked: c.free, onchange: (e) => change(card().size, e.target.checked) });
      ui.shuffle = h('button', { class: 'btn', onclick: () => save(shuffle(card())) }, 'Shuffle');
      ui.text = h('input', {
        class: 'input', maxLength: MAX_TEXT, enterkeyhint: 'next', 'aria-label': 'What goes in this square',
        oninput: (e) => { if (sel >= 0) save(setText(card(), sel, e.target.value)); },
      });
      ui.next = h('button', { class: 'btn primary' }, 'Next');
      return [
        h('div', { class: 'bingo-bar' }, ui.titleInput, ui.yearInput),
        h('div', { class: 'bingo-bar' },
          h('div', { class: 'seg' }, ...ui.sizes),
          c.size % 2 ? h('label', { class: 'bingo-check' }, ui.free, 'Free space') : null,
          h('span', { class: 'spacer' }), ui.shuffle),
        h('form', { class: 'bingo-bar bingo-write', onsubmit: next }, ui.text, ui.next),
      ];
    }
    function buildIdeas() {
      ui.ideas = h('div', { class: 'bingo-ideas' });
      return h('section', { class: 'bingo-idea-box' }, h('h3', {}, 'Need ideas? Tap one to add it'), ui.ideas);
    }

    // ---- Filling it in: runs on every change, leaving whatever you're typing in alone ----
    const setValue = (input, value) => { if (input.value !== String(value)) input.value = value; };
    function patch(c, cards) {
      ui.tabs.replaceChildren(...cards.map((x) => h('button', { class: `bingo-tab${x.id === c.id ? ' on' : ''}`, 'aria-pressed': String(x.id === c.id), onclick: () => show(x.id) }, `${x.year} · ${x.title || 'Untitled'}`)));
      ui.year.textContent = c.year;
      ui.title.textContent = c.title || 'Untitled';

      const lines = bingos(c);
      const won = new Set(lines.flat());
      const mid = freeIndex(c);
      c.cells.forEach((cell, i) => {
        const el = ui.cells[i];
        const done = isDone(c, i);
        const text = i === mid ? '★ FREE' : cell.text;
        el.className = ['bingo-cell', done && 'done', won.has(i) && 'won', i === sel && 'sel', i === mid && 'free', (text.length > 35 || /\S{10}/.test(text)) && 'long'].filter(Boolean).join(' ');
        el.disabled = i === mid;
        el.title = cell.done ? `${text} (done ${niceDate(cell.done)})` : text;
        el.setAttribute('aria-label', i === mid ? 'Free space' : `Square ${i + 1}: ${text || 'empty'}${done ? ', done' : ''}`);
        if (mode === 'mark' && i !== mid) el.setAttribute('aria-pressed', String(done));
        el.replaceChildren(h('span', {}, text || (mode === 'fill' ? '＋' : '')));
      });

      const left = emptyCount(c);
      const total = filled(c).length;
      const marked = filled(c).filter((x) => x.done).length;
      ui.status.classList.toggle('bingo-win', mode === 'mark' && lines.length > 0);
      if (mode === 'fill') ui.status.textContent = left ? `${plural(left, 'square')} left to fill` : 'Your card is full. Switch to Mark off when something happens!';
      else if (!left && total && marked === total) ui.status.textContent = '🎆 Full card! You did everything.';
      else ui.status.textContent = `${lines.length ? `🎉 ${lines.length === 1 ? 'Bingo!' : `${lines.length} bingos!`} ` : ''}${marked} of ${total} done${total ? '' : '. Fill in some squares first'}`;

      if (mode !== 'fill') return;
      setValue(ui.titleInput, c.title);
      if (document.activeElement !== ui.yearInput) setValue(ui.yearInput, c.year);
      SIZES.forEach((n, k) => {
        const fits = total <= capacity(n, c.free);
        ui.sizes[k].disabled = !fits;
        ui.sizes[k].title = fits ? '' : 'Too many squares are filled in for this size';
      });
      ui.free.checked = c.free;
      ui.free.disabled = !c.free && total > capacity(c.size, true);
      ui.shuffle.disabled = total < 2;
      ui.text.disabled = sel < 0;
      setValue(ui.text, sel >= 0 ? c.cells[sel].text : '');
      ui.text.placeholder = sel >= 0 ? `Square ${sel + 1}: something you hope to do…` : 'Tap a square to change it';
      ui.next.disabled = !left;
      const used = new Set(c.cells.map((x) => x.text.trim().toLowerCase()));
      const ideas = left ? IDEAS.filter((x) => !used.has(x.toLowerCase())) : [];
      ui.ideas.parentElement.hidden = !ideas.length;
      ui.ideas.replaceChildren(
        ...(allIdeas ? ideas : ideas.slice(0, 12)).map((x) => h('button', { class: 'bingo-idea', onclick: () => addIdea(x) }, x)),
        ideas.length > 12 ? h('button', { class: 'link-btn', onclick: () => { allIdeas = !allIdeas; update(); } }, allIdeas ? 'Show fewer' : 'More ideas') : '');
    }

    function update() {
      const cards = sorted();
      if (!card()) { cardId = cards[0]?.id; mode = null; }
      const c = card();
      if (c && !mode) { mode = emptyCount(c) ? 'fill' : 'mark'; sel = mode === 'fill' ? nextEmpty(c) : -1; }
      if (c && (sel >= c.cells.length || sel === freeIndex(c))) sel = nextEmpty(c); // reshaped on another device
      const key = c ? [c.id, mode, c.size].join() : 'empty';
      if (key !== built) { built = key; build(c); }
      if (c) patch(c, cards);
    }

    update();
    const offStore = store.subscribe(update);
    const offIntent = onIntent(ID, (intent) => { if (store.get(intent?.card)) show(intent.card); });
    return () => { offStore(); offIntent(); };
  },
};
