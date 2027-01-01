// Goals and ideas (synced), and the sums done on them.
import { uid } from '../../storage.js';
import { createCollection } from '../../cloud.js';
import { KINDS, CLOSED, CHECKIN_DAYS } from './config.js';

const iso = (ms) => new Date(ms ?? Date.now()).toISOString();
const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const stamps = (x) => ({ created_at: iso(x.created), updated_at: iso(x.updated) });
const unstamp = (r) => ({ created: Date.parse(r.created_at) || 0, updated: Date.parse(r.updated_at) || 0 });
const order = { column: 'created_at', ascending: true };

export const goals = createCollection({
  table: 'money_goals', key: 'money_goals', order,
  toRow: (g) => ({ id: g.id, name: g.name, year: g.year, unit: g.unit, start: g.start, target: g.target, checkins: g.checkins, notes: g.notes, ...stamps(g) }),
  fromRow: (r) => ({ id: r.id, name: r.name, year: r.year, unit: r.unit, start: num(r.start) ?? 0, target: num(r.target) ?? 0, checkins: r.checkins ?? [], notes: r.notes, ...unstamp(r) }),
});
export const ideas = createCollection({
  table: 'money_ideas', key: 'money_ideas', order,
  toRow: (x) => ({ id: x.id, name: x.name, kind: x.kind, stage: x.stage, goal_id: x.goalId, needed: x.needed, have: x.have, income: x.income, costs: x.costs, sections: x.sections, steps: x.steps, ...stamps(x) }),
  fromRow: (r) => ({
    id: r.id, name: r.name, kind: KINDS[r.kind] ? r.kind : 'other', stage: r.stage, goalId: r.goal_id,
    needed: num(r.needed), have: num(r.have), income: num(r.income), costs: num(r.costs), sections: r.sections ?? {}, steps: r.steps ?? [], ...unstamp(r),
  }),
});

const byCreated = (a, b) => (a.created ?? 0) - (b.created ?? 0);
export const goalsFor = (year) => goals.all().filter((g) => g.year === year).sort(byCreated);
export const allIdeas = () => [...ideas.all()].sort(byCreated);

// Save changes to a record, or add one (no id). Returns what was saved, or null if it was
// deleted in the meantime.
function saveTo(store, blank, changes) {
  const now = Date.now();
  const before = changes.id ? store.get(changes.id) : { ...blank(), id: uid(), created: now };
  if (!before) return null;
  const after = { ...before, ...changes, updated: now };
  store.upsert(after);
  return after;
}
export const saveGoal = (changes) => saveTo(goals, () => ({ name: '', year: thisYear(), unit: 'money', start: 0, target: 0, checkins: [], notes: '' }), changes);
export const saveIdea = (changes) => saveTo(ideas, () => ({ name: '', kind: 'business', stage: 'idea', goalId: '', needed: null, have: null, income: null, costs: null, sections: {}, steps: [] }), changes);

// ---- Dates (local, as YYYY-MM-DD) ---------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const thisYear = () => new Date().getFullYear();
// The year you're most likely planning: next year once December starts.
export const planningYear = () => thisYear() + (new Date().getMonth() === 11 ? 1 : 0);
export const daysSince = (day) => Math.round((new Date(`${todayIso()}T00:00`) - new Date(`${day}T00:00`)) / 86400000);
export const shortDate = (day) => new Date(`${day}T00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

// ---- Steps --------------------------------------------------------------------------
export const newStep = (text, due = '') => ({ id: uid(), text, due, done: '' });
export function changeStep(ideaId, stepId, changes) {
  const idea = ideas.get(ideaId);
  if (idea) saveIdea({ id: ideaId, steps: idea.steps.map((s) => (s.id === stepId ? { ...s, ...changes } : s)) });
}
export const isOpen = (idea) => !CLOSED.includes(idea.stage);
export const nextStep = (idea) => idea.steps.filter((s) => !s.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0];
export const dueSteps = () => allIdeas().filter(isOpen)
  .flatMap((idea) => idea.steps.filter((s) => !s.done && s.due && s.due <= todayIso()).map((step) => ({ idea, step })))
  .sort((a, b) => a.step.due.localeCompare(b.step.due));

// ---- Goals --------------------------------------------------------------------------
export const currentOf = (g) => g.checkins.at(-1)?.value ?? g.start;
export const reached = (g) => (g.target >= g.start ? currentOf(g) >= g.target : currentOf(g) <= g.target);
// How far along, from 0 to 1. Works for going down too (paying off a debt).
export const progress = (g) => (reached(g) ? 1 : Math.min(1, Math.max(0, (currentOf(g) - g.start) / (g.target - g.start))));
// Months left to reach it, counting this one: the whole year if it hasn't started, 0 if it's over.
export function monthsLeft(year, now = new Date()) {
  if (year !== now.getFullYear()) return year > now.getFullYear() ? 12 : 0;
  return 12 - now.getMonth();
}
// Record today's number (a second one on the same day replaces the first).
export function checkIn(goalId, value) {
  const g = goals.get(goalId);
  if (g) saveGoal({ id: goalId, checkins: [...g.checkins.filter((c) => c.on !== todayIso()), { on: todayIso(), value }] });
}
// This year's unfinished goals whose number is getting old.
export const staleGoals = () => goalsFor(thisYear()).filter((g) => !reached(g))
  .map((goal) => ({ goal, since: goal.checkins.at(-1)?.on ?? todayIso(new Date(goal.created ?? Date.now())) }))
  .filter(({ since }) => daysSince(since) >= CHECKIN_DAYS);

// ---- An idea's numbers ----------------------------------------------------------------
export function sums(idea) {
  const { numbers, payback } = KINDS[idea.kind];
  const use = (key) => (numbers[key] ? idea[key] : null);
  const needed = use('needed'), income = use('income'), costs = use('costs');
  const monthly = income == null && costs == null ? null : (income ?? 0) - (costs ?? 0);
  return {
    gap: needed == null ? null : Math.max(0, needed - (use('have') ?? 0)),
    monthly,
    yearOne: monthly == null ? null : monthly * 12 - (payback ? needed ?? 0 : 0),
    payback: payback && needed > 0 && monthly > 0 ? Math.ceil(needed / monthly) : null, // months
  };
}

export const money = (v) => (v == null ? '—' : v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }));
export const amount = (g, v) => (g.unit === 'money' ? money(v) : v.toLocaleString(undefined, { maximumFractionDigits: 1 }));
