// Import customers from a spreadsheet (.xlsx or .csv) into the Customer Outreach app.
//
// Everything happens in the browser: the file is read here and never uploaded
// anywhere except as the customer records it becomes (synced like any other).
//
// Each sheet is checked for a header row with at least three recognised columns,
// one of them saying who it is: a company-like column (Company, Team or program,
// Lab, …), a university or institution, or a person's name (Name, Professor, …).
// Sheets without one (overviews, templates, plans) are skipped. Columns are matched by name (see COLUMNS); anything not
// matched is kept in Notes as "Header: value". The sheet's name becomes the
// Industry, so the Industry filter works as a filter by list.
import { h } from '../../ui.js';
import { uid } from '../../storage.js';
import { STAGES } from './config.js';
import { customers } from './data.js';
import { panel } from './views.js';

// ---- Reading the file ----------------------------------------------------------
// An .xlsx is a zip of XML files. Read the zip's central directory and inflate
// the entries we need with the browser's own DecompressionStream.
async function unzip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('This doesn\'t look like an .xlsx file.');
  const count = view.getUint16(end + 10, true);
  let p = view.getUint32(end + 16, true);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const offset = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, { method, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return async (name) => {
    const e = entries.get(name);
    if (!e) return null;
    const start = e.offset + 30 + view.getUint16(e.offset + 26, true) + view.getUint16(e.offset + 28, true);
    const data = bytes.subarray(start, start + e.size);
    if (e.method === 0) return new TextDecoder().decode(data);
    if (e.method !== 8) throw new Error('This spreadsheet uses a compression the importer can\'t read.');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  };
}

