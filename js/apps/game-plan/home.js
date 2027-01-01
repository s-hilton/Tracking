// The main screen: a section for each part of life, with the year's goals (and the ideas
// under them), then ideas that stand alone.
import { h } from '../../ui.js';
import { uid } from '../../storage.js';
import { STATUSES, STARTERS } from './config.js';
import { allItems, allGoals, ideasUnder, parentOf, saveItem, areas, saveAreas, isOpen, nameOf, nextStep, currentOf, progress, paceText, amount, sums, money } from './data.js';
import { bar, dialog, dueLabel } from './parts.js';

export function home(ctx) {
  const { state } = ctx;
  const sections = areas();
  const known = new Set(sections.map((a) => a.id));
  const all = allItems();
  // Left behind when a section was removed: still here, under a section of their own.
  if (all.some((x) => !known.has(x.area) && !parentOf(x))) sections.push({ id: '', name: 'Everything else' });
  const areaOf = (x) => (known.has(x.area) ? x.area : '');
  const year = (by) => h('button', { class: 'icon-btn', 'aria-label': by < 0 ? 'Previous year' : 'Next year', onclick: () => { state.year += by; ctx.render(); } }, by < 0 ? '‹' : '›');

  return [
    h('div', { class: 'plan-head' },
      h('div', { class: 'row' }, year(-1), h('h2', {}, String(state.year)), year(1)),
      h('button', { class: 'btn', onclick: () => editAreas(ctx) }, 'Edit sections')),
    all.length ? null : h('div', { class: 'plan-empty' },
      h('p', { class: 'muted' }, 'Jot down anything as an idea. Open it to build it out, put it under a goal, or make it a goal of its own.'),
      h('button', { class: 'btn', onclick: () => STARTERS.forEach((x) => saveItem({ ...x })) }, `Start with ${STARTERS.map((x) => x.name).join(', ')}`)),
    ...sections.map((a) => section(ctx, a, all.filter((x) => areaOf(x) === a.id))),
  ].filter(Boolean);
}

function section(ctx, area, here) {
  const { state } = ctx;
  const goals = here.filter((x) => x.type === 'goal' && x.year === state.year);
  // An idea under a goal from another year stands alone here, so it's never out of sight.
  const ideas = here.filter((x) => x.type === 'idea' && parentOf(x)?.year !== state.year);
  const shown = [...goals.filter((x) => x.status !== 'parked'), ...ideas.filter(isOpen)];
  const away = [...goals.filter((x) => x.status === 'parked'), ...ideas.filter((x) => !isOpen(x))];
  const otherYears = [...new Set(here.filter((x) => x.type === 'goal' && x.year !== state.year).map((x) => x.year))].sort();

  return h('section', { class: 'plan-section', 'aria-label': area.name },
    h('div', { class: 'plan-head' }, h('h3', { class: 'plan-area' }, area.name),
      h('button', { class: 'btn ghost', 'aria-label': `Add a goal to ${area.name}`, onclick: () => ctx.open(saveItem({ type: 'goal', area: area.id, year: state.year }).id, true) }, '＋ Goal')),
    ...shown.map((x) => (x.type === 'goal' ? goalCard(ctx, x) : row(ctx, x))),
    jot(ctx, `Jot down an idea for ${area.name}`, { area: area.id }),
    away.length ? ctx.details(`away:${area.id}`, `Done and parked (${away.length})`, ...away.map((x) => (x.type === 'goal' ? goalCard(ctx, x) : row(ctx, x)))) : null,
    otherYears.length ? h('span', { class: 'muted small' }, 'Goals in other years: ', ...otherYears.flatMap((y, i) => [i ? ', ' : '', h('button', { class: 'link-btn', onclick: () => { state.year = y; ctx.render(); } }, String(y))])) : null);
}

const goalCard = (ctx, g) => h('div', { class: 'plan-goal' }, row(ctx, g),
  ...ideasUnder(g).map((x) => row(ctx, x)));

