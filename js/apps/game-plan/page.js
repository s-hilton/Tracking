// The page of one goal or idea. Everything on it saves as you type.
import { h } from '../../ui.js';
import { STATUSES, QUESTIONS, CALC } from './config.js';
import {
  items, areas, saveItem, makeGoal, makeIdea, ideasUnder, parentOf, nameOf, newStep, changeStep, todayIso,
  newTrack, currentOf, progress, paceText, checkIn, amount, shortDate, sums, money,
} from './data.js';
import { field, choose, numberInput, bar, dialog, dueLabel } from './parts.js';
import { row, jot, goalNames } from './home.js';

export function itemPage(ctx, x) {
  const { id } = x;
  const goal = x.type === 'goal';
  const fresh = () => items.get(id) ?? x;
  const change = (changes) => saveItem({ id, ...changes });
  const pick = (key) => (value) => { change({ [key]: value }); ctx.render(); };
  const parent = parentOf(x);

  const sections = Object.fromEntries(areas().map((a) => [a.id, a.name]));
  if (!sections[x.area]) sections[x.area] = 'Everything else';

  const convert = goal
    ? h('button', { class: 'btn', onclick: () => { makeIdea(id); ctx.render(); } }, 'Turn back into an idea')
    : h('button', { class: 'btn primary', onclick: () => { ctx.state.year = makeGoal(id).year; ctx.render(); } }, '🎯 Make it a goal');

  return h('div', { class: 'plan-page' },
    h('div', { class: 'plan-head' },
      h('button', { class: 'link-btn', onclick: () => ctx.open(null) }, '← Game Plan'),
      convert),
    parent ? h('button', { class: 'link-btn plan-start', onclick: () => ctx.open(parent.id) }, `🎯 Part of ${nameOf(parent)}`) : null,
    h('input', { class: 'plan-name', 'aria-label': 'Name', placeholder: goal ? 'Name this goal' : 'Name this idea', maxLength: 100, value: x.name, oninput: (e) => change({ name: e.target.value }) }),
    h('div', { class: 'plan-grid' },
      parent ? null : field('Section', choose('Section', sections, x.area, pick('area'))),
      field('Status', choose('Status', STATUSES, x.status, pick('status'))),
      goal ? field('Year', numberInput(x.year, (v) => { if (v >= 2000 && v <= 2100) { change({ year: Math.round(v) }); ctx.state.year = Math.round(v); } }, { min: 2000, max: 2100, step: 1 }))
        : field('Part of goal', choose('Part of goal', goalNames(), parent ? x.parentId : '', (parentId) => { change({ parentId, area: items.get(parentId)?.area ?? x.area }); ctx.render(); }))),
    x.track ? tracker(ctx, x) : null,
    h('section', { class: 'plan-section' }, h('h3', {}, 'Notes'),
      h('textarea', { class: 'input plan-notes', rows: 5, 'aria-label': 'Notes', placeholder: 'Think out loud…', value: x.notes, oninput: (e) => change({ notes: e.target.value }) })),
    h('section', { class: 'plan-section' }, h('h3', {}, 'Think it through'),
      h('div', { class: 'plan-questions' }, ...Object.entries(QUESTIONS).map(([key, [label, hint]]) => field(label, h('textarea', {
        class: 'input', rows: 2, placeholder: hint, value: x.answers[key] ?? '',
        oninput: (e) => change({ answers: { ...fresh().answers, [key]: e.target.value } }),
      }))))),
    steps(ctx, x),
    goal ? h('section', { class: 'plan-section' }, h('h3', {}, 'Ideas for reaching it'),
      ...ideasUnder(x).map((idea) => row(ctx, idea)),
      jot(ctx, 'Jot down an idea for this goal', { parentId: id, area: x.area })) : null,
    x.calc ? calculator(x, change) : null,
    h('div', { class: 'plan-head' },
      h('div', { class: 'row wrap' },
        x.track ? null : h('button', { class: 'btn', onclick: () => change({ track: newTrack() }) }, '＋ Number to track'),
        x.calc ? null : h('button', { class: 'btn', onclick: () => change({ calc: {} }) }, '＋ Money calculator')),
      h('button', {
        class: 'btn ghost danger',
        onclick: () => {
          const now = fresh();
          const kept = goal && ideasUnder(now).length ? ' The ideas under it are kept.' : '';
          if (confirm(`Delete “${nameOf(now)}” and everything on its page?${kept}`)) { ctx.open(null); items.remove(id); }
        },
      }, 'Delete')));
}

