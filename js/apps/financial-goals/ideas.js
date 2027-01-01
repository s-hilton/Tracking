// Ideas: jot one down, see them all by stage or side by side, and build one out on its page.
import { h } from '../../ui.js';
import { KINDS, STAGES, SECTIONS, STARTERS } from './config.js';
import { ideas, goals, allIdeas, saveIdea, newStep, changeStep, nextStep, sums, money, todayIso } from './data.js';
import { field, choose, numberInput, dueLabel } from './parts.js';

const kindNames = Object.fromEntries(Object.entries(KINDS).map(([key, k]) => [key, `${k.icon} ${k.label}`]));
const nameOf = (x) => x.name.trim() || 'Untitled';
const months = (n) => (n == null ? '—' : n === 1 ? '1 month' : `${n} months`);
const signClass = (v) => (v == null || v === 0 ? '' : v > 0 ? 'fin-good' : 'fin-bad');

// ---- All ideas ------------------------------------------------------------------------
export function ideasSection(ctx) {
  const { state } = ctx;
  const list = allIdeas();
  const text = h('input', { class: 'input', placeholder: 'Jot down an idea…', 'aria-label': 'New idea', maxLength: 100, enterKeyHint: 'done', value: state.draft, oninput: (e) => { state.draft = e.target.value; } });
  const add = (e) => {
    e.preventDefault();
    if (!text.value.trim()) return;
    saveIdea({ name: text.value.trim(), kind: state.kind });
    state.draft = '';
    ctx.render();
    ctx.host.querySelector('.fin-jot input').focus();
  };
  const seg = (key, label) => h('button', { type: 'button', class: state.view === key ? 'on' : '', 'aria-pressed': String(state.view === key), onclick: () => { state.view = key; ctx.render(); } }, label);

  return h('section', { class: 'fin-section' },
    h('div', { class: 'fin-head' }, h('h2', {}, 'Ideas'), list.length ? h('div', { class: 'seg fin-seg' }, seg('board', 'By stage'), seg('compare', 'Compare')) : null),
    h('form', { class: 'fin-jot', onsubmit: add }, text,
      choose('Kind of idea', kindNames, state.kind, (kind) => { state.kind = kind; }),
      h('button', { class: 'btn primary' }, 'Add')),
    !list.length ? h('div', { class: 'fin-empty' },
      h('p', { class: 'muted' }, 'Put down anything: a business to start, a job search, a plan to grow your net worth. Open one to build it out.'),
      h('button', { class: 'btn', onclick: () => STARTERS.forEach((x) => saveIdea({ ...x })) }, `Start with ${STARTERS.length} ideas: ${STARTERS.map((x) => x.name).join(', ')}`))
      : state.view === 'compare' ? compare(ctx, list) : board(ctx, list));
}

const board = (ctx, list) => h('div', { class: 'fin-stages' }, ...Object.entries(STAGES)
  .map(([stage, label]) => [label, list.filter((x) => x.stage === stage)])
  .filter(([, here]) => here.length)
  .map(([label, here]) => h('div', { class: 'fin-stage' },
    h('h3', {}, label, h('span', { class: 'muted' }, ` ${here.length}`)),
    h('div', { class: 'fin-cards' }, ...here.map((x) => ideaCard(ctx, x))))));

function ideaCard(ctx, x) {
  const s = sums(x);
  const next = nextStep(x);
  const done = x.steps.filter((step) => step.done).length;
  return h('button', { class: 'fin-card fin-idea', onclick: () => ctx.open(x.id) },
    h('strong', {}, `${KINDS[x.kind].icon} ${nameOf(x)}`),
    s.gap ? h('span', { class: 'small' }, `${money(s.gap)} still needed`) : null,
    s.monthly != null ? h('span', { class: `small ${signClass(s.monthly)}` }, `${money(s.monthly)} a month`) : null,
    next ? h('span', { class: 'small' }, `Next: ${next.text} `, dueLabel(next.due)) : null,
    h('span', { class: 'muted small' }, x.steps.length ? `${done} of ${x.steps.length} steps done` : 'No steps yet'));
}

const compare = (ctx, list) => h('div', { class: 'fin-table-wrap' }, h('table', { class: 'fin-table' },
  h('thead', {}, h('tr', {}, ...['Idea', 'Stage', 'Still needed', 'Per month', 'First year', 'Pays for itself in'].map((t) => h('th', { scope: 'col' }, t)))),
  h('tbody', {}, ...list.map((x) => {
    const s = sums(x);
    return h('tr', {},
      h('th', { scope: 'row' }, h('button', { class: 'link-btn', onclick: () => ctx.open(x.id) }, nameOf(x))),
      h('td', {}, STAGES[x.stage] ?? x.stage), h('td', {}, money(s.gap)),
      h('td', { class: signClass(s.monthly) }, money(s.monthly)), h('td', { class: signClass(s.yearOne) }, money(s.yearOne)),
      h('td', {}, months(s.payback)));
  }))));

