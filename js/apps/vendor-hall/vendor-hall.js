// Vendor Hall: planning a hall of permanent and temporary vendors with plenty of
// seating, a third space to buy, eat, and hang out. Self-contained: this folder +
// supabase/migrations/*_vendor_hall.sql.
//
//   config.js     statuses, categories, features, the starter checklist, timings
//   data.js       synced tables (vendors, locations, activities, tasks, notes) + the plan + what's due
//   parts.js      forms, status pickers, timeline, and "Log contact", shared by the screens
//   overview.js   the plan, progress, and what's coming up
//   vendors.js, locations.js, tasks.js, notes.js   one screen each
//   import.js     add vendors from a spreadsheet (.csv, or pasted rows)
import { h, loadStyles } from '../../ui.js';
import { onIntent } from '../../intents.js';
import { loadSetting, saveSetting, onSetting } from '../../synced.js';
import { STORES, RECORDS, PLAN_KEY, dueBy, quiet, todayIso, daysSince, nameOf, shortTime, completeFollowUp, completeMeeting, setDone } from './data.js';
import { overview } from './overview.js';
import { vendorsView, vendorPage } from './vendors.js';
import { locationsView, locationPage } from './locations.js';
import { tasksView } from './tasks.js';
import { notesView } from './notes.js';

loadStyles(new URL('./vendor-hall.css', import.meta.url));

const TABS = {
  overview: { label: 'Overview', view: overview },
  vendors: { label: 'Vendors', view: vendorsView },
  locations: { label: 'Locations', view: locationsView },
  tasks: { label: 'To-dos', view: tasksView },
  notes: { label: 'Notes', view: notesView },
};
const PAGES = { ...TABS, vendor: { view: vendorPage }, location: { view: locationPage } };

// Which way you like to see things, kept on every device.
const SAVED = { tab: 'overview', status: '', spot: '', category: '', sort: 'updated', vendorView: 'list', locationStatus: '', locationView: 'cards', area: '' };

// Let the dashboard (sticky note, badge) know when anything changes.
let badgeTimer;
const announce = () => { clearTimeout(badgeTimer); badgeTimer = setTimeout(() => window.dispatchEvent(new Event('badges-changed')), 300); };
STORES.forEach((store) => store.subscribe(announce));

const dueNow = () => dueBy(todayIso());

function todoFor({ type, kind, item, date }) {
  const late = daysSince(date);
  const tone = late > 0 ? 'overdue' : 'today';
  const detail = late > 0 ? `${late} day${late === 1 ? '' : 's'} overdue` : 'today';
  if (type === 'task') return { id: `hall-task:${item.id}`, text: item.text, detail, tone, open: { tab: 'tasks' }, done: () => setDone(item.id, true) };
  const open = { [kind]: item.id };
  if (type === 'follow_up') return { id: `hall-follow:${item.id}`, text: `Follow up with ${nameOf(item)}`, detail, tone, open, done: () => completeFollowUp(kind, item.id) };
  return {
    id: `hall-meeting:${item.id}`,
    text: `${kind === 'location' ? 'Tour' : 'Meet with'} ${nameOf(item)}`,
    detail: late > 0 ? `${late} day${late === 1 ? '' : 's'} ago: how did it go?` : ['today', shortTime(item.meetingTime)].filter(Boolean).join(' at '),
    tone,
    open,
    done: () => completeMeeting(kind, item.id),
  };
}

