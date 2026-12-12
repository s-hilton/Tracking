// Card list formats in and out, like Moxfield's importer/exporter.
//
// In:  any CSV whose columns we recognise (Moxfield, ManaBox, Archidekt, Deckbox,
//      TCGplayer app / Dragon Shield, Delver Lens, Collectr, …), or a text list
//      ("4 Lightning Bolt (M10) 146 *F*", Arena/MTGO/Moxfield text, Pokémon TCG Live).
// Out: Moxfield collection CSV (so it round-trips) and a plain text list.
//
// Every parsed line becomes a "row":
//   { qty, tradeQty, name, set, setName, number, finish, condition, language, paid, tags,
//     alter, proxy, scryfallId, line }
import { LANGUAGES } from './config.js';

export function parseCsv(text) {
  const rows = [];
  let row = []; let cell = ''; let quoted = false;
  const sep = guessSeparator(text);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
function guessSeparator(text) {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const count = (ch) => first.split(ch).length;
  return count('\t') > count(',') && count('\t') > count(';') ? '\t' : count(';') > count(',') ? ';' : ',';
}

// ---- Normalising values ------------------------------------------------------------
const CONDITIONS = {
  m: 'NM', mint: 'NM', nm: 'NM', 'near mint': 'NM', near_mint: 'NM', 'nm-m': 'NM', 'near mint foil': 'NM',
  lp: 'LP', 'lightly played': 'LP', lightly_played: 'LP', excellent: 'LP', ex: 'LP', sp: 'LP', 'slightly played': 'LP',
  mp: 'MP', 'moderately played': 'MP', moderately_played: 'MP', good: 'MP', gd: 'MP', played: 'MP', pl: 'MP',
  hp: 'HP', 'heavily played': 'HP', heavily_played: 'HP', poor: 'DMG', po: 'DMG',
  dmg: 'DMG', damaged: 'DMG', d: 'DMG',
};
export const condition = (v) => CONDITIONS[String(v ?? '').trim().toLowerCase()] ?? 'NM';

const LANG_BY_NAME = Object.fromEntries(Object.entries(LANGUAGES).flatMap(([code, name]) => [[name.toLowerCase(), code], [code, code]]));
Object.assign(LANG_BY_NAME, { jp: 'ja', 'chinese simplified': 'zhs', 'chinese traditional': 'zht', 'simplified chinese': 'zhs', 'traditional chinese': 'zht', cs: 'zhs', ct: 'zht', zh: 'zhs', kr: 'ko', sp: 'es', 'portuguese (brazil)': 'pt' });
export const language = (v) => LANG_BY_NAME[String(v ?? '').trim().toLowerCase()] ?? 'en';

// "foil", "etched", "Foil", "normal", "true", "Holofoil", "Reverse Holofoil", "1st Edition"…
export function finish(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s || ['normal', 'nonfoil', 'non-foil', 'no', 'false', '0', 'regular'].includes(s)) return '';
  if (s.includes('etched')) return 'etched';
  if (s.includes('reverse')) return 'reverseHolofoil';
  if (s.includes('1st') && s.includes('holo')) return '1stEditionHolofoil';
  if (s.includes('1st')) return '1stEditionNormal';
  if (s.includes('unlimited')) return 'unlimitedHolofoil';
  if (s.includes('holo')) return 'holofoil';
  return 'foil';
}
const yes = (v) => /^(true|yes|y|1|x)$/i.test(String(v ?? '').trim());
const money = (v) => { const n = Number(String(v ?? '').replace(/[^0-9.-]/g, '')); return String(v ?? '').trim() && Number.isFinite(n) ? n : null; };

