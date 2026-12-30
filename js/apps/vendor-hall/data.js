// Data for the Vendor Hall app: five synced tables, the plan (a synced setting), and
// the derived lists for the sticky note.
//
//   vendors     businesses you'd like in the hall
//   locations   buildings that could become the hall
//   activities  the timeline of a vendor or a location
//   tasks       to-dos for the project
//   notes       notes
//
// Vendors and locations are both "records" you talk to someone about: they share a
// status, a meeting (a tour, for a location), a follow-up date, and a timeline.
import { createCollection } from '../../cloud.js';
import { loadSetting, saveSetting } from '../../synced.js';
import { uid } from '../../storage.js';
import { VENDOR_STATUSES, LOCATION_STATUSES, STALE_DAYS, FOLLOW_UP_DAYS } from './config.js';

// How each JS value is written to / read from its column.
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const KINDS = {
  text: [(v) => v ?? '', (v) => v ?? ''],
  date: [(v) => v || null, (v) => v ?? ''],
  num: [num, num],
  bool: [Boolean, Boolean],
  ts: [(v) => (v == null ? null : new Date(v).toISOString()), (v) => (v ? Date.parse(v) : null)],
  list: [(v) => (Array.isArray(v) ? v : []), (v) => (Array.isArray(v) ? v : [])],
};
const TIMESTAMPS = { created: ['created_at', 'ts'], updated: ['updated_at', 'ts'] };

function define(table, key, fields) {
  const entries = Object.entries({ ...fields, ...TIMESTAMPS });
  return createCollection({
    table,
    key,
    toRow: (o) => Object.fromEntries([['id', o.id], ...entries.map(([k, [col, kind]]) => [col, KINDS[kind][0](o[k])])]),
    fromRow: (r) => Object.fromEntries([['id', r.id], ...entries.map(([k, [col, kind]]) => [k, KINDS[kind][1](r[col])])]),
    order: { column: 'updated_at', ascending: false },
  });
}

export const vendors = define('hall_vendors', 'hall:vendors', {
  name: ['name', 'text'],
  contactName: ['contact_name', 'text'],
  category: ['category', 'text'],
  spot: ['spot', 'text'],
  email: ['email', 'text'],
  phone: ['phone', 'text'],
  social: ['social', 'text'],
  website: ['website', 'text'],
  basedIn: ['based_in', 'text'],
  source: ['source', 'text'],
  needs: ['needs', 'text'],
  monthlyRent: ['monthly_rent', 'num'],
  notes: ['notes', 'text'],
  status: ['status', 'text'],
  statusEntered: ['status_entered_at', 'ts'],
  meetingOn: ['meeting_on', 'date'],
  meetingTime: ['meeting_time', 'text'],
  lastContacted: ['last_contacted', 'date'],
  nextFollowUp: ['next_follow_up', 'date'],
});

export const locations = define('hall_locations', 'hall:locations', {
  name: ['name', 'text'],
  address: ['address', 'text'],
  area: ['area', 'text'],
  kind: ['kind', 'text'],
  sqft: ['sqft', 'num'],
  monthlyRent: ['monthly_rent', 'num'],
  seats: ['seats', 'num'],
  permanentSpots: ['permanent_spots', 'num'],
  temporarySpots: ['temporary_spots', 'num'],
  rating: ['rating', 'num'],
  features: ['features', 'list'],
  contactName: ['contact_name', 'text'],
  email: ['email', 'text'],
  phone: ['phone', 'text'],
  link: ['link', 'text'],
  pros: ['pros', 'text'],
  cons: ['cons', 'text'],
  notes: ['notes', 'text'],
  status: ['status', 'text'],
  statusEntered: ['status_entered_at', 'ts'],
  meetingOn: ['tour_on', 'date'],
  meetingTime: ['tour_time', 'text'],
  lastContacted: ['last_contacted', 'date'],
  nextFollowUp: ['next_follow_up', 'date'],
});

export const activities = define('hall_activities', 'hall:activities', {
  recordId: ['record_id', 'text'],
  on: ['happened_on', 'date'],
  kind: ['kind', 'text'],
  text: ['text', 'text'],
});