export default {
  id: 'vendor-hall',
  name: 'Vendor Hall',
  icon: '🏪',
  color: '#c2410c',
  size: { w: 1020, h: 700 },

  // Red number on the icon: meetings, tours, follow-ups, and to-dos due today or overdue.
  badge: () => dueNow().length,

  // On the dashboard's sticky note: everything due (tick a follow-up or a meeting and it's
  // logged, with the next follow-up in a week), and conversations that have gone quiet.
  todos: () => [
    ...dueNow().map(todoFor),
    ...quiet().map(({ kind, item, since }) => ({
      id: `hall-quiet:${item.id}`,
      text: `Check in with ${nameOf(item)}`,
      detail: since ? `quiet for ${daysSince(since)} days` : 'no contact logged',
      open: { [kind]: item.id },
    })),
  ],

  reminder: () => {
    const n = dueNow().length;
    return n ? `${n} vendor hall item${n === 1 ? ' is' : 's are'} due.` : null;
  },

  mount(root) {
    const saved = loadSetting('hall:ui', {});
    const state = { ...SAVED, ...saved, query: '', recordId: null, noteId: null, from: 'overview', showDone: false };
    if (!TABS[state.tab]) state.tab = 'overview';
    const app = h('div', { class: 'app hall' });
    const nav = h('nav', { class: 'hall-nav' });
    const content = h('div', { class: 'hall-content' });
    let drawn = null; // the tab on screen

    const ctx = {
      host: app,
      state,
      tabs: TABS,
      // go('vendors'), or go('vendor', { recordId }) for one vendor's page
      go(tab, extra = {}) {
        if (!TABS[tab] && TABS[state.tab]) state.from = state.tab;
        Object.assign(state, extra);
        state.tab = tab;
        drawn = null;
        render();
        content.scrollTop = 0;
      },
      refresh: () => render(),
    };

    function renderNav() {
      const current = TABS[state.tab] ? state.tab : state.from;
      nav.replaceChildren(...Object.entries(TABS).map(([key, tab]) => h('button', {
        class: `hall-tab${current === key ? ' on' : ''}`,
        'aria-current': current === key ? 'page' : null,
        onclick: () => ctx.go(key),
      }, tab.label)));
    }

    let pending = false;
    function render() {
      // Never redraw under an open form; catch up when it closes.
      if (app.querySelector('.hall-overlay')) { pending = true; return; }
      pending = false;
      renderNav();
      const scroll = content.scrollTop;
      if (drawn === state.tab && content.firstChild?.update) content.firstChild.update();
      else content.replaceChildren(PAGES[state.tab].view(ctx));
      drawn = state.tab;
      content.scrollTop = scroll;
      const current = TABS[state.tab] ? state.tab : state.from;
      saveSetting('hall:ui', Object.fromEntries(Object.keys(SAVED).map((key) => [key, key === 'tab' ? current : state[key]])));
    }
    const formClosed = new MutationObserver(() => { if (pending) render(); });
    formClosed.observe(app, { childList: true });

    // Data changed, here or on another device. Someone typing in a box (a search, a new
    // to-do, a date) keeps it: the redraw waits until they leave it.
    const typing = () => {
      const el = document.activeElement;
      return content.contains(el) && !content.firstChild?.update && el.matches('textarea, input:not([type=checkbox])');
    };
    let frame = 0;
    let waiting = false;
    const dataChanged = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (typing()) waiting = true; else render(); });
    };
    // A moment later, so a click that ended the typing still lands on its button.
    let leaving;
    content.addEventListener('focusout', () => {
      clearTimeout(leaving);
      leaving = setTimeout(() => { if (waiting && !typing()) { waiting = false; render(); } }, 300);
    });
    const offs = [...STORES.map((store) => store.subscribe(dataChanged)), onSetting(PLAN_KEY, dataChanged)];

    // Opened from the sticky note: go straight to that vendor, location, or tab.
    offs.push(onIntent('vendor-hall', (intent) => {
      for (const kind of Object.keys(RECORDS)) if (intent?.[kind]) ctx.go(kind, { recordId: intent[kind], from: `${kind}s` });
      if (TABS[intent?.tab]) ctx.go(intent.tab);
    }));

    app.append(nav, content);
    root.append(app);
    render();

    return () => { offs.forEach((off) => off()); formClosed.disconnect(); cancelAnimationFrame(frame); clearTimeout(leaving); };
  },
};
