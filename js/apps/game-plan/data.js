// Goals and ideas (synced), the sections they're in, and the sums done on them.
import { uid } from '../../storage.js';
import { createCollection } from '../../cloud.js';
import { loadSetting, saveSetting } from '../../synced.js';
import { DEFAULT_AREAS, CLOSED, CHECKIN_DAYS } from './config.js';

const iso = (ms) => new Date(ms ?? Date.now()).toISOString();
export const items = createCollection({
  table: 'plan_items', key: 'plan_items', order: { column: 'created_at', ascending: true },
  toRow: (x) => ({
    id: x.id, type: x.type, name: x.name, area: x.area, parent_id: x.parentId, year: x.year, status: x.status, notes: x.notes,
    answers: x.answers, steps: x.steps, track: x.track, calc: x.calc, created_at: iso(x.created), updated_at: iso(x.updated),
  }),
  fromRow: (r) => ({
    id: r.id, type: r.type, name: r.name, area: r.area, parentId: r.parent_id, year: r.year, status: r.status, notes: r.notes,
    answers: r.answers ?? {}, steps: r.steps ?? [], track: r.track, calc: r.calc, created: Date.parse(r.created_at) || 0, updated: Date.parse(r.updated_at) || 0,
  }),
});

const blank = () => ({ type: 'idea', name: '', area: '', parentId: '', year: null, status: 'open', notes: '', answers: {}, steps: [], track: null, calc: null });
// Save changes to an item, or add one (no id). Returns what was saved, or null if it was
// deleted in the meantime.
export function saveItem(changes) {
  const now = Date.now();
  const before = changes.id ? items.get(changes.id) : { ...blank(), id: uid(), created: now, year: changes.type === 'goal' ? planningYear() : null };
  if (!before) return null;
  const after = { ...before, ...changes, updated: now };
  items.upsert(after);
  return after;
}

export const allItems = () => [...items.all()].sort((a, b) => (a.created ?? 0) - (b.created ?? 0));
export const allGoals = () => allItems().filter((x) => x.type === 'goal');
export const ideasUnder = (goal) => allItems().filter((x) => x.type === 'idea' && x.parentId === goal.id);
// The goal an idea sits under (null if it stands alone, or the goal is gone or an idea again).
export function parentOf(x) {
  const goal = x.type === 'idea' && x.parentId ? items.get(x.parentId) : null;
  return goal?.type === 'goal' ? goal : null;
}
export const makeGoal = (id) => saveItem({ id, type: 'goal', year: planningYear(), parentId: '' });
export const makeIdea = (id) => saveItem({ id, type: 'idea', year: null });
export const isOpen = (x) => !CLOSED.includes(x.status);
export const nameOf = (x) => x.name.trim() || 'Untitled';

// ---- Sections -------------------------------------------------------------------------
export const AREAS_KEY = 'game-plan:areas';
export const areas = () => loadSetting(AREAS_KEY, DEFAULT_AREAS);
export const saveAreas = (list) => saveSetting(AREAS_KEY, list);

// ---- Dates (local, as YYYY-MM-DD) -------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const thisYear = () => new Date().getFullYear();
// The year you're most likely planning: next year once December starts.
export const planningYear = () => thisYear() + (new Date().getMonth() === 11 ? 1 : 0);
export const daysSince = (day) => Math.round((new Date(`${todayIso()}T00:00`) - new Date(`${day}T00:00`)) / 86400000);
export const shortDate = (day) => new Date(`${day}T00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

// ---- Steps ------------------------------------------------------------------------------
export const newStep = (text, due = '') => ({ id: uid(), text, due, done: '' });
export function changeStep(id, stepId, changes) {
  const x = items.get(id);
  if (x) saveItem({ id, steps: x.steps.map((s) => (s.id === stepId ? { ...s, ...changes } : s)) });
}
export const nextStep = (x) => x.steps.filter((s) => !s.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0];
export const dueSteps = () => allItems().filter(isOpen)
  .flatMap((item) => item.steps.filter((s) => !s.done && s.due && s.due <= todayIso()).map((step) => ({ item, step })))
  .sort((a, b) => a.step.due.localeCompare(b.step.due));

// ---- The number to track ------------------------------------------------------------------
export const newTrack = () => ({ unit: 'money', start: 0, target: null, checkins: [], since: todayIso() });
export const currentOf = (t) => t.checkins.at(-1)?.value ?? t.start ?? 0;
export const reached = (t) => t.target != null && (t.target >= (t.start ?? 0) ? currentOf(t) >= t.target : currentOf(t) <= t.target);
// How far along, from 0 to 1. Works for going down too (paying off a debt).
export function progress(t) {
  if (t.target == null) return 0;
  const start = t.start ?? 0;
  return reached(t) ? 1 : Math.min(1, Math.max(0, (currentOf(t) - start) / (t.target - start)));
}
// "$24,000 to go, about $2,000 a month" (the months left count this one).
export function paceText(x) {
  const t = x.track;
  if (t.target == null) return 'Add a number to get to';
  if (reached(t)) return '🎉 Reached!';
  const left = Math.abs(t.target - currentOf(t));
  if (!x.year) return `${amount(t, left)} to go`;
  const months = x.year > thisYear() ? 12 : x.year < thisYear() ? 0 : 12 - new Date().getMonth();
  return months ? `${amount(t, left)} to go, about ${amount(t, left / months)} a month` : `Ended ${amount(t, left)} short`;
}
// Record today's number (a second one on the same day replaces the first).
export function checkIn(id, value) {
  const t = items.get(id)?.track;
  if (t) saveItem({ id, track: { ...t, checkins: [...t.checkins.filter((c) => c.on !== todayIso()), { on: todayIso(), value }] } });
}
// This year's unfinished goals whose number is getting old.
export const staleGoals = () => allGoals().filter((g) => g.year === thisYear() && isOpen(g) && g.track?.target != null && !reached(g.track))
  .map((goal) => ({ goal, since: goal.track.checkins.at(-1)?.on ?? goal.track.since }))
  .filter(({ since }) => since && daysSince(since) >= CHECKIN_DAYS);

// ---- The money calculator -------------------------------------------------------------------
export function sums({ needed, have, income, costs }) {
  const monthly = income == null && costs == null ? null : (income ?? 0) - (costs ?? 0);
  return {
    gap: needed == null ? null : Math.max(0, needed - (have ?? 0)),
    monthly,
    yearOne: monthly == null ? null : monthly * 12 - (needed ?? 0),
    payback: needed > 0 && monthly > 0 ? Math.ceil(needed / monthly) : null, // months
  };
}

export const money = (v) => (v == null ? '—' : v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }));
export const amount = (t, v) => (t.unit === 'money' ? money(v) : v.toLocaleString(undefined, { maximumFractionDigits: 1 }));
