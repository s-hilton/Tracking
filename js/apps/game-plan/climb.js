// Ladders (synced), and how long each climb takes. No screen code.
//
// Rungs run bottom first: { id, itemId, name, cost, monthly, replaces }. `cost` is the money
// it takes to start, `monthly` is what it adds toward the next rung once it's running, and
// `replaces` means everything below stops (like leaving the job).
import { uid } from '../../storage.js';
import { createCollection } from '../../cloud.js';
import { items, nameOf } from './data.js';

const iso = (ms) => new Date(ms ?? Date.now()).toISOString();
export const ladders = createCollection({
  table: 'plan_ladders', key: 'plan_ladders', order: { column: 'created_at', ascending: true },
  toRow: (l) => ({ id: l.id, name: l.name, savings: l.savings, here: l.here, rungs: l.rungs, created_at: iso(l.created), updated_at: iso(l.updated) }),
  fromRow: (r) => ({ id: r.id, name: r.name, savings: r.savings == null ? null : Number(r.savings), here: r.here, rungs: r.rungs ?? [], created: Date.parse(r.created_at) || 0, updated: Date.parse(r.updated_at) || 0 }),
});
export const allLadders = () => [...ladders.all()].sort((a, b) => (a.created ?? 0) - (b.created ?? 0));

// Save changes to a ladder, or add one (no id). Null if it was deleted in the meantime.
export function saveLadder(changes) {
  const now = Date.now();
  const before = changes.id ? ladders.get(changes.id) : { id: uid(), name: '', savings: null, here: '', rungs: [], created: now };
  if (!before) return null;
  const after = { ...before, ...changes, updated: now };
  ladders.upsert(after);
  return after;
}
export const newRung = (values) => ({ id: uid(), itemId: '', name: '', cost: null, monthly: null, replaces: false, ...values });
// A rung made from a goal or idea goes by its current name.
export function rungName(r) {
  const item = r.itemId && items.get(r.itemId);
  return item ? nameOf(item) : r.name.trim() || 'Untitled';
}

// Walk up the ladder from where you are. For each rung, bottom first:
//   place   'below' | 'here' | 'above'
//   flow    money coming in each month once it's running
//   wait    months of saving to afford it from the rung below (above only; null if unknown)
//   saving  what you save a month during that wait
//   months  months from now until you reach it (null if unknown)
//   stuck   why it's unknown: 'cost' (no cost yet), 'flow' (nothing coming in to save), or
//           'below' (a rung below is unknown)
export function climb(ladder) {
  const at = ladder.rungs.findIndex((r) => r.id === ladder.here);
  let flow = 0;
  let balance = ladder.savings ?? 0;
  let months = 0;
  let blocked = false;
  return ladder.rungs.map((rung, i) => {
    const saving = flow;
    flow = (rung.replaces ? 0 : flow) + (rung.monthly ?? 0);
    if (i <= at) return { rung, place: i === at ? 'here' : 'below', flow };
    const short = (rung.cost ?? 0) - balance;
    const stuck = blocked ? 'below' : rung.cost == null ? 'cost' : short > 0 && saving <= 0 ? 'flow' : null;
    if (stuck) { blocked = true; return { rung, place: 'above', flow, saving, wait: null, months: null, stuck }; }
    const wait = short > 0 ? Math.ceil(short / saving) : 0;
    months += wait;
    balance += wait * saving - rung.cost; // anything left over goes toward the next one
    return { rung, place: 'above', flow, saving, wait, months };
  });
}

// The next rung up, if you've already saved enough for it.
export function readyFor(ladder) {
  const next = ladder.here && climb(ladder).find((s) => s.place === 'above');
  return next && next.rung.cost > 0 && next.wait === 0 ? next.rung : null;
}
