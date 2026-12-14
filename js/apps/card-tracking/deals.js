// The ledger: sales, trades, and buys.
//
//   Sale   cards go out of your binders, money comes in (less fees and postage).
//          Profit = what you got − fees − postage − what you paid for the cards.
//   Trade  cards go out, cards come in, maybe money either way. The trade balance
//          compares market values (did you come out ahead?); profit compares what you
//          got with what you paid for the cards you gave. Incoming cards keep their
//          trade value as what you paid for them.
//   Buy    cards come in for money. What you paid each becomes the card's purchase price.
//
// Saving a deal updates the binders: outgoing cards lose copies (the last copy empties its
// pocket, or turns grey as a want again); incoming cards fill a want they match or go
// after the last card in a binder. While a deal is waiting (not paid yet, cards not here
// yet) incoming cards sit in grey; they colour in when you mark it done.
import { h } from '../../ui.js';
import { GAMES, gameOf, finishName } from './config.js';
import {
  deals, binders, slots, allBinders, allDeals, money, signedMoney, dealMath, dealTotals, saveDeal, removeDeal,
  outLine, inLine, ownedMatching, wantsFor, today, placeLabel,
} from './data.js';
import { sourceFor, sourceName } from './sources.js';
import { panel, field, fill } from './parts.js';

export const KINDS = { sale: 'Sale', trade: 'Trade', buy: 'Buy' };
const KIND_ICON = { sale: '💵', trade: '🔁', buy: '🛒' };
const VENUES = ['TCGplayer', 'eBay', 'Card Kingdom', 'Mana Pool', 'Cardmarket', 'Local game store', 'In person', 'Facebook', 'Discord', 'Convention'];

const toneOf = (n) => (n == null ? '' : n >= 0 ? 'up' : 'down');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const cardText = (c) => `${c.name}${Number(c.qty) > 1 ? ` ×${c.qty}` : ''}`;
const printing = (c) => [c.setCode?.toUpperCase(), c.collectorNumber ? `#${c.collectorNumber}` : '', c.finish && !['nonfoil', 'normal'].includes(c.finish) ? finishName(c.finish) : ''].filter(Boolean).join(' ');