const xml = (text) => new DOMParser().parseFromString(text, 'application/xml');
const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const textOf = (node) => tags(node, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');

// Column letters (A, B, …, AA) → 0-based index.
const colIndex = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

// → [{ name, hidden, rows: [[cell, …], …] }]
async function readXlsx(buffer) {
  const read = await unzip(buffer);
  const book = xml(await read('xl/workbook.xml') ?? '');
  const rels = xml(await read('xl/_rels/workbook.xml.rels') ?? '<x/>');
  const targets = Object.fromEntries(tags(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const sharedXml = await read('xl/sharedStrings.xml');
  const shared = sharedXml ? tags(xml(sharedXml), 'si').map(textOf) : [];

  const sheets = [];
  for (const s of tags(book, 'sheet')) {
    const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
    let target = targets[rid] ?? '';
    target = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    const doc = await read(target);
    if (!doc) continue;
    const rows = [];
    for (const row of tags(xml(doc), 'row')) {
      const r = Number(row.getAttribute('r')) - 1;
      const cells = [];
      tags(row, 'c').forEach((c, i) => {
        const at = c.getAttribute('r') ? colIndex(c.getAttribute('r')) : i;
        const type = c.getAttribute('t');
        const v = tags(c, 'v')[0]?.textContent ?? '';
        cells[at] = type === 's' ? shared[Number(v)] ?? ''
          : type === 'inlineStr' ? textOf(c)
            : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE')
              : type === 'str' || type === 'e' ? v
                : v === '' ? '' : Number(v);
      });
      rows[Number.isNaN(r) ? rows.length : r] = cells;
    }
    sheets.push({ name: s.getAttribute('name'), hidden: !!s.getAttribute('state') && s.getAttribute('state') !== 'visible', rows: Array.from(rows, (r) => r ?? []) });
  }
  return sheets;
}

function readCsv(text, name) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return [{ name, hidden: false, rows }];
}

export async function readSpreadsheet(file) {
  const base = file.name.replace(/\.[^.]+$/, '');
  if (/\.(csv|txt)$/i.test(file.name)) return readCsv(await file.text(), base);
  if (/\.xls$/i.test(file.name)) throw new Error('Old .xls files can\'t be read. Save it as .xlsx or .csv first.');
  return readXlsx(await file.arrayBuffer());
}

// ---- Matching columns -------------------------------------------------------------
const COLUMNS = {
  company: ['company', 'company name', 'organization', 'organisation', 'account', 'team or program', 'team or organization', 'program or method',
    'lab or program', 'lab', 'lab name', 'laboratory', 'research group', 'group', 'lab or group', 'channel'],
  // Added to the company ("Space Systems Laboratory (MIT)"), or is the company when there's no lab or team column.
  parent: ['university', 'university or organizer', 'institution', 'school', 'college', 'university or institution'],
  name: ['contact name', 'name', 'contact', 'full name', 'professor', 'professor name', 'faculty', 'faculty name', 'researcher', 'person', 'pi'],
  position: ['position', 'title', 'job title', 'role', 'academic title'],
  email: ['email', 'email address', 'e-mail', 'email, linkedin, or profile', 'email or linkedin'],
  phone: ['phone', 'phone number'],
  linkedin: ['linkedin'],
  website: ['website', 'website or contact page', 'website or people page', 'url', 'web'],
  location: ['city', 'location', 'where'],
  companySize: ['team', 'team size', 'company size', 'size', 'employees'],
  industry: ['industry'],
  status: ['status', 'stage'],
  tags: ['priority', 'tier', 'category', 'type', 'field', 'department', 'dept', 'tags'],
  dates: ['date sent', 'follow-up 1', 'follow-up 2', 'last contacted', 'date contacted'],
  nextFollowUp: ['next follow-up', 'next follow up'],
  notes: ['notes'],
};
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const fieldFor = (header) => Object.keys(COLUMNS).find((f) => COLUMNS[f].includes(norm(header)));

// Spreadsheet status → pipeline stage.
const STATUS = {
  'not contacted': 'to_contact', 'to contact': 'to_contact', new: 'to_contact', '': 'to_contact',
  sent: 'contacted', contacted: 'contacted', emailed: 'contacted', messaged: 'contacted',
  'following up': 'follow_up', 'follow up': 'follow_up', 'follow-up': 'follow_up',
  replied: 'replied', responded: 'replied',
  'call booked': 'meeting', 'call done': 'meeting', meeting: 'meeting', demo: 'meeting',
  trial: 'trial', pilot: 'trial',
  waitlisted: 'customer', 'signed up': 'customer', customer: 'customer', won: 'customer',
  declined: 'not_interested', 'not interested': 'not_interested', lost: 'not_interested',
};
const stageFor = (status) => {
  const s = norm(status);
  if (s in STATUS) return STATUS[s];
  return Object.entries(STAGES).find(([key, st]) => key === s || norm(st.label) === s)?.[0] ?? null;
};

const pad = (n) => String(n).padStart(2, '0');
function isoDate(v) {
  if (v === '' || v == null) return '';
  if (typeof v === 'number') { // Excel serial day number
    const d = new Date(Math.round((v - 25569) * 86400000));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const EMAIL = /[^\s@;,()<>]+@[^\s@;,()<>]+\.[a-z]{2,}/i;
const squash = (s) => norm(s).replace(/[^a-z0-9]+/g, '');

// One sheet → { name, header, records } or null if it isn't a contact list.
export function parseSheet(sheet) {
  if (sheet.hidden) return null;
  const at = sheet.rows.slice(0, 10).findIndex((row) => {
    const found = row.map(fieldFor).filter(Boolean);
    return found.length >= 3 && found.some((f) => f === 'company' || f === 'parent' || f === 'name');
  });
  if (at < 0) return null;
  const header = sheet.rows[at].map((c) => String(c ?? '').trim());
  const fields = header.map(fieldFor);
  const records = [];

  for (const row of sheet.rows.slice(at + 1)) {
    const get = (field) => fields.map((f, i) => (f === field ? row[i] : '')).filter((v) => v !== '' && v != null).map((v) => String(v).trim());
    const one = (field) => get(field)[0] ?? '';
    let company = one('company');
    const name = one('name');
    if (!company && !name) continue;

    const parent = one('parent');
    if (parent && company && !norm(company).includes(norm(parent))) company = `${company} (${parent})`;
    else if (parent && !company) company = parent;

    const notes = [];
    let email = '';
    let linkedin = one('linkedin');
    let website = one('website');
    for (const raw of get('email')) {
      if (/linkedin\.com/i.test(raw) && !EMAIL.test(raw)) { linkedin ||= raw; continue; }
      const found = raw.match(EMAIL)?.[0] ?? '';
      if (found && !email) email = found;
      if (!found && /^https?:\/\//i.test(raw) && !website) { website = raw; continue; }
      if (raw !== found) notes.push(`Contact details: ${raw}`);
    }

    const status = one('status');
    const stage = stageFor(status);
    if (status && !stage) notes.push(`Status: ${status}`);

    const contacted = get('dates').map(isoDate).filter(Boolean).sort();

    header.forEach((label, i) => {
      const v = row[i];
      if (fields[i] || !label || v === '' || v == null) return;
      notes.push(`${label}: ${String(v).trim()}`);
    });
    notes.push(...get('notes'));

    records.push({
      name,
      position: one('position'),
      company,
      industry: one('industry') || sheet.name,
      email,
      phone: one('phone'),
      linkedin,
      website,
      location: one('location'),
      companySize: one('companySize'),
      source: '',
      tags: get('tags').join(', '),
      notes: notes.join('\n'),
      stage: stage ?? 'to_contact',
      lastContacted: contacted.at(-1) ?? '',
      nextFollowUp: isoDate(one('nextFollowUp')),
    });
  }
  return { name: sheet.name, header, records };
}

// The records to add from the chosen sheets, skipping anyone already in Outreach
// and repeats across sheets. Same company counts as a repeat unless both rows name
// different people, so ten professors at one university are ten customers, but a
// company listed on two sheets (or already added by hand) is only added once.
export function plan(lists, existing = customers.all()) {
  const seen = new Map(); // company -> Set of names ('' = no person named)
  const mark = (c) => {
    const co = squash(c.company);
    if (!seen.has(co)) seen.set(co, new Set());
    seen.get(co).add(squash(c.name));
  };
  const isRepeat = (r) => {
    const names = seen.get(squash(r.company));
    if (!names) return false;
    const name = squash(r.name);
    return !r.company ? names.has(name) : names.has(name) || names.has('') || !name;
  };
  existing.forEach(mark);
  const add = [];
  let skipped = 0;
  for (const list of lists) {
    for (const r of list.records) {
      if (isRepeat(r)) { skipped++; continue; }
      mark(r);
      add.push(r);
    }
  }
  return { add, skipped };
}

function toCustomers(records) {
  const now = Date.now();
  // Newest first in the list, so give earlier rows a later "updated" to keep the sheet's order.
  return records.map((r, i) => ({
    ...r,
    id: uid(),
    stageEntered: now,
    stageHistory: [{ stage: r.stage, at: now }],
    nextFollowUp: r.stage === 'customer' || r.stage === 'not_interested' ? '' : r.nextFollowUp,
    created: now - i,
    updated: now - i,
  }));
}

// ---- The dialog -------------------------------------------------------------------
export function pickAndImport(ctx) {
  const input = h('input', { type: 'file', accept: '.xlsx,.csv', hidden: true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    try {
      const sheets = await readSpreadsheet(file);
      openImport(ctx, file.name, sheets);
    } catch (err) {
      console.warn('Import failed', err);
      alert(`Couldn't read ${file.name}: ${err.message || err}`);
    }
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.append(input);
  input.click();
}

function openImport(ctx, fileName, sheets) {
  const lists = sheets.map(parseSheet).filter((l) => l && l.records.length);
  const ignored = sheets.filter((s) => !lists.some((l) => l.name === s.name)).map((s) => s.name);
  const chosen = new Set(lists.map((l) => l.name));
  const summary = h('p', { class: 'small' });

  const refresh = () => {
    const { add, skipped } = plan(lists.filter((l) => chosen.has(l.name)));
    summary.textContent = `${add.length} to add${skipped ? `, ${skipped} skipped (already in Outreach or listed twice)` : ''}.`;
    submit.textContent = add.length ? `Import ${add.length}` : 'Nothing to import';
    submit.disabled = !add.length;
  };

  const body = h('div', { class: 'crew-import' },
    lists.length
      ? h('div', { class: 'crew-import-sheets' }, ...lists.map((l) => h('label', { class: 'crew-import-sheet' },
        h('input', { type: 'checkbox', checked: true, onchange: (e) => { if (e.target.checked) chosen.add(l.name); else chosen.delete(l.name); refresh(); } }),
        h('span', {}, l.name), h('span', { class: 'muted' }, `${l.records.length}`))))
      : h('p', {}, 'No sheet in this file looks like a contact list: each needs a header row with a Company, Lab, University or Name column.'),
    ignored.length ? h('p', { class: 'muted small' }, `Not contact lists, left out: ${ignored.join(', ')}.`) : null,
    h('p', { class: 'muted small' }, 'Each sheet\'s name becomes the Industry, so you can filter by list. Priority, tier, category and department become tags; name, position, email, website, city and team size fill their own fields; everything else goes into Notes. Everyone starts in "To contact" unless the Status column says otherwise.'),
    summary);

  const overlay = panel(ctx, `Import from ${fileName}`, body, {
    label: 'Import',
    submit(close) {
      const { add } = plan(lists.filter((l) => chosen.has(l.name)));
      if (!add.length) return;
      customers.upsertMany(toCustomers(add));
      close();
      ctx.go('customers', { stage: '', industry: '', query: '' });
    },
  });
  const submit = overlay.querySelector('button[type=submit]');
  refresh();
}
