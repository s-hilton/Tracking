// One card: find the exact printing, record everything about your copies,
// see its prices from every source, add a photo, and say where the copies are.
import { h } from '../../ui.js';
import { GAMES, FINISHES, CONDITIONS, GRADERS, LANGUAGES, PLACE_KINDS, placeColor } from './config.js';
import { blankItem, saveItem, removeItem, places, valueOf, money, isGraded, todayIso, items } from './data.js';
import { searchPrintings, priceLinks, ebayPrice } from './sources.js';
import { pickPhoto, deletePhoto } from './photos.js';
import { panel, field, options, cardFace, link, fill } from './parts.js';
import { openDeal } from './ledger.js';

export function openCard(ctx, existing, { status = 'owned', placeId = '' } = {}) {
  const isNew = !existing;
  const v = structuredClone(existing ?? blankItem({ status, acquiredOn: status === 'owned' ? todayIso() : '', placements: placeId ? [{ placeId, qty: 1 }] : [] }));
  v.finishes ??= Object.keys(FINISHES[v.game]);
  const want = v.status === 'want';
  const oldPhoto = v.photo;

  // ---- Left: the card and its prices --------------------------------------------
  const preview = h('div', { class: 'ct-sheet-preview' });
  function drawPreview() {
    const { value, source } = valueOf(v);
    const p = v.prices ?? {};
    const links = priceLinks(v);
    const row = (label, val, note) => h('div', { class: 'ct-pricerow' }, h('span', {}, label), h('strong', {}, val == null ? '—' : money(val)), note ? h('small', {}, note) : null);
    const finishName = FINISHES[v.game]?.[v.finish] ?? v.finish;
    fill(preview, 
      h('div', { class: 'ct-sheet-card' }, cardFace(v, { size: 'big' })),
      h('div', { class: 'ct-row ct-photo-row' },
        h('button', {
          type: 'button', class: 'ct-btn small',
          onclick: async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true; btn.textContent = 'Uploading…';
            try { const photo = await pickPhoto(); if (photo) { v.photo = photo; } } catch (err) { alert(err.message); }
            drawPreview();
          },
        }, v.photo ? 'Replace photo' : '📷 Add your photo'),
        v.photo ? h('button', { type: 'button', class: 'ct-link', onclick: () => { v.photo = ''; drawPreview(); } }, 'Use the stock image') : null),
      h('div', { class: 'ct-prices' },
        h('div', { class: 'ct-prices-head' }, h('span', {}, 'Worth per copy'), h('strong', {}, money(value)), h('small', {}, source || 'No price yet')),
        row(`TCGplayer market${finishName ? ` (${finishName})` : ''}`, p.tcgplayer?.[v.finish]),
        v.game === 'mtg' ? row('Mana Pool', p.manapool?.[v.finish]) : null,
        isGraded(v) ? row(`eBay ${v.grader} ${v.grade}`.trim(), p.ebay?.median, p.ebay ? `median of ${p.ebay.count} active listings` : 'not checked yet') : null,
        isGraded(v) ? h('button', {
          type: 'button', class: 'ct-btn small',
          onclick: async (e) => {
            const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Checking eBay…';
            try { v.prices = { ...v.prices, ebay: await ebayPrice(v) }; } catch (err) { alert(err.message); }
            drawPreview();
          },
        }, 'Check eBay now') : null,
        p.ebay?.listings?.length ? h('ul', { class: 'ct-listings' }, ...p.ebay.listings.map((l) => h('li', {}, link(l.url, l.title), ' ', h('b', {}, money(l.price))))) : null,
        h('div', { class: 'ct-links' }, link(links.tcgplayer, 'TCGplayer'), link(links.manapool, 'Mana Pool'), link(links.ebaySold, 'eBay sold'), link(links.scryfall, 'Scryfall')),
        v.pricesAt ? h('small', { class: 'ct-dim' }, `Prices from ${new Date(v.pricesAt).toLocaleDateString()}`) : null));
  }

  // ---- Right: finding the printing -------------------------------------------------
  const results = h('div', { class: 'ct-printings' });
  const searchBox = h('input', { class: 'ct-input', type: 'search', placeholder: 'Card name, or set + number (e.g. "mh3 123", "4/102")', value: isNew ? '' : v.name });
  const finder = h('div', { class: 'ct-finder', hidden: !isNew },
    h('div', { class: 'ct-row' },
      h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Game' }, ...Object.entries(GAMES).map(([key, g]) => h('button', {
        type: 'button', class: v.game === key ? 'on' : '',
        onclick: (e) => { setGame(key); e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); },
      }, `${g.icon} ${g.label}`))),
      searchBox,
      h('button', { type: 'button', class: 'ct-btn', onclick: () => search() }, 'Find printings')),
    results);
  searchBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });

  async function search() {
    const q = searchBox.value.trim();
    if (!q) return;
    results.replaceChildren(h('p', { class: 'ct-dim' }, 'Looking…'));
    try {
      const found = await searchPrintings(v.game, q);
      if (!found.length) { results.replaceChildren(h('p', { class: 'ct-dim' }, 'No printings found. Check the spelling, or fill in the details by hand below.')); return; }
      results.replaceChildren(
        h('p', { class: 'ct-dim small' }, `${found.length} printing${found.length === 1 ? '' : 's'}. Pick yours:`),
        h('div', { class: 'ct-printing-grid' }, ...found.map((d) => h('button', { type: 'button', class: 'ct-printing', title: `${d.setName} #${d.collectorNumber}`, onclick: () => choose(d) },
          h('img', { src: d.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
          h('span', { class: 'ct-printing-set' }, d.setName),
          h('span', { class: 'ct-dim' }, `${d.setCode.toUpperCase()} #${d.collectorNumber} · ${d.releaseYear}`),
          d.variant ? h('span', { class: 'ct-printing-variant' }, d.variant) : null,
          h('span', { class: 'ct-printing-price' }, money(d.prices.tcgplayer?.[d.finish]))))));
    } catch (err) {
      results.replaceChildren(h('p', { class: 'ct-error' }, `Couldn't search: ${err.message}. You can still fill in the details by hand.`));
    }
  }

  function choose(d) {
    const { finishes, prices, ...rest } = d;
    Object.assign(v, rest, { variant: v.variant && !isNew ? v.variant : d.variant, finishes, prices: { ...v.prices, ...prices } });
    if (!finishes.includes(v.finish)) v.finish = finishes[0];
    finder.hidden = true;
    drawForm();
    drawPreview();
  }

  function setGame(game) {
    if (v.game === game) return;
    v.game = game;
    v.finishes = Object.keys(FINISHES[game]);
    v.finish = v.finishes[0];
    results.replaceChildren();
    drawForm();
    drawPreview();
  }

  // ---- Right: everything about your copies ------------------------------------------
  const form = h('div', { class: 'ct-form' });
  const text = (key, props = {}) => h('input', { class: 'ct-input', value: v[key] ?? '', oninput: (e) => { v[key] = e.target.value; }, ...props });
  const numberInput = (key, props = {}) => h('input', {
    class: 'ct-input', type: 'number', step: '0.01', min: '0', inputmode: 'decimal', value: v[key] ?? '', placeholder: '0.00',
    oninput: (e) => { v[key] = e.target.value === '' ? null : Number(e.target.value); drawPreview(); }, ...props,
  });

  function drawForm() {
    const finishes = FINISHES[v.game];
    const available = new Set(v.finishes ?? Object.keys(finishes));
    const graded = isGraded(v);
    const shelfPlaces = places.all().sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));

    fill(form, 
      h('div', { class: 'ct-form-head wide' },
        h('h4', {}, `${GAMES[v.game].icon} ${v.name || 'Card details'}`),
        h('button', { type: 'button', class: 'ct-link', onclick: () => { finder.hidden = !finder.hidden; if (!finder.hidden) searchBox.focus(); } }, finder.hidden ? (v.scryfallId || v.ptcgId ? 'Change printing' : 'Find the printing') : 'Hide search')),
      field('Name', text('name', { required: true })),
      field('Set', text('setName')),
      field('Set code', text('setCode', { class: 'ct-input ct-upper' })),
      field('Year', text('releaseYear', { inputmode: 'numeric', maxLength: 4 })),
      field('Card number', text('collectorNumber')),
      field('Rarity', text('rarity')),
      field('Finish', h('select', { class: 'ct-input', onchange: (e) => { v.finish = e.target.value; drawPreview(); } },
        ...Object.entries(finishes).map(([k, label]) => h('option', { value: k, selected: k === v.finish }, available.has(k) ? label : `${label} (not printed)`)))),
      field('Parallel / variant', text('variant', { placeholder: 'Borderless, Showcase, Alt art, Cosmos holo…' })),
      field('Serial number', text('serial', { placeholder: 'e.g. 23/99' })),
      field('Language', h('select', { class: 'ct-input', onchange: (e) => { v.language = e.target.value; } }, ...options(LANGUAGES, v.language))),

      h('div', { class: 'ct-field wide' }, h('span', {}, 'Condition'),
        h('div', { class: 'ct-seg' },
          h('button', { type: 'button', class: graded ? '' : 'on', onclick: () => { v.grader = ''; drawForm(); drawPreview(); } }, 'Raw'),
          h('button', { type: 'button', class: graded ? 'on' : '', onclick: () => { v.grader = v.grader || 'PSA'; drawForm(); drawPreview(); } }, 'Graded'))),
      graded
        ? [
          field('Grader', h('select', { class: 'ct-input', onchange: (e) => { v.grader = e.target.value; drawPreview(); } }, ...GRADERS.map((g) => h('option', { value: g, selected: g === v.grader }, g)))),
          field('Grade', text('grade', { placeholder: 'e.g. 10, 9.5, Black Label', oninput: (e) => { v.grade = e.target.value; drawPreview(); } })),
          field('Cert number', text('cert')),
        ]
        : field('Raw condition', h('select', { class: 'ct-input', onchange: (e) => { v.condition = e.target.value; } }, ...options(CONDITIONS, v.condition))),

      h('div', { class: 'ct-form-sep wide' }),
      field(want ? 'How many you want' : 'Copies', h('input', { class: 'ct-input', type: 'number', min: want ? 1 : 0, step: 1, value: v.quantity, oninput: (e) => { v.quantity = Math.max(0, Math.round(Number(e.target.value) || 0)); drawWhere(); } })),
      want ? null : field('On your tradelist', h('input', { class: 'ct-input', type: 'number', min: 0, step: 1, value: v.tradeQty ?? 0, oninput: (e) => { v.tradeQty = Math.max(0, Math.round(Number(e.target.value) || 0)); } })),
      want ? null : h('div', { class: 'ct-field' }, h('span', {}, 'Flags'),
        h('div', { class: 'ct-row' },
          h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', checked: Boolean(v.proxy), onchange: (e) => { v.proxy = e.target.checked; drawPreview(); } }), ' Proxy'),
          h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', checked: Boolean(v.alter), onchange: (e) => { v.alter = e.target.checked; } }), ' Altered'))),
      want
        ? field('Buy at or under (each)', numberInput('targetPrice'))
        : field('Paid (each)', numberInput('paid')),
      want ? null : field('Got it on', h('input', { class: 'ct-input', type: 'date', value: v.acquiredOn, onchange: (e) => { v.acquiredOn = e.target.value; } })),
      field('Your own value (each)', numberInput('valueOverride', { placeholder: 'Leave empty to use market prices' })),

      want ? null : h('div', { class: 'ct-field wide' }, h('span', {}, 'Where the copies are'), whereBox),
      field('Tags', text('tags', { placeholder: 'e.g. trade bait, PC, to grade' }), 'wide'),
      field('Notes', h('textarea', { class: 'ct-input', rows: 3, value: v.notes, oninput: (e) => { v.notes = e.target.value; } }), 'wide'));
    drawWhere();

    function drawWhere() {
      if (want) return;
      whereBox.replaceChildren(
        shelfPlaces.length
          ? h('div', { class: 'ct-where' }, ...shelfPlaces.map((p) => h('label', { class: 'ct-where-row' },
            h('span', { class: 'ct-where-dot', style: `--c:${placeColor(p)}` }),
            h('span', {}, p.name, h('small', { class: 'ct-dim' }, ` ${PLACE_KINDS[p.kind].label.toLowerCase()}`)),
            h('input', {
              class: 'ct-input ct-qty-input', type: 'number', min: 0, max: v.quantity, step: 1,
              value: (v.placements ?? []).find((x) => x.placeId === p.id)?.qty ?? 0,
              oninput: (e) => {
                const qty = Math.max(0, Math.round(Number(e.target.value) || 0));
                v.placements = [...(v.placements ?? []).filter((x) => x.placeId !== p.id), ...(qty ? [{ placeId: p.id, qty }] : [])];
                drawWhere.status();
              },
            }))))
          : h('p', { class: 'ct-dim small' }, 'No decks, binders or boxes yet. Add them on the shelves in the room.'),
        statusLine);
      drawWhere.status = () => {
        const placed = (v.placements ?? []).reduce((n, p) => n + (p.qty || 0), 0);
        statusLine.className = `small ${placed > v.quantity ? 'ct-error' : 'ct-dim'}`;
        statusLine.textContent = placed > v.quantity
          ? `That's ${placed} copies placed but you have ${v.quantity}.`
          : `${v.quantity - placed} unsorted`;
      };
      drawWhere.status();
    }
  }
  const whereBox = h('div', {});
  const statusLine = h('p', { class: 'small ct-dim' });

  drawForm();
  drawPreview();

  const title = isNew ? (want ? 'Add to your wantlist' : 'Add a card') : v.name;
  const { overlay } = panel(ctx, title, h('div', { class: 'ct-sheet' }, preview, h('div', { class: 'ct-sheet-main' }, finder, form)), {
    label: isNew ? (want ? 'Add to wantlist' : 'Add to collection') : 'Save',
    submit(close) {
      if (!v.name.trim()) { alert('Give the card a name (or pick a printing).'); return; }
      const placed = (v.placements ?? []).reduce((n, p) => n + (p.qty || 0), 0);
      if (!want && placed > v.quantity) { alert(`You've placed ${placed} copies but only have ${v.quantity}.`); return; }
      if (!want && v.quantity === 0 && !confirm('0 copies: remove this card from your collection?')) return;
      if (!want && v.quantity === 0) { removeItem(v.id); close(); return; }
      const { finishes: _finishes, ...record } = v;
      saveItem({ ...record, name: v.name.trim(), setCode: v.setCode.trim().toLowerCase(), tradeQty: Math.min(v.tradeQty ?? 0, v.quantity) });
      if (oldPhoto && oldPhoto !== v.photo) deletePhoto(oldPhoto);
      close();
    },
    extra: isNew ? null : want
      ? h('button', { type: 'button', class: 'ct-btn', onclick: () => { overlay.remove(); openDeal(ctx, 'buy', { want: items.get(v.id) }); } }, '✓ Got it')
      : h('button', { type: 'button', class: 'ct-btn', onclick: () => { overlay.remove(); openDeal(ctx, 'sell', { item: items.get(v.id) }); } }, 'Sell / trade'),
    remove: isNew ? null : (close) => {
      if (!confirm(`Delete ${v.name} from your ${want ? 'wantlist' : 'collection'}? (To record a sale, use Sell / trade instead.)`)) return;
      deletePhoto(v.photo);
      removeItem(v.id);
      close();
    },
  }, { wide: true });
  if (isNew) searchBox.focus();
}
