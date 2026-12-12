// The card room: the first thing you see. A display cabinet with the
// collection, a pinned wantlist, the ledger book, and three shelves:
// deck boxes (divided by format), binders and bulk boxes.
import { h } from '../../ui.js';
import { FORMATS, PLACE_KINDS, PLACE_COLORS, LIGHT_COLOR, GAMES, placeColor } from './config.js';
import { places, owned, wanted, unsortedCopies, totals, ledgerTotals, itemsIn, unitValue, money, signedMoney, wantDeals, savePlace, removePlace } from './data.js';
import { panel, field, options, cardFace } from './parts.js';

const copiesIn = (placeId) => itemsIn(placeId).reduce((n, i) => n + (i.placements.find((p) => p.placeId === placeId)?.qty ?? 0), 0);

export function room(ctx) {
  const t = totals();
  const ledger = ledgerTotals();
  const showcase = [...owned()].sort((a, b) => (unitValue(b) ?? 0) - (unitValue(a) ?? 0)).slice(0, 7);
  const wants = wanted();
  const deals = wantDeals().length;

  const cabinet = h('button', { class: 'ct-cabinet', title: 'Open the collection', onclick: () => ctx.go('collection', { tab: 'owned', placeId: '' }) },
    h('div', { class: 'ct-cabinet-crown' }, 'The Collection'),
    h('div', { class: 'ct-cabinet-glass' },
      showcase.length
        ? h('div', { class: 'ct-cabinet-row' }, ...showcase.map((item) => h('div', { class: 'ct-cabinet-card' }, cardFace(item, { size: 'tiny' }))))
        : h('p', { class: 'ct-cabinet-empty' }, 'Empty for now. Add your first card.'),
      h('div', { class: 'ct-cabinet-shine', 'aria-hidden': 'true' })),
    h('div', { class: 'ct-cabinet-plaque' },
      h('span', {}, h('b', {}, t.copies.toLocaleString()), ' cards'),
      h('span', {}, h('b', {}, money(t.value, { round: true })), ' value'),
      t.costKnown ? h('span', { class: t.value - t.cost >= 0 ? 'up' : 'down' }, signedMoney(Math.round(t.value - t.cost)), ' vs cost') : null));

  const wantNote = h('button', { class: 'ct-wantnote', title: 'Open the wantlist', onclick: () => ctx.go('collection', { tab: 'want', placeId: '' }) },
    h('span', { class: 'ct-pin', 'aria-hidden': 'true' }),
    h('strong', {}, 'Wantlist'),
    wants.length
      ? h('ul', {}, ...wants.slice(0, 5).map((w) => h('li', {}, w.name)), wants.length > 5 ? h('li', { class: 'more' }, `+ ${wants.length - 5} more`) : null)
      : h('p', {}, 'Nothing yet'),
    deals ? h('span', { class: 'ct-wantnote-deal' }, `${deals} at your price!`) : null);

  const ledgerBook = h('button', { class: 'ct-ledgerbook', title: 'Buys, sells & trades', onclick: () => ctx.go('collection', { tab: 'ledger', placeId: '' }) },
    h('span', { class: 'ct-ledgerbook-title' }, 'Ledger'),
    h('span', { class: `ct-ledgerbook-pnl ${ledger.realized >= 0 ? 'up' : 'down'}` }, ledger.count ? signedMoney(ledger.realized) : '—'));

  return h('div', { class: 'ct-room' },
    h('div', { class: 'ct-wall' },
      h('div', { class: 'ct-lamp', 'aria-hidden': 'true' }),
      h('div', { class: 'ct-room-top' }, cabinet, h('div', { class: 'ct-room-side' }, wantNote, ledgerBook))),
    shelf(ctx, 'deck'),
    shelf(ctx, 'binder'),
    shelf(ctx, 'bulk'),
    h('div', { class: 'ct-floor', 'aria-hidden': 'true' }));
}