// ---- One idea ---------------------------------------------------------------------------
// Everything on the page saves as you type.
export function ideaPage(ctx, x) {
  const { id } = x;
  const kind = KINDS[x.kind];
  const change = (changes) => saveIdea({ id, ...changes });
  const pick = (key) => (value) => { change({ [key]: value }); ctx.render(); };

  const goalNames = { '': 'None' };
  for (const g of [...goals.all()].sort((a, b) => b.year - a.year)) goalNames[g.id] = `${g.name} (${g.year})`;

  const results = h('div', { class: 'fin-results', role: 'status' });
  const showResults = () => {
    const s = sums(ideas.get(id) ?? x);
    const item = (label, value, cls = '') => h('div', {}, h('span', { class: 'muted small' }, label), h('strong', { class: cls }, value));
    results.replaceChildren(
      ...(kind.numbers.needed ? [item('Still needed', money(s.gap))] : []),
      item('Left each month', money(s.monthly), signClass(s.monthly)),
      item('First year', money(s.yearOne), signClass(s.yearOne)),
      ...(kind.payback ? [item('Pays for itself in', months(s.payback))] : []));
  };
  showResults();

  // The questions for this kind, plus any answered before the kind was changed.
  const asked = [...kind.sections, ...Object.keys(SECTIONS).filter((key) => !kind.sections.includes(key) && x.sections[key]?.trim())];

  return h('div', { class: 'fin-page' },
    h('button', { class: 'link-btn fin-start', onclick: () => ctx.open(null) }, '← All goals and ideas'),
    h('input', { class: 'fin-name', 'aria-label': 'Name', placeholder: 'Untitled', maxLength: 100, value: x.name, oninput: (e) => change({ name: e.target.value }) }),
    h('div', { class: 'fin-grid' },
      field('Kind', choose('Kind', kindNames, x.kind, pick('kind'))),
      field('Stage', choose('Stage', STAGES, x.stage, pick('stage'))),
      field('Helps with goal', choose('Helps with goal', goalNames, goalNames[x.goalId] ? x.goalId : '', pick('goalId')))),
    steps(ctx, x, kind),
    h('section', { class: 'fin-section' }, h('h3', {}, 'The numbers'),
      h('p', { class: 'muted small' }, 'Rough guesses are fine. They make ideas easier to compare.'),
      h('div', { class: 'fin-grid' }, ...Object.entries(kind.numbers).map(([key, label]) =>
        field(`${label} ($)`, numberInput(x[key], (v) => { change({ [key]: v }); showResults(); }, { min: 0 })))),
      results),
    h('section', { class: 'fin-section' }, h('h3', {}, 'Build it out'),
      ...asked.map((key) => field(SECTIONS[key][0], h('textarea', {
        class: 'input', rows: 3, placeholder: SECTIONS[key][1], value: x.sections[key] ?? '',
        oninput: (e) => change({ sections: { ...ideas.get(id)?.sections, [key]: e.target.value } }),
      })))),
    h('button', {
      class: 'btn ghost danger fin-start',
      onclick: () => { if (confirm(`Delete “${nameOf(ideas.get(id) ?? x)}” and everything in it?`)) { ctx.open(null); ideas.remove(id); } },
    }, 'Delete idea'));
}

function steps(ctx, x, kind) {
  const { id } = x;
  const current = () => ideas.get(id)?.steps ?? [];
  const text = h('input', { class: 'input', placeholder: 'Add a step…', 'aria-label': 'New step', enterKeyHint: 'done' });
  const due = h('input', { class: 'input', type: 'date', 'aria-label': 'Due date' });
  const add = (e) => {
    e.preventDefault();
    if (!text.value.trim()) return;
    saveIdea({ id, steps: [...current(), newStep(text.value.trim(), due.value)] });
    ctx.render();
    ctx.host.querySelector('.fin-add-step input').focus();
  };
  const row = (s) => h('li', { class: s.done ? 'done' : '' },
    h('input', { type: 'checkbox', checked: Boolean(s.done), 'aria-label': `Done: ${s.text}`, onchange: (e) => changeStep(id, s.id, { done: e.target.checked ? todayIso() : '' }) }),
    h('input', { class: 'fin-step-text', 'aria-label': 'Step', value: s.text, oninput: (e) => changeStep(id, s.id, { text: e.target.value }) }),
    s.done ? null : dueLabel(s.due),
    // While a year is being typed the browser reports years like 0002, so those are ignored.
    h('input', { class: 'input fin-date', type: 'date', 'aria-label': `Due date for ${s.text}`, value: s.due, onchange: (e) => { if (!e.target.value || e.target.value >= '2000') changeStep(id, s.id, { due: e.target.value }); } }),
    h('button', { class: 'icon-btn', 'aria-label': `Remove ${s.text}`, onclick: () => saveIdea({ id, steps: current().filter((o) => o.id !== s.id) }) }, '✕'));
  const suggest = () => saveIdea({ id, steps: [...current(), ...kind.steps.map((t) => newStep(t))] });

  return h('section', { class: 'fin-section' }, h('h3', {}, 'Steps'),
    x.steps.length ? h('ul', { class: 'fin-steps' }, ...x.steps.map(row))
      : h('p', { class: 'muted small' }, 'What has to happen? Give a step a date, and it shows up on your sticky note that day.'),
    h('form', { class: 'fin-jot fin-add-step', onsubmit: add }, text, due, h('button', { class: 'btn' }, 'Add')),
    x.steps.length ? null : h('button', { class: 'link-btn fin-start', onclick: suggest }, 'Add suggested steps'));
}
