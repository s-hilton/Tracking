// Game Plan: goals for the year, ideas, and a place to think them through, grouped by section
// (Business and career, Money, and any you add). An idea can stand alone, sit under a goal, or
// become a goal. Lives in the Planning folder. Self-contained: this folder +
// supabase/migrations/*_game_plan.sql and *_plan_ladders.sql.
//
//   config.js   starting sections, statuses, and guided questions
//   data.js     synced goals and ideas, sections, and the sums done on them
//   home.js     the main screen    page.js   the page of one goal or idea
//   climb.js    synced ladders, and how long each climb takes    ladder.js   the Ladder view
//   parts.js    fields, dialogs, and progress bars shared by both
import { h, loadStyles } from '../../ui.js';
import { onIntent } from '../../intents.js';
import { loadSetting, saveSetting, onSetting } from '../../synced.js';
import { items, AREAS_KEY, dueSteps, staleGoals, changeStep, nameOf, todayIso, daysSince, planningYear } from './data.js';
import { home } from './home.js';
import { ladders, allLadders, rungName, readyFor } from './climb.js';
import { ladderView } from './ladder.js';
import { itemPage, updateNumber } from './page.js';

loadStyles(new URL('./game-plan.css', import.meta.url));

const announce = () => window.dispatchEvent(new Event('badges-changed'));
items.subscribe(announce);
ladders.subscribe(announce);

const TABS = { plan: 'Goals and ideas', ladder: 'Ladder' };

export default {
  id: 'game-plan',
  name: 'Game Plan',
  icon: '🎯',
  color: '#0f766e',
  size: { w: 820, h: 760 },

  // Red number on the icon: steps due today or overdue.
  badge: () => dueSteps().length,

  // On the sticky note: steps that are due, goals whose number hasn't been updated in a month,
  // and the next rung of a ladder once you've saved enough for it.
  todos: () => [
    ...dueSteps().map(({ item, step }) => {
      const late = daysSince(step.due);
      return {
        id: `plan-step:${step.id}`,
        text: step.text,
        detail: `${nameOf(item)}, ${late > 0 ? `${late} day${late === 1 ? '' : 's'} overdue` : 'today'}`,
        tone: late > 0 ? 'overdue' : 'today',
        open: { item: item.id },
        done: () => changeStep(item.id, step.id, { done: todayIso() }),
      };
    }),
    ...staleGoals().map(({ goal, since }) => ({ id: `plan-goal:${goal.id}`, text: `Update your number for ${nameOf(goal)}`, detail: `last updated ${daysSince(since)} days ago`, open: { item: goal.id, update: true } })),
    ...allLadders().map((l) => ({ l, rung: readyFor(l) })).filter(({ rung }) => rung).map(({ l, rung }) => ({ id: `plan-rung:${rung.id}`, text: `You’ve saved enough to start ${rungName(rung)}`, detail: 'the next rung on your ladder', open: { ladder: l.id } })),
  ],

  mount(root) {
    const saved = loadSetting('game-plan:ui', {});
    const state = { year: planningYear(), itemId: null, tab: TABS[saved.tab] ? saved.tab : 'plan', ladderId: saved.ladderId ?? null };
    const unfolded = new Set(); // which "Done and parked" and "History" lists are open
    const content = h('div', { class: 'plan-content' });
    const host = h('div', { class: 'app plan' }, content);
    root.append(host);

    const ctx = {
      host,
      state,
      drafts: new Map(), // half-typed ideas, kept when the screen redraws
      render,
      // Show one goal or idea, or everything (null).
      open(itemId, naming = false) {
        state.itemId = itemId;
        render();
        root.scrollTop = 0;
        if (naming) content.querySelector('.plan-name')?.focus();
      },
      // A fold-away list that stays open when the screen redraws.
      details: (key, title, ...children) => h('details', { open: unfolded.has(key), ontoggle: (e) => { if (e.target.open) unfolded.add(key); else if (e.target.isConnected) unfolded.delete(key); } },
        h('summary', {}, title), ...children),
    };

    const tabs = () => h('div', { class: 'plan-tabs' }, ...Object.entries(TABS).map(([key, label]) =>
      h('button', { class: state.tab === key ? 'on' : '', 'aria-pressed': String(state.tab === key), onclick: () => { state.tab = key; render(); } }, label)));

    function render() {
      waiting = false;
      const scroll = root.scrollTop;
      const item = state.itemId && items.get(state.itemId);
      content.replaceChildren(...(item ? [itemPage(ctx, item)] : [tabs(), ...(state.tab === 'ladder' ? ladderView(ctx) : home(ctx))]));
      saveSetting('game-plan:ui', { tab: state.tab, ladderId: state.ladderId });
      root.scrollTop = scroll;
    }

    // Data changed, here or on another device. Someone in the middle of a box keeps it:
    // the redraw waits until they leave it, and a moment more so their click still lands.
    let waiting = false;
    let leaving;
    // The same goes for a rung being dragged.
    const typing = () => content.querySelector('.dragging') || content.contains(document.activeElement) && document.activeElement.matches('textarea, select, input:not([type=checkbox])');
    const changed = () => { if (typing()) waiting = true; else render(); };
    content.addEventListener('focusout', () => {
      clearTimeout(leaving);
      leaving = setTimeout(() => { if (waiting && !typing()) render(); }, 300);
    });

    render();
    const offs = [items.subscribe(changed), ladders.subscribe(changed), onSetting(AREAS_KEY, changed), onIntent('game-plan', (intent) => {
      if (ladders.get(intent?.ladder)) { Object.assign(state, { tab: 'ladder', ladderId: intent.ladder }); ctx.open(null); }
      const item = items.get(intent?.item);
      if (!item) return;
      ctx.open(item.id);
      if (intent.update && item.track) updateNumber(ctx, item);
    })];
    return () => { offs.forEach((off) => off()); clearTimeout(leaving); };
  },
};