// Add an idea in one line.
export function jot(ctx, label, where) {
  const key = where.parentId || where.area;
  const box = h('input', { class: 'input', placeholder: 'Jot down an idea…', 'aria-label': label, maxLength: 100, enterKeyHint: 'done', value: ctx.drafts.get(key) ?? '', oninput: (e) => ctx.drafts.set(key, e.target.value) });
  const form = h('form', {
    class: 'plan-jot',
    onsubmit: (e) => {
      e.preventDefault();
      if (!box.value.trim()) return;
      ctx.drafts.delete(key);
      saveItem({ ...where, name: box.value.trim() });
      ctx.render();
      [...ctx.host.querySelectorAll('.plan-jot')].find((f) => f.dataset.jot === key)?.querySelector('input').focus();
    },
  }, box, h('button', { class: 'btn' }, 'Add'));
  form.dataset.jot = key;
  return form;
}

// One goal or idea in a list; opens its page.
export function row(ctx, x) {
  const next = isOpen(x) ? nextStep(x) : null;
  const done = x.steps.filter((s) => s.done).length;
  const parent = parentOf(x);
  const monthly = x.calc ? sums(x.calc).monthly : null;
  const facts = [
    x.track ? paceText(x) : null,
    monthly != null ? `${money(monthly)} a month` : null,
    x.steps.length ? `${done} of ${x.steps.length} step${x.steps.length === 1 ? '' : 's'}` : null,
    parent && parent.year !== ctx.state.year ? `for ${nameOf(parent)} (${parent.year})` : null,
  ].filter(Boolean).join(' · ');
  return h('button', { class: `plan-row ${x.type}${isOpen(x) ? '' : ' closed'}`, onclick: () => ctx.open(x.id) },
    h('span', { class: 'plan-icon', role: 'img', 'aria-label': x.type === 'goal' ? 'Goal' : 'Idea' }, x.type === 'goal' ? '🎯' : '💡'),
    h('span', { class: 'plan-main' },
      h('strong', {}, nameOf(x)),
      x.track?.target != null ? h('span', { class: 'plan-amount' }, `${amount(x.track, currentOf(x.track))} of ${amount(x.track, x.track.target)}`) : null,
      x.track?.target != null ? bar(progress(x.track), nameOf(x)) : null,
      facts ? h('span', { class: 'muted small' }, facts) : null,
      next ? h('span', { class: 'small' }, `Next: ${next.text} `, dueLabel(next.due)) : null),
    x.status !== 'open' ? h('span', { class: `plan-tag ${x.status}` }, STATUSES[x.status] ?? x.status) : null);
}

// Rename, reorder, add, and remove sections.
function editAreas(ctx) {
  let list = areas();
  const box = h('div', { class: 'plan-areas' });
  const draw = (focus) => {
    box.replaceChildren(...list.map((a, i) => h('div', { class: 'row' },
      h('input', { class: 'input', 'aria-label': `Section ${i + 1}`, placeholder: 'Section name', maxLength: 60, value: a.name, oninput: (e) => { a.name = e.target.value; } }),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${a.name || 'section'} up`, disabled: !i, onclick: () => { list.splice(i - 1, 0, ...list.splice(i, 1)); draw(); } }, '↑'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${a.name || 'section'}`, disabled: list.length < 2, onclick: () => { list = list.filter((o) => o !== a); draw(); } }, '✕'))),
    h('button', { type: 'button', class: 'link-btn plan-start', onclick: () => { list.push({ id: uid(), name: '' }); draw(true); } }, '＋ Add a section'));
    if (focus) [...box.querySelectorAll('input')].at(-1).focus();
  };
  draw();
  dialog(ctx.host, 'Edit sections', [box, h('p', { class: 'muted small' }, 'Removing a section keeps what’s in it, under “Everything else”.')], {
    submit() {
      const named = list.map((a) => ({ ...a, name: a.name.trim() })).filter((a) => a.name);
      if (!named.length) return false;
      saveAreas(named);
    },
  });
}

export const goalNames = () => Object.fromEntries([['', 'None, stands alone'], ...allGoals().sort((a, b) => b.year - a.year).map((g) => [g.id, `${nameOf(g)} (${g.year})`])]);
