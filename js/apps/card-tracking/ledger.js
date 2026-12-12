// The ledger: every buy, sell and trade, what changed hands, and the profit or loss.
// Logging a deal updates the collection: bought/received cards are added
// (cost = what you paid, fees included, or their trade value), sold/traded-away copies are taken out.
import { h } from '../../ui.js';
import { GAMES, FINISHES, CONDITIONS, PLACE_KINDS } from './config.js';
import {
  deals, owned, items, places, ledgerTotals, recordDeal, removeDeal, saveDealNotes, valueOf, money, signedMoney,
  describe, shortDate, todayIso, blankItem,
} from './data.js';
import { searchPrintings } from './sources.js';
import { panel, field, options, fill } from './parts.js';

const KINDS = { buy: 'Buy', sell: 'Sell', trade: 'Trade' };
const PLATFORMS = ['TCGplayer', 'eBay', 'Mana Pool', 'Card Kingdom', 'Local game store', 'Card show', 'Facebook', 'Discord', 'Whatnot', 'Friend'];

export function ledger(ctx) {
  const t = ledgerTotals();
  const list = [...deals.all()].sort((a, b) => (b.on || '').localeCompare(a.on || '') || (b.created ?? 0) - (a.created ?? 0));
  const stat = (label, value, cls = '') => h('div', { class: `ct-stat ${cls}` }, h('span', {}, label), h('strong', {}, value));
  return h('div', { class: 'ct-cards' },
    h('div', { class: 'ct-stats' },
      stat('Realized profit / loss', signedMoney(t.realized), t.realized >= 0 ? 'up' : 'down'),
      stat('From sales', signedMoney(t.sells), t.sells >= 0 ? 'up' : 'down'),
      stat('From trades', signedMoney(t.trades), t.trades >= 0 ? 'up' : 'down'),
      stat('Cash spent', money(t.spent)),
      stat('Cash received', money(t.received)),
      stat('Fees & shipping', money(t.fees))),
    list.length
      ? h('div', { class: 'ct-table-wrap' }, h('table', { class: 'ct-table' },
        h('thead', {}, h('tr', {}, ...['Date', 'Deal', 'With', 'Gave', 'Got', 'Cash', 'Profit / loss'].map((x) => h('th', {}, x)))),
        h('tbody', {}, ...list.map((d) => h('tr', { tabindex: 0, onclick: () => showDeal(ctx, d), onkeydown: (e) => { if (e.key === 'Enter') showDeal(ctx, d); } },
          h('td', { class: 'ct-nowrap' }, shortDate(d.on)),
          h('td', {}, h('span', { class: `ct-kind ${d.kind}` }, KINDS[d.kind] ?? d.kind)),
          h('td', {}, [d.counterparty, d.platform].filter(Boolean).join(' · ')),
          h('td', {}, lines(d.giving)),
          h('td', {}, lines(d.getting)),
          h('td', { class: 'ct-num ct-nowrap' }, cashText(d)),
          h('td', { class: `ct-num ${d.pnl > 0 ? 'up' : d.pnl < 0 ? 'down' : ''}` }, d.kind === 'buy' ? '—' : signedMoney(d.pnl)))))))
      : h('div', { class: 'ct-welcome' },
        h('h2', {}, 'The ledger is blank'),
        h('p', {}, 'Log a buy, a sale or a trade. Your collection updates to match, and the profit or loss is worked out from what you paid.'),
        h('div', { class: 'ct-row' }, ...Object.entries(KINDS).map(([k, label]) => h('button', { class: 'ct-btn gold', onclick: () => openDeal(ctx, k) }, `Log a ${label.toLowerCase()}`)))));
}

const lines = (list) => (list?.length ? list.map((l) => `${l.qty > 1 ? `${l.qty}× ` : ''}${l.label}`).join(', ') : '—');
const cashText = (d) => [d.cashIn ? `+${money(d.cashIn)}` : '', d.cashOut ? `−${money(d.cashOut)}` : ''].filter(Boolean).join(' ') || '—';

