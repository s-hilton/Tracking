// Adding cards to a binder with Scryfall.
//
//   Type a name     → names drop down; pick one and every printing shows as pictures
//   Type a search   → any Scryfall search, e.g.  e:dsk r:m   t:dragon is:showcase   (press Enter)
//   Click pictures to pick one or more, then Add. Double-click adds just that one.
//   New cards go in as "looking for" (grey) unless "I own these" is ticked.
import { h } from '../../ui.js';
import { FINISHES } from './config.js';
import { slotsIn, addToBinder, money, priceFor } from './data.js';
import { cardNames, printingsOf, search } from './scryfall.js';
import { fill } from './parts.js';

const looksLikeSearch = (text) => /[:<>=]/.test(text) || /^\?/.test(text);

export function finder(ctx, binder) {
  ctx.finders ??= new Map();
  const cached = ctx.finders.get(binder.id);
  if (cached) { cached.sync(); return cached; }

  const st = { names: [], active: -1, results: [], picked: new Set(), title: '', busy: false, note: '' };
  let timer = 0;
  let ticket = 0;

  const input = h('input', {
    class: 'ct-input ct-find-input', type: 'search', autocomplete: 'off', spellcheck: false,
    placeholder: 'Add cards: type a name, or a Scryfall search like  e:dsk r:m  (Enter)',
    'aria-label': 'Card name or Scryfall search', 'aria-autocomplete': 'list', 'data-cell': `finder-${binder.id}`,
  });
  const suggest = h('ul', { class: 'ct-find-suggest', role: 'listbox', hidden: true });
  const finish = h('select', { class: 'ct-input ct-find-small', title: 'Finish for the cards you add', 'aria-label': 'Finish' },
    h('option', { value: '' }, 'Usual finish'), ...Object.entries(FINISHES).map(([k, v]) => h('option', { value: k }, v)));
  const own = h('input', { type: 'checkbox' });
  const ownBox = h('label', { class: 'ct-check ct-find-own', title: 'Leave unticked for cards you are looking for: they show in grey until you own them' }, own, 'I own these');
  const go = h('button', { type: 'button', class: 'ct-btn', onclick: () => runSearch(input.value) }, 'Search Scryfall');
  const head = h('div', { class: 'ct-find-head' });
  const grid = h('div', { class: 'ct-find-grid', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Cards found' });
  const results = h('div', { class: 'ct-find-results', hidden: true }, head, grid);

  const el = h('div', { class: 'ct-finder' },
    h('div', { class: 'ct-find-row' }, h('div', { class: 'ct-find-box' }, input, suggest), finish, ownBox, go),
    results);

  // ---- name suggestions ----
  const closeSuggest = () => { suggest.hidden = true; st.names = []; st.active = -1; };
  function drawSuggest() {
    if (!st.names.length) { closeSuggest(); return; }
    suggest.hidden = false;
    fill(suggest, st.names.map((name, i) => h('li', {
      role: 'option', class: i === st.active ? 'on' : '', 'aria-selected': String(i === st.active),
      onmousedown: (e) => { e.preventDefault(); pickName(name); },
    }, name)));
  }
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const text = input.value;
    if (looksLikeSearch(text) || text.trim().length < 2) { closeSuggest(); return; }
    timer = setTimeout(async () => {
      const mine = ++ticket;
      try {
        const names = await cardNames(text);
        if (mine !== ticket) return;
        st.names = names.slice(0, 12);
        st.active = st.names.length ? 0 : -1;
        drawSuggest();
      } catch { /* offline: Enter still searches */ }
    }, 200);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && st.names.length) { e.preventDefault(); st.active = (st.active + 1) % st.names.length; drawSuggest(); }
    else if (e.key === 'ArrowUp' && st.names.length) { e.preventDefault(); st.active = (st.active - 1 + st.names.length) % st.names.length; drawSuggest(); }
    else if (e.key === 'Escape') closeSuggest();
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (!suggest.hidden && st.active >= 0) pickName(st.names[st.active]);
      else runSearch(input.value);
    }
  });
  input.addEventListener('blur', () => setTimeout(closeSuggest, 150));

  async function pickName(name) {
    input.value = name;
    closeSuggest();
    await load(`Every printing of ${name}`, async () => ({ cards: await printingsOf(name) }));
  }
  async function runSearch(text) {
    const q = text.trim().replace(/^\?/, '');
    if (!q) return;
    closeSuggest();
    await load(`Scryfall: ${q}`, () => search(q));
  }
  async function load(title, fetcher) {
    const mine = ++ticket;
    st.title = title; st.busy = true; st.results = []; st.picked = new Set(); st.note = '';
    draw();
    try {
      const { cards, total } = await fetcher();
      if (mine !== ticket) return;
      st.results = cards;
      st.note = total > cards.length ? `Showing the first ${cards.length} of ${total.toLocaleString()}. Narrow the search to see the rest.` : '';
      if (cards.length === 1) st.picked.add(cards[0].scryfallId);
    } catch (err) {
      st.note = `Couldn't reach Scryfall: ${err.message}`;
    }
    st.busy = false;
    draw();
  }

  // ---- results ----
  function add(list) {
    if (!list.length) return;
    const added = addToBinder(binder.id, list, { owned: own.checked, finish: finish.value });
    st.picked = new Set();
    st.note = `Added ${added.length} card${added.length === 1 ? '' : 's'} to ${binder.name}${own.checked ? '' : ' (in grey until you own them)'}.`;
    draw();
  }
  function draw() {
    results.hidden = !st.title;
    const inBinder = new Set(slotsIn(binder.id).map((s) => s.scryfallId));
    const picked = st.results.filter((c) => st.picked.has(c.scryfallId));
    fill(head,
      h('div', { class: 'ct-find-title' }, h('b', {}, st.title), st.busy ? ' — searching…' : ` — ${st.results.length} card${st.results.length === 1 ? '' : 's'}`,
        st.results.length > 1 ? h('small', { class: 'ct-dim' }, ' · click to pick, double-click to add one') : null),
      h('div', { class: 'ct-row' },
        h('button', { type: 'button', class: 'ct-btn gold small', disabled: !picked.length, onclick: () => add(picked) }, `Add ${picked.length || ''} picked`.replace('  ', ' ')),
        st.results.length > 1 ? h('button', { type: 'button', class: 'ct-btn small', onclick: () => {
          const fresh = st.results.filter((c) => !inBinder.has(c.scryfallId));
          if (fresh.length > 60 && !confirm(`Add all ${fresh.length} cards to ${binder.name}?`)) return;
          add(fresh);
        } }, `Add all ${st.results.filter((c) => !inBinder.has(c.scryfallId)).length} not in this binder`) : null,
        h('button', { type: 'button', class: 'ct-link small', onclick: () => { st.title = ''; st.results = []; input.value = ''; draw(); input.focus(); } }, 'Close')),
      st.note ? h('p', { class: 'ct-find-note' }, st.note) : null);
    if (st.busy) { fill(grid, Array.from({ length: 8 }, () => h('div', { class: 'ct-find-card loading' }))); return; }
    if (!st.results.length) { fill(grid, st.title ? h('p', { class: 'ct-dim' }, 'Nothing found.') : null); return; }
    const f = finish.value;
    fill(grid, st.results.map((c) => {
      const on = st.picked.has(c.scryfallId);
      const price = priceFor(c.prices, f && c.finishes.includes(f) ? f : c.finishes[0]);
      return h('button', {
        type: 'button', role: 'option', 'aria-selected': String(on),
        class: `ct-find-card${on ? ' on' : ''}${inBinder.has(c.scryfallId) ? ' have' : ''}`,
        title: `${c.name} · ${c.setName} #${c.collectorNumber} (${c.releaseYear})${c.variant ? ` · ${c.variant}` : ''}`,
        onclick: () => { if (on) st.picked.delete(c.scryfallId); else st.picked.add(c.scryfallId); draw(); },
        ondblclick: () => add([c]),
      },
      h('img', { src: c.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
      inBinder.has(c.scryfallId) ? h('span', { class: 'ct-find-have' }, 'In binder') : null,
      h('span', { class: 'ct-find-set' }, `${c.setCode.toUpperCase()} #${c.collectorNumber} · ${c.releaseYear}`),
      h('span', { class: 'ct-find-name' }, st.title.startsWith('Every printing') ? c.setName : c.name),
      c.variant ? h('span', { class: 'ct-find-variant' }, c.variant) : null,
      h('span', { class: 'ct-find-price' }, money(price)));
    }));
  }
  finish.addEventListener('change', draw);

  el.sync = () => { if (st.title && !st.busy) draw(); };
  ctx.finders.set(binder.id, el);
  return el;
}