function shelf(ctx, kind) {
  const list = places.all().filter((p) => p.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
  const add = h('button', { class: 'ct-shelf-add', title: `Add a ${PLACE_KINDS[kind].label.toLowerCase()}`, onclick: () => editPlace(ctx, { kind }) }, '+', h('span', {}, PLACE_KINDS[kind].label));

  let contents;
  if (kind === 'deck') {
    // Divided by format, each section behind a little brass label.
    const groups = new Map();
    for (const p of list) {
      const key = p.format || 'other';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    const order = Object.keys(FORMATS);
    contents = [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([format, decks]) =>
      h('div', { class: 'ct-format' },
        h('span', { class: 'ct-divider' }, `${FORMATS[format]?.game === 'pokemon' ? '⚡ ' : ''}${FORMATS[format]?.label ?? format}`),
        ...decks.map((p) => thing(ctx, p))));
  } else {
    contents = list.map((p) => thing(ctx, p));
  }
  // The bulk shelf also holds the in-tray: copies that aren't in anything yet.
  if (kind === 'bulk') {
    const loose = unsortedCopies();
    contents.unshift(h('button', {
      class: `ct-tray${loose ? '' : ' empty'}`, title: loose ? `${loose} card${loose === 1 ? '' : 's'} not in a deck, binder or box yet: sort them` : 'Everything has a home',
      onclick: () => ctx.go('collection', { tab: 'owned', placeId: 'unsorted', layout: ctx.state.layout === 'binder' ? 'list' : ctx.state.layout }),
    },
    h('span', { class: 'ct-tray-cards', 'aria-hidden': 'true' }, loose ? h('i') : null, loose > 1 ? h('i') : null, loose > 2 ? h('i') : null),
    h('span', { class: 'ct-tray-label' }, 'To sort'),
    h('span', { class: 'ct-tray-count' }, String(loose))));
  }

  return h('section', { class: `ct-shelf ${kind}` },
    h('h2', { class: 'ct-shelf-sign' }, PLACE_KINDS[kind].shelf),
    h('div', { class: 'ct-shelf-items' }, ...contents, add),
    h('div', { class: 'ct-plank', 'aria-hidden': 'true' }));
}

// One deck box / binder / bulk box on a shelf.
function thing(ctx, place) {
  const count = copiesIn(place.id);
  const color = placeColor(place);
  return h('button', {
    class: `ct-thing ${place.kind}${color === LIGHT_COLOR ? ' light' : ''}`,
    style: `--c:${color}`,
    title: `${place.name}: ${count} card${count === 1 ? '' : 's'}`,
    onclick: () => ctx.go('collection', { tab: 'owned', placeId: place.id, layout: place.kind === 'binder' ? 'binder' : ctx.state.layout === 'binder' ? 'grid' : ctx.state.layout }),
  },
  h('span', { class: 'ct-thing-name' }, place.name || 'Untitled'),
  h('span', { class: 'ct-thing-count' }, String(count)),
  place.game ? h('span', { class: 'ct-thing-game' }, GAMES[place.game]?.icon) : null);
}

export function editPlace(ctx, existing) {
  const v = { kind: 'binder', name: '', game: '', format: '', color: '', notes: '', ...existing };
  const isNew = !existing?.id;
  const formatField = field('Format', h('select', { class: 'ct-input', onchange: (e) => { v.format = e.target.value; if (FORMATS[v.format]?.game) v.game = FORMATS[v.format].game; } },
    ...options(Object.fromEntries(Object.entries(FORMATS).map(([k, f]) => [k, `${f.game ? `${GAMES[f.game].short} · ` : ''}${f.label}`])), v.format, { blank: 'Pick a format' })));
  formatField.hidden = v.kind !== 'deck';
  const swatches = h('div', { class: 'ct-swatches' }, ...PLACE_COLORS.map((c) => h('button', {
    type: 'button', class: `ct-swatch${v.color === c ? ' on' : ''}`, style: `--c:${c}`, title: c,
    onclick: (e) => { v.color = c; swatches.querySelectorAll('.ct-swatch').forEach((s) => s.classList.toggle('on', s === e.currentTarget)); },
  })));

  panel(ctx, isNew ? `New ${PLACE_KINDS[v.kind].label.toLowerCase()}` : `Edit ${v.name}`, h('div', { class: 'ct-form' },
    field('Name', h('input', { class: 'ct-input', value: v.name, required: true, placeholder: v.kind === 'deck' ? 'e.g. Atraxa Superfriends' : v.kind === 'binder' ? 'e.g. Trade binder' : 'e.g. Commons box 1', oninput: (e) => { v.name = e.target.value; } })),
    field('Goes on the shelf for', h('select', { class: 'ct-input', onchange: (e) => { v.kind = e.target.value; formatField.hidden = v.kind !== 'deck'; } }, ...options(Object.fromEntries(Object.entries(PLACE_KINDS).map(([k, p]) => [k, p.plural])), v.kind))),
    formatField,
    field('Game', h('select', { class: 'ct-input', onchange: (e) => { v.game = e.target.value; } }, ...options(Object.fromEntries(Object.entries(GAMES).map(([k, g]) => [k, g.label])), v.game, { blank: 'Both / either' }))),
    field('Colour', swatches, 'wide'),
    field('Notes', h('textarea', { class: 'ct-input', rows: 2, value: v.notes, oninput: (e) => { v.notes = e.target.value; } }), 'wide')), {
    label: isNew ? 'Put it on the shelf' : 'Save',
    submit(close) {
      if (!v.name.trim()) return;
      savePlace({ ...v, name: v.name.trim(), format: v.kind === 'deck' ? v.format : '' });
      close();
    },
    remove: isNew ? null : (close) => {
      if (!confirm(`Remove "${v.name}" from the shelf? Its cards stay in your collection as unsorted.`)) return;
      removePlace(v.id);
      close();
      if (ctx.state.placeId === v.id) ctx.go('room');
    },
  });
}
