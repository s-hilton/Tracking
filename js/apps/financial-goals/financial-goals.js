// Financial Goals: the year's money goals, and a place to jot down ideas for reaching them
// (businesses to start, jobs to apply for, ways to grow your net worth) and build them out.
// Lives in the Planning folder. Self-contained: this folder + supabase/migrations/*_financial_goals.sql.
//
//   config.js   kinds of ideas, stages, the questions each kind asks, and suggested steps
//   data.js     synced goals and ideas, and the sums done on them
//   goals.js    the year's goals    ideas.js   the ideas, and one idea's page
//   parts.js    fields, dialogs, and progress bars shared by both
import { h, loadStyles } from '../../ui.js';
import { onIntent } from '../../intents.js';
import { loadSetting, saveSetting } from '../../synced.js';
import { KINDS } from './config.js';
import { goals, ideas, dueSteps, staleGoals, changeStep, todayIso, daysSince, planningYear } from './data.js';
import { goalsSection, updateGoal } from './goals.js';
import { ideasSection, ideaPage } from './ideas.js';

loadStyles(new URL('./financial-goals.css', import.meta.url));

const ID = 'financial-goals';
const announce = () => window.dispatchEvent(new Event('badges-changed'));
goals.subscribe(announce);
ideas.subscribe(announce);

export default {
  id: ID,
  name: 'Financial Goals',
  icon: '💰',
  color: '#0f766e',
  size: { w: 880, h: 720 },

  // Red number on the icon: steps due today or overdue.
  badge: () => dueSteps().length,

  // On the sticky note: steps that are due, and goals whose number hasn't been updated in a month.
  todos: () => [
    ...dueSteps().map(({ idea, step }) => {
      const late = daysSince(step.due);
      return {
        id: `fin-step:${step.id}`,
        text: step.text,
        detail: `${idea.name || 'Untitled'}, ${late > 0 ? `${late} day${late === 1 ? '' : 's'} overdue` : 'today'}`,
        tone: late > 0 ? 'overdue' : 'today',
        open: { idea: idea.id },
        done: () => changeStep(idea.id, step.id, { done: todayIso() }),
      };
    }),
    ...staleGoals().map(({ goal, since }) => ({ id: `fin-goal:${goal.id}`, text: `Update your number for ${goal.name}`, detail: `last updated ${daysSince(since)} days ago`, open: { goal: goal.id } })),
  ],

  mount(root) {
    const saved = loadSetting(`${ID}:ui`, {});
    const state = { year: planningYear(), ideaId: null, draft: '', view: saved.view === 'compare' ? 'compare' : 'board', kind: KINDS[saved.kind] ? saved.kind : 'business' };
    const content = h('div', { class: 'fin-content' });
    const host = h('div', { class: 'app fin' }, content);
    root.append(host);

    const ctx = {
      host,
      state,
      render,
      // Show one idea's page, or everything (null).
      open(ideaId) { state.ideaId = ideaId; render(); root.scrollTop = 0; },
    };

    function render() {
      waiting = false;
      const scroll = root.scrollTop;
      const idea = state.ideaId && ideas.get(state.ideaId);
      content.replaceChildren(...(idea ? [ideaPage(ctx, idea)] : [goalsSection(ctx), ideasSection(ctx)]));
      root.scrollTop = scroll;
      saveSetting(`${ID}:ui`, { view: state.view, kind: state.kind });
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
    const offs = [goals.subscribe(changed), ideas.subscribe(changed), onIntent(ID, (intent) => {
      if (ideas.get(intent?.idea)) ctx.open(intent.idea);
      const goal = goals.get(intent?.goal);
      if (goal) { state.year = goal.year; ctx.open(null); updateGoal(ctx, goal); }
    })];
    return () => { offs.forEach((off) => off()); clearTimeout(leaving); };
  },
};
