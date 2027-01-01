// Ladders (synced), and how long each climb takes. No screen code.
//
// Rungs run bottom first: { id, things, stops }. `things` are what you're doing at that
// point, all at once (a job and a book, say): { id, itemId, name, cost, monthly }. `cost` is the
// money it takes to start, and `monthly` is what it adds toward the next rung once it's running.
// `stops` lists the ids of things from lower rungs that end here (like leaving the job).
import { uid } from '../../storage.js';
import { createCollection } from '../../cloud.js';
import { items, nameOf } from './data.js';

// Ladders made when a rung held just one thing: { id, itemId, name, cost, monthly, replaces }.
function tidy(rungs) {
  const below = [];
  return (rungs ?? []).map((r) => {
    const rung = r.things ? r : {
      id: r.id,
      things: [{ id: `${r.id}-1`, itemId: r.itemId ?? '', name: r.name ?? '', cost: r.cost ?? null, monthly: r.monthly ?? null }],
      stops: r.replaces ? [...below] : [],
    };
    below.push(...rung.things.map((t) => t.id));
    return rung;
  });
}

const iso = (ms) => new Date(ms ?? Date.now()).toISOString();
export const ladders = createCollection({
  table: 'plan_ladders', key: 'plan_ladders', order: { column: 'created_at', ascending: true },
  toRow: (l) => ({ id: l.id, name: l.name, savings: l.savings, here: l.here, rungs: l.rungs, created_at: iso(l.created), updated_at: iso(l.updated) }),
  fromRow: (r) => ({ id: r.id, name: r.name, savings: r.savings == null ? null : Number(r.savings), here: r.here, rungs: tidy(r.rungs), created: Date.parse(r.created_at) || 0, updated: Date.parse(r.updated_at) || 0 }),
});
// Always read ladders through these two: the copy kept on this device may be an older one.
const tidied = (l) => l && { ...l, rungs: tidy(l.rungs) };
export const getLadder = (id) => tidied(ladders.get(id));
export const allLadders = () => ladders.all().map(tidied).sort((a, b) => (a.created ?? 0) - (b.created ?? 0));

// Save changes to a ladder, or add one (no id). Null if it was deleted in the meantime.
export function saveLadder(changes) {
  const now = Date.now();
  const before = changes.id ? getLadder(changes.id) : { id: uid(), name: '', savings: null, here: '', rungs: [], created: now };
  if (!before) return null;
  const after = { ...before, ...changes, updated: now };
  ladders.upsert(after);
  return after;
}
export const newThing = (values) => ({ id: uid(), itemId: '', name: '', cost: null, monthly: null, ...values });
export const newRung = (...things) => ({ id: uid(), things, stops: [] });
// A thing made from a goal or idea goes by its current name.
export function thingName(t) {
  const item = t.itemId && items.get(t.itemId);
  return item ? nameOf(item) : t.name.trim() || 'Untitled';
}
export const rungName = (r) => r.things.map(thingName).join(' + ');
// What a whole rung costs to start; null until something on it has a cost.
export const rungCost = (r) => (r.things.every((t) => t.cost == null) ? null : r.things.reduce((sum, t) => sum + (t.cost ?? 0), 0));

// Move a thing onto another rung, or (no rungId) onto a new one just above its own. A rung
// left empty goes away; if you were standing on it, you go with the thing.
export function moveThing(ladder, thingId, rungId) {
  const from = ladder.rungs.find((r) => r.things.some((t) => t.id === thingId));
  if (!from || from.id === rungId || (!rungId && from.things.length === 1)) return ladder;
  const thing = from.things.find((t) => t.id === thingId);
  const own = rungId ? null : newRung(thing);
  const rungs = ladder.rungs.flatMap((r) => {
    if (r === from) return [{ ...r, things: r.things.filter((t) => t !== thing) }, ...(own ? [own] : [])];
    return [r.id === rungId ? { ...r, things: [...r.things, thing] } : r];
  });
  // What ended on a rung that's going away ends on the one it joined.
  const gone = from.things.length === 1;
  return {
    ...ladder,
    rungs: rungs.filter((r) => r.things.length).map((r) => (gone && r.id === rungId ? { ...r, stops: [...new Set([...r.stops, ...from.stops])] } : r)),
    here: gone && ladder.here === from.id ? rungId : ladder.here,
  };
}
// Take a thing off. If that empties the rung you're on, you step down to the one below.
export function removeThing(ladder, thingId) {
  const i = ladder.rungs.findIndex((r) => r.things.some((t) => t.id === thingId));
  if (i < 0) return ladder;
  const empties = ladder.rungs[i].things.length === 1;
  return {
    ...ladder,
    rungs: ladder.rungs.map((r) => ({ ...r, things: r.things.filter((t) => t.id !== thingId), stops: r.stops.filter((id) => id !== thingId) })).filter((r) => r.things.length),
    here: empties && ladder.here === ladder.rungs[i].id ? ladder.rungs[i - 1]?.id ?? '' : ladder.here,
  };
}

// Walk up the ladder from where you are. For each rung, bottom first:
//   place   'below' | 'here' | 'above'
//   flow    money coming in each month once it's running
//   ended   ids of the things below that stop here
//   wait    months of saving to afford it from the rung below (above only; null if unknown)
//   saving  what you save a month during that wait
//   months  months from now until you reach it (null if unknown)
//   stuck   why it's unknown: 'cost' (no cost yet), 'flow' (nothing coming in to save), or
//           'below' (a rung below is unknown)
export function climb(ladder) {
  const at = ladder.rungs.findIndex((r) => r.id === ladder.here);
  const running = new Map(); // thing id -> what it brings in a month
  let flow = 0;
  let balance = ladder.savings ?? 0;
  let months = 0;
  let blocked = false;
  return ladder.rungs.map((rung, i) => {
    const saving = flow;
    const ended = rung.stops.filter((id) => running.delete(id)); // ones moved above this rung haven't started
    rung.things.forEach((t) => running.set(t.id, t.monthly ?? 0));
    flow = [...running.values()].reduce((sum, v) => sum + v, 0);
    const cost = rungCost(rung);
    if (i <= at) return { rung, place: i === at ? 'here' : 'below', flow, ended };
    const short = (cost ?? 0) - balance;
    const stuck = blocked ? 'below' : cost == null ? 'cost' : short > 0 && saving <= 0 ? 'flow' : null;
    if (stuck) { blocked = true; return { rung, place: 'above', flow, ended, saving, wait: null, months: null, stuck }; }
    const wait = short > 0 ? Math.ceil(short / saving) : 0;
    months += wait;
    balance += wait * saving - cost; // anything left over goes toward the next one
    return { rung, place: 'above', flow, ended, saving, wait, months };
  });
}

// The next rung up, if you've already saved enough for it.
export function readyFor(ladder) {
  const next = ladder.here && climb(ladder).find((s) => s.place === 'above');
  return next && rungCost(next.rung) > 0 && next.wait === 0 ? next.rung : null;
}
