// The year's goals: each is a number to reach, with how far along it is.
import { h } from '../../ui.js';
import { goals, goalsFor, allIdeas, saveGoal, checkIn, currentOf, reached, progress, monthsLeft, amount, shortDate } from './data.js';
import { field, choose, numberInput, bar, dialog } from './parts.js';

export function goalsSection(ctx) {
  const { state } = ctx;
  const list = goalsFor(state.year);
  const year = (by) => h('button', { class: 'icon-btn', 'aria-label': by < 0 ? 'Previous year' : 'Next year', onclick: () => { state.year += by; ctx.render(); } }, by < 0 ? '‹' : '›');
  return h('section', { class: 'fin-section' },
    h('div', { class: 'fin-head' },
      h('div', { class: 'row' }, year(-1), h('h2', {}, `${state.year} goals`), year(1)),
      h('button', { class: 'btn', onclick: () => editGoal(ctx) }, '＋ Goal')),
    list.length ? h('div', { class: 'fin-cards' }, ...list.map((g) => goalCard(ctx, g)))
      : h('p', { class: 'muted' }, `No goals for ${state.year} yet. Add a number to aim for, like net worth, money saved, or funding raised.`));
}

function goalCard(ctx, g) {
  const now = currentOf(g);
  const left = Math.abs(g.target - now);
  const months = monthsLeft(g.year);
  const pace = reached(g) ? '🎉 Reached!'
    : months ? `${amount(g, left)} to go, about ${amount(g, left / months)} a month` : `Ended ${amount(g, left)} short`;
  const helpers = allIdeas().filter((x) => x.goalId === g.id);
  return h('article', { class: 'fin-card' },
    h('div', { class: 'fin-head' },
      h('strong', {}, g.name),
      h('button', { class: 'link-btn', 'aria-label': `Edit ${g.name}`, onclick: () => editGoal(ctx, g) }, 'Edit')),
    h('div', { class: 'fin-big' }, amount(g, now), h('span', { class: 'muted' }, ` of ${amount(g, g.target)}`)),
    bar(progress(g), g.name),
    h('span', { class: 'muted small' }, pace),
    helpers.length ? h('span', { class: 'small' }, 'Helped by ', ...helpers.flatMap((x, i) => [i ? ', ' : '', h('button', { class: 'link-btn', onclick: () => ctx.open(x.id) }, x.name || 'Untitled')])) : null,
    h('button', { class: 'btn fin-start', onclick: () => updateGoal(ctx, g) }, 'Update number'));
}

export function updateGoal(ctx, g) {
  let value = currentOf(g);
  const last = g.checkins.at(-1);
  dialog(ctx.host, `Update ${g.name}`, [
    field('Where it stands today', numberInput(value, (v) => { value = v; }, { required: true })),
    h('p', { class: 'muted small' }, last ? `Last updated ${shortDate(last.on)}: ${amount(g, last.value)}` : `Started at ${amount(g, g.start)}`),
  ], { submit: () => { if (value == null) return false; checkIn(g.id, value); } });
}

function editGoal(ctx, g) {
  const v = { name: '', year: ctx.state.year, unit: 'money', start: 0, target: null, notes: '', ...g };
  const changes = {};
  const set = (key) => (value) => { v[key] = value; changes[key] = value; };
  const history = g?.checkins.length ? h('details', { class: 'wide' },
    h('summary', {}, `History (${g.checkins.length})`),
    h('ul', { class: 'fin-history' }, ...[...g.checkins].reverse().map((c) => h('li', {}, h('span', {}, shortDate(c.on)), h('span', {}, amount(g, c.value)),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${shortDate(c.on)}`, onclick: (e) => {
        const fresh = goals.get(g.id);
        if (fresh) saveGoal({ id: g.id, checkins: fresh.checkins.filter((x) => x.on !== c.on) });
        e.target.closest('li').remove();
      } }, '✕'))))) : null;
  dialog(ctx.host, g ? 'Edit goal' : 'Add a goal', [
    h('div', { class: 'fin-grid' },
      field('Goal', h('input', { class: 'input', required: true, maxLength: 80, placeholder: 'Net worth, emergency fund, funding raised…', value: v.name, oninput: (e) => set('name')(e.target.value) }), true),
      field('Starting at', numberInput(v.start, set('start'), { required: true })),
      field('Get to', numberInput(v.target, set('target'), { required: true })),
      field('Measured in', choose('Measured in', { money: 'Dollars', count: 'A count' }, v.unit, set('unit'))),
      field('Year', numberInput(v.year, set('year'), { required: true, min: 2000, max: 2100, step: 1 })),
      field('Notes', h('textarea', { class: 'input', rows: 3, value: v.notes, oninput: (e) => set('notes')(e.target.value) }), true),
      history),
  ], {
    submit() {
      if (!v.name.trim()) return false;
      saveGoal(g ? { ...changes, id: g.id } : v);
      ctx.state.year = v.year;
      ctx.render();
    },
    remove: g ? () => {
      if (!confirm(`Delete the goal “${g.name}”? Ideas that help with it are kept.`)) return false;
      goals.remove(g.id);
    } : null,
  });
}