// ---- CSV: recognise the columns ---------------------------------------------------------
// Each field lists the header names different sites use for it (lower-cased).
const COLUMNS = {
  qty: ['count', 'quantity', 'qty', 'amount', 'have', 'total quantity'],
  tradeQty: ['tradelist count', 'trade quantity', 'trade qty', 'tradelist', 'for trade'],
  name: ['name', 'card name', 'card', 'product name', 'cardname', 'card_name'],
  set: ['set code', 'edition code', 'set_code', 'setcode', 'edition', 'set', 'expansion code'],
  setName: ['set name', 'edition name', 'expansion', 'set_name'],
  number: ['collector number', 'card number', 'collector_number', 'number', 'collector #', 'card #', 'no.', 'cn'],
  finish: ['foil', 'finish', 'printing', 'variance', 'printing type', 'foil/etched'],
  condition: ['condition', 'cond'],
  language: ['language', 'lang'],
  paid: ['purchase price', 'price bought', 'my price', 'purchase_price', 'acquired price', 'cost', 'paid', 'average cost paid'],
  tags: ['tags', 'tag', 'notes'],
  alter: ['alter', 'altered', 'altered art'],
  proxy: ['proxy'],
  scryfallId: ['scryfall id', 'scryfall_id', 'scryfallid'],
  grade: ['grade'],
  grader: ['grading company', 'grader'],
};

// Which site a header row probably came from, for the "Detected" label.
function detect(head) {
  const h = new Set(head);
  if (h.has('tradelist count') && h.has('alter') && h.has('proxy')) return 'Moxfield';
  if (h.has('manabox id')) return 'ManaBox';
  if (h.has('edition code') && h.has('finish')) return 'Archidekt';
  if (h.has('tradelist count') && h.has('my price')) return 'Deckbox';
  if (h.has('folder name') || (h.has('price bought') && h.has('printing'))) return 'TCGplayer / Dragon Shield';
  if (h.has('portfolio name') || h.has('product name')) return 'Collectr';
  if (h.has('quantity') && h.has('scryfall id')) return 'Delver Lens / Scryfall-ID CSV';
  return 'CSV';
}

export function fromCsv(text) {
  const [rawHead, ...rows] = parseCsv(text.replace(/^﻿/, ''));
  if (!rawHead) return { format: 'CSV', rows: [] };
  const head = rawHead.map((x) => x.trim().toLowerCase());
  const at = {};
  for (const [field, names] of Object.entries(COLUMNS)) {
    // First matching alias wins, in the order listed (e.g. "set code" before "set").
    for (const name of names) { const i = head.indexOf(name); if (i >= 0 && !Object.values(at).includes(i)) { at[field] = i; break; } }
  }
  // "Edition" is a set name in Deckbox but a set code in Moxfield: decide by looking at it.
  if (at.name === undefined) throw new Error('Couldn\'t find a card name column. The first row should be the column headings (Name, Count, Edition, …).');
  const format = detect(head);
  return {
    format,
    rows: rows.map((r, index) => {
      const get = (k) => (at[k] !== undefined ? (r[at[k]] ?? '').trim() : '');
      let set = get('set'); let setName = get('setName');
      if (set && (set.length > 6 || /\s/.test(set))) { setName ||= set; set = ''; }
      const grade = get('grade');
      return {
        line: index + 2,
        qty: Math.max(1, parseInt(get('qty'), 10) || 1),
        tradeQty: Math.max(0, parseInt(get('tradeQty'), 10) || 0),
        name: get('name').replace(/\s+/g, ' '),
        set: set.toLowerCase(),
        setName,
        number: get('number'),
        finish: finish(get('finish')),
        condition: condition(get('condition')),
        language: language(get('language')),
        paid: money(get('paid')),
        tags: get('tags'),
        alter: yes(get('alter')),
        proxy: yes(get('proxy')),
        scryfallId: get('scryfallId'),
        grader: get('grader') && grade ? get('grader').toUpperCase() : '',
        grade: get('grader') ? grade : '',
      };
    }).filter((r) => r.name),
  };
}

