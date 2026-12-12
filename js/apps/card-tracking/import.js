// The importer, modelled on Moxfield's: drop in a CSV from Moxfield (or ManaBox,
// Archidekt, Deckbox, TCGplayer, Dragon Shield, Delver Lens, Collectr…) or paste a list,
// check every line against its exact printing, fix the ones that didn't match, then
// add them to what you have or replace your collection.
import { h } from '../../ui.js';
import { GAMES, FINISHES, CONDITIONS, LANGUAGES, PLACE_KINDS } from './config.js';
import { items, places, saveItems, blankItem, money, todayIso, owned, entryKey } from './data.js';
import { lookupMtg, lookupPokemon, searchPrintings } from './sources.js';
import { parse } from './formats.js';
import { panel, fill } from './parts.js';

const SHOW = 400;

// Kept on ctx so the page survives redraws (e.g. a sync arriving mid-import).
const fresh = (opts = {}) => ({ step: 'source', game: 'mtg', text: '', fileName: '', format: '', status: 'owned', placeId: '', mode: 'add', rows: [], onlyProblems: false, busy: '', error: '', ...opts });

export function openImport(ctx, opts = {}) {
  ctx.importState = fresh(opts);
  ctx.go('import');
}

export function importer(ctx) {
  ctx.importState ??= fresh();
  const s = ctx.importState;
  const head = h('header', { class: 'ct-cab-head' },
    h('div', { class: 'ct-cab-title' },
      h('button', { class: 'ct-btn ghost', onclick: () => ctx.go('collection', {}) }, '← Collection'),
      h('h1', {}, 'Import cards'),
      s.format ? h('span', { class: 'ct-place-kind' }, `Detected: ${s.format}`) : null),
    h('ol', { class: 'ct-steps' },
      h('li', { class: s.step === 'source' ? 'on' : 'done' }, 'Your list'),
      h('li', { class: s.step === 'check' ? 'on' : '' }, 'Check & fix'),
      h('li', {}, 'Import')));
  return h('div', { class: 'ct-cabinet-view' }, head, s.step === 'source' ? sourceStep(ctx, s) : checkStep(ctx, s));
}

