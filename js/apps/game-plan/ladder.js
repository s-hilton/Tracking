// The Ladder view: put jobs, businesses, and ideas on rungs, where the cash from each one
// pays for the next. A rung can hold several things you do at once. Drag rungs to reorder them,
// and tap anything on one to change it.
import { h } from '../../ui.js';
import { allItems, items, isOpen, nameOf, money } from './data.js';
import { ladders, getLadder, allLadders, saveLadder, newThing, newRung, thingName, rungName, rungCost, moveThing, removeThing, climb } from './climb.js';
import { field, numberInput, dialog } from './parts.js';

const EXAMPLE = ['Regular job', 'First small business', 'Bigger business', 'The big goal'];

const span = (n) => {
  if (n > 600) return 'over 50 years';
  const years = Math.floor(n / 12), rest = n % 12;
  return [years ? `${years} year${years === 1 ? '' : 's'}` : '', rest ? `${rest} month${rest === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
};
const monthName = (ahead) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + ahead, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
};

// Goals and ideas that aren't on the ladder yet.
function spareItems(ladder) {
  const used = new Set(ladder.rungs.flatMap((r) => r.things.map((t) => t.itemId)));
  return allItems().filter((x) => isOpen(x) && !used.has(x.id));
}
const itemLabel = (x) => `${x.type === 'goal' ? '🎯' : '💡'} ${nameOf(x)}`;
// A goal or idea brings the numbers from its money calculator, if it has one.
function fromItem(x) {
  const c = x.calc ?? {};
  return { itemId: x.id, name: nameOf(x), cost: c.needed ?? null, monthly: c.income == null && c.costs == null ? null : (c.income ?? 0) - (c.costs ?? 0) };
}

export function ladderView(ctx) {
  const all = allLadders();
  const ladder = getLadder(ctx.state.ladderId) ?? all[0];
  const create = () => { ctx.state.ladderId = saveLadder({}).id; ctx.render(); };
  if (!ladder) {
    return [h('div', { class: 'plan-empty' },
      h('p', { class: 'muted' }, 'Start at the bottom with what pays you now, like a regular job. Save that income to start the next thing, then use its cash for the one after that, all the way up.'),
      h('button', { class: 'btn primary', onclick: create }, 'Build a ladder'))];
  }
  const { id } = ladder;
  const fresh = () => getLadder(id) ?? ladder;

  const list = h('ol', { class: 'plan-ladder', 'aria-label': 'Ladder, top rung first' });
  const top = h('div', { class: 'plan-summit' });
  function draw() {
    const now = fresh();
    const steps = climb(now);
    const most = Math.max(1, ...steps.map((s) => s.flow));
    const last = steps.at(-1);
    top.replaceChildren(h('span', { class: 'plan-summit-icon', 'aria-hidden': 'true' }, '🏆'), h('strong', {}, now.name.trim() || 'The big goal'),
      last ? h('span', { class: 'muted small' }, last.place !== 'above' ? 'You’re on the top rung' : last.months == null ? 'Fill in the numbers below to see when you could get here'
        : last.months ? `About ${span(last.months)} from now (${monthName(last.months)})` : 'You could start the top rung now') : '');
    list.replaceChildren(...steps.map((s) => rungRow(ctx, fresh, s, most)).reverse());
  }
  draw();

  const spare = spareItems(ladder);
  const add = (...things) => saveLadder({ id, rungs: [...fresh().rungs, ...things.map((t) => newRung(newThing(t)))] });
  const text = h('input', { class: 'input', placeholder: 'Add something else…', 'aria-label': 'New rung', maxLength: 100, enterKeyHint: 'done' });
  const addText = (e) => {
    e.preventDefault();
    if (!text.value.trim()) return;
    add({ name: text.value.trim() });
    ctx.render();
    ctx.host.querySelector('.plan-tray input').focus();
  };

  return [
    h('div', { class: 'plan-head' },
      h('div', { class: 'row wrap' }, ...(all.length > 1 ? all.map((l) => h('button', {
        class: `btn${l.id === id ? ' plan-on' : ' ghost'}`, 'aria-pressed': String(l.id === id), onclick: () => { ctx.state.ladderId = l.id; ctx.render(); },
      }, l.name.trim() || 'The big goal')) : [])),
      h('button', { class: 'btn ghost', onclick: create }, '＋ New ladder')),
    h('div', { class: 'plan-grid' },
      field('Where it leads', h('input', { class: 'input', placeholder: 'The big goal', maxLength: 80, value: ladder.name, oninput: (e) => { saveLadder({ id, name: e.target.value }); draw(); } })),
      field('Saved for the next rung so far ($)', numberInput(ladder.savings, (savings) => { saveLadder({ id, savings }); draw(); }, { min: 0 }))),
    h('div', { class: 'plan-climb' }, top, list,
      ladder.rungs.length ? h('div', { class: 'plan-ground muted small' }, 'Drag ⠿ to move a rung. Tap anything on it to change it.')
        : h('div', { class: 'plan-empty' }, h('p', { class: 'muted' }, 'Add your first rung below, or start from an example and make it yours.'),
          h('button', { class: 'btn', onclick: () => add(...EXAMPLE.map((name) => ({ name }))) }, `Use the example: ${EXAMPLE.join(' → ')}`))),
    h('section', { class: 'plan-section plan-tray' }, h('h3', {}, 'Add a rung to the top'),
      spare.length ? h('div', { class: 'row wrap' }, ...spare.map((x) => h('button', { class: 'btn', onclick: () => add(fromItem(x)) }, itemLabel(x)))) : null,
      h('form', { class: 'plan-jot', onsubmit: addText }, text, h('button', { class: 'btn' }, 'Add'))),
    h('button', { class: 'btn ghost danger plan-start', onclick: () => { if (confirm(`Delete the ladder to “${fresh().name.trim() || 'The big goal'}”? Your goals and ideas are kept.`)) ladders.remove(id); } }, 'Delete ladder'),
  ];
}

// What it takes to get to a rung from the one below.
function climbText(s) {
  if (s.place !== 'above') return null;
  if (s.stuck === 'cost') return 'Add what it costs to start';
  if (s.stuck === 'flow') return 'Nothing coming in below to save for this yet';
  if (s.stuck) return 'Depends on the rungs below';
  if (!rungCost(s.rung)) return `Nothing to save up, start ${s.months ? monthName(s.months) : 'now'}`;
  if (!s.wait) return s.months ? `Already covered by then (${monthName(s.months)})` : 'You have enough saved to start this now';
  return `Save ${money(s.saving)} a month for ${span(s.wait)} (${monthName(s.months)})`;
}

function rungRow(ctx, fresh, s, most) {
  const { rung } = s;
  const name = rungName(rung);
  const why = climbText(s);
  const handle = h('button', { class: 'plan-handle', 'aria-label': `Move ${name}: drag, or press the up and down arrow keys`, title: 'Drag to move' }, '⠿');
  const ended = fresh().rungs.flatMap((r) => r.things).filter((t) => s.ended.includes(t.id));
  const thing = (t) => h('button', { class: 'plan-thing', onclick: () => editThing(ctx, fresh, t.id) },
    h('strong', {}, thingName(t)),
    h('span', { class: 'small' }, [t.cost ? `${money(t.cost)} to start` : null, t.monthly == null ? 'Tap to add numbers' : `adds ${money(t.monthly)} a month`].filter(Boolean).join(' · ')));
  const li = h('li', { class: `plan-rung ${s.place}`, 'data-rung': rung.id },
    h('div', { class: 'plan-step' },
      handle,
      h('div', { class: 'plan-rung-body' },
        s.place === 'here' ? h('span', { class: 'plan-here' }, 'You’re here') : s.place === 'below' ? h('span', { class: 'plan-good small' }, '✓ Climbed') : null,
        h('div', { class: 'plan-things' }, ...rung.things.map(thing)),
        ended.length ? h('span', { class: 'small' }, `Stops here: ${ended.map(thingName).join(', ')}`) : null,
        h('span', { class: 'plan-flow' }, h('span', { class: 'plan-flow-bar', style: `width:${(Math.max(0, s.flow) / most) * 100}%` })),
        h('span', { class: 'muted small' }, `${money(s.flow)} a month coming in from here`),
        h('div', { class: 'plan-rung-tools' },
          h('button', { class: 'link-btn', 'aria-label': `Add something alongside ${name}`, onclick: () => addAlongside(ctx, fresh, rung.id) }, '＋ Add alongside'),
          h('button', { class: 'link-btn', 'aria-label': `Options for the rung with ${name}`, onclick: () => editRung(ctx, fresh, rung.id) }, 'Rung options')))),
    why ? h('div', { class: 'plan-why small' }, `↑ ${why}`) : null);
  drag(handle, li, fresh);
  return li;
}

// Drag a rung by its handle (mouse or touch), or move it with the arrow keys.
function drag(handle, li, fresh) {
  const rows = () => [...li.parentElement.children];
  const keep = () => {
    const now = fresh();
    const order = rows().map((el) => el.dataset.rung).reverse(); // the screen runs top first
    const rungs = [...now.rungs].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    if (rungs.some((r, i) => r !== now.rungs[i])) saveLadder({ id: now.id, rungs });
  };
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const list = li.parentElement;
    handle.setPointerCapture(e.pointerId);
    li.classList.add('dragging');
    list.classList.add('moving');
    const move = (ev) => {
      // The neighbors step around the rung being held, which stays put in the page (taking
      // it out, even for a moment, would end the drag).
      for (;;) {
        const up = li.previousElementSibling, down = li.nextElementSibling;
        const middle = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
        if (up && ev.clientY < middle(up)) li.after(up);
        else if (down && ev.clientY > middle(down)) li.before(down);
        else break;
      }
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      for (const type of ['pointerup', 'pointercancel']) handle.removeEventListener(type, end);
      li.classList.remove('dragging');
      list.classList.remove('moving');
      if (li.isConnected) keep();
    };
    handle.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel']) handle.addEventListener(type, end);
  });
  handle.addEventListener('keydown', (e) => {
    const other = e.key === 'ArrowUp' ? li.previousElementSibling : e.key === 'ArrowDown' ? li.nextElementSibling : null;
    if (!other) return;
    e.preventDefault();
    const host = li.closest('.plan');
    if (e.key === 'ArrowUp') li.after(other); else li.before(other);
    keep();
    host.querySelector(`[data-rung="${li.dataset.rung}"] .plan-handle`)?.focus();
  });
}

const check = (label, checked, onpick) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked, onchange: (e) => onpick(e.target.checked) }), label);
const closeDialog = (e) => e.target.closest('dialog').close();

// Put something else on the same rung, for things you do at the same time.
function addAlongside(ctx, fresh, rungId) {
  const now = fresh();
  const rung = now.rungs.find((r) => r.id === rungId);
  if (!rung) return;
  const add = (values) => {
    const l = fresh();
    saveLadder({ id: l.id, rungs: l.rungs.map((r) => (r.id === rungId ? { ...r, things: [...r.things, newThing(values)] } : r)) });
  };
  const spare = spareItems(now);
  let name = '';
  dialog(ctx.host, `Alongside ${rungName(rung)}`, [
    field('What else are you doing at the same time?', h('input', { class: 'input', maxLength: 100, placeholder: 'Writing a book…', oninput: (e) => { name = e.target.value; } })),
    spare.length ? h('div', { class: 'plan-field' }, 'Or pick a goal or idea', h('div', { class: 'row wrap' }, ...spare.map((x) => h('button', { type: 'button', class: 'btn', onclick: (e) => { add(fromItem(x)); closeDialog(e); } }, itemLabel(x))))) : null,
  ].filter(Boolean), { submit() { if (!name.trim()) return false; add({ name: name.trim() }); } });
}

// One thing on a rung: its name, its numbers, and which rung it's on.
function editThing(ctx, fresh, thingId) {
  const now = fresh();
  const rung = now.rungs.find((r) => r.things.some((t) => t.id === thingId));
  const thing = rung?.things.find((t) => t.id === thingId);
  if (!thing) return;
  const changes = {};
  const item = thing.itemId && items.get(thing.itemId);
  let where = rung.id;
  const number = (key) => numberInput(thing[key], (v) => { changes[key] = v; });
  // Every rung it could be on, top first, and one of its own if it's sharing.
  const places = [...now.rungs].reverse().map((r) => {
    const others = r.things.filter((t) => t.id !== thingId).map(thingName).join(' + ');
    return [r.id, others ? `With ${others}` : 'On its own'];
  });
  if (rung.things.length > 1) places.unshift(['own', 'On its own, one rung up']);
  dialog(ctx.host, thingName(thing), [
    item ? h('button', { type: 'button', class: 'link-btn plan-start', onclick: (e) => { closeDialog(e); ctx.open(item.id); } }, 'Open its page')
      : field('Name', h('input', { class: 'input', maxLength: 100, value: thing.name, oninput: (e) => { changes.name = e.target.value; } })),
    field('Money it takes to start ($)', number('cost')),
    field('What it adds toward the next rung each month ($)', number('monthly')),
    h('p', { class: 'muted small' }, 'Count only what you can really set aside, after taxes and living costs. Use 0 for something that doesn’t pay yet.'),
    places.length > 1 ? field('Where it goes', h('select', { class: 'input', onchange: (e) => { where = e.target.value; } },
      ...places.map(([value, label]) => h('option', { value, selected: value === where }, label)))) : null,
  ].filter(Boolean), {
    submit() {
      const l = fresh();
      const edited = { ...l, rungs: l.rungs.map((r) => ({ ...r, things: r.things.map((t) => (t.id === thingId ? { ...t, ...changes } : t)) })) };
      saveLadder(where === rung.id ? edited : moveThing(edited, thingId, where === 'own' ? null : where));
    },
    removeLabel: 'Take off the ladder',
    remove: () => saveLadder(removeThing(fresh(), thingId)),
  });
}

// The rung itself: whether you're on it, and what from lower down stops there.
function editRung(ctx, fresh, rungId) {
  const now = fresh();
  const at = now.rungs.findIndex((r) => r.id === rungId);
  if (at < 0) return;
  const rung = now.rungs[at];
  let here = now.here === rungId;
  const stops = new Set(rung.stops);
  // Only what's still going when you get here.
  const earlier = new Set(now.rungs.slice(0, at).flatMap((r) => r.stops));
  const going = now.rungs.slice(0, at).flatMap((r) => r.things).filter((t) => !earlier.has(t.id) || stops.has(t.id));
  dialog(ctx.host, rungName(rung), [
    check('I’m on this rung now', here, (v) => { here = v; }),
    going.length ? h('fieldset', { class: 'plan-stops' }, h('legend', {}, 'What stops when you get here? (Everything else keeps paying.)'),
      ...going.map((t) => check(thingName(t), stops.has(t.id), (v) => { if (v) stops.add(t.id); else stops.delete(t.id); }))) : null,
  ].filter(Boolean), {
    submit() {
      const l = fresh();
      saveLadder({
        id: l.id,
        rungs: l.rungs.map((r) => (r.id === rungId ? { ...r, stops: [...stops] } : r)),
        here: here ? rungId : l.here === rungId ? '' : l.here,
      });
    },
  });
}
