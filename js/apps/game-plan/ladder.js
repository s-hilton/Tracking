// The Ladder view: put jobs, businesses, and ideas on rungs, where the cash from each one
// pays for the next. Drag rungs to reorder them, and tap one to change its numbers.
import { h } from '../../ui.js';
import { allItems, items, isOpen, nameOf, money } from './data.js';
import { ladders, allLadders, saveLadder, newRung, rungName, climb } from './climb.js';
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

export function ladderView(ctx) {
  const all = allLadders();
  const ladder = ladders.get(ctx.state.ladderId) ?? all[0];
  const create = () => { ctx.state.ladderId = saveLadder({}).id; ctx.render(); };
  if (!ladder) {
    return [h('div', { class: 'plan-empty' },
      h('p', { class: 'muted' }, 'Start at the bottom with what pays you now, like a regular job. Save that income to start the next thing, then use its cash for the one after that, all the way up.'),
      h('button', { class: 'btn primary', onclick: create }, 'Build a ladder'))];
  }
  const { id } = ladder;
  const fresh = () => ladders.get(id) ?? ladder;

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

  const used = new Set(ladder.rungs.map((r) => r.itemId).filter(Boolean));
  const spare = allItems().filter((x) => isOpen(x) && !used.has(x.id));
  const add = (...rungs) => saveLadder({ id, rungs: [...fresh().rungs, ...rungs.map(newRung)] });
  const addItem = (x) => {
    const c = x.calc ?? {};
    const monthly = c.income == null && c.costs == null ? null : (c.income ?? 0) - (c.costs ?? 0);
    add({ itemId: x.id, name: nameOf(x), cost: c.needed ?? null, monthly });
  };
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
      ladder.rungs.length ? h('div', { class: 'plan-ground muted small' }, 'Drag ⠿ to move a rung. Tap one to change it.')
        : h('div', { class: 'plan-empty' }, h('p', { class: 'muted' }, 'Add your first rung below, or start from an example and make it yours.'),
          h('button', { class: 'btn', onclick: () => add(...EXAMPLE.map((name) => ({ name }))) }, `Use the example: ${EXAMPLE.join(' → ')}`))),
    h('section', { class: 'plan-section plan-tray' }, h('h3', {}, 'Add a rung to the top'),
      spare.length ? h('div', { class: 'row wrap' }, ...spare.map((x) => h('button', { class: 'btn', onclick: () => addItem(x) }, `${x.type === 'goal' ? '🎯' : '💡'} ${nameOf(x)}`))) : null,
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
  if (!s.rung.cost) return `Nothing to save up, start ${s.months ? monthName(s.months) : 'now'}`;
  if (!s.wait) return s.months ? `Already covered by then (${monthName(s.months)})` : 'You have enough saved to start this now';
  return `Save ${money(s.saving)} a month for ${span(s.wait)} (${monthName(s.months)})`;
}

function rungRow(ctx, fresh, s, most) {
  const { rung } = s;
  const name = rungName(rung);
  const why = climbText(s);
  const handle = h('button', { class: 'plan-handle', 'aria-label': `Move ${name}: drag, or press the up and down arrow keys`, title: 'Drag to move' }, '⠿');
  const li = h('li', { class: `plan-rung ${s.place}`, 'data-rung': rung.id },
    h('div', { class: 'plan-step' },
      handle,
      h('button', { class: 'plan-rung-body', onclick: () => editRung(ctx, fresh, rung.id) },
        h('span', { class: 'plan-rung-name' }, h('strong', {}, name),
          s.place === 'here' ? h('span', { class: 'plan-here' }, 'You’re here') : s.place === 'below' ? h('span', { class: 'plan-good small' }, '✓ Climbed') : null),
        h('span', { class: 'small' }, [rung.cost ? `${money(rung.cost)} to start` : null, rung.monthly == null ? 'Tap to add numbers' : `adds ${money(rung.monthly)} a month`, rung.replaces ? 'replaces what’s below' : null].filter(Boolean).join(' · ')),
        h('span', { class: 'plan-flow' }, h('span', { class: 'plan-flow-bar', style: `width:${(Math.max(0, s.flow) / most) * 100}%` })),
        h('span', { class: 'muted small' }, `${money(s.flow)} a month coming in from here`))),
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

function editRung(ctx, fresh, rungId) {
  const rung = fresh().rungs.find((r) => r.id === rungId);
  if (!rung) return;
  const changes = {};
  const item = rung.itemId && items.get(rung.itemId);
  let here = fresh().here === rungId;
  const check = (label, checked, onpick) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked, onchange: (e) => onpick(e.target.checked) }), label);
  const number = (key) => numberInput(rung[key], (v) => { changes[key] = v; });
  const close = (e) => e.target.closest('dialog').close();
  dialog(ctx.host, rungName(rung), [
    item ? h('button', { type: 'button', class: 'link-btn plan-start', onclick: (e) => { close(e); ctx.open(item.id); } }, 'Open its page')
      : field('Name', h('input', { class: 'input', maxLength: 100, value: rung.name, oninput: (e) => { changes.name = e.target.value; } })),
    field('Money it takes to start ($)', number('cost')),
    field('What it adds toward the next rung each month ($)', number('monthly')),
    h('p', { class: 'muted small' }, 'Count only what you can really set aside, after taxes and living costs.'),
    check('It replaces everything below it (like leaving the job)', rung.replaces, (v) => { changes.replaces = v; }),
    check('I’m on this rung now', here, (v) => { here = v; }),
  ], {
    submit() {
      const now = fresh();
      saveLadder({
        id: now.id,
        rungs: now.rungs.map((r) => (r.id === rungId ? { ...r, ...changes } : r)),
        here: here ? rungId : now.here === rungId ? '' : now.here,
      });
    },
    removeLabel: 'Take off the ladder',
    remove() {
      const now = fresh();
      // Standing on the rung that's going away: step down to the one below it.
      const below = now.rungs[now.rungs.findIndex((r) => r.id === rungId) - 1]?.id ?? '';
      saveLadder({ id: now.id, rungs: now.rungs.filter((r) => r.id !== rungId), here: now.here === rungId ? below : now.here });
    },
  });
}
