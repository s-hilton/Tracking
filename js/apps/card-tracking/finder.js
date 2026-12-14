// Adding cards to a binder from its game's source: Scryfall for Magic, TCGdex for
// Pokémon (sources.js). Two ways to look:
//
//   Cards  type a name → pick it → every printing shows as pictures;
//          or press Enter for a search: any Scryfall search for Magic (e.g.  e:dsk r:m
//          t:dragon is:showcase), every card whose name contains the text for Pokémon
//   Sets   type a set's name or code → pick the set → every card in it as a checklist
//          you can read down (number, name, rarity, type, style, and price), tick the ones you want
//
// Every printing shows its style (Magic: Regular, Borderless, Showcase, Galaxy foil, Poster …;
// Pokémon: the special rarities, e.g. Illustration rare, Special illustration rare),
// and the Style chips narrow the results to one or more styles.
//
// Then choose where they go in the binder (after the last card, into empty pockets,
// from a page and pocket, or inserted there pushing later cards along) and Add.
// Clicking an empty pocket in the binder aims the next add at that pocket.
// New cards go in as "looking for" (grey) unless "I own these" is ticked.
import { h } from '../../ui.js';
import { RARITIES, GAMES, gameOf, finishesOf, finishName, rarityShort } from './config.js';
import { slotsIn, addToBinder, money, priceFor, gridOf, lastPocket, positionOf, pageOf, pocketOnPage, placeLabel, saveSlot } from './data.js';
import { sourceFor, sourceName, languageOf, setLanguageFor, langTag } from './sources.js';
import { fill, manaSymbols, panel, field, options, photoFrom } from './parts.js';

const looksLikeSearch = (text) => /[:<>=]/.test(text) || /^\?/.test(text);