export const tasks = define('hall_tasks', 'hall:tasks', {
  text: ['text', 'text'],
  area: ['area', 'text'],
  due: ['due', 'date'],
  doneOn: ['done_on', 'date'],
  notes: ['notes', 'text'],
});

export const notes = define('hall_notes', 'hall:notes', {
  title: ['title', 'text'],
  body: ['body', 'text'],
  topic: ['topic', 'text'],
  pinned: ['pinned', 'bool'],
});

export const STORES = [vendors, locations, activities, tasks, notes];

// What differs between the two kinds of record. `early` statuses move on to `met` when a
// meeting is booked; `closed` means it's off the table, so nothing more comes due.
export const RECORDS = {
  vendor: { store: vendors, statuses: VENDOR_STATUSES, first: 'not_contacted', early: ['not_contacted', 'contacted'], met: 'meeting_set', closed: 'not_interested', meeting: 'Meeting', meetingKind: 'meeting' },
  location: { store: locations, statuses: LOCATION_STATUSES, first: 'found', early: ['found', 'contacted'], met: 'tour_set', closed: 'ruled_out', meeting: 'Tour', meetingKind: 'tour' },
};

// The plan: { name, vision, openBy, permanentSpots, temporarySpots, seats }
export const PLAN_KEY = 'hall:plan';
export const getPlan = () => ({ name: '', vision: '', openBy: '', permanentSpots: null, temporarySpots: null, seats: null, ...loadSetting(PLAN_KEY, {}) });
export const savePlan = (changes) => saveSetting(PLAN_KEY, { ...getPlan(), ...changes });

// ---- Dates and money -------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const todayIso = () => isoOf(new Date());
export const addDays = (iso, n) => { const d = parseIso(iso); d.setDate(d.getDate() + n); return isoOf(d); };
export const daysSince = (iso) => Math.round((parseIso(todayIso()) - parseIso(iso)) / 86400000);
export const shortDate = (iso) => (iso ? parseIso(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: iso.slice(0, 4) === todayIso().slice(0, 4) ? undefined : 'numeric' }) : '');
export const shortTime = (hhmm) => {
  if (!hhmm) return '';
  const [hour, minute] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};
export const money = (v) => (v == null ? '' : v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: v % 1 ? 2 : 0 }));

// ---- Lookups ---------------------------------------------------------------------
export const nameOf = (r) => r?.name || r?.contactName || r?.address || 'Unnamed';
export const isOpen = (kind, r) => r.status !== RECORDS[kind].closed;

export const activitiesFor = (recordId) => activities.all()
  .filter((a) => a.recordId === recordId)
  .sort((a, b) => (b.on || '').localeCompare(a.on || '') || (b.created ?? 0) - (a.created ?? 0));