// ---- Step 1: the list ----------------------------------------------------------------------
function sourceStep(ctx, s) {
  const area = h('textarea', {
    class: 'ct-input ct-import-text', rows: 12, value: s.text, spellcheck: false,
    placeholder: s.game === 'mtg'
      ? 'Paste a list or a whole CSV:\n\n4 Lightning Bolt (M10) 146\n1 Sol Ring (CMM) 410 *F*\n1x Ragavan, Nimble Pilferer\n\n…or drop a file here.'
      : 'Paste a list (Pokémon TCG Live export works):\n\n4 Pikachu ex SVI 57\n1 Charizard ex OBF 125\n\n…or drop a CSV file here.',
    oninput: (e) => { s.text = e.target.value; s.fileName = ''; },
  });
  const readFile = async (file) => {
    if (!file) return;
    s.text = await file.text();
    s.fileName = file.name;
    ctx.refresh();
  };
  const drop = h('div', {
    class: 'ct-drop',
    ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('over'); },
    ondragleave: (e) => e.currentTarget.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('over'); readFile(e.dataTransfer.files[0]); },
  },
  area,
  h('div', { class: 'ct-row' },
    h('label', { class: 'ct-btn' }, '📄 Choose a file (.csv / .txt)', h('input', { type: 'file', accept: '.csv,.txt,.tsv,text/csv,text/plain', hidden: true, onchange: (e) => readFile(e.target.files[0]) })),
    s.fileName ? h('span', { class: 'ct-dim' }, `Loaded ${s.fileName} (${s.text.split(/\r?\n/).filter(Boolean).length} lines)`) : null));

  const shelfPlaces = places.all().sort((a, b) => a.name.localeCompare(b.name));
  const opt = (value, label, current) => h('option', { value, selected: value === current }, label);

  return h('div', { class: 'ct-cards ct-import' },
    h('div', { class: 'ct-import-grid' },
      h('section', { class: 'ct-card-panel' },
        h('div', { class: 'ct-row ct-spread' },
          h('h2', {}, 'Your list'),
          h('div', { class: 'ct-seg', role: 'group', 'aria-label': 'Game' }, ...Object.entries(GAMES).map(([k, g]) => h('button', { type: 'button', class: s.game === k ? 'on' : '', onclick: () => { s.game = k; ctx.refresh(); } }, `${g.icon} ${g.label}`)))),
        drop,
        s.error ? h('p', { class: 'ct-error' }, s.error) : null),
      h('section', { class: 'ct-card-panel' },
        h('h2', {}, 'Options'),
        h('label', { class: 'ct-field' }, h('span', {}, 'Add to'),
          h('select', { class: 'ct-input', onchange: (e) => { s.status = e.target.value; ctx.refresh(); } }, opt('owned', 'My collection', s.status), opt('want', 'My wantlist', s.status))),
        s.status === 'owned' ? h('label', { class: 'ct-field' }, h('span', {}, 'How'),
          h('select', { class: 'ct-input', onchange: (e) => { s.mode = e.target.value; ctx.refresh(); } },
            opt('add', 'Add to the cards I already have', s.mode),
            opt('replace', `Replace my whole ${GAMES[s.game].label} collection`, s.mode))) : null,
        s.mode === 'replace' && s.status === 'owned' ? h('p', { class: 'ct-warn' }, `Every ${GAMES[s.game].label} card now in your collection is removed first (wantlist and ledger stay).`) : null,
        s.status === 'owned' ? h('label', { class: 'ct-field' }, h('span', {}, 'Put them in'),
          h('select', { class: 'ct-input', onchange: (e) => { s.placeId = e.target.value; } }, opt('', 'Unsorted', s.placeId),
            ...shelfPlaces.map((p) => opt(p.id, `${PLACE_KINDS[p.kind].label}: ${p.name}`, s.placeId)))) : null,
        h('div', { class: 'ct-help' },
          h('strong', {}, 'From Moxfield'),
          h('p', {}, 'Collection → ⋯ More → Export → CSV, then drop the file here. Counts, tradelist counts, editions, collector numbers, foil/etched, condition, language, tags, alters, proxies and purchase prices all come across.'),
          h('strong', {}, 'Also works'),
          h('p', {}, 'ManaBox, Archidekt, Deckbox, TCGplayer app, Dragon Shield, Delver Lens and Collectr CSVs; Arena / MTGO / Moxfield text lists; Pokémon TCG Live exports.')),
        h('button', {
          class: 'ct-btn gold ct-big', disabled: Boolean(s.busy),
          onclick: () => check(ctx, s),
        }, s.busy || 'Check cards →'))));
}

async function check(ctx, s) {
  s.error = '';
  let parsed;
  try { parsed = parse(s.text, s.game); } catch (err) { s.error = err.message; ctx.refresh(); return; }
  if (!parsed.rows.length) { s.error = 'Nothing to import yet. Paste a list or choose a file.'; ctx.refresh(); return; }
  s.format = parsed.format;
  s.busy = 'Matching printings…';
  ctx.refresh();
  try {
    const onProgress = (done, total) => {
      s.busy = `Matching printings… ${done}/${total}`;
      const btn = ctx.host.querySelector('.ct-big');
      if (btn) btn.textContent = s.busy;
    };
    const drafts = s.game === 'mtg'
      ? await lookupMtg(parsed.rows.map((r) => ({ id: r.scryfallId, set: r.set, number: r.number, name: r.name })), onProgress)
      : await lookupPokemon(parsed.rows, onProgress);
    s.rows = parsed.rows.map((row, i) => ({ row, draft: drafts[i], skip: false }));
    s.step = 'check';
  } catch (err) {
    s.error = `Couldn't reach the card database: ${err.message}`;
  }
  s.busy = '';
  ctx.refresh();
}

// ---- Step 2: check, fix, import ------------------------------------------------------------
// The finish to use: what the file said, if that printing comes in it.
function finishFor(r, game) {
  const allowed = r.draft?.finishes ?? Object.keys(FINISHES[game]);
  let f = r.row.finish;
  if (game === 'mtg' && f && !['foil', 'etched'].includes(f)) f = 'foil';
  if (game === 'pokemon' && f === 'foil') f = 'holofoil';
  if (f && allowed.includes(f)) return f;
  if (!f && game === 'mtg' && allowed.includes('nonfoil')) return 'nonfoil';
  return f || allowed[0];
}