function showDeal(ctx, d) {
  const v = { ...d };
  const lineList = (title, list, showCost) => h('div', { class: 'ct-field wide' }, h('span', {}, title),
    list.length ? h('ul', { class: 'ct-deal-lines' }, ...list.map((l) => h('li', {},
      h('span', {}, `${l.qty}× ${l.label}`),
      h('small', { class: 'ct-dim' }, [showCost ? `cost ${money(l.cost)}${l.unknownCost ? ' (unknown)' : ''}` : '', `${d.kind === 'buy' ? 'paid' : 'value'} ${money(l.value)} each`].filter(Boolean).join(' · '))))) : h('p', { class: 'ct-dim' }, 'Nothing'));
  panel(ctx, `${KINDS[d.kind]} · ${shortDate(d.on)}`, h('div', { class: 'ct-form' },
    field('Date', h('input', { class: 'ct-input', type: 'date', value: v.on, onchange: (e) => { v.on = e.target.value; } })),
    field('With', h('input', { class: 'ct-input', value: v.counterparty, oninput: (e) => { v.counterparty = e.target.value; } })),
    field('Where', h('input', { class: 'ct-input', value: v.platform, oninput: (e) => { v.platform = e.target.value; } })),
    lineList('Gave', d.giving, true),
    lineList('Got', d.getting, false),
    h('div', { class: 'ct-field wide' }, h('span', {}, 'Money'),
      h('p', {}, `Received ${money(d.cashIn)} · Paid ${money(d.cashOut)} · Fees ${money(d.fees)}`),
      h('p', { class: d.pnl >= 0 ? 'up' : 'down' }, d.kind === 'buy' ? 'Buys set the cost of your cards; profit shows up when you sell or trade them.' : `Profit / loss: ${signedMoney(d.pnl)}`)),
    field('Notes', h('textarea', { class: 'ct-input', rows: 3, value: v.notes, oninput: (e) => { v.notes = e.target.value; } }), 'wide')), {
    label: 'Save',
    submit(close) { saveDealNotes(d, { on: v.on, counterparty: v.counterparty, platform: v.platform, notes: v.notes }); close(); },
    remove(close) {
      if (!confirm('Delete this deal from the ledger? Your collection is not changed back; edit the cards yourself if you need to.')) return;
      removeDeal(d.id);
      close();
    },
  });
}

