// Saying where cards are: which deck, binder or bulk box each copy lives in.
//
//   openWhere(ctx, item)     one card: −/+ for every deck, binder and box, the rest are unsorted
//   fillPlace(ctx, place)    one deck/binder/box: find cards in your collection and move copies in
import { h } from '../../ui.js';
import { PLACE_KINDS, FORMATS, GAMES, placeColor } from './config.js';
import { places, owned, items, whereIs, qtyIn, saveItem, savePlace, moveCopies, describe, valueOf, money } from './data.js';
import { panel, fill, cardFace } from './parts.js';
import { matcher } from './query.js';

const KIND_ICON = { deck: '🗃️', binder: '📒', bulk: '📦' };

function placeGroups() {
  const all = places.all();
  return Object.keys(PLACE_KINDS).map((kind) => {
    let list = all.filter((p) => p.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
    if (kind === 'deck') {
      const order = Object.keys(FORMATS);
      list = list.sort((a, b) => order.indexOf(a.format || 'other') - order.indexOf(b.format || 'other') || a.name.localeCompare(b.name));
    }
    return [kind, list];
  });
}

// A little "new deck box / binder / bulk box" form inside a panel.
function newPlaceRow(onMade) {
  let kind = 'binder';
  const name = h('input', { class: 'ct-input', placeholder: 'Name, e.g. Trade binder', 'aria-label': 'New place name' });
  const make = () => {
    if (!name.value.trim()) { name.focus(); return; }
    const p = savePlace({ kind, name: name.value.trim() });
    name.value = '';
    onMade(p);
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); make(); } });
  return h('div', { class: 'ct-where-new' },
    h('select', { class: 'ct-input ct-mini', 'aria-label': 'Kind', onchange: (e) => { kind = e.target.value; } },
      ...Object.entries(PLACE_KINDS).map(([k, p]) => h('option', { value: k, selected: k === kind }, `New ${p.label.toLowerCase()}`))),
    name,
    h('button', { type: 'button', class: 'ct-btn small', onclick: make }, '+ Make it'));
}

// ---- One card --------------------------------------------------------------------
export function openWhere(ctx, item) {
  const card = items.get(item.id) ?? item;
  const counts = new Map((card.placements ?? []).map((p) => [p.placeId, p.qty]));
  const total = card.quantity;
  const placed = () => [...counts.values()].reduce((n, q) => n + q, 0);
  const list = h('div', { class: 'ct-where-list' });
  const summary = h('p', { class: 'ct-where-summary' });

  function draw() {
    const left = total - placed();
    summary.replaceChildren(h('b', {}, `${total} cop${total === 1 ? 'y' : 'ies'}`), ' · ',
      h('span', { class: left ? 'ct-warn-text' : 'up' }, left ? `${left} unsorted` : 'every copy has a home'));
    fill(list, placeGroups().map(([kind, group]) => h('section', { class: 'ct-where-group' },
      h('h4', {}, `${KIND_ICON[kind]} ${PLACE_KINDS[kind].plural}`),
      group.length ? group.map((p) => {
        const n = counts.get(p.id) ?? 0;
        const set = (v) => { const next = Math.max(0, Math.min(v, n + total - placed())); if (next) counts.set(p.id, next); else counts.delete(p.id); draw(); };
        return h('div', { class: `ct-where-row${n ? ' on' : ''}` },
          h('span', { class: 'ct-where-dot', style: `--c:${placeColor(p)}` }),
          h('span', { class: 'ct-where-name' }, p.name, kind === 'deck' && p.format ? h('small', { class: 'ct-dim' }, ` ${FORMATS[p.format]?.label ?? ''}`) : null, p.game ? h('small', {}, ` ${GAMES[p.game]?.icon}`) : null),
          h('span', { class: 'ct-stepper always' },
            h('button', { type: 'button', title: 'One fewer here', disabled: !n, onclick: () => set(n - 1) }, '−'),
            h('b', {}, String(n)),
            h('button', { type: 'button', title: 'One more here', disabled: placed() >= total, onclick: () => set(n + 1) }, '+')),
          h('button', { type: 'button', class: 'ct-link small', title: 'Put every unsorted copy here', disabled: placed() >= total, onclick: () => set(n + total - placed()) }, 'All'));
      }) : h('p', { class: 'ct-dim small' }, `No ${PLACE_KINDS[kind].plural.toLowerCase()} yet.`))));
  }
  draw();

  panel(ctx, `Where is ${card.name}?`, h('div', { class: 'ct-where-panel' },
    h('div', { class: 'ct-where-card' }, cardFace(card), h('small', { class: 'ct-dim' }, describe(card))),
    h('div', { class: 'ct-where-main' },
      summary,
      list,
      newPlaceRow((p) => { if (placed() < total) counts.set(p.id, total - placed()); draw(); }))), {
    label: 'Save',
    submit(close) {
      const cur = items.get(card.id);
      if (cur) saveItem({ ...cur, placements: [...counts.entries()].map(([placeId, qty]) => ({ placeId, qty })) });
      close();
    },
  }, { wide: true });
}