// opts.intoCase: adding slabs to the graded case (owned, no pockets to choose);
// opts.added(cards) runs after each add.
export function finder(ctx, binder, opts = {}) {
  ctx.finders ??= new Map();
  const cached = ctx.finders.get(binder.id);
  if (cached) { cached.sync(); return cached; }

  const st = {
    mode: 'cards', names: [], active: -1, sets: [], results: [], picked: new Set(), title: '', set: null, busy: false, note: '',
    view: 'pictures', filter: '', rarities: new Set(), styles: new Set(), hideHave: false, lastClick: -1,
    // A binder's game; the graded case can switch between them.
    game: opts.intoCase ? (ctx.state.caseGame ?? 'mtg') : gameOf(binder),
  };
  const src = () => sourceFor(st.game);
  const progress = (done, total) => { if (st.busy && total > 1) { const t = head.querySelector('.ct-find-title b'); if (t) t.textContent = `${st.title} (${done} of ${total})`; } };
  let timer = 0;
  let ticket = 0;

  // ---- the search row ----
  const input = h('input', {
    class: 'ct-input ct-find-input', type: 'search', autocomplete: 'off', spellcheck: false, 'aria-autocomplete': 'list', 'data-cell': `finder-${binder.id}`,
  });
  const suggest = h('ul', { class: 'ct-find-suggest', role: 'listbox', hidden: true });
  const modeSeg = h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Look for' });
  const setMode = (mode) => {
    st.mode = mode; closeSuggest();
    modeSeg.replaceChildren(
      h('button', { type: 'button', class: mode === 'cards' ? 'on' : '', 'aria-pressed': String(mode === 'cards'), onclick: () => { setMode('cards'); input.focus(); } }, '🔎 Cards'),
      h('button', { type: 'button', class: mode === 'sets' ? 'on' : '', 'aria-pressed': String(mode === 'sets'), onclick: () => { setMode('sets'); input.focus(); } }, '📚 Sets'));
    const poke = st.game === 'pokemon';
    input.placeholder = mode === 'sets'
      ? (poke ? 'Find a set: its name or code, e.g. 151, Surging Sparks, base1' : 'Find a set: its name or code, e.g. Duskmourn, dsk, Alpha')
      : (poke ? 'Type a Pokémon card name, e.g. Charizard ex (Enter finds every name containing it)' : 'Type a card name, or a Scryfall search like  e:dsk r:m  (Enter)');
    input.setAttribute('aria-label', mode === 'sets' ? 'Set name or code' : `Card name or ${sourceName(st.game)} search`);
    go.textContent = mode === 'sets' ? 'Find set' : `Search ${sourceName(st.game)}`;
  };
  const go = h('button', { type: 'button', class: 'ct-btn', onclick: () => (st.mode === 'sets' ? lookForSets(input.value) : runSearch(input.value)) });

  // ---- a card that isn't at the source (or that you'd rather photograph) ----
  // Fill a hole by hand: its name and set, a photo you take or upload, and a price.
  const byHandBtn = () => h('button', { type: 'button', class: 'ct-link small ct-by-hand', onclick: () => addByHand(input.value.trim()) }, '＋ Add a card by hand (with your photo)');
  function addByHand(name = '') {
    const game = st.game;
    const lang = languageOf(game);
    const c = { name, setName: '', setCode: '', collectorNumber: '', rarity: '', releaseYear: '', lang: lang === 'all' ? 'en' : lang, finish: Object.keys(finishesOf(game))[0], price: null, photo: '', owned: true };
    const error = h('p', { class: 'ct-error', 'aria-live': 'polite' });
    const pic = h('div', { class: 'ct-hand-photo' });
    const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      try { c.photo = await photoFrom(f); error.textContent = ''; } catch (err) { error.textContent = err.message; }
      drawPic();
    } });
    const drawPic = () => fill(pic,
      c.photo ? h('img', { src: c.photo, alt: 'Your photo' }) : h('div', { class: 'ct-face-blank' }, h('strong', {}, 'No photo yet')),
      h('button', { type: 'button', class: 'ct-btn small', onclick: () => fileIn.click() }, c.photo ? '📷 Another photo' : '📷 Take or choose a photo'),
      fileIn);
    drawPic();
    const text = (key, attrs = {}) => h('input', { class: 'ct-input', value: c[key] ?? '', ...attrs, oninput: (e) => { c[key] = e.target.value; } });
    panel(ctx, 'Add a card by hand', h('div', { class: 'ct-edit' },
      h('div', { class: 'ct-edit-side' }, pic),
      h('div', { class: 'ct-form' },
        h('p', { class: 'ct-dim small wide' }, `For a card ${sourceName(game)} doesn't have, or one you'd rather show with your own photo. It goes in the binder like any other card${opts.intoCase ? '' : ', where the add box points'}.`),
        field('Name', text('name', { required: true, placeholder: game === 'pokemon' ? 'e.g. Pikachu' : 'e.g. Sol Ring' }), 'wide'),
        field('Set', text('setName', { placeholder: 'Set name' })),
        field('Set code', text('setCode', { placeholder: 'e.g. sv03.5' })),
        field('Number', text('collectorNumber', { placeholder: 'e.g. 025' })),
        field('Rarity', text('rarity')),
        field('Year', text('releaseYear', { inputmode: 'numeric' })),
        field('Language', h('select', { class: 'ct-input', onchange: (e) => { c.lang = e.target.value; } }, ...options(src().LANGUAGES, c.lang))),
        field('Finish', h('select', { class: 'ct-input', onchange: (e) => { c.finish = e.target.value; } }, ...options(Object.fromEntries(Object.keys(finishesOf(game)).map((f) => [f, finishName(f)])), c.finish))),
        field('Market price', h('input', { class: 'ct-input', type: 'number', min: 0, step: '0.01', inputmode: 'decimal', placeholder: 'Your own', oninput: (e) => { c.price = e.target.value === '' ? null : Number(e.target.value); } })),
        h('label', { class: 'ct-check wide' }, h('input', { type: 'checkbox', checked: c.owned, onchange: (e) => { c.owned = e.target.checked; } }), ' I own this card'),
        error)), {
      label: 'Add card',
      submit(close) {
        if (!c.name.trim()) { error.textContent = 'Give the card a name.'; return; }
        const [added] = add([{
          game, lang: c.lang === 'en' ? '' : c.lang, scryfallId: '', oracleId: '', name: c.name.trim(), setName: c.setName.trim(), setCode: c.setCode.trim(),
          collectorNumber: c.collectorNumber.trim(), releaseYear: c.releaseYear.trim(), rarity: c.rarity.trim(), variant: '', finishes: [c.finish],
          imageUrl: c.photo, typeLine: '', manaCost: '', scryfallUri: '', tcgplayerUrl: '', prices: {},
        }], { finish: c.finish, owned: c.owned }) ?? [];
        if (added && c.price != null) saveSlot({ ...added, marketPrice: c.price, marketManual: true });
        close();
        ctx.refresh();
      },
    });
  }

  // ---- which language to look in ----
  const langSel = h('select', {
    class: 'ct-input ct-find-small ct-find-lang', 'aria-label': 'Language', title: 'Which language to look in',
    onchange: (e) => {
      setLanguageFor(st.game, e.target.value);
      st.title = ''; st.results = []; st.set = null; st.picked = new Set(); closeSuggest(); draw(); input.focus();
    },
  });
  const fillLang = () => fill(langSel,
    h('option', { value: 'all', selected: languageOf(st.game) === 'all' }, 'All languages'),
    ...Object.entries(src().LANGUAGES).map(([k, v]) => h('option', { value: k, selected: languageOf(st.game) === k }, v)));
  fillLang();

  // ---- what to add: finish, owned, where ----
  const finish = h('select', { class: 'ct-input ct-find-small', title: 'Finish for the cards you add', 'aria-label': 'Finish' });
  const fillFinish = () => fill(finish, h('option', { value: '' }, 'Usual finish'), ...Object.entries(finishesOf(st.game)).map(([k, v]) => h('option', { value: k }, v)));
  fillFinish();
  // The graded case: which game to look in.
  const gameSeg = h('div', { class: 'ct-seg small', role: 'group', 'aria-label': 'Game' });
  const drawGameSeg = () => fill(gameSeg, ...Object.entries(GAMES).map(([g, x]) => h('button', {
    type: 'button', class: st.game === g ? 'on' : '', 'aria-pressed': String(st.game === g),
    onclick: () => { if (st.game === g) return; st.game = g; ctx.state.caseGame = g; st.title = ''; st.results = []; st.set = null; fillFinish(); fillLang(); drawGameSeg(); setMode(st.mode); draw(); input.focus(); },
  }, x.name)));
  drawGameSeg();
  const own = h('input', { type: 'checkbox' });
  const ownBox = h('label', { class: 'ct-check ct-find-own', title: 'Leave unticked for cards you are looking for: they show in grey until you own them' }, own, 'I own these');
  const place = h('select', { class: 'ct-input ct-find-small', 'aria-label': 'Where they go' },
    h('option', { value: 'end' }, 'After the last card'),
    h('option', { value: 'empty' }, 'Into the first empty pockets'),
    h('option', { value: 'at' }, 'From page / pocket…'),
    h('option', { value: 'insert' }, 'Insert at page / pocket… (push later cards along)'));
  const pageIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, value: 1, 'aria-label': 'Page' });
  const pocketIn = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, value: 1, 'aria-label': 'Pocket' });
  const placeAt = h('span', { class: 'ct-find-at' }, 'page', pageIn, 'pocket', pocketIn);
  const placeNote = h('span', { class: 'ct-dim small' });
  const startPos = () => positionOf(binder, Number(pageIn.value) || 1, Number(pocketIn.value) || 1);
  const drawPlace = () => {
    const aimed = place.value === 'at' || place.value === 'insert';
    placeAt.hidden = !aimed;
    pocketIn.max = gridOf(binder).per;
    el.target = aimed ? startPos() : null;
    const next = lastPocket(binder.id) + 1;
    placeNote.textContent = place.value === 'end' ? `(starts at ${placeLabel(binder, next)})` : '';
    ctx.host.querySelectorAll('.ct-pocket.target').forEach((p) => p.classList.remove('target'));
    if (el.target != null) ctx.host.querySelector(`.ct-pocket[data-pos="${el.target}"]`)?.classList.add('target');
  };
  place.addEventListener('change', drawPlace);
  pageIn.addEventListener('input', drawPlace);
  pocketIn.addEventListener('input', drawPlace);

  const head = h('div', { class: 'ct-find-head' });
  const body = h('div', { class: 'ct-find-body' });
  const results = h('div', { class: 'ct-find-results', hidden: true }, head, body);

  const el = h('div', { class: 'ct-finder' },
    h('div', { class: 'ct-find-row' }, modeSeg, langSel, h('div', { class: 'ct-find-box' }, input, suggest), go),
    opts.intoCase
      ? h('div', { class: 'ct-find-row small' }, gameSeg, h('span', { class: 'ct-dim' }, 'Add to the case as'), finish, h('span', { class: 'ct-dim' }, 'Owned and graded; you\'ll fill in the grader and grade next.'), byHandBtn())
      : h('div', { class: 'ct-find-row small' }, h('span', { class: 'ct-dim' }, 'Add as'), finish, ownBox, h('span', { class: 'ct-dim' }, 'Put them'), place, placeAt, placeNote, byHandBtn()),
    results);

  // ---- name / set suggestions ----
  const closeSuggest = () => { clearTimeout(timer); ticket++; suggest.hidden = true; st.names = []; st.sets = []; st.active = -1; };
  const choices = () => (st.mode === 'sets' ? st.sets : st.names);
  function drawSuggest() {
    const list = choices();
    if (!list.length) { closeSuggest(); return; }
    suggest.hidden = false;
    fill(suggest, list.map((x, i) => h('li', {
      role: 'option', class: i === st.active ? 'on' : '', 'aria-selected': String(i === st.active),
      onmousedown: (e) => { e.preventDefault(); choose(x); },
    }, st.mode === 'sets'
      ? [x.icon ? h('img', { class: 'ct-set-icon', src: x.icon, alt: '' }) : null, h('span', { class: 'ct-set-name' }, x.name), h('span', { class: 'ct-dim small' }, ` ${[x.code.replace(/^[a-z-]+:/, '').toUpperCase(), langTag(x), x.year, `${x.count} cards`].filter(Boolean).join(' · ')}`)]
      : x)));
  }
  const choose = (x) => (st.mode === 'sets' ? openSet(x) : pickName(x));
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const text = input.value;
    if (st.mode === 'cards' && (looksLikeSearch(text) || text.trim().length < 2)) { closeSuggest(); return; }
    if (st.mode === 'sets' && !text.trim()) { closeSuggest(); return; }
    timer = setTimeout(async () => {
      const mine = ++ticket;
      try {
        if (st.mode === 'sets') st.sets = await src().findSets(text);
        else st.names = (await src().cardNames(text)).slice(0, 12);
        if (mine !== ticket) return;
        st.active = choices().length ? 0 : -1;
        drawSuggest();
      } catch { /* offline: Enter still searches */ }
    }, st.mode === 'sets' ? 120 : 200);
  });
  input.addEventListener('keydown', (e) => {
    const list = choices();
    if (e.key === 'ArrowDown' && list.length) { e.preventDefault(); st.active = (st.active + 1) % list.length; drawSuggest(); }
    else if (e.key === 'ArrowUp' && list.length) { e.preventDefault(); st.active = (st.active - 1 + list.length) % list.length; drawSuggest(); }
    else if (e.key === 'Escape') closeSuggest();
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (!suggest.hidden && st.active >= 0) choose(list[st.active]);
      else if (st.mode === 'sets') lookForSets(input.value);
      else runSearch(input.value);
    }
  });
  input.addEventListener('blur', () => setTimeout(closeSuggest, 150));

  async function pickName(name) {
    input.value = name;
    closeSuggest();
    st.set = null; st.view = 'pictures';
    await load(`Every printing of ${name}`, async () => ({ cards: await src().printingsOf(name, progress) }));
  }
  async function runSearch(text) {
    const q = text.trim().replace(/^\?/, '');
    if (!q) return;
    closeSuggest();
    st.set = null; st.view = 'pictures';
    await load(st.game === 'pokemon' ? `Names containing “${q}”` : `Scryfall: ${q}`, () => src().search(q, {}, progress));
  }
  async function lookForSets(text) {
    const sets = await src().findSets(text, { extras: true }).catch(() => []);
    if (sets.length === 1) { openSet(sets[0]); return; }
    st.sets = sets; st.active = sets.length ? 0 : -1;
    drawSuggest();
    if (!sets.length) { st.title = `No set matches “${text.trim()}”`; st.results = []; st.set = null; draw(); }
  }
  async function openSet(set) {
    input.value = set.name;
    closeSuggest();
    st.set = set; st.view = 'list'; st.filter = ''; st.rarities = new Set(); st.hideHave = false;
    await load(`${set.name} (${set.code.toUpperCase()})${set.year ? ` · ${set.year}` : ''}`, () => src().setCards(set.code, progress));
  }
  async function load(title, fetcher) {
    const mine = ++ticket;
    st.title = title; st.busy = true; st.results = []; st.picked = new Set(); st.note = ''; st.lastClick = -1; st.styles = new Set();
    draw();
    try {
      const { cards, total } = await fetcher();
      if (mine !== ticket) return;
      st.results = cards;
      st.note = total > cards.length ? `Showing the first ${cards.length} of ${total.toLocaleString()}. Narrow the search to see the rest.` : '';
      if (cards.length === 1) st.picked.add(cards[0].scryfallId);
    } catch (err) {
      st.note = `Couldn't reach ${sourceName(st.game)}: ${err.message}`;
    }
    st.busy = false;
    draw();
  }

  // ---- results ----
  const inBinder = () => new Set(slotsIn(binder.id).map((s) => s.scryfallId));
  function shownCards() {
    const have = inBinder();
    const q = st.filter.trim().toLowerCase();
    return st.results.filter((c) => (!st.rarities.size || st.rarities.has(c.rarity))
      && (!st.hideHave || !have.has(c.scryfallId))
      && (!st.styles.size || src().stylesOf(c).some((x) => st.styles.has(x)))
      && (!q || `${c.name} ${c.collectorNumber} ${c.typeLine} ${c.variant}`.toLowerCase().includes(q)));
  }
  function add(list, { finish: f = finish.value, owned: mine } = {}) {
    if (!list.length) return [];
    const where = opts.intoCase ? 'end' : place.value;
    const owned = opts.intoCase || (mine ?? own.checked);
    const added = addToBinder(binder.id, list, { owned, finish: f, place: where, start: startPos() });
    st.picked = new Set();
    if (opts.intoCase) {
      st.note = `Added ${added.length} card${added.length === 1 ? '' : 's'} to the case.`;
      draw();
      opts.added?.(added);
      return added;
    }
    const first = added[0].position;
    const last = added.at(-1).position;
    st.note = `Added ${added.length} card${added.length === 1 ? '' : 's'}${own.checked ? '' : ' (grey until you own them)'}: ${placeLabel(binder, first)}${added.length > 1 ? ` to ${placeLabel(binder, last).replace('Page', 'page')}` : ''}.`;
    // The next batch carries on from here.
    if (where === 'at' || where === 'insert') { const next = last + 1; pageIn.value = pageOf(binder, next); pocketIn.value = pocketOnPage(binder, next); }
    drawPlace();
    draw();
    return added;
  }
  const priceOf = (c) => priceFor(c.prices, finish.value && c.finishes.includes(finish.value) ? finish.value : c.finishes[0]);
  const toggle = (c, i, shift, shown) => {
    if (shift && st.lastClick >= 0) {
      const [a, b] = [Math.min(st.lastClick, i), Math.max(st.lastClick, i)];
      const on = !st.picked.has(c.scryfallId);
      shown.slice(a, b + 1).forEach((x) => (on ? st.picked.add(x.scryfallId) : st.picked.delete(x.scryfallId)));
    } else if (st.picked.has(c.scryfallId)) st.picked.delete(c.scryfallId); else st.picked.add(c.scryfallId);
    st.lastClick = i;
    draw();
  };

  function draw() {
    results.hidden = !st.title;
    const have = inBinder();
    const shown = shownCards();
    const picked = st.results.filter((c) => st.picked.has(c.scryfallId));
    const fresh = shown.filter((c) => !have.has(c.scryfallId));
    const scroll = body.firstElementChild?.scrollTop ?? 0;

    // Rarities in this set, in order (Magic's fixed order; Pokémon's as they come).
    const rarities = [...new Set(st.results.map((c) => c.rarity).filter(Boolean))].sort((a, b) => ((Object.keys(RARITIES).indexOf(a) + 1) || 99) - ((Object.keys(RARITIES).indexOf(b) + 1) || 99));
    const rarityChips = st.set ? rarities.map((r) => [r, rarityShort(r) || r]).map(([r, letter]) => h('button', {
      type: 'button', class: `ct-chip small${st.rarities.has(r) ? ' on' : ''}`, title: r,
      onclick: () => { if (st.rarities.has(r)) st.rarities.delete(r); else st.rarities.add(r); draw(); },
    }, `${letter} ${st.results.filter((c) => c.rarity === r).length}`)) : [];

    // Art styles in these results (Regular, Borderless, Galaxy foil, Poster …): one chip each.
    const styleCount = new Map();
    st.results.forEach((c) => src().stylesOf(c).forEach((x) => styleCount.set(x, (styleCount.get(x) ?? 0) + 1)));
    const styleChips = styleCount.size > 1 ? [h('span', { class: 'ct-dim small' }, 'Style'),
      ...[...styleCount].sort((a, b) => (a[0] === 'Regular' ? -1 : b[0] === 'Regular' ? 1 : b[1] - a[1])).map(([x, n]) => h('button', {
        type: 'button', class: `ct-chip small${st.styles.has(x) ? ' on' : ''}`, 'aria-pressed': String(st.styles.has(x)), title: `Show only ${x === 'Regular' ? 'regular' : x} versions (click more than one to combine)`,
        onclick: () => { if (st.styles.has(x)) st.styles.delete(x); else st.styles.add(x); draw(); },
      }, `${x} ${n}`))] : [];

    fill(head,
      h('div', { class: 'ct-find-title' },
        st.set?.icon ? h('img', { class: 'ct-set-icon big', src: st.set.icon, alt: '' }) : null,
        h('b', {}, st.title), st.busy ? ' — loading…' : ` — ${st.results.length} card${st.results.length === 1 ? '' : 's'}`),
      h('div', { class: 'ct-row' },
        h('button', { type: 'button', class: 'ct-btn gold small', disabled: !picked.length, onclick: () => add(st.results.filter((c) => st.picked.has(c.scryfallId))) }, picked.length ? `Add ${picked.length} ticked` : 'Tick cards to add'),
        shown.length > 1 ? h('button', { type: 'button', class: 'ct-btn small', disabled: !fresh.length, onclick: () => {
          if (fresh.length > 60 && !confirm(`Add all ${fresh.length} cards to ${binder.name}?`)) return;
          add(fresh);
        } }, `Add all ${fresh.length} shown`) : null,
        h('button', { type: 'button', class: 'ct-link small', onclick: () => { st.title = ''; st.results = []; st.set = null; input.value = ''; draw(); input.focus(); } }, 'Close')),
      st.results.length > 1 ? h('div', { class: 'ct-find-tools' },
        h('input', { class: 'ct-input ct-find-filter', type: 'search', placeholder: 'Filter these: name, number, type…', value: st.filter, 'data-cell': `finder-filter-${binder.id}`,
          oninput: (e) => { st.filter = e.target.value; const pos = e.target.selectionStart; draw(); const box = head.querySelector('.ct-find-filter'); box.focus(); box.setSelectionRange(pos, pos); } }),
        ...rarityChips,
        ...styleChips,
        h('label', { class: 'ct-check small' }, h('input', { type: 'checkbox', checked: st.hideHave, onchange: (e) => { st.hideHave = e.target.checked; draw(); } }), 'Hide ones in this binder'),
        h('button', { type: 'button', class: 'ct-link small', onclick: () => { shown.forEach((c) => st.picked.add(c.scryfallId)); draw(); } }, `Tick all ${shown.length}`),
        h('button', { type: 'button', class: 'ct-link small', onclick: () => { st.picked.clear(); draw(); } }, 'Untick all'),
        h('div', { class: 'ct-seg small ct-push', role: 'group', 'aria-label': 'Show as' },
          h('button', { type: 'button', class: st.view === 'list' ? 'on' : '', onclick: () => { st.view = 'list'; draw(); } }, '☰ List'),
          h('button', { type: 'button', class: st.view === 'pictures' ? 'on' : '', onclick: () => { st.view = 'pictures'; draw(); } }, '▦ Pictures'))) : null,
      st.note ? h('p', { class: 'ct-find-note' }, st.note) : null);

    if (st.busy) { fill(body, h('div', { class: 'ct-find-grid' }, Array.from({ length: 8 }, () => h('div', { class: 'ct-find-card loading' })))); return; }
    if (!st.results.length) { fill(body, st.title ? h('p', { class: 'ct-dim' }, 'Nothing found. ', languageOf(st.game) === 'all' ? '' : 'Try All languages, or ', byHandBtn()) : null); return; }
    if (!shown.length) { fill(body, h('p', { class: 'ct-dim' }, 'Nothing matches those filters.')); return; }

    if (st.view === 'list') {
      fill(body, h('div', { class: 'ct-find-listwrap' }, h('table', { class: 'ct-find-list' },
        h('thead', {}, h('tr', {}, h('th', {}), h('th', { class: 'ct-num' }, '#'), h('th', {}, 'Card'), h('th', {}, 'Cost'), h('th', { class: 'ct-find-type' }, 'Type'), h('th', {}, 'R'), h('th', {}, st.set ? 'Version' : 'Set'), h('th', { class: 'ct-num' }, 'Price'), h('th', {}))),
        h('tbody', {}, ...shown.map((c, i) => {
          const on = st.picked.has(c.scryfallId);
          return h('tr', {
            class: `${on ? 'on' : ''}${have.has(c.scryfallId) ? ' have' : ''}`, title: 'Click to tick, shift-click to tick a run, double-click to add just this one',
            onclick: (e) => { if (e.target.tagName !== 'INPUT') toggle(c, i, e.shiftKey, shown); },
            ondblclick: () => add([c]),
          },
          h('td', {}, h('input', { type: 'checkbox', checked: on, 'aria-label': `Tick ${c.name}`, onclick: (e) => { e.stopPropagation(); toggle(c, i, e.shiftKey, shown); } })),
          h('td', { class: 'ct-num ct-dim' }, c.collectorNumber),
          h('td', { class: 'ct-hover-card' }, h('span', { class: 'ct-name' }, c.name), c.imageUrl ? h('img', { class: 'ct-hover-img', 'data-src': c.imageUrl, alt: '', referrerPolicy: 'no-referrer' }) : null),
          h('td', {}, h('span', { class: 'ct-mana' }, manaSymbols(c.manaCost))),
          h('td', { class: 'ct-dim ct-find-type' }, c.typeLine),
          h('td', { class: `ct-rarity ${c.rarity}`, title: c.rarity }, rarityShort(c.rarity)),
          h('td', { class: 'ct-dim' }, [st.set ? c.variant || 'Regular' : `${c.setCode.toUpperCase()} · ${c.releaseYear}${c.variant ? ` · ${c.variant}` : ''}`, langTag(c)].filter(Boolean).join(' · ')),
          h('td', { class: 'ct-num' }, money(priceOf(c))),
          h('td', {}, have.has(c.scryfallId) ? h('span', { class: 'ct-have-tag' }, 'In binder') : null));
        })))));
    } else {
      fill(body, h('div', { class: 'ct-find-grid', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Cards found' }, shown.map((c, i) => {
        const on = st.picked.has(c.scryfallId);
        return h('button', {
          type: 'button', role: 'option', 'aria-selected': String(on),
          class: `ct-find-card${on ? ' on' : ''}${have.has(c.scryfallId) ? ' have' : ''}`,
          title: `${c.name} · ${c.setName} #${c.collectorNumber} (${c.releaseYear})${c.variant ? ` · ${c.variant}` : ''}`,
          onclick: (e) => toggle(c, i, e.shiftKey, shown),
          ondblclick: () => add([c]),
        },
        h('img', { src: c.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
        have.has(c.scryfallId) ? h('span', { class: 'ct-find-have' }, 'In binder') : null,
        h('span', { class: 'ct-find-set' }, [`${c.setCode.toUpperCase()} #${c.collectorNumber}`, c.releaseYear, langTag(c)].filter(Boolean).join(' · ')),
        h('span', { class: 'ct-find-name' }, st.title.startsWith('Every printing') ? c.setName : c.name),
        h('span', { class: `ct-find-variant${c.variant ? '' : ' regular'}` }, c.variant || 'Regular'),
        h('span', { class: 'ct-find-price' }, money(priceOf(c))));
      })));
    }
    if (body.firstElementChild) body.firstElementChild.scrollTop = scroll;
  }
  finish.addEventListener('change', draw);

  // Clicking an empty pocket in the binder: add from there.
  el.aimAt = (pos) => {
    place.value = 'at';
    pageIn.value = pageOf(binder, pos);
    pocketIn.value = pocketOnPage(binder, pos);
    drawPlace();
    const fold = el.closest('details');
    if (fold) fold.open = true;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    input.focus();
    st.note = `Next cards go in from ${placeLabel(binder, pos)}.`;
    if (st.title) draw(); else { results.hidden = true; placeNote.textContent = `(${placeLabel(binder, pos)})`; }
  };
  setMode('cards');
  el.sync = () => { drawPlace(); if (st.title && !st.busy) draw(); };
  drawPlace();
  ctx.finders.set(binder.id, el);
  return el;
}