// Values already used in a field, for filters and suggestions.
export const used = (store, key) => [...new Set(store.all().map((x) => x[key]?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

// Furthest along first, then best rated: the front-runner leads.
const LOCATION_RANK = ['chosen', 'negotiating', 'shortlisted', 'tour_set', 'contacted', 'found', 'ruled_out'];
export const byPromise = (a, b) => LOCATION_RANK.indexOf(a.status) - LOCATION_RANK.indexOf(b.status)
  || (b.rating ?? 0) - (a.rating ?? 0) || nameOf(a).localeCompare(nameOf(b));

export const openTasks = () => tasks.all().filter((t) => !t.doneOn)
  .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.created ?? 0) - (b.created ?? 0));

// ---- What's coming up ----------------------------------------------------------------
// Everything dated on or before a day, soonest first:
// { type: 'meeting' | 'follow_up' | 'task', kind?, item, date }
export function dueBy(date) {
  const found = [];
  for (const [kind, { store }] of Object.entries(RECORDS)) {
    for (const item of store.all()) {
      if (!isOpen(kind, item)) continue;
      if (item.meetingOn && item.meetingOn <= date) found.push({ type: 'meeting', kind, item, date: item.meetingOn });
      if (item.nextFollowUp && item.nextFollowUp <= date) found.push({ type: 'follow_up', kind, item, date: item.nextFollowUp });
    }
  }
  for (const item of openTasks()) if (item.due && item.due <= date) found.push({ type: 'task', item, date: item.due });
  return found.sort((a, b) => a.date.localeCompare(b.date));
}

// Talking, but nothing scheduled and nothing has happened for a while.
export const quiet = () => Object.entries(RECORDS).flatMap(([kind, { store, statuses }]) => store.all()
  .filter((r) => statuses[r.status]?.active && !r.nextFollowUp && !r.meetingOn)
  .map((item) => ({ kind, item, since: item.lastContacted || (item.statusEntered ? isoOf(new Date(item.statusEntered)) : '') }))
  .filter(({ since }) => !since || daysSince(since) >= STALE_DAYS));

// ---- Changes ---------------------------------------------------------------------
export const stamp = (o) => ({ ...o, id: o.id ?? uid(), updated: Date.now(), created: o.created ?? Date.now() });

export function logActivity({ recordId, kind = 'note', text = '', on = todayIso() }) {
  activities.upsert(stamp({ recordId, kind, text, on }));
}

// Add a vendor or location, or change some of its fields (`changes.id` says which).
export function saveRecord(kind, changes) {
  const { store, statuses, first, early, met } = RECORDS[kind];
  const existing = changes.id ? store.get(changes.id) : null;
  const next = stamp({ status: first, ...existing, ...changes });
  // Booking a meeting (or tour) moves an early conversation on by itself.
  const booked = next.meetingOn && next.meetingOn !== existing?.meetingOn && next.meetingOn >= todayIso();
  if (booked && early.includes(next.status) && (!existing || next.status === existing.status)) next.status = met;
  if (!existing || existing.status !== next.status) next.statusEntered = Date.now();
  if (existing && existing.status !== next.status) {
    logActivity({ recordId: next.id, kind: 'status', text: `${statuses[existing.status]?.label ?? existing.status} → ${statuses[next.status]?.label ?? next.status}` });
  }
  if (!isOpen(kind, next)) { next.nextFollowUp = ''; next.meetingOn = ''; }
  if (!next.meetingOn) next.meetingTime = '';
  store.upsert(next);
  return next;
}

// A real touch (email, call, meeting …): remember when, and move someone new on to
// "Contacted". A plain note doesn't count as contact.
export function recordContact(kind, id, { kind: how, text, on = todayIso(), nextFollowUp }) {
  const { store, first } = RECORDS[kind];
  const current = store.get(id);
  if (!current) return;
  logActivity({ recordId: id, kind: how, text, on });
  const changes = { id };
  if (nextFollowUp !== undefined) changes.nextFollowUp = nextFollowUp;
  if (how !== 'note') {
    if (on > (current.lastContacted || '')) changes.lastContacted = on;
    if (current.status === first) changes.status = 'contacted';
    // The meeting that was booked has happened.
    if ((how === 'meeting' || how === 'tour') && current.meetingOn && current.meetingOn <= on) changes.meetingOn = '';
  }
  saveRecord(kind, changes);
}

// Ticked on the sticky note: log it, and schedule the next follow-up.
export const completeFollowUp = (kind, id) => recordContact(kind, id, { kind: 'message', text: 'Followed up', nextFollowUp: addDays(todayIso(), FOLLOW_UP_DAYS) });
export function completeMeeting(kind, id) {
  const r = RECORDS[kind].store.get(id);
  if (!r) return;
  recordContact(kind, id, {
    kind: RECORDS[kind].meetingKind,
    text: '',
    on: r.meetingOn || todayIso(),
    nextFollowUp: r.nextFollowUp || addDays(todayIso(), FOLLOW_UP_DAYS),
  });
}

export function deleteRecord(kind, id) {
  activitiesFor(id).forEach((a) => activities.remove(a.id));
  RECORDS[kind].store.remove(id);
}

export const saveTask = (changes) => tasks.upsert(stamp({ text: '', area: '', due: '', doneOn: '', notes: '', ...(changes.id ? tasks.get(changes.id) : null), ...changes }));
export const setDone = (id, done) => { if (tasks.get(id)) saveTask({ id, doneOn: done ? todayIso() : '' }); };