// ---- Logging a deal -------------------------------------------------------------------
// openDeal(ctx, 'sell', { item })  starts a sale of that card
// openDeal(ctx, 'buy', { want })   "Got it" on a wantlist card
export function openDeal(ctx, kind = 'buy', { item = null, want = null } = {}) {
  const v = { kind, on: todayIso(), counterparty: '', platform: '', cashIn: null, cashOut: null, fees: null, notes: '', placeId: '', giving: [], getting: [] };
  if (item) v.giving.push({ itemId: item.id, qty: 1, price: valueOf(item).value ?? 0 });
  if (want) v.getting.push(lineFromDraft(want, want.quantity, want.id));

  const body = h('div', { class: 'ct-form ct-deal' });
  const summary = h('div', { class: 'ct-deal-summary wide' });

  function draw() {
    const shelfPlaces = places.all().sort((a, b) => a.name.localeCompare(b.name));
    fill(body,
      h('div', { class: 'ct-field wide' }, h('span', {}, 'What happened'),
        h('div', { class: 'ct-seg' }, ...Object.entries(KINDS).map(([k, label]) => h('button', { type: 'button', class: v.kind === k ? 'on' : '', onclick: () => { v.kind = k; draw(); } }, label)))),
      field('Date', h('input', { class: 'ct-input', type: 'date', value: v.on, onchange: (e) => { v.on = e.target.value; } })),
      field(v.kind === 'buy' ? 'Bought from' : v.kind === 'sell' ? 'Sold to' : 'Traded with', h('input', { class: 'ct-input', value: v.counterparty, placeholder: 'Name or store', oninput: (e) => { v.counterparty = e.target.value; } })),
      field('Where', (() => {
        const id = `ct-platforms-${Math.random().toString(36).slice(2)}`;
        const input = h('input', { class: 'ct-input', value: v.platform, placeholder: 'TCGplayer, eBay, LGS…', oninput: (e) => { v.platform = e.target.value; } });
        input.setAttribute('list', id); // `list` is read-only as a property
        return h('span', { class: 'ct-contents' },
          input,
          h('datalist', { id }, ...PLATFORMS.map((p) => h('option', { value: p }))));
      })()),
      v.kind !== 'buy' ? givingBox() : null,
      v.kind !== 'sell' ? gettingBox() : null,
      v.kind !== 'buy' ? money2(v.kind === 'sell' ? 'Money received (total)' : 'Cash you received', 'cashIn', v.kind === 'sell' ? sumLines(v.giving) : 0) : null,
      v.kind === 'trade' ? money2('Cash you paid', 'cashOut', 0) : null,
      money2(v.kind === 'buy' ? 'Shipping, tax & fees' : 'Fees & shipping you paid', 'fees', 0),
      v.kind !== 'sell' && shelfPlaces.length ? field('Put new cards in', h('select', { class: 'ct-input', onchange: (e) => { v.placeId = e.target.value; } },
        h('option', { value: '' }, 'Unsorted'), ...shelfPlaces.map((p) => h('option', { value: p.id, selected: v.placeId === p.id }, `${PLACE_KINDS[p.kind].label}: ${p.name}`)))) : null,
      field('Notes', h('textarea', { class: 'ct-input', rows: 2, value: v.notes, oninput: (e) => { v.notes = e.target.value; } }), 'wide'),
      summary);
    drawSummary();
  }

  const sumLines = (list) => list.reduce((n, l) => n + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  // Money boxes; "Money received" on a sale defaults to the cards' prices added up.
  const money2 = (label, key, fallback) => field(label, h('input', {
    class: 'ct-input', type: 'number', step: '0.01', min: '0', inputmode: 'decimal', value: v[key] ?? '', placeholder: fallback ? fallback.toFixed(2) : '0.00',
    'data-key': key,
    oninput: (e) => { v[key] = e.target.value === '' ? null : Number(e.target.value); drawSummary(); },
  }));

  function drawSummary() {
    const cashInBox = body.querySelector('input[data-key=cashIn]');
    if (cashInBox && v.kind === 'sell') cashInBox.placeholder = sumLines(v.giving).toFixed(2);
    const fees = v.fees ?? 0;
    const gotValue = sumLines(v.getting);
    const costOut = v.giving.reduce((n, l) => n + l.qty * (items.get(l.itemId)?.paid ?? 0), 0);
    const unknown = v.giving.some((l) => items.get(l.itemId)?.paid == null);
    let text;
    if (v.kind === 'buy') text = `Total paid ${money(gotValue + fees)}. Each card's cost includes its share of the ${money(fees)} fees.`;
    else if (v.kind === 'sell') {
      const cashIn = v.cashIn ?? sumLines(v.giving);
      const pnl = cashIn - fees - costOut;
      text = h('span', {}, `${money(cashIn)} in − ${money(fees)} fees − ${money(costOut)} cost = `, h('b', { class: pnl >= 0 ? 'up' : 'down' }, signedMoney(pnl)));
    } else {
      const pnl = gotValue + (v.cashIn ?? 0) - costOut - (v.cashOut ?? 0) - fees;
      text = h('span', {}, `Got ${money(gotValue + (v.cashIn ?? 0))} in value − gave ${money(costOut + (v.cashOut ?? 0) + fees)} in cost = `, h('b', { class: pnl >= 0 ? 'up' : 'down' }, signedMoney(pnl)));
    }
    summary.replaceChildren(text, unknown ? h('p', { class: 'small ct-dim' }, 'Some cards have no purchase price, so they count as $0 cost.') : '');
  }

  // Cards leaving your collection.
  function givingBox() {
    const results = h('div', { class: 'ct-pick-results' });
    const box = h('input', {
      class: 'ct-input', type: 'search', placeholder: 'Find a card in your collection…',
      oninput: (e) => {
        const q = e.target.value.trim().toLowerCase();
        if (q.length < 2) { results.replaceChildren(); return; }
        const found = owned().filter((i) => describe(i).toLowerCase().includes(q) && !v.giving.some((l) => l.itemId === i.id)).slice(0, 12);
        results.replaceChildren(...found.map((i) => h('button', { type: 'button', class: 'ct-pick', onclick: () => { v.giving.push({ itemId: i.id, qty: 1, price: valueOf(i).value ?? 0 }); draw(); } },
          `${GAMES[i.game].icon} ${describe(i)}`, h('small', { class: 'ct-dim' }, ` · have ${i.quantity} · ${money(valueOf(i).value)}`))));
        if (!found.length) results.replaceChildren(h('p', { class: 'ct-dim small' }, 'No match in your collection.'));
      },
    });
    return h('div', { class: 'ct-field wide' }, h('span', {}, v.kind === 'sell' ? 'Cards you sold' : 'Cards you gave'),
      h('div', { class: 'ct-deal-lines' }, ...v.giving.map((l, index) => {
        const item = items.get(l.itemId);
        return h('div', { class: 'ct-deal-line' },
          h('span', { class: 'ct-deal-name' }, describe(item), h('small', { class: 'ct-dim' }, ` · cost ${money(item?.paid)}`)),
          qtyInput(l, item?.quantity ?? 1),
          priceInput(l, v.kind === 'sell' ? 'Sold for (each)' : 'Trade value (each)'),
          removeBtn(() => { v.giving.splice(index, 1); draw(); }));
      })),
      box, results);
  }

  // Cards coming in: found by printing search (or typed by hand).
  function gettingBox() {
    const results = h('div', { class: 'ct-pick-results' });
    let game = 'mtg';
    const input = h('input', { class: 'ct-input', type: 'search', placeholder: 'Card name or set + number…' });
    const go = async () => {
      const q = input.value.trim();
      if (!q) return;
      results.replaceChildren(h('p', { class: 'ct-dim small' }, 'Looking…'));
      try {
        const found = await searchPrintings(game, q);
        results.replaceChildren(
          ...found.slice(0, 30).map((d) => h('button', { type: 'button', class: 'ct-pick', onclick: () => { v.getting.push(lineFromDraft(d)); draw(); } },
            h('img', { src: d.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
            `${d.name} · ${d.setName} #${d.collectorNumber} (${d.releaseYear})${d.variant ? ` · ${d.variant}` : ''}`,
            h('small', { class: 'ct-dim' }, ` ${money(d.prices.tcgplayer?.[d.finish])}`))),
          h('button', { type: 'button', class: 'ct-pick', onclick: () => { v.getting.push(lineFromDraft(blankItem({ game, name: q, finish: Object.keys(FINISHES[game])[0] }))); draw(); } }, `Add "${q}" by hand`));
      } catch (err) {
        results.replaceChildren(h('p', { class: 'ct-error small' }, `Couldn't search: ${err.message}`),
          h('button', { type: 'button', class: 'ct-pick', onclick: () => { v.getting.push(lineFromDraft(blankItem({ game, name: q, finish: Object.keys(FINISHES[game])[0] }))); draw(); } }, `Add "${q}" by hand`));
      }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    return h('div', { class: 'ct-field wide' }, h('span', {}, v.kind === 'buy' ? 'Cards you bought' : 'Cards you got'),
      h('div', { class: 'ct-deal-lines' }, ...v.getting.map((l, index) => h('div', { class: 'ct-deal-line' },
        h('span', { class: 'ct-deal-name' }, `${GAMES[l.draft.game].icon} ${describe(l.draft)}`),
        h('select', { class: 'ct-input ct-mini', 'aria-label': 'Finish', onchange: (e) => { l.draft.finish = e.target.value; l.price = l.draft.prices?.tcgplayer?.[l.draft.finish] ?? l.price; draw(); } },
          ...options(FINISHES[l.draft.game], l.draft.finish)),
        h('select', { class: 'ct-input ct-mini', 'aria-label': 'Condition', onchange: (e) => { l.draft.condition = e.target.value; } }, ...options(Object.fromEntries(Object.keys(CONDITIONS).map((k) => [k, k])), l.draft.condition)),
        qtyInput(l, 999),
        priceInput(l, v.kind === 'buy' ? 'Paid (each)' : 'Trade value (each)'),
        removeBtn(() => { v.getting.splice(index, 1); draw(); })))),
      h('div', { class: 'ct-row' },
        h('div', { class: 'ct-seg' }, ...Object.entries(GAMES).map(([k, g]) => h('button', { type: 'button', class: game === k ? 'on' : '', onclick: (e) => { game = k; e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, g.icon))),
        input,
        h('button', { type: 'button', class: 'ct-btn', onclick: go }, 'Find')),
      results);
  }

  const qtyInput = (l, max) => h('input', { class: 'ct-input ct-mini', type: 'number', min: 1, max, step: 1, value: l.qty, title: 'How many', 'aria-label': 'How many', oninput: (e) => { l.qty = Math.max(1, Math.min(max, Math.round(Number(e.target.value) || 1))); drawSummary(); } });
  const priceInput = (l, label) => h('input', { class: 'ct-input ct-money', type: 'number', min: 0, step: '0.01', inputmode: 'decimal', value: l.price ?? '', title: label, 'aria-label': label, placeholder: label, oninput: (e) => { l.price = Number(e.target.value) || 0; drawSummary(); } });
  const removeBtn = (fn) => h('button', { type: 'button', class: 'ct-link', title: 'Remove', onclick: fn }, '✕');

  draw();
  panel(ctx, 'Log a deal', body, {
    label: 'Record it',
    submit(close) {
      if (!v.giving.length && !v.getting.length) { alert('Add the cards that changed hands.'); return; }
      try {
        recordDeal({
          ...v,
          giving: v.kind === 'buy' ? [] : v.giving,
          getting: v.kind === 'sell' ? [] : v.getting,
          cashIn: v.kind === 'buy' ? 0 : v.cashIn ?? (v.kind === 'sell' ? sumLines(v.giving) : 0),
          cashOut: v.kind === 'trade' ? v.cashOut ?? 0 : 0,
          fees: v.fees ?? 0,
        });
        close();
      } catch (err) { alert(err.message); }
    },
  }, { wide: true });
}

function lineFromDraft(draft, qty = 1, wantId = null) {
  const { id: _id, created: _c, updated: _u, finishes: _f, ...rest } = structuredClone(draft);
  const d = { ...blankItem(), ...rest, status: 'owned' };
  return { draft: d, qty, price: d.prices?.tcgplayer?.[d.finish] ?? 0, wantId };
}
