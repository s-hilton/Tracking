// Bring cards in: a Moxfield collection export (.csv) or a pasted list.
//
//   Moxfield: Collection → Export → CSV. Columns used: Count, Name, Edition, Collector Number,
//             Foil, Condition, Language, Purchase Price, Tags.
//   Pasted list (Magic): "4 Lightning Bolt (M10) 133 *F*", "1x Sol Ring", "Sol Ring" (Moxfield/Arena text).
//   Pasted list (Pokémon): "4 Pikachu ex SVI 57" (Pokémon TCG Live export) or just names.
//
// Each line is matched to its exact printing (Scryfall / Pokémon TCG API), then added to the
// collection or wantlist. Copies of a printing you already have are added to that card.
import { h } from '../../ui.js';
import { CONDITIONS, LANGUAGES, PLACE_KINDS, GAMES } from './config.js';
import { items, places, saveItems, blankItem, describe, money, todayIso } from './data.js';
import { lookupMtg, lookupPokemon } from './sources.js';
import { panel, field, fill } from './parts.js';

// ---- Parsing ------------------------------------------------------------------------
export function parseCsv(text) {
  const rows = [];
  let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const CONDITION_WORDS = { 'near mint': 'NM', mint: 'NM', nm: 'NM', 'lightly played': 'LP', lp: 'LP', excellent: 'LP', 'moderately played': 'MP', mp: 'MP', good: 'MP', 'heavily played': 'HP', hp: 'HP', played: 'HP', damaged: 'DMG', dmg: 'DMG', poor: 'DMG' };
const LANGUAGE_WORDS = Object.fromEntries(Object.entries(LANGUAGES).map(([code, name]) => [name.toLowerCase(), code]));
LANGUAGE_WORDS['chinese simplified'] = 'zhs'; LANGUAGE_WORDS['chinese traditional'] = 'zht';

// Moxfield collection CSV → [{ qty, name, set, number, finish, condition, language, paid, tags }]
export function fromMoxfieldCsv(text) {
  const [head, ...rows] = parseCsv(text.replace(/^﻿/, ''));
  if (!head) return [];
  const col = (name) => head.findIndex((x) => x.trim().toLowerCase() === name);
  const at = { count: col('count'), name: col('name'), edition: col('edition'), number: col('collector number'), foil: col('foil'), condition: col('condition'), language: col('language'), price: col('purchase price'), tags: col('tags') };
  if (at.name === -1) throw new Error('This doesn\'t look like a Moxfield export: there\'s no "Name" column.');
  return rows.map((r) => {
    const get = (k) => (at[k] >= 0 ? (r[at[k]] ?? '').trim() : '');
    const foil = get('foil').toLowerCase();
    return {
      qty: Math.max(1, parseInt(get('count'), 10) || 1),
      name: get('name'),
      set: get('edition'),
      number: get('number'),
      finish: foil === 'etched' ? 'etched' : foil ? 'foil' : 'nonfoil',
      condition: CONDITION_WORDS[get('condition').toLowerCase()] ?? 'NM',
      language: LANGUAGE_WORDS[get('language').toLowerCase()] ?? 'en',
      paid: get('price') ? Number(get('price').replace(/[$,]/g, '')) || null : null,
      tags: get('tags'),
    };
  }).filter((r) => r.name);
}

// Pasted list → same shape. Skips headings like "Sideboard" or "Deck".
export function fromText(text, game) {
  return text.split(/\r?\n/).map((raw) => raw.trim()).filter((l) => l && !/^(\/\/|#)/.test(l)).map((line) => {
    let m = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    const qty = m ? parseInt(m[1], 10) : 1;
    let rest = (m ? m[2] : line).trim();
    let finish = '';
    if (/\s\*F\*$/i.test(rest)) { finish = 'foil'; rest = rest.replace(/\s\*F\*$/i, ''); }
    if (/\s\*E\*$/i.test(rest)) { finish = 'etched'; rest = rest.replace(/\s\*E\*$/i, ''); }
    if (game === 'mtg') {
      m = rest.match(/^(.+?)\s+\(([A-Za-z0-9]{2,6})\)\s*(\S+)?$/);
      return m ? { qty, name: m[1], set: m[2], number: m[3] ?? '', finish: finish || 'nonfoil' } : { qty, name: rest, finish: finish || 'nonfoil' };
    }
    m = rest.match(/^(.+?)\s+([A-Z0-9-]{2,6})\s+([A-Za-z0-9]+)$/);
    return m ? { qty, name: m[1], set: m[2], number: m[3] } : { qty, name: rest };
  }).filter((r) => r.name && !/^(deck|sideboard|commander|companion|maybeboard|pok[eé]mon|trainer|energy)(:|\s*\(\d+\))?$/i.test(r.name));
}

// ---- Matching to printings and saving ----------------------------------------------------
const sameCopy = (a, b) => a.status === b.status && a.game === b.game
  && (a.scryfallId || a.ptcgId || a.name) === (b.scryfallId || b.ptcgId || b.name)
  && a.finish === b.finish && a.condition === b.condition && a.language === b.language && !a.grader && !b.grader;

function toItems(rows, drafts, { status, placeId, game }) {
  return rows.map((r, i) => {
    const d = drafts[i];
    const { finishes = [], ...draft } = d ?? {};
    const finish = r.finish && (!finishes.length || finishes.includes(r.finish)) ? r.finish : draft.finish ?? blankItem({ game }).finish;
    return {
      ...blankItem({ game, status }),
      ...draft,
      name: draft.name ?? r.name,
      setCode: draft.setCode ?? (r.set ?? '').toLowerCase(),
      collectorNumber: draft.collectorNumber ?? r.number ?? '',
      finish: game === 'pokemon' && !r.finish ? draft.finish ?? 'normal' : finish,
      condition: r.condition ?? 'NM',
      language: r.language ?? draft.language ?? 'en',
      quantity: r.qty,
      paid: status === 'owned' ? r.paid ?? null : null,
      acquiredOn: status === 'owned' ? todayIso() : '',
      tags: r.tags ?? '',
      placements: placeId && status === 'owned' ? [{ placeId, qty: r.qty }] : [],
      status,
      found: Boolean(d),
    };
  });
}

// Fold the new cards into ones you already have (same printing, finish, condition, language).
function commit(newItems) {
  const existing = items.all();
  const out = new Map();
  for (const { found: _found, ...n } of newItems) {
    const match = [...out.values()].find((x) => sameCopy(x, n)) ?? existing.find((x) => sameCopy(x, n));
    if (match) {
      const base = out.get(match.id) ?? match;
      const placements = [...(base.placements ?? [])];
      for (const p of n.placements) {
        const at = placements.find((x) => x.placeId === p.placeId);
        if (at) at.qty += p.qty; else placements.push({ ...p });
      }
      out.set(match.id, { ...base, quantity: base.quantity + n.quantity, placements, paid: base.paid ?? n.paid });
    } else {
      const id = `imp${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      out.set(id, { ...n, id });
    }
  }
  saveItems([...out.values()]);
  return out.size;
}

// ---- The import panel -------------------------------------------------------------------
export function openImport(ctx, { placeId = '', status = 'owned' } = {}) {
  const v = { status, placeId, game: 'mtg', text: '', file: null };
  const shelfPlaces = places.all().sort((a, b) => a.name.localeCompare(b.name));
  const out = h('div', { class: 'ct-import-out wide' });
  const fileInput = h('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', class: 'ct-input', onchange: async (e) => { v.file = e.target.files[0] ?? null; } });

  const body = h('div', { class: 'ct-form' },
    h('p', { class: 'ct-dim small wide' }, 'Moxfield: open your Collection → Export → CSV, then choose that file here. Or paste a list (from Moxfield, Arena or Pokémon TCG Live), one card per line.'),
    field('Moxfield collection (.csv)', fileInput, 'wide'),
    h('div', { class: 'ct-field wide' }, h('span', {}, 'Or paste a list'),
      h('div', { class: 'ct-row' }, h('div', { class: 'ct-seg' }, ...Object.entries(GAMES).map(([k, g]) => h('button', {
        type: 'button', class: v.game === k ? 'on' : '',
        onclick: (e) => { v.game = k; e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); },
      }, `${g.icon} ${g.label}`)))),
      h('textarea', { class: 'ct-input', rows: 6, placeholder: '4 Lightning Bolt (M10) 133\n1 Sol Ring (CMM) 410 *F*\n\n— or for Pokémon —\n3 Pikachu ex SVI 57', oninput: (e) => { v.text = e.target.value; } })),
    field('Add to', h('select', { class: 'ct-input', onchange: (e) => { v.status = e.target.value; } },
      h('option', { value: 'owned', selected: v.status === 'owned' }, 'My collection'),
      h('option', { value: 'want', selected: v.status === 'want' }, 'My wantlist'))),
    field('Put them in', h('select', { class: 'ct-input', onchange: (e) => { v.placeId = e.target.value; } },
      h('option', { value: '' }, 'Unsorted'),
      ...shelfPlaces.map((p) => h('option', { value: p.id, selected: v.placeId === p.id }, `${PLACE_KINDS[p.kind].label}: ${p.name}`)))),
    out);

  let ready = null; // matched items waiting for "Add them"
  const { overlay } = panel(ctx, 'Import cards', body, {
    label: 'Match printings',
    async submit(close) {
      const submitBtn = overlay.querySelector('button[type=submit]');
      if (ready) {
        const n = commit(ready.filter((x) => x.found || keepUnmatched.checked));
        close();
        alert(`Added ${n} card${n === 1 ? '' : 's'}.`);
        return;
      }
      let rows; let game = v.game;
      try {
        if (v.file) { rows = fromMoxfieldCsv(await v.file.text()); game = 'mtg'; } else rows = fromText(v.text, v.game);
      } catch (err) { out.replaceChildren(h('p', { class: 'ct-error' }, err.message)); return; }
      if (!rows.length) { out.replaceChildren(h('p', { class: 'ct-error' }, 'Nothing to import. Choose a file or paste some cards.')); return; }

      submitBtn.disabled = true;
      const progress = h('p', { class: 'ct-dim' }, 'Matching printings…');
      out.replaceChildren(progress);
      try {
        const onProgress = (done, total) => { progress.textContent = `Matching printings… ${done}/${total}`; };
        const drafts = game === 'mtg' ? await lookupMtg(rows, onProgress) : await lookupPokemon(rows, onProgress);
        ready = toItems(rows, drafts, { status: v.status, placeId: v.status === 'owned' ? v.placeId : '', game });
      } catch (err) {
        out.replaceChildren(h('p', { class: 'ct-error' }, `Couldn't reach the card database: ${err.message}`));
        submitBtn.disabled = false;
        return;
      }
      const missing = ready.filter((x) => !x.found);
      const copies = ready.reduce((n, x) => n + x.quantity, 0);
      const value = ready.reduce((n, x) => n + (x.prices?.tcgplayer?.[x.finish] ?? 0) * x.quantity, 0);
      fill(out,
        h('p', {}, h('b', {}, `${ready.length - missing.length} of ${ready.length}`), ` lines matched (${copies} cards, about ${money(value)}).`),
        missing.length ? h('details', { class: 'ct-missing' }, h('summary', {}, `${missing.length} not matched`), h('ul', {}, ...missing.map((x) => h('li', {}, `${x.quantity}× ${describe(x)}`)))) : null,
        missing.length ? h('label', { class: 'ct-check' }, keepUnmatched, ' Add the unmatched ones too (you can fix them later)') : null,
        h('ul', { class: 'ct-import-preview' }, ...ready.filter((x) => x.found).slice(0, 12).map((x) => h('li', {}, `${x.quantity}× ${describe(x)}`, h('small', { class: 'ct-dim' }, ` ${CONDITIONS[x.condition] ? x.condition : ''} ${money(x.prices?.tcgplayer?.[x.finish])}`)))),
        ready.length > 12 ? h('p', { class: 'ct-dim small' }, `…and ${ready.length - 12} more`) : null);
      submitBtn.textContent = `Add ${copies} card${copies === 1 ? '' : 's'}`;
      submitBtn.disabled = false;
    },
  }, { wide: true });
  const keepUnmatched = h('input', { type: 'checkbox' });
}