// ---- Number to track -----------------------------------------------------------------------
function tracker(ctx, x) {
  const { id, track: t } = x;
  const change = (changes) => { const now = items.get(id)?.track; if (now) saveItem({ id, track: { ...now, ...changes } }); };
  const big = h('div', { class: 'plan-results-main' });
  const show = () => {
    const now = items.get(id) ?? x;
    const n = now.track ?? t;
    big.replaceChildren(
      h('div', { class: 'plan-big' }, amount(n, currentOf(n)), n.target != null ? h('span', { class: 'muted' }, ` of ${amount(n, n.target)}`) : ''),
      bar(progress(n), nameOf(now)), h('span', { class: 'muted small' }, paceText({ ...now, track: n })));
  };
  show();
  const set = (key) => (v) => { change({ [key]: v }); show(); };
  return h('section', { class: 'plan-section plan-box' },
    h('div', { class: 'plan-head' }, h('h3', {}, 'Number to track'),
      h('button', { class: 'link-btn', onclick: () => { if (!t.checkins.length || confirm('Remove this number and its history?')) saveItem({ id, track: null }); } }, 'Remove')),
    big,
    h('button', { class: 'btn primary plan-start', onclick: () => updateNumber(ctx, items.get(id) ?? x) }, 'Update number'),
    h('div', { class: 'plan-grid' },
      field('Starting at', numberInput(t.start, set('start'))),
      field('Get to', numberInput(t.target, set('target'))),
      field('Measured in', choose('Measured in', { money: 'Dollars', count: 'A count' }, t.unit, (unit) => { change({ unit }); ctx.render(); }))),
    t.checkins.length ? ctx.details(`history:${id}`, `History (${t.checkins.length})`, h('ul', { class: 'plan-history' }, ...[...t.checkins].reverse().map((c) => h('li', {},
      h('span', {}, shortDate(c.on)), h('span', {}, amount(t, c.value)),
      h('button', { class: 'icon-btn', 'aria-label': `Remove ${shortDate(c.on)}`, onclick: () => change({ checkins: (items.get(id)?.track?.checkins ?? []).filter((o) => o.on !== c.on) }) }, '✕'))))) : null);
}

export function updateNumber(ctx, x) {
  const t = x.track;
  let value = currentOf(t);
  const last = t.checkins.at(-1);
  dialog(ctx.host, `Update ${nameOf(x)}`, [
    field('Where it stands today', numberInput(value, (v) => { value = v; }, { required: true })),
    h('p', { class: 'muted small' }, last ? `Last updated ${shortDate(last.on)}: ${amount(t, last.value)}` : `Started at ${amount(t, t.start ?? 0)}`),
  ], { submit: () => { if (value == null) return false; checkIn(x.id, value); } });
}

// ---- Money calculator ------------------------------------------------------------------------
function calculator(x, change) {
  const signClass = (v) => (!v ? '' : v > 0 ? 'plan-good' : 'plan-bad');
  const results = h('div', { class: 'plan-results', role: 'status' });
  const show = () => {
    const s = sums(items.get(x.id)?.calc ?? x.calc);
    const item = (label, value, cls = '') => h('div', {}, h('span', { class: 'muted small' }, label), h('strong', { class: cls }, value));
    results.replaceChildren(
      item('Still needed', money(s.gap)),
      item('Left each month', money(s.monthly), signClass(s.monthly)),
      item('First year', money(s.yearOne), signClass(s.yearOne)),
      item('Pays for itself in', s.payback == null ? '—' : s.payback === 1 ? '1 month' : `${s.payback} months`));
  };
  show();
  return h('section', { class: 'plan-section plan-box' },
    h('div', { class: 'plan-head' }, h('h3', {}, 'Money calculator'),
      h('button', { class: 'link-btn', onclick: () => { if (!Object.values(x.calc).some((v) => v != null) || confirm('Remove the calculator and its numbers?')) change({ calc: null }); } }, 'Remove')),
    h('div', { class: 'plan-grid' }, ...Object.entries(CALC).map(([key, label]) =>
      field(`${label} ($)`, numberInput(x.calc[key], (v) => { change({ calc: { ...items.get(x.id)?.calc, [key]: v } }); show(); }, { min: 0 })))),
    results);
}

// ---- Steps --------------------------------------------------------------------------------
function steps(ctx, x) {
  const { id } = x;
  const current = () => items.get(id)?.steps ?? [];
  const text = h('input', { class: 'input', placeholder: 'Add a step…', 'aria-label': 'New step', enterKeyHint: 'done' });
  const due = h('input', { class: 'input', type: 'date', 'aria-label': 'Due date' });
  const add = (e) => {
    e.preventDefault();
    if (!text.value.trim()) return;
    saveItem({ id, steps: [...current(), newStep(text.value.trim(), due.value)] });
    ctx.render();
    ctx.host.querySelector('.plan-add-step input').focus();
  };
  const line = (s) => h('li', { class: s.done ? 'done' : '' },
    h('input', { type: 'checkbox', checked: Boolean(s.done), 'aria-label': `Done: ${s.text}`, onchange: (e) => changeStep(id, s.id, { done: e.target.checked ? todayIso() : '' }) }),
    h('input', { class: 'plan-step-text', 'aria-label': 'Step', value: s.text, oninput: (e) => changeStep(id, s.id, { text: e.target.value }) }),
    s.done ? null : dueLabel(s.due),
    // While a year is being typed the browser reports years like 0002, so those are ignored.
    h('input', { class: 'input plan-date', type: 'date', 'aria-label': `Due date for ${s.text}`, value: s.due, onchange: (e) => { if (!e.target.value || e.target.value >= '2000') changeStep(id, s.id, { due: e.target.value }); } }),
    h('button', { class: 'icon-btn', 'aria-label': `Remove ${s.text}`, onclick: () => saveItem({ id, steps: current().filter((o) => o.id !== s.id) }) }, '✕'));

  return h('section', { class: 'plan-section' }, h('h3', {}, 'Steps'),
    x.steps.length ? h('ul', { class: 'plan-steps' }, ...x.steps.map(line))
      : h('p', { class: 'muted small' }, 'Give a step a date, and it shows up on your sticky note that day.'),
    h('form', { class: 'plan-jot plan-add-step', onsubmit: add }, text, due, h('button', { class: 'btn' }, 'Add')));
}
