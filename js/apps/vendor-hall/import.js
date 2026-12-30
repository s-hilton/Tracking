// Import vendors from a spreadsheet: choose a .csv file, or paste rows copied from Excel
// or Google Sheets. The first row names the columns. Vendors already here (same business
// name) are skipped, so importing the same list twice is safe.
import { h } from '../../ui.js';
import { VENDOR_STATUSES, SPOTS } from './config.js';
import { vendors, stamp } from './data.js';
import { panel, field } from './parts.js';

// Column names we know, in lower case. Any other column is added to the notes.
const COLUMNS = {
  name: ['business', 'name', 'vendor', 'business name', 'company'],
  category: ['category', 'type'],
  spot: ['spot'],
  contactName: ['contact name', 'contact', 'owner'],
  email: ['email', 'e-mail'],
  phone: ['phone', 'phone number'],
  social: ['social', 'instagram', 'facebook'],
  website: ['website', 'site', 'url'],
  basedIn: ['where they sell now', 'sells at', 'location', 'town'],
  source: ['how you found them', 'source'],
  needs: ['what they need', 'needs'],
  monthlyRent: ['monthly rent', 'rent'],
  status: ['status'],
  notes: ['notes'],
};

// Rows of cells. Quoted cells may hold commas, line breaks, and doubled quotes.
export function parseTable(text) {
  const src = text.replace(/^\uFEFF/, '');
  const comma = src.split('\n', 1)[0].includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === comma) endCell();
    else if (c === '\n') endRow();
    else cell += c;
  }
  endRow();
  return rows;
}

// A status or spot by its key or its label, whatever the capitals.
const keyOf = (options, value, fallback) => Object.entries(options)
  .find(([key, o]) => [key, o.label ?? o].some((x) => x.toLowerCase() === value.toLowerCase()))?.[0] ?? fallback;

export function readVendors(text) {
  const [head = [], ...rows] = parseTable(text);
  const keys = head.map((label) => Object.keys(COLUMNS).find((key) => COLUMNS[key].includes(label.toLowerCase())));
  if (!keys.includes('name')) throw new Error('The first row needs a column called Business (or Name).');
  const seen = new Set(vendors.all().map((v) => v.name.trim().toLowerCase()));
  const found = [];
  let skipped = 0;
  const now = Date.now();
  for (const row of rows) {
    const v = {};
    const extra = [];
    row.forEach((value, i) => {
      if (!value) return;
      if (keys[i] && !v[keys[i]]) v[keys[i]] = value;
      else extra.push(head[i] ? `${head[i]}: ${value}` : value);
    });
    const id = v.name?.toLowerCase();
    if (!id || seen.has(id)) { skipped++; continue; }
    seen.add(id);
    const rent = parseFloat((v.monthlyRent ?? '').replace(/[$,\s]/g, ''));
    found.push(stamp({
      ...v,
      status: keyOf(VENDOR_STATUSES, v.status ?? '', 'not_contacted'),
      spot: keyOf(SPOTS, v.spot ?? '', 'permanent'),
      monthlyRent: Number.isNaN(rent) ? null : rent,
      notes: [v.notes, ...extra].filter(Boolean).join('\n'),
      statusEntered: now,
      created: now + found.length,
    }));
  }
  return { found, skipped };
}

export function openImport(ctx) {
  const text = h('textarea', { class: 'input', rows: 8, placeholder: 'Business, Category, Email, Notes\n…', oninput: () => check() });
  const summary = h('p', { class: 'muted small hall-field wide', role: 'status' });
  const file = h('input', { class: 'input', type: 'file', accept: '.csv,.tsv,.txt,text/csv', onchange: async () => { if (file.files[0]) { text.value = await file.files[0].text(); check(); } } });
  let ready = [];
  function check() {
    ready = [];
    summary.classList.remove('error');
    if (!text.value.trim()) { summary.textContent = ''; return; }
    try {
      const { found, skipped } = readVendors(text.value);
      ready = found;
      summary.textContent = `${found.length} new vendor${found.length === 1 ? '' : 's'} to add${skipped ? `; ${skipped} skipped (already here, or no name)` : ''}.`;
    } catch (err) {
      summary.textContent = err.message;
      summary.classList.add('error');
    }
  }
  panel(ctx, 'Import vendors', h('div', { class: 'hall-form-grid' },
    field('Choose a spreadsheet saved as .csv', file, true),
    field('Or paste rows here, with the column names first', text, true),
    summary), {
    label: 'Import',
    submit(close) {
      check(); // in case vendors arrived from another device since
      if (!ready.length) { if (!summary.textContent) summary.textContent = 'Choose a file, or paste some rows.'; return; }
      vendors.upsertMany(ready);
      close();
      ctx.refresh();
    },
  });
}