// ---- Text lists ----------------------------------------------------------------------------
// "4 Lightning Bolt (M10) 146 *F*", "1x Sol Ring [CMM] 410", "Sol Ring", "3 Pikachu ex SVI 57".
const SECTION = /^(deck|sideboard|commander|companion|maybeboard|considering|tokens?|main(board)?|pok[eé]mon|trainers?|energy|total cards)\b.*$/i;
export function fromText(text, game) {
  return text.split(/\r?\n/).map((raw, index) => ({ raw: raw.trim(), index })).filter(({ raw }) => raw && !/^(\/\/|#)/.test(raw) && !SECTION.test(raw)).map(({ raw, index }) => {
    let m = raw.match(/^(\d+)\s*x?\s+(.+)$/i);
    const qty = m ? parseInt(m[1], 10) : 1;
    let rest = (m ? m[2] : raw).trim();
    let fin = '';
    const tags = [];
    rest = rest.replace(/\s#(\S+)/g, (_, t) => { tags.push(t); return ''; }); // Moxfield "#tag"
    if (/\s\*F\*/i.test(rest)) { fin = 'foil'; rest = rest.replace(/\s\*F\*/i, ''); }
    if (/\s\*E\*/i.test(rest)) { fin = 'etched'; rest = rest.replace(/\s\*E\*/i, ''); }
    rest = rest.trim();
    const base = { line: index + 1, qty, tradeQty: 0, finish: fin, condition: 'NM', language: 'en', paid: null, tags: tags.join(', '), alter: false, proxy: false, scryfallId: '', setName: '' };
    if (game === 'mtg') {
      m = rest.match(/^(.+?)\s+[([]([A-Za-z0-9]{2,6})[)\]]\s*(\S+)?$/);
      return m ? { ...base, name: m[1], set: m[2].toLowerCase(), number: m[3] ?? '' } : { ...base, name: rest, set: '', number: '' };
    }
    m = rest.match(/^(.+?)\s+([A-Z0-9-]{2,6})\s+([A-Za-z0-9]+)$/);
    return m ? { ...base, name: m[1], set: m[2], number: m[3] } : { ...base, name: rest, set: '', number: '' };
  }).filter((r) => r.name);
}

export function parse(text, game) {
  const first = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0].toLowerCase();
  const looksCsv = /(^|[,;\t"])\s*"?(name|card name|count|quantity|qty)"?\s*([,;\t"]|$)/.test(first);
  return looksCsv ? fromCsv(text) : { format: 'Text list', rows: fromText(text, game) };
}

// ---- Export ---------------------------------------------------------------------------------
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : `"${s}"`; };
const CONDITION_NAMES = { NM: 'Near Mint', LP: 'Lightly Played', MP: 'Moderately Played', HP: 'Heavily Played', DMG: 'Damaged' };

// Moxfield's collection CSV (import it on Moxfield, or back in here).
export function toMoxfieldCsv(list) {
  const head = ['Count', 'Tradelist Count', 'Name', 'Edition', 'Condition', 'Language', 'Foil', 'Tags', 'Last Modified', 'Collector Number', 'Alter', 'Proxy', 'Purchase Price'];
  const rows = list.map((i) => [
    i.quantity, i.tradeQty ?? 0, i.name, i.setCode, CONDITION_NAMES[i.condition] ?? 'Near Mint', LANGUAGES[i.language] ?? 'English',
    i.finish === 'etched' ? 'etched' : ['foil', 'holofoil', 'reverseHolofoil', '1stEditionHolofoil', 'unlimitedHolofoil'].includes(i.finish) ? 'foil' : '',
    i.tags, i.updated ? new Date(i.updated).toISOString().replace('T', ' ').slice(0, 19) : '', i.collectorNumber,
    i.alter ? 'True' : 'False', i.proxy ? 'True' : 'False', i.paid ?? '',
  ]);
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

// "4 Lightning Bolt (M10) 146 *F*"
export function toText(list) {
  return list.map((i) => `${i.quantity} ${i.name}${i.setCode ? ` (${i.setCode.toUpperCase()})` : ''}${i.collectorNumber ? ` ${i.collectorNumber.split('/')[0]}` : ''}${i.finish === 'etched' ? ' *E*' : i.finish && !['nonfoil', 'normal', '1stEditionNormal'].includes(i.finish) ? ' *F*' : ''}`).join('\n');
}

export function download(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
