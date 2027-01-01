// Game Plan: goals for the year, ideas, and a place to think them through, grouped by section
// (Business and career, Money, and any you add). An idea can stand alone, sit under a goal, or
// become a goal. Lives in the Planning folder. Self-contained: this folder +
// supabase/migrations/*_game_plan.sql.
//
//   config.js   starting sections, statuses, and guided questions
//   data.js     synced goals and ideas, sections, and the sums done on them
//   home.js     the main screen    page.js   the page of one goal or idea
//   parts.js    fields, dialogs, and progress bars shared by both
import { h, loadStyles } from '../../ui.js';
import { onIntent } from '../../intents.js';
import { onSetting } from '../../synced.js';
import { items, AREAS_KEY, dueSteps, staleGoals, changeStep, nameOf, todayIso, daysSince, planningYear } from './data.js';
import { home } from './home.js';
import { itemPage, updateNumber } from './page.js';

loadStyles(new URL('./game-plan.css', import.meta.url));

items.subscribe(() => window.dispatchEvent(new Event('badges-changed')));

export default {
  id: 'game-plan',
  name: 'Game Plan',
  icon: '🎯',
  color: '#0f766e',
  size: { w: 820, h: 760 },

  // Red number on the icon: steps due today or overdue.
  badge: () => dueSteps().length,

  // On the sticky note: steps that are due, and goals whose number hasn't been updated in a month.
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
  ],

  mount(root) {
    const state = { year: planningYear(), itemId: null };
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

    function render() {
      waiting = false;
      const scroll = root.scrollTop;
      const item = state.itemId && items.get(state.itemId);
      content.replaceChildren(...(item ? [itemPage(ctx, item)] : home(ctx)));
      root.scrollTop = scroll;
    }

    // Data changed, here or on another device. Someone in the middle of a box keeps it:
    // the redraw waits until they leave it, and a moment more so their click still lands.
    let waiting = false;
    let leaving;
    const typing = () => content.contains(document.activeElement) && document.activeElement.matches('textarea, select, input:not([type=checkbox])');
    const changed = () => { if (typing()) waiting = true; else render(); };
    content.addEventListener('focusout', () => {
      clearTimeout(leaving);
      leaving = setTimeout(() => { if (waiting && !typing()) render(); }, 300);
    });

    render();
    const offs = [items.subscribe(changed), onSetting(AREAS_KEY, changed), onIntent('game-plan', (intent) => {
      const item = items.get(intent?.item);
      if (!item) return;
      ctx.open(item.id);
      if (intent.update && item.track) updateNumber(ctx, item);
    })];
    return () => { offs.forEach((off) => off()); clearTimeout(leaving); };
  },
};