// ---- The ledger page ----------------------------------------------------------------
export function ledgerView(ctx) {
  const { state } = ctx;
  const lf = (state.ledger ??= { kind: '', year: '', query: '' });
  const everything = allDeals();
  const years = [...new Set(everything.map((d) => (d.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const q = lf.query.trim().toLowerCase();
  const shown = everything.filter((d) => (!lf.kind || d.kind === lf.kind)
    && (!lf.year || (d.date || '').startsWith(lf.year))
    && (!q || [d.who, d.venue, d.notes, ...d.cardsOut.map((c) => c.name), ...d.cardsIn.map((c) => c.name)].join(' ').toLowerCase().includes(q)));
  const t = dealTotals(shown);

  const stat = (label, value, cls = '') => h('div', { class: `ct-stat ${cls}` }, h('span', {}, label), h('strong', {}, value));
  const search = h('input', {
    class: 'ct-input ct-ledger-search', type: 'search', placeholder: 'Find: who, where, a card, notes…', value: lf.query, 'data-cell': 'ledger-search',
    oninput: (e) => { lf.query = e.target.value; ctx.refresh(); },
  });

  return h('div', { class: 'ct-inside ct-ledger', style: '--c:#1d4a33' },
    h('header', { class: 'ct-head' },
      h('div', { class: 'ct-head-title' },
        h('button', { class: 'ct-btn ghost', onclick: () => ctx.go('room') }, '← Shelves'),
        h('h1', {}, 'Sales & trades'),
        h('div', { class: 'ct-head-actions' },
          ...Object.entries(KINDS).map(([k, label]) => h('button', { class: 'ct-btn', onclick: () => editDeal(ctx, { kind: k }) }, `+ ${label}`)))),
      h('p', { class: 'ct-status', 'aria-live': 'polite' }, ctx.note ?? '')),
    h('div', { class: 'ct-body' },
      h('div', { class: 'ct-stats' },
        stat('Sold', money(t.sold), ''),
        stat('Profit', signedMoney(t.profit), toneOf(t.profit)),
        stat('Trades', String(t.trades)),
        stat('Spent on buys', money(t.spent)),
        stat('Shipping', money(t.shipping)),
        stat('Money in − out', signedMoney(t.net), toneOf(t.net)),
        t.waiting ? stat('Waiting', String(t.waiting), 'down') : null),
      h('div', { class: 'ct-toolbar' },
        h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Show' },
          ...[['', 'All'], ['sale', 'Sales'], ['trade', 'Trades'], ['buy', 'Buys']].map(([k, label]) =>
            h('button', { class: lf.kind === k ? 'on' : '', 'aria-pressed': String(lf.kind === k), onclick: () => { lf.kind = k; ctx.refresh(); } }, label))),
        years.length > 1 ? h('select', { class: 'ct-input ct-select', 'aria-label': 'Year', onchange: (e) => { lf.year = e.target.value; ctx.refresh(); } },
          h('option', { value: '' }, 'Every year'), ...years.map((y) => h('option', { value: y, selected: y === lf.year }, y))) : null,
        search,
        h('span', { class: 'ct-dim small' }, `${plural(shown.length, 'deal')}`),
        everything.length ? h('button', { class: 'ct-btn small', onclick: () => downloadCsv(shown) }, '⤓ CSV') : null),
      everything.length ? ledgerTable(ctx, shown) : h('div', { class: 'ct-ledger-empty' },
        h('p', {}, 'Nothing here yet. Record a sale, a trade, or a buy, and the binders update to match.'),
        h('p', { class: 'ct-dim small' }, 'Tip: you can also sell or trade a card straight from its pocket: click the card, then “Sell or trade…”.')),
      everything.length ? h('div', { class: 'ct-sheet-totals' },
        h('span', {}, h('b', {}, plural(t.count, 'deal'))),
        h('span', {}, h('b', {}, t.cardsOut.toLocaleString()), ' cards out'),
        h('span', {}, h('b', {}, t.cardsIn.toLocaleString()), ' cards in'),
        h('span', {}, 'Sold ', h('b', {}, money(t.sold))),
        h('span', {}, 'Profit ', h('b', { class: toneOf(t.profit) }, signedMoney(t.profit))),
        h('span', {}, 'Shipping ', h('b', {}, money(t.shipping))),
        h('span', {}, 'Money in − out ', h('b', { class: toneOf(t.net) }, signedMoney(t.net)))) : null));
}

function ledgerTable(ctx, list) {
  const cards = (arr) => {
    if (!arr.length) return h('span', { class: 'ct-dim' }, '—');
    const text = arr.map(cardText).join(', ');
    return h('span', { class: 'ct-ledger-cards', title: text }, arr.slice(0, 3).map(cardText).join(', '), arr.length > 3 ? ` +${arr.length - 3} more` : '');
  };
  return h('div', { class: 'ct-table-wrap' }, h('table', { class: 'ct-table ct-ledger-table' },
    h('thead', {}, h('tr', {}, ...['Date', 'Kind', 'With', 'Cards out', 'Cards in', 'Money in', 'Money out', 'Fees & postage', 'Trade balance', 'Profit', ''].map((label, i) =>
      h('th', { class: i >= 5 && i <= 9 ? 'ct-num' : '' }, label)))),
    h('tbody', {}, ...list.map((d) => {
      const m = dealMath(d);
      return h('tr', { class: `ct-ledger-row${d.status === 'waiting' ? ' waiting' : ''}`, tabindex: 0, onclick: () => editDeal(ctx, d), onkeydown: (e) => { if (e.key === 'Enter') editDeal(ctx, d); } },
        h('td', { class: 'ct-nowrap' }, d.date || '—'),
        h('td', { class: 'ct-nowrap' }, `${KIND_ICON[d.kind] ?? ''} ${KINDS[d.kind] ?? d.kind}`),
        h('td', {}, h('div', {}, d.who || h('span', { class: 'ct-dim' }, '—')), d.venue ? h('div', { class: 'ct-dim small' }, d.venue) : null),
        h('td', {}, cards(d.cardsOut)),
        h('td', {}, cards(d.cardsIn)),
        h('td', { class: 'ct-num' }, m.cashIn ? money(m.cashIn) : '—'),
        h('td', { class: 'ct-num' }, m.cashOut ? money(m.cashOut) : '—'),
        h('td', { class: 'ct-num' }, m.fees + m.shipping ? money(m.fees + m.shipping) : '—'),
        h('td', { class: `ct-num ${toneOf(m.balance)}` }, m.balance != null ? signedMoney(m.balance) : ''),
        h('td', { class: `ct-num ${toneOf(m.profit)}`, title: m.unknownBasis ? `${plural(m.unknownBasis, 'card')} with no purchase price (counted as $0)` : '' },
          m.profit != null ? signedMoney(m.profit) : '', m.unknownBasis ? ' *' : ''),
        h('td', { class: 'ct-nowrap' }, d.status === 'waiting'
          ? h('button', { class: 'ct-btn small gold', title: 'Payment or cards have arrived: mark this deal done', onclick: (e) => { e.stopPropagation(); markDone(ctx, d); } }, 'Mark done')
          : h('span', { class: 'ct-dim small' }, 'Done')));
    }))));
}

export function markDone(ctx, d) {
  saveDeal({ ...d, status: 'done' });
  ctx.note = `${KINDS[d.kind]}${d.who ? ` with ${d.who}` : ''} marked done${d.cardsIn.length ? '; the cards that came in are now owned' : ''}.`;
  ctx.refresh();
}

function downloadCsv(list) {
  const head = ['Date', 'Kind', 'With', 'Where', 'Status', 'Cards out', 'Cards in', 'Money in', 'Money out', 'Fees', 'Postage', 'Paid for cards out', 'Market value out', 'Market value in', 'Trade balance', 'Profit', 'Notes'];
  const q = (v) => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const f = (n) => (n == null ? '' : n.toFixed(2));
  const lines = list.map((d) => {
    const m = dealMath(d);
    const names = (arr) => arr.map((c) => `${cardText(c)} (${printing(c)})`).join('; ');
    return [d.date, KINDS[d.kind] ?? d.kind, d.who, d.venue, d.status, names(d.cardsOut), names(d.cardsIn), f(m.cashIn), f(m.cashOut), f(m.fees), f(m.shipping),
      f(m.outBasis), f(m.outValue), f(m.inValue), f(m.balance), f(m.profit), d.notes].map(q).join(',');
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' }));
  a.download = 'card-sales-and-trades.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- Making or editing a deal --------------------------------------------------------
// `start` is a saved deal, or the beginnings of a new one ({ kind, cardsOut }).
export function editDeal(ctx, start = {}) {
  const isNew = !start.id;
  const d = {
    kind: 'sale', date: today(), who: '', venue: '', status: 'done', fees: null, shipping: null, cashIn: null, cashOut: null, whenGone: 'empty', notes: '',
    ...structuredClone(start),
  };
  d.cardsOut ??= [];
  d.cardsIn ??= [];
  const locked = Boolean(d.applied); // the binders already changed: cards can't be added or taken away
  ctx.state.dealBinder ??= allBinders()[0]?.id ?? '';
  // Which game's cards the lookups search: the receiving binder's, until you switch it.
  let game = gameOf(binders.get(ctx.state.dealBinder));
  const gameSegs = new Set();
  const gameSeg = (onSwitch) => {
    const seg = h('div', { class: 'ct-seg small', role: 'group', 'aria-label': 'Game' });
    const draw = () => fill(seg, ...Object.entries(GAMES).map(([g, x]) => h('button', {
      type: 'button', class: game === g ? 'on' : '', 'aria-pressed': String(game === g),
      onclick: () => { if (game === g) return; game = g; gameSegs.forEach((f) => f()); onSwitch(); },
    }, x.name)));
    gameSegs.add(draw); draw();
    return seg;
  };
  const firstPrice = (card) => Object.values(card.prices ?? {}).find((v) => v != null);

  const kindBox = h('div');
  const outBox = h('section', { class: 'ct-deal-sec' });
  const inBox = h('section', { class: 'ct-deal-sec' });
  const moneyBox = h('section', { class: 'ct-deal-sec' });
  const summary = h('div', { class: 'ct-deal-sum', 'aria-live': 'polite' });
  const error = h('p', { class: 'ct-error', 'aria-live': 'polite' });
  const uses = (side) => (side === 'out' ? d.kind !== 'buy' : d.kind !== 'sale');

  const numIn = (obj, key, attrs = {}) => h('input', {
    class: 'ct-input ct-money', type: 'number', step: '0.01', min: 0, value: obj[key] ?? '', placeholder: '0.00', ...attrs,
    oninput: (e) => { obj[key] = e.target.value === '' ? null : Number(e.target.value); drawSummary(); },
  });

  // Sale / Trade / Buy
  function drawKind() {
    if (!isNew) { fill(kindBox); return; }
    fill(kindBox, h('div', { class: 'ct-seg ct-deal-kind', role: 'group', 'aria-label': 'Kind of deal' },
      ...Object.entries(KINDS).map(([k, label]) => h('button', {
        type: 'button', class: d.kind === k ? 'on' : '', 'aria-pressed': String(d.kind === k),
        onclick: () => { d.kind = k; drawAll(); },
      }, `${KIND_ICON[k]} ${label}`))));
  }

  // ---- cards going out ----
  function drawOut() {
    if (!uses('out')) { fill(outBox); outBox.hidden = true; return; }
    outBox.hidden = false;
    const title = d.kind === 'sale' ? 'Cards you sold' : 'Cards you gave';
    fill(outBox,
      h('h4', {}, title),
      locked ? null : outPicker(),
      d.cardsOut.length ? h('table', { class: 'ct-deal-lines' },
        h('thead', {}, h('tr', {}, h('th', {}), h('th', {}, 'Card'), h('th', { class: 'ct-num' }, 'Qty'), h('th', { class: 'ct-num', title: 'What each one cost you: the price you paid plus its share of shipping' }, 'Cost (each)'),
          h('th', { class: 'ct-num' }, 'Market (each)'), d.kind === 'sale' ? h('th', { class: 'ct-num' }, 'Sold for (each)') : null, h('th', {}))),
        h('tbody', {}, ...d.cardsOut.map((c) => {
          const slot = c.slotId ? slots.get(c.slotId) : null;
          const max = !locked && slot?.owned ? slot.copies : null;
          return h('tr', {},
            h('td', {}, thumb(c)),
            h('td', {}, h('div', { class: 'ct-strong' }, c.name), h('div', { class: 'ct-dim small' }, printing(c), c.place ? ` · ${c.place}` : c.slotId ? '' : ' · not in a binder')),
            h('td', { class: 'ct-num' }, locked ? String(c.qty) : h('input', {
              class: 'ct-input ct-mini', type: 'number', min: 1, max: max ?? undefined, step: 1, value: c.qty, 'aria-label': `How many ${c.name}`,
              onchange: (e) => { c.qty = Math.max(1, Math.min(max ?? Infinity, Math.round(Number(e.target.value) || 1))); e.target.value = c.qty; drawSummary(); },
            }), max && max > 1 && !locked ? h('div', { class: 'ct-dim small' }, `of ${max}`) : null),
            h('td', { class: 'ct-num' }, numIn(c, 'basis', { 'aria-label': `What ${c.name} cost you` })),
            h('td', { class: 'ct-num' }, numIn(c, 'value', { 'aria-label': `Market price of ${c.name}` })),
            d.kind === 'sale' ? h('td', { class: 'ct-num' }, numIn(c, 'price', { 'aria-label': `What ${c.name} sold for` })) : null,
            h('td', {}, locked ? null : h('button', { type: 'button', class: 'ct-link', title: 'Take it off this deal', onclick: () => { d.cardsOut = d.cardsOut.filter((x) => x !== c); drawOut(); drawSummary(); } }, '✕')));
        }))) : h('p', { class: 'ct-dim small' }, 'Find the cards in your binders above.'),
      locked || !d.cardsOut.some((c) => c.slotId) ? null : h('div', { class: 'ct-row small' },
        h('span', { class: 'ct-dim' }, 'When the last copy of a card goes:'),
        ...[['empty', 'empty its pocket'], ['want', 'keep it in grey as a want']].map(([v, label]) => h('label', { class: 'ct-check' },
          h('input', { type: 'radio', name: 'ct-when-gone', checked: d.whenGone === v, onchange: () => { d.whenGone = v; } }), label))));
  }

  function outPicker() {
    const input = h('input', { class: 'ct-input', type: 'search', placeholder: 'Find a card in your binders: name, or set and number', autocomplete: 'off', 'aria-label': 'Find a card to give' });
    const list = h('ul', { class: 'ct-find-suggest ct-deal-suggest', hidden: true });
    const scry = scryfallPicker((card) => { d.cardsOut.push({ ...inLine(card), place: '' }); drawOut(); drawSummary(); }, 'Look up a card that isn\'t in a binder');
    const add = (s) => {
      const have = d.cardsOut.find((c) => c.slotId === s.id);
      if (have) have.qty = Math.min(s.copies, Number(have.qty) + 1); else d.cardsOut.push(outLine(s));
      drawOut(); drawSummary();
      outBox.querySelector('input[type=search]')?.focus();
    };
    const draw = () => {
      const found = ownedMatching(input.value, 12);
      list.hidden = !input.value.trim();
      fill(list, found.length ? found.map((s) => {
        const b = binders.get(s.binderId);
        return h('li', { onmousedown: (e) => { e.preventDefault(); add(s); input.value = ''; draw(); } },
          thumb(s), h('span', { class: 'ct-set-name' }, s.name), h('span', { class: 'ct-dim small' }, ` ${printing(s)} · ${b?.name ?? '?'} · ${b ? placeLabel(b, s.position) : ''}${s.copies > 1 ? ` · ×${s.copies}` : ''}`));
      }) : h('li', { class: 'ct-dim' }, 'No card you own matches.'));
    };
    input.addEventListener('input', draw);
    input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 150));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const first = ownedMatching(input.value, 1)[0]; if (first) { add(first); input.value = ''; draw(); } } });
    return h('div', { class: 'ct-deal-pick' }, h('div', { class: 'ct-find-box' }, input, list), scry);
  }

  // ---- cards coming in ----
  function drawIn() {
    if (!uses('in')) { fill(inBox); inBox.hidden = true; return; }
    inBox.hidden = false;
    const title = d.kind === 'buy' ? 'Cards you bought' : 'Cards you got';
    fill(inBox,
      h('h4', {}, title),
      locked ? null : inPicker(),
      d.cardsIn.length ? h('table', { class: 'ct-deal-lines' },
        h('thead', {}, h('tr', {}, h('th', {}), h('th', {}, 'Card'), h('th', {}, 'Finish'), h('th', { class: 'ct-num' }, 'Qty'),
          h('th', { class: 'ct-num' }, d.kind === 'buy' ? 'You paid (each)' : 'Trade value (each)'), h('th', {}, 'Goes to'), h('th', {}))),
        h('tbody', {}, ...d.cardsIn.map((c) => h('tr', {},
          h('td', {}, thumb(c)),
          h('td', {}, h('div', { class: 'ct-strong' }, c.name), h('div', { class: 'ct-dim small' }, [c.setCode?.toUpperCase(), c.collectorNumber ? `#${c.collectorNumber}` : '', c.variant].filter(Boolean).join(' '))),
          h('td', {}, locked ? finishName(c.finish) : h('select', {
            class: 'ct-input ct-find-small', 'aria-label': `Finish of ${c.name}`,
            onchange: (e) => { c.finish = e.target.value; const p = c.prices?.[c.finish]; if (p != null) { c.value = p; drawIn(); } drawSummary(); },
          }, ...(c.finishes?.length ? c.finishes : [c.finish || 'nonfoil']).map((f) => h('option', { value: f, selected: f === c.finish }, finishName(f))))),
          h('td', { class: 'ct-num' }, locked ? String(c.qty) : h('input', {
            class: 'ct-input ct-mini', type: 'number', min: 1, step: 1, value: c.qty, 'aria-label': `How many ${c.name}`,
            onchange: (e) => { c.qty = Math.max(1, Math.round(Number(e.target.value) || 1)); e.target.value = c.qty; drawSummary(); },
          })),
          h('td', { class: 'ct-num' }, numIn(c, 'value', { 'aria-label': `Value of ${c.name}` })),
          h('td', {}, locked ? destLabel(c) : destSelect(c)),
          h('td', {}, locked ? null : h('button', { type: 'button', class: 'ct-link', title: 'Take it off this deal', onclick: () => { d.cardsIn = d.cardsIn.filter((x) => x !== c); drawIn(); drawSummary(); } }, '✕')))))) : h('p', { class: 'ct-dim small' }, 'Look the cards up above. Cards you are looking for (grey in your binders) come up first.'));
  }

  function inPicker() {
    // Your wants (grey cards) matching what you type, then card names from Scryfall or TCGdex.
    const input = h('input', { class: 'ct-input', type: 'search', placeholder: '', autocomplete: 'off', 'aria-label': 'Find a card you got' });
    const hint = () => { input.placeholder = `Type a card name: your wants first, then every ${GAMES[game].name} card on ${sourceName(game)}`; };
    hint();
    const list = h('ul', { class: 'ct-find-suggest ct-deal-suggest', hidden: true });
    const prints = h('div', { class: 'ct-deal-prints' });
    let ticket = 0; let timer = 0;
    const addLine = (line) => { d.cardsIn.push(line); fill(prints); drawIn(); drawSummary(); inBox.querySelector('input[type=search]')?.focus(); };
    const fromWant = (s) => addLine({ ...inLine(s, s.finish), dest: `want:${s.id}` });
    const fromPrinting = (card) => {
      const line = inLine(card);
      const want = wantsFor(line).find((s) => !d.cardsIn.some((c) => c.dest === `want:${s.id}`));
      // The last binder you chose, if it's for this game; else the first binder that is.
      const last = binders.get(ctx.state.dealBinder);
      const home = last && last.kind !== 'case' && gameOf(last) === gameOf(card) ? last.id : allBinders().find((x) => x.kind !== 'case' && gameOf(x) === gameOf(card))?.id ?? ctx.state.dealBinder;
      line.dest = want ? `want:${want.id}` : home ? `binder:${home}` : '';
      addLine(line);
    };
    const pickName = async (name) => {
      list.hidden = true; input.value = name;
      fill(prints, h('p', { class: 'ct-dim small' }, `Finding every printing of ${name}…`));
      try {
        const found = await sourceFor(game).printingsOf(name);
        fill(prints, h('p', { class: 'ct-dim small' }, `${name}: pick the printing (newest first).`),
          h('div', { class: 'ct-deal-print-row' }, ...found.map((card) => h('button', { type: 'button', class: 'ct-deal-print', title: `${card.setName} #${card.collectorNumber}`, onclick: () => fromPrinting(card) },
            card.imageUrl ? h('img', { src: card.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : h('span', { class: 'ct-face-blank' }, card.name),
            h('span', { class: 'small' }, `${card.setCode.toUpperCase()} #${card.collectorNumber}`),
            h('span', { class: `ct-find-variant${card.variant ? '' : ' regular'}` }, card.variant || 'Regular'),
            h('span', { class: 'ct-dim small' }, money(firstPrice(card)))))));
      } catch (err) { fill(prints, h('p', { class: 'ct-error' }, `Couldn't reach ${sourceName(game)}: ${err.message}`)); }
    };
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const text = input.value.trim().toLowerCase();
      if (text.length < 2) { list.hidden = true; return; }
      const wants = slots.all().filter((s) => !s.owned && s.name.toLowerCase().includes(text) && binders.get(s.binderId)).slice(0, 6);
      const drawList = (names) => {
        list.hidden = !wants.length && !names.length;
        fill(list,
          wants.map((s) => h('li', { onmousedown: (e) => { e.preventDefault(); fromWant(s); input.value = ''; list.hidden = true; } },
            thumb(s), h('span', { class: 'ct-set-name' }, s.name), h('span', { class: 'ct-dim small' }, ` want · ${printing(s)} · ${binders.get(s.binderId)?.name} · ${placeLabel(binders.get(s.binderId), s.position)}`))),
          names.map((n) => h('li', { onmousedown: (e) => { e.preventDefault(); pickName(n); } }, n)));
      };
      drawList([]);
      timer = setTimeout(async () => {
        const mine = ++ticket;
        try { const names = (await sourceFor(game).cardNames(input.value)).slice(0, 8); if (mine === ticket) drawList(names); } catch { /* offline: wants still show */ }
      }, 200);
    });
    input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 150));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (input.value.trim()) pickName(input.value.trim()); } });
    const seg = gameSeg(() => { hint(); fill(prints); list.hidden = true; });
    return h('div', { class: 'ct-deal-pick' }, h('div', { class: 'ct-find-row small' }, seg), h('div', { class: 'ct-find-box' }, input, list), prints);
  }

  // A small Scryfall or TCGdex lookup (name → printing) for cards going out that aren't in a binder.
  function scryfallPicker(onPick, label) {
    const box = h('div', { class: 'ct-deal-scry' });
    const open = () => {
      const input = h('input', { class: 'ct-input', type: 'search', placeholder: 'Card name', autocomplete: 'off', 'aria-label': 'Card name to look up' });
      const list = h('ul', { class: 'ct-find-suggest ct-deal-suggest', hidden: true });
      const prints = h('div', { class: 'ct-deal-prints' });
      let timer = 0;
      const pick = async (name) => {
        list.hidden = true; input.value = name;
        fill(prints, h('p', { class: 'ct-dim small' }, 'Finding printings…'));
        try {
          const found = await sourceFor(game).printingsOf(name);
          fill(prints, h('div', { class: 'ct-deal-print-row' }, ...found.map((card) => h('button', { type: 'button', class: 'ct-deal-print', onclick: () => { onPick(card); fill(prints); input.value = ''; } },
            card.imageUrl ? h('img', { src: card.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : h('span', { class: 'ct-face-blank' }, card.name),
            h('span', { class: 'small' }, `${card.setCode.toUpperCase()} #${card.collectorNumber}`),
            h('span', { class: `ct-find-variant${card.variant ? '' : ' regular'}` }, card.variant || 'Regular')))));
        } catch (err) { fill(prints, h('p', { class: 'ct-error' }, `Couldn't reach ${sourceName(game)}: ${err.message}`)); }
      };
      input.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          try {
            const names = (await sourceFor(game).cardNames(input.value)).slice(0, 8);
            list.hidden = !names.length;
            fill(list, names.map((n) => h('li', { onmousedown: (e) => { e.preventDefault(); pick(n); } }, n)));
          } catch { /* offline */ }
        }, 200);
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pick(input.value.trim()); } });
      fill(box, h('div', { class: 'ct-find-row small' }, gameSeg(() => { fill(prints); list.hidden = true; })), h('div', { class: 'ct-find-box' }, input, list), prints);
      input.focus();
    };
    fill(box, h('button', { type: 'button', class: 'ct-link small', onclick: open }, label));
    return box;
  }

  function destSelect(c) {
    const wants = wantsFor(c);
    return h('select', {
      class: 'ct-input ct-deal-dest', 'aria-label': `Where ${c.name} goes`,
      onchange: (e) => { c.dest = e.target.value; if (c.dest.startsWith('binder:')) ctx.state.dealBinder = c.dest.slice(7); },
    },
    wants.length ? h('optgroup', { label: 'Fill a want (grey card)' }, ...wants.map((s) => {
      const b = binders.get(s.binderId);
      return h('option', { value: `want:${s.id}`, selected: c.dest === `want:${s.id}` }, `${b?.name} · ${placeLabel(b, s.position)}${s.scryfallId === c.scryfallId ? '' : ` (${s.setCode.toUpperCase()} printing)`}`);
    })) : null,
    h('optgroup', { label: 'After the last card in' }, ...allBinders().map((b) => h('option', { value: `binder:${b.id}`, selected: c.dest === `binder:${b.id}` }, b.name))),
    h('option', { value: '', selected: !c.dest }, 'Not into a binder'));
  }
  function destLabel(c) {
    const s = c.slotId ? slots.get(c.slotId) : null;
    const b = s ? binders.get(s.binderId) : null;
    return h('span', { class: 'ct-dim small' }, b ? `${b.name} · ${placeLabel(b, s.position)}` : 'Not in a binder');
  }

  // ---- money ----
  function drawMoney() {
    const rows = [];
    if (d.kind === 'trade') {
      rows.push(field('Money you got', numIn(d, 'cashIn')), field('Money you paid', numIn(d, 'cashOut')));
    }
    rows.push(field(d.kind === 'sale' ? 'Fees (selling, payment)' : 'Fees', numIn(d, 'fees')), field('Postage you paid', numIn(d, 'shipping')));
    fill(moneyBox, h('h4', {}, 'Money'), h('div', { class: 'ct-form ct-deal-money' }, ...rows));
  }

  function drawSummary() {
    const m = dealMath(d);
    const line = (label, value, cls = '') => h('div', { class: 'ct-deal-sum-line' }, h('span', {}, label), h('b', { class: cls }, value));
    const unknown = m.unknownBasis ? h('p', { class: 'ct-dim small' }, `${plural(m.unknownBasis, 'card')} going out ${m.unknownBasis === 1 ? 'has' : 'have'} no purchase price, so ${m.unknownBasis === 1 ? 'it counts' : 'they count'} as $0 in the profit.`) : null;
    if (d.kind === 'sale') {
      fill(summary,
        line('Sold for', money(m.cashIn)),
        m.fees || m.shipping ? line('Less fees and postage', money(-(m.fees + m.shipping))) : null,
        line('You take home', money(m.cashIn - m.fees - m.shipping)),
        line('They cost you (with shipping)', money(m.outBasis)),
        line('Profit', signedMoney(m.profit), toneOf(m.profit)), unknown);
    } else if (d.kind === 'trade') {
      fill(summary,
        line('You gave (market value + money)', money(m.gave)),
        line('You got (trade value + money)', money(m.got)),
        line('Trade balance', signedMoney(m.balance), toneOf(m.balance)),
        m.fees || m.shipping - m.shipToCards ? line('Fees and postage', money(-(m.fees + m.shipping - m.shipToCards))) : null,
        m.shipToCards ? line('Postage (added to the cost of the cards you got)', money(m.shipToCards)) : null,
        line('Profit against what you paid', signedMoney(m.profit), toneOf(m.profit)), unknown);
    } else {
      fill(summary,
        line('Cards', money(m.inValue)),
        m.fees ? line('Fees', money(m.fees)) : null,
        m.shipping ? line('Postage (added to the cards\' cost)', money(m.shipping)) : null,
        line('You spent', money(m.spent)));
    }
  }

  function drawAll() { drawKind(); drawOut(); drawIn(); drawMoney(); drawSummary(); error.textContent = ''; }

  // ---- the details row ----
  const whoList = `ct-deal-who-${Math.random().toString(36).slice(2, 7)}`;
  const venueList = `${whoList}-v`;
  const pastWho = [...new Set(deals.all().map((x) => x.who).filter(Boolean))];
  const pastVenues = [...new Set([...deals.all().map((x) => x.venue).filter(Boolean), ...VENUES])];
  const details = h('div', { class: 'ct-form ct-deal-details' },
    field('Date', h('input', { class: 'ct-input', type: 'date', value: d.date, oninput: (e) => { d.date = e.target.value; } })),
    field('With (who)', h('div', {}, withList(whoList, { class: 'ct-input', value: d.who, placeholder: 'Buyer, seller, or trade partner', oninput: (e) => { d.who = e.target.value; } }),
      h('datalist', { id: whoList }, ...pastWho.map((n) => h('option', { value: n }))))),
    field('Where', h('div', {}, withList(venueList, { class: 'ct-input', value: d.venue, placeholder: 'TCGplayer, eBay, a store, in person…', oninput: (e) => { d.venue = e.target.value; } }),
      h('datalist', { id: venueList }, ...pastVenues.map((n) => h('option', { value: n }))))),
    field('Status', h('select', { class: 'ct-input', onchange: (e) => { d.status = e.target.value; } },
      h('option', { value: 'done', selected: d.status === 'done' }, 'Done'),
      h('option', { value: 'waiting', selected: d.status === 'waiting' }, 'Waiting (not paid, or cards not here yet)'))));

  drawAll();
  const title = isNew ? 'New deal' : `${KINDS[d.kind]}${d.who ? ` with ${d.who}` : ''}${d.date ? ` · ${d.date}` : ''}`;
  panel(ctx, title, h('div', { class: 'ct-deal' },
    kindBox, details, outBox, inBox, moneyBox,
    h('div', { class: 'ct-deal-foot' },
      field('Notes', h('textarea', { class: 'ct-input', rows: 2, oninput: (e) => { d.notes = e.target.value; } }, d.notes ?? ''), 'wide'),
      summary),
    locked ? h('p', { class: 'ct-dim small' }, 'The binders already changed for this deal, so its cards are fixed. You can still change the prices, money, and status; to change the cards, delete the deal and record it again.') : null,
    error), {
    label: isNew ? `Save ${KINDS[d.kind].toLowerCase()}` : 'Save',
    submit(close) {
      if (uses('out') && !uses('in') && !d.cardsOut.length) { error.textContent = 'Add the cards you sold.'; return; }
      if (!uses('out') && !d.cardsIn.length) { error.textContent = 'Add the cards you bought.'; return; }
      if (d.kind === 'trade' && !d.cardsOut.length && !d.cardsIn.length) { error.textContent = 'Add the cards that changed hands.'; return; }
      if (!uses('out')) d.cardsOut = [];
      if (!uses('in')) d.cardsIn = [];
      const saved = saveDeal(d);
      const m = dealMath(saved);
      ctx.note = `${KINDS[saved.kind]} saved${m.profit != null ? `: profit ${signedMoney(m.profit)}` : m.spent != null ? `: spent ${money(m.spent)}` : ''}.${saved.status === 'waiting' && saved.cardsIn.length ? ' The cards coming in show in grey until you mark it done.' : ''}`;
      close();
      ctx.refresh();
    },
    remove: isNew ? null : (close) => {
      if (!confirm('Delete this deal from the ledger? The binders stay as they are now.')) return;
      removeDeal(d.id);
      close();
    },
  }, { wide: true });
  // panel() adapts the button label only once; keep it in step with the kind.
  const relabel = () => { const btn = ctx.host.querySelector('.ct-panel button[type=submit]'); if (btn && isNew) btn.textContent = `Save ${KINDS[d.kind].toLowerCase()}`; };
  kindBox.addEventListener('click', () => queueMicrotask(relabel));
}

// An input tied to a <datalist> (list is read-only as a property, so set the attribute).
function withList(id, attrs) {
  const input = h('input', attrs);
  input.setAttribute('list', id);
  return input;
}

function thumb(c) {
  return c.imageUrl ? h('img', { class: 'ct-deal-thumb', src: c.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : h('span', { class: 'ct-deal-thumb blank' });
}