// ---- One place: move cards into it ----------------------------------------------------
export function fillPlace(ctx, place) {
  const results = h('div', { class: 'ct-fill-results' });
  const box = h('input', { class: 'ct-input', type: 'search', placeholder: 'Find cards in your collection: name, set, or keywords like is:foil t:creature', 'aria-label': 'Find cards' });
  let onlyUnsorted = true;
  const toggle = h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { onlyUnsorted = e.target.checked; draw(); } }), ' Only cards with unsorted copies');

  function draw() {
    const match = matcher(box.value);
    const list = owned()
      .filter((i) => (!onlyUnsorted || whereIs(i).unsorted > 0) && (!place.game || i.game === place.game) && match(i))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 60);
    if (!list.length) { fill(results, h('p', { class: 'ct-dim' }, onlyUnsorted ? 'No unsorted cards match. Untick "Only cards with unsorted copies" to take cards from other places.' : 'Nothing matches.')); return; }
    fill(results, list.map((i) => {
      const where = whereIs(i);
      const here = qtyIn(i, place.id);
      const sources = [['unsorted', `Unsorted (${where.unsorted})`, where.unsorted], ...where.list.filter((p) => p.place.id !== place.id).map((p) => [p.place.id, `${p.place.name} (${p.qty})`, p.qty])].filter(([, , n]) => n > 0);
      if (!sources.length) {
        return h('div', { class: 'ct-fill-row done' }, h('span', { class: 'ct-fill-name' }, describe(i)), h('small', { class: 'ct-dim' }, `all ${here} already here`));
      }
      let from = sources[0][0];
      const qty = h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, max: sources[0][2], value: sources[0][2], 'aria-label': 'How many' });
      return h('div', { class: 'ct-fill-row' },
        h('img', { class: 'ct-thumb', src: i.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
        h('span', { class: 'ct-fill-name' }, describe(i), h('small', { class: 'ct-dim' }, ` · ${money(valueOf(i).value)}${here ? ` · ${here} here already` : ''}`)),
        h('select', { class: 'ct-input ct-mini', 'aria-label': 'Take from', onchange: (e) => { from = e.target.value; const s = sources.find(([id]) => id === from); qty.max = s[2]; qty.value = s[2]; } },
          ...sources.map(([id, label]) => h('option', { value: id }, `from ${label}`))),
        qty,
        h('button', { type: 'button', class: 'ct-btn small gold', onclick: () => { moveCopies(i, from, place.id, Math.max(1, Number(qty.value) || 1)); draw(); } }, `Put in ${place.name}`));
    }));
  }
  box.addEventListener('input', draw);
  draw();

  panel(ctx, `Fill ${place.name}`, h('div', { class: 'ct-fill' },
    h('p', { class: 'ct-dim small' }, `Move copies you own into this ${PLACE_KINDS[place.kind].label.toLowerCase()}. Cards come from the unsorted pile unless you pick another place.`),
    h('div', { class: 'ct-row' }, box, toggle),
    results), null, { wide: true });
  box.focus();
}