function checkStep(ctx, s) {
  const live = s.rows.filter((r) => !r.skip);
  const problems = live.filter((r) => !r.draft);
  const copies = live.reduce((n, r) => n + r.row.qty, 0);
  const value = live.reduce((n, r) => n + (r.draft?.prices?.tcgplayer?.[finishFor(r, s.game)] ?? 0) * r.row.qty, 0);
  const shown = (s.onlyProblems ? s.rows.filter((r) => !r.draft && !r.skip) : s.rows).slice(0, SHOW);

  const table = h('div', { class: 'ct-table-wrap' }, h('table', { class: 'ct-table ct-import-table' },
    h('thead', {}, h('tr', {}, ...['', 'Line', 'Qty', 'In the file', 'Matched printing', 'Finish', 'Cond.', 'Lang', 'Price', ''].map((t) => h('th', {}, t)))),
    h('tbody', {}, ...shown.map((r) => {
      const d = r.draft;
      const fin = finishFor(r, s.game);
      return h('tr', { class: `${d ? '' : 'bad'}${r.skip ? ' skipped' : ''}` },
        h('td', {}, d ? h('img', { class: 'ct-thumb', src: d.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : h('span', { class: 'ct-bad-dot', title: 'Not matched' }, '!')),
        h('td', { class: 'ct-dim' }, String(r.row.line)),
        h('td', { class: 'ct-num' }, String(r.row.qty), r.row.tradeQty ? h('small', { class: 'ct-dim' }, ` (${r.row.tradeQty} trade)`) : null),
        h('td', {}, r.row.name, h('small', { class: 'ct-dim' }, [r.row.set && ` ${r.row.set.toUpperCase()}`, r.row.number && ` #${r.row.number}`, r.row.setName && !r.row.set ? ` ${r.row.setName}` : ''].filter(Boolean).join(''))),
        h('td', {}, d ? [h('b', {}, d.name), h('small', { class: 'ct-dim' }, ` · ${d.setName} #${d.collectorNumber} (${d.releaseYear})${d.variant ? ` · ${d.variant}` : ''}`)] : h('span', { class: 'ct-error' }, 'Not found')),
        h('td', {}, FINISHES[s.game][fin] ?? fin),
        h('td', {}, r.row.condition),
        h('td', {}, r.row.language),
        h('td', { class: 'ct-num' }, d ? money(d.prices?.tcgplayer?.[fin]) : ''),
        h('td', { class: 'ct-nowrap' },
          h('button', { class: 'ct-link', onclick: () => fixRow(ctx, s, r) }, d ? 'Change' : 'Fix'),
          ' ',
          h('button', { class: 'ct-link', title: r.skip ? 'Include this line' : 'Leave this line out', onclick: () => { r.skip = !r.skip; ctx.refresh(); } }, r.skip ? 'Undo' : '✕')));
    }))));

  return h('div', { class: 'ct-cards ct-import' },
    h('div', { class: 'ct-stats' },
      h('div', { class: 'ct-stat' }, h('span', {}, 'Lines'), h('strong', {}, String(live.length))),
      h('div', { class: 'ct-stat' }, h('span', {}, 'Cards'), h('strong', {}, copies.toLocaleString())),
      h('div', { class: `ct-stat ${problems.length ? 'down' : 'up'}` }, h('span', {}, 'Not matched'), h('strong', {}, String(problems.length))),
      h('div', { class: 'ct-stat' }, h('span', {}, 'Market value'), h('strong', {}, money(value)))),
    h('div', { class: 'ct-toolbar' },
      h('button', { class: 'ct-btn ghost', onclick: () => { s.step = 'source'; ctx.refresh(); } }, '← Edit the list'),
      problems.length ? h('label', { class: 'ct-check' }, h('input', { type: 'checkbox', checked: s.onlyProblems, onchange: (e) => { s.onlyProblems = e.target.checked; ctx.refresh(); } }), ` Only show the ${problems.length} not matched`) : null,
      problems.length ? h('button', { class: 'ct-btn ghost', onclick: () => { problems.forEach((r) => { r.skip = true; }); ctx.refresh(); } }, 'Leave out the unmatched') : null,
      h('span', { class: 'ct-spacer' }),
      h('button', {
        class: 'ct-btn gold ct-big',
        disabled: !live.length,
        onclick: () => {
          const msg = s.mode === 'replace' && s.status === 'owned'
            ? `Replace your ${GAMES[s.game].label} collection with these ${copies} cards?`
            : null;
          if (msg && !confirm(msg)) return;
          const n = commit(s, live);
          ctx.importState = null;
          ctx.refreshNote = `Imported ${copies.toLocaleString()} card${copies === 1 ? '' : 's'} (${n} entries).${problems.length ? ` ${problems.length} unmatched line${problems.length === 1 ? ' was' : 's were'} added as typed; fix them from the card.` : ''}`;
          ctx.go('collection', { tab: s.status === 'want' ? 'want' : 'owned', placeId: '' });
        },
      }, `Import ${copies.toLocaleString()} card${copies === 1 ? '' : 's'}`)),
    table,
    s.rows.length > shown.length && !s.onlyProblems ? h('p', { class: 'ct-dim' }, `Showing the first ${SHOW} of ${s.rows.length} lines; all of them will be imported.`) : null);
}

// Pick the right printing for one line.
function fixRow(ctx, s, r) {
  const results = h('div', { class: 'ct-printing-grid' });
  const box = h('input', { class: 'ct-input', type: 'search', value: r.row.name });
  const go = async () => {
    fill(results, h('p', { class: 'ct-dim' }, 'Looking…'));
    try {
      const found = await searchPrintings(s.game, box.value.trim());
      fill(results, found.length ? found.map((d) => h('button', { type: 'button', class: 'ct-printing', onclick: () => { r.draft = d; r.skip = false; close(); ctx.refresh(); } },
        h('img', { src: d.imageUrl, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
        h('span', { class: 'ct-printing-set' }, d.setName),
        h('span', { class: 'ct-dim' }, `${d.setCode.toUpperCase()} #${d.collectorNumber} · ${d.releaseYear}`),
        d.variant ? h('span', { class: 'ct-printing-variant' }, d.variant) : null)) : h('p', { class: 'ct-dim' }, 'No printings found. Try another spelling.'));
    } catch (err) { fill(results, h('p', { class: 'ct-error' }, err.message)); }
  };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  const { close } = panel(ctx, `Line ${r.row.line}: ${r.row.name}`, h('div', { class: 'ct-finder' }, h('div', { class: 'ct-row' }, box, h('button', { type: 'button', class: 'ct-btn', onclick: go }, 'Search')), results), null, { wide: true });
  go();
}

const keyOf = entryKey;

function commit(s, rows) {
  const status = s.status;
  if (status === 'owned' && s.mode === 'replace') owned().filter((i) => i.game === s.game).forEach((i) => items.remove(i.id));
  const merged = new Map(items.all().filter((i) => i.status === status).map((i) => [keyOf(i), { ...i, placements: [...(i.placements ?? [])] }]));
  const touched = new Set();
  for (const r of rows) {
    const { finishes: _f, ...draft } = r.draft ?? {};
    const row = r.row;
    const next = {
      ...blankItem({ game: s.game, status }),
      ...draft,
      name: draft.name ?? row.name,
      setCode: draft.setCode ?? row.set ?? '',
      setName: draft.setName ?? row.setName ?? '',
      collectorNumber: draft.collectorNumber ?? row.number ?? '',
      finish: finishFor(r, s.game),
      condition: CONDITIONS[row.condition] ? row.condition : 'NM',
      language: LANGUAGES[row.language] ? row.language : 'en',
      alter: row.alter, proxy: row.proxy,
      grader: row.grader ?? '', grade: row.grade ?? '',
    };
    const key = keyOf(next);
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += row.qty;
      existing.tradeQty = Math.min(existing.quantity, (existing.tradeQty ?? 0) + row.tradeQty);
      existing.paid ??= row.paid;
      if (row.tags) existing.tags = [...new Set([...(existing.tags ? existing.tags.split(/\s*,\s*/) : []), ...row.tags.split(/\s*,\s*/)])].filter(Boolean).join(', ');
      if (s.placeId && status === 'owned') {
        const at = existing.placements.find((p) => p.placeId === s.placeId);
        if (at) at.qty += row.qty; else existing.placements.push({ placeId: s.placeId, qty: row.qty });
      }
      touched.add(key);
    } else {
      merged.set(key, {
        ...next,
        id: `imp${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        quantity: row.qty,
        tradeQty: Math.min(row.qty, row.tradeQty),
        paid: status === 'owned' ? row.paid : null,
        acquiredOn: status === 'owned' ? todayIso() : '',
        tags: row.tags,
        placements: s.placeId && status === 'owned' ? [{ placeId: s.placeId, qty: row.qty }] : [],
      });
      touched.add(key);
    }
  }
  const out = [...touched].map((k) => merged.get(k));
  saveItems(out);
  return out.length;
}
