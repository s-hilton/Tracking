// To-dos for the project: add one in a line, give it a date, and tick it off.
import { h } from '../../ui.js';
import { AREAS, STARTER_TASKS } from './config.js';
import { tasks, openTasks, saveTask, setDone, stamp, used, shortDate } from './data.js';
import { view, field, panel, formFor, choose, dueLabel } from './parts.js';

const areas = () => [...new Set([...used(tasks, 'area'), ...AREAS])];

function addStarter(ctx) {
  const now = Date.now();
  tasks.upsertMany(STARTER_TASKS.map(([text, area], i) => stamp({ text, area, due: '', doneOn: '', notes: '', created: now + i })));
  ctx.refresh();
}

export function tasksView(ctx) {
  const { state } = ctx;
  const inUse = used(tasks, 'area');
  if (!inUse.includes(state.area)) state.area = '';
  const here = (t) => !state.area || t.area === state.area;
  const open = openTasks().filter(here);
  const done = tasks.all().filter((t) => t.doneOn && here(t)).sort((a, b) => b.doneOn.localeCompare(a.doneOn) || (b.updated ?? 0) - (a.updated ?? 0));

  const text = h('input', { class: 'input', placeholder: 'Add a to-do…', 'aria-label': 'New to-do', enterKeyHint: 'done' });
  const due = h('input', { class: 'input hall-select', type: 'date', 'aria-label': 'Due' });
  const add = (e) => {
    e.preventDefault();
    if (!text.value.trim()) return;
    saveTask({ text: text.value.trim(), due: due.value, area: state.area });
    ctx.refresh();
    ctx.host.querySelector('.hall-quick-add input')?.focus();
  };

  const row = (t) => h('li', { class: t.doneOn ? 'done' : '' },
    h('input', { type: 'checkbox', checked: Boolean(t.doneOn), 'aria-label': `Done: ${t.text}`, onchange: (e) => setDone(t.id, e.target.checked) }),
    h('button', { class: 'hall-task-text', onclick: () => editTask(ctx, t) },
      h('span', {}, t.text),
      t.notes ? h('span', { class: 'muted small hall-task-notes' }, t.notes) : null),
    t.area ? h('span', { class: 'hall-tag' }, t.area) : null,
    t.doneOn ? h('span', { class: 'muted small' }, shortDate(t.doneOn)) : dueLabel(t.due));

  return view(
    h('form', { class: 'hall-toolbar hall-quick-add', onsubmit: add }, text, due,
      inUse.length ? choose('Area', [['', 'All areas'], ...inUse.map((a) => [a, a])], state.area, (v) => { state.area = v; ctx.refresh(); }) : null,
      h('button', { class: 'btn primary' }, 'Add')),
    open.length ? h('ul', { class: 'hall-tasks' }, ...open.map(row))
      : tasks.all().length ? h('p', { class: 'muted hall-empty' }, 'Nothing left to do here.')
        : h('div', { class: 'hall-welcome' },
          h('p', { class: 'muted' }, 'Nothing here yet. Add your own above, or start from the usual steps for opening a hall. Give a to-do a date, and it shows up on your sticky note that day.'),
          h('button', { class: 'btn', onclick: () => addStarter(ctx) }, 'Add a starter checklist')),
    done.length ? h('details', { class: 'hall-done', open: state.showDone, ontoggle: (e) => { state.showDone = e.target.open; } },
      h('summary', {}, `Done (${done.length})`),
      h('ul', { class: 'hall-tasks' }, ...done.map(row))) : null);
}

export function editTask(ctx, t) {
  const f = formFor(t);
  const what = f.text('text', { required: true });
  panel(ctx, 'Edit to-do', h('div', { class: 'hall-form-grid' },
    field('To do', what, true),
    field('Due', f.date('due')),
    field('Area', f.pick('area', areas())),
    field('Notes', f.area('notes', { rows: 4 }), true)), {
    submit(close) {
      if (!what.value.trim()) return;
      saveTask({ ...f.trimmed(), id: t.id });
      close();
      ctx.refresh();
    },
    remove(close) {
      if (!confirm('Delete this to-do?')) return;
      tasks.remove(t.id);
      close();
      ctx.refresh();
    },
  });
}
