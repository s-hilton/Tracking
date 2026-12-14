// The graded case: every graded card you have, in one place. That's graded cards (and
// ones out being graded) from every binder, plus the case itself: graded cards you keep
// out of a binder. Add a slab straight to the case with the search box; move any card in
// or out of the case from its editor ("Binder and pocket").
import { h } from '../../ui.js';
import { GRADERS, finishName } from './config.js';
import { binders, gradedSlots, gradedCase, totals, money, signedMoney, saveSlots, slots, placeLabel, gradeValue, CASE_ID } from './data.js';
import { finder } from './finder.js';
import { editSlot, refreshButton } from './binder.js';
import { cardFace } from './parts.js';

const WHERE = { all: 'All', binders: 'In binders', case: 'In the case', out: 'Out being graded' };
const SORTS = { grade: 'Grade', value: 'Value', name: 'Name', where: 'Where it is' };

export function gradedView(ctx) {
  const { state } = ctx;
  const g = (state.graded ??= { where: 'all', grader: '', sort: 'grade' });
  const list = gradedSlots();
  const slabs = list.filter((s) => s.grading === 'graded');
  const t = totals(slabs);
  const out = list.filter((s) => s.grading === 'submitted').length;

  const shown = list.filter((s) => (g.where === 'all'
      || (g.where === 'binders' && s.binderId !== CASE_ID && s.grading === 'graded')
      || (g.where === 'case' && s.binderId === CASE_ID)
      || (g.where === 'out' && s.grading === 'submitted'))
    && (!g.grader || s.grader === g.grader));
  const by = {
    grade: (a, b) => gradeValue(b) - gradeValue(a) || (b.marketPrice ?? 0) - (a.marketPrice ?? 0),
    value: (a, b) => (b.marketPrice ?? 0) - (a.marketPrice ?? 0),
    name: (a, b) => a.name.localeCompare(b.name),
    where: () => 0, // already in shelf order
  };
  shown.sort(by[g.sort] ?? by.grade);

  const chip = (on, label, onclick, title = '') => h('button', { class: `ct-chip${on ? ' on' : ''}`, 'aria-pressed': String(on), title, onclick }, label);
  const set = (patch) => { Object.assign(g, patch); ctx.refresh(); };
  const graders = [...new Set(list.map((s) => s.grader).filter(Boolean))].sort((a, b) => GRADERS.indexOf(a) - GRADERS.indexOf(b));
  const stat = (label, value, cls = '') => h('div', { class: `ct-stat ${cls}` }, h('span', {}, label), h('strong', {}, value));

  // The search box adds slabs straight to the case (made the first time).
  const theCase = binders.get(CASE_ID) ?? { id: CASE_ID, kind: 'case', name: 'Graded case', rows: 1, cols: 1, pages: 1 };

  return h('div', { class: 'ct-inside ct-graded', style: '--c:#2b3a4a' },
    h('header', { class: 'ct-head' },
      h('div', { class: 'ct-head-title' },
        h('button', { class: 'ct-btn ghost', onclick: () => ctx.go('room') }, '← Shelves'),
        h('h1', {}, 'Graded cards'),
        h('div', { class: 'ct-head-actions' }, refreshButton(ctx))),
      h('p', { class: 'ct-status', 'aria-live': 'polite' }, ctx.note ?? '')),
    h('div', { class: 'ct-body' },
      h('p', { class: 'ct-dim small' }, 'Every graded card, from your binders and from the case. Add a slab you keep out of a binder with the box below; move any card in or out of the case from its editor.'),
      finder(ctx, theCase, {
        intoCase: true,
        added(cards) {
          gradedCase();
          // A slab: owned and graded from the start. Open the first to fill in its grade.
          saveSlots(cards.map((c) => ({ ...c, owned: true, grading: 'graded' })));
          editSlot(ctx, slots.get(cards[0].id));
        },
      }),
      h('div', { class: 'ct-stats' },
        stat('Slabs', String(slabs.length)),
        stat('Value', money(t.value)),
        stat('Paid (with shipping)', t.paidKnown ? money(t.paid) : '—'),
        t.gain != null ? stat('Gain', signedMoney(t.gain), t.gain >= 0 ? 'up' : 'down') : null,
        stat('Out being graded', String(out))),
      h('div', { class: 'ct-graded-filters' },
        h('div', { class: 'ct-chips', role: 'group', 'aria-label': 'Where' }, ...Object.entries(WHERE).map(([k, label]) => chip(g.where === k, label, () => set({ where: k })))),
        graders.length > 1 ? h('div', { class: 'ct-chips', role: 'group', 'aria-label': 'Grader' },
          chip(!g.grader, 'Any grader', () => set({ grader: '' })),
          ...graders.map((x) => chip(g.grader === x, x, () => set({ grader: g.grader === x ? '' : x })))) : null,
        h('label', { class: 'ct-check ct-push' }, 'Sort by ', h('select', { class: 'ct-input ct-mini', onchange: (e) => set({ sort: e.target.value }) },
          ...Object.entries(SORTS).map(([k, label]) => h('option', { value: k, selected: g.sort === k }, label))))),
      shown.length
        ? h('div', { class: 'ct-slab-grid' }, ...shown.map((s) => slabCard(ctx, s)))
        : h('p', { class: 'ct-empty' }, list.length ? 'Nothing here with these filters.' : 'No graded cards yet. Set a card\'s grading to “Graded” in its editor, or add a slab with the box above.')));
}

// One slab on the stand: the card in its slab, where it lives, and what it's worth.
function slabCard(ctx, s) {
  const b = binders.get(s.binderId);
  const where = s.binderId === CASE_ID ? 'In the case' : `${b?.name ?? '?'} · ${placeLabel(b, s.position)}`;
  const status = s.grading === 'submitted' ? `Out at ${s.grader || 'grading'}` : s.grading === 'raw' ? 'Not graded yet: click to add its grade' : '';
  return h('button', {
    type: 'button', class: `ct-slab-card${s.grading === 'graded' ? '' : ' pending'}`,
    title: `${s.name} · ${s.setName} #${s.collectorNumber} · ${finishName(s.finish)}${s.grader ? ` · ${s.grader} ${s.grade}` : ''} · ${where}`,
    onclick: () => editSlot(ctx, slots.get(s.id)),
  },
  cardFace(s),
  h('span', { class: 'ct-slab-card-name' }, s.name),
  h('span', { class: 'ct-slab-card-set' }, `${s.setCode.toUpperCase()} #${s.collectorNumber}${!['nonfoil', 'normal'].includes(s.finish) ? ` · ${finishName(s.finish)}` : ''}${s.signed ? ' · Signed' : ''}`),
  status ? h('span', { class: 'ct-slab-card-status' }, status) : null,
  h('span', { class: 'ct-slab-card-where' }, where),
  h('span', { class: 'ct-slab-card-price' }, money(s.marketPrice)));
}
