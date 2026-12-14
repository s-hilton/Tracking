import { getApps, getDesktopApps, getApp } from './apps/index.js';
import { createWindowManager } from './wm.js';
import { applyPrefs } from './prefs.js';
import { load, save } from './storage.js';
import { registerPWA } from './pwa.js';
import { initCloud, needsSignIn, whenAuthReady, isConfigured, currentUser, syncStatus } from './cloud.js';
import { initAccount, showSignIn, statusText } from './account.js';
import { h, appIcon, glyph, iconContent } from './ui.js';
import { createStickyNote } from './todos.js';
import { sendIntent } from './intents.js';
import { arrange, arranging, inOrder } from './arrange.js';
import { onSetting } from './synced.js';

applyPrefs();
registerPWA();
initCloud();
initAccount();

const $ = (selector) => document.querySelector(selector);
// Phone layout (one app at a time, full screen): narrow screens, and short touch screens
// such as a phone on its side or an unfolded iPhone Duo in landscape (where Split View
// gives each app half the screen, which is narrow anyway).
const mobileQuery = window.matchMedia('(max-width: 768px), (pointer: coarse) and (max-height: 720px)');

const wm = createWindowManager({
  layer: $('#windows'),
  getApp,
  onChange() {
    renderTaskbar();
    save('session', wm.serialize());
  },
});

// Apps with `requiresSignIn: true` ask for the dashboard sign-in first,
// then open automatically once signed in.
// `intent` (optional) asks the app to show something particular; see js/intents.js.
async function openApp(appId, intent) {
  hideOverlays();
  const app = getApp(appId);
  const open = () => { wm.open(appId); if (intent) sendIntent(appId, intent); };
  if (app?.requiresSignIn) {
    await whenAuthReady();
    if (needsSignIn()) {
      showSignIn({ reason: `Sign in to open ${app.name}.`, then: open });
      return;
    }
  }
  open();
}

// Signed out (or never signed in): close apps that need an account.
function closeProtectedApps() {
  if (needsSignIn()) wm.closeWhere((app) => app?.requiresSignIn);
}

// ---- Desktop / home screen icons -------------------------------------------
// Apps can show a number on their icon via `badge()`; a folder shows the total of its apps.
function badgeOf(app) {
  if (!app || needsSignIn()) return 0;
  if (app.contains) return app.contains.reduce((sum, id) => sum + badgeOf(getApp(id)), 0);
  try { return app.badge?.() ?? 0; } catch { return 0; }
}

const icon = (app) => appIcon(app, (id) => openApp(id), { locked: app.requiresSignIn && needsSignIn(), badge: badgeOf(app) });

// Icons go in the order you've dragged them into (synced; see js/arrange.js).
function renderIcons() {
  if (arranging()) return; // not while an icon is under your finger
  $('#icons').replaceChildren(...inOrder(getDesktopApps(), 'desktop:icons').map(icon));
}
arrange($('#icons'), 'desktop:icons');
onSetting('desktop:icons', () => renderIcons()); // moved on another device

// ---- Sticky note: to-dos gathered from every app (see js/todos.js) ---------------
const sticky = createStickyNote({ getApps, openApp });
$('#desktop').prepend(sticky.el);

// ---- Daily reminders ----------------------------------------------------------
// Apps can return a message from `reminder()`; it's shown once a day per app.
let reminderTimer;
function checkReminders() {
  clearTimeout(reminderTimer);
  reminderTimer = setTimeout(() => {
    if (needsSignIn()) return;
    const today = new Date().toDateString();
    for (const app of getApps()) {
      let message = null;
      try { message = app.reminder?.(); } catch { /* ignore */ }
      if (!message || load(`reminder:${app.id}`, '') === today) continue;
      save(`reminder:${app.id}`, today);
      showToast(app, message);
      break; // one at a time
    }
  }, 2000);
}

function showToast(app, message) {
  const toast = h('div', { class: 'toast', role: 'status' },
    h('span', { class: 'toast-icon' }, iconContent(app)),
    h('div', { class: 'toast-text' }, h('strong', {}, app.name), h('span', {}, message)),
    h('button', { class: 'btn primary', onclick: () => { toast.remove(); openApp(app.id); } }, 'Open'),
    h('button', { class: 'icon-btn', 'aria-label': 'Dismiss', onclick: () => toast.remove() }, '✕'));
  document.body.append(toast);
}

// ---- Taskbar ---------------------------------------------------------------
function renderTaskbar() {
  const open = wm.list();
  $('#task-list').replaceChildren(...open.map((w) =>
    h('button', {
      class: `task${w.active ? ' active' : ''}${w.minimized ? ' minimized' : ''}`,
      title: w.app.name,
      onclick: () => wm.toggle(w.id),
    },
    h('span', { class: 'task-icon' }, iconContent(w.app)),
    h('span', { class: 'task-name' }, w.app.name)),
  ));
  for (const count of [$('#switcher-count'), $('#controls-count')]) {
    count.hidden = open.length === 0;
    count.textContent = open.length;
  }
  if (!$('#switcher').hidden) renderSwitcher();
}

function tickClock() {
  const now = new Date();
  $('#tb-clock').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('#tb-clock').dateTime = now.toISOString();
}

// ---- Launcher (all apps) ---------------------------------------------------
function renderLauncher() {
  const query = $('#launcher-search').value.trim().toLowerCase();
  const apps = getDesktopApps().filter((app) => app.name.toLowerCase().includes(query));
  $('#launcher-grid').replaceChildren(
    ...(apps.length ? apps.map(icon) : [h('p', { class: 'muted' }, 'No apps found')]),
  );
}

function toggleLauncher() {
  const launcher = $('#launcher');
  const show = launcher.hidden;
  hideOverlays();
  launcher.hidden = !show;
  if (show) {
    $('#launcher-search').value = '';
    renderLauncher();
    if (!mobileQuery.matches) $('#launcher-search').focus();
  }
}

// ---- Switcher (open apps, mainly for phones) -------------------------------
function renderSwitcher() {
  const open = wm.list();
  $('#switcher-list').replaceChildren(...(open.length
    ? open.map((w) => h('div', { class: 'switch-card' },
      h('button', { class: 'switch-open', onclick: () => { hideOverlays(); wm.focus(w.id); } },
        glyph(w.app),
        h('span', {}, w.app.name)),
      h('button', { class: 'switch-close', 'aria-label': `Close ${w.app.name}`, onclick: () => wm.close(w.id) }, '✕')))
    : [h('p', { class: 'muted' }, 'No open apps')]));
}

function toggleSwitcher() {
  const switcher = $('#switcher');
  const show = switcher.hidden;
  hideOverlays();
  switcher.hidden = !show;
  if (show) renderSwitcher();
}

function hideOverlays() {
  $('#launcher').hidden = true;
  $('#switcher').hidden = true;
  $('#controls').hidden = true;
  $('#btn-controls').setAttribute('aria-expanded', 'false');
}

// ---- Screen height ------------------------------------------------------------
// iOS can keep an old, shorter page size after the iPhone Duo unfolds or turns, which leaves a
// band at the bottom of the screen that the dashboard never fills. When the dashboard runs as an
// installed app (full screen), --app-h is the real height of the screen; otherwise it's the
// page's own height. The phone layout sizes itself from it.
const fullScreen = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
function fitHeight() {
  const page = Math.max(innerHeight, window.visualViewport?.height ?? 0, document.documentElement.clientHeight);
  let height = page;
  if (fullScreen() && screen.width && screen.height) {
    const sideways = innerWidth > innerHeight;
    const real = sideways ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    // Only a modest shortfall is the stale size; anything bigger means the screen numbers
    // describe something else (an external display, Split View), so the page's height wins.
    if (real > page && real - page <= 160) height = real;
  }
  // Only when it changes: setting it restyles the whole page, which is slow with a full binder.
  const value = `${Math.round(height)}px`;
  if (value !== appHeight) { appHeight = value; document.documentElement.style.setProperty('--app-h', value); }
}
let appHeight = '';
fitHeight();
window.addEventListener('orientationchange', () => setTimeout(fitHeight, 300));

// ---- iPhone Duo: a status column and one Controls button ---------------------------
// Some phones keep a column down the right edge for the time and status icons (the iPhone Duo,
// or a phone on its side with the notch on the right): the right safe area. There, the phone
// layout runs edge to edge with no top bar or taskbar, and one Controls button at the foot of
// that column opens Home, All apps, Open apps, and the account. A hidden probe measures the
// column (CSS: --safe-right-probe), since CSS can't ask about safe areas in a media query.
const sideProbe = h('div', { class: 'side-probe', 'aria-hidden': 'true' });
document.body.append(sideProbe);
const hasSideColumn = () => mobileQuery.matches && sideProbe.offsetWidth > 0;

function menuRow(label, iconPath, onclick, { danger = false, extra = null } = {}) {
  return h('button', { class: `controls-row${danger ? ' danger' : ''}`, role: 'menuitem', onclick: () => { hideOverlays(); onclick(); } },
    h('span', { class: 'controls-icon', 'aria-hidden': 'true', innerHTML: `<svg viewBox="0 0 24 24">${iconPath}</svg>` }),
    h('span', { class: 'controls-label' }, label),
    extra);
}
function renderControls() {
  const open = wm.list().length;
  const user = isConfigured() ? currentUser() : null;
  const account = !isConfigured()
    ? h('div', { class: 'controls-account' }, h('span', { class: 'controls-label muted' }, 'On this device only'))
    : user
      ? h('div', { class: 'controls-account' },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, user.email[0].toUpperCase()),
        h('span', { class: 'controls-who' }, h('span', {}, user.email), h('span', { class: 'muted' }, h('span', { class: `sync-dot ${syncStatus().state}` }), ' ', statusText())))
      : null;
  $('#controls').replaceChildren(...[
    account,
    menuRow('Home', '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/>', () => $('#btn-home').click()),
    menuRow('All apps', '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>', () => toggleLauncher()),
    menuRow('Open apps', '<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/>', () => toggleSwitcher(),
      { extra: open ? h('span', { class: 'controls-count' }, String(open)) : null }),
    isConfigured() && !user
      ? menuRow('Sign in', '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l4 4-4 4M14 12H4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>', () => showSignIn())
      : null,
    user
      ? menuRow('Sign out', '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M14 8l4 4-4 4M18 12H9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>', () => $('#btn-signout').click(), { danger: true })
      : null,
  ].filter(Boolean));
}
function toggleControls() {
  const menu = $('#controls');
  const show = menu.hidden;
  hideOverlays();
  menu.hidden = !show;
  $('#btn-controls').setAttribute('aria-expanded', String(show));
  if (show) { renderControls(); menu.querySelector('.controls-row')?.focus(); }
}

// ---- Wiring ----------------------------------------------------------------
function syncMode() {
  document.body.classList.toggle('mobile', mobileQuery.matches);
  document.body.classList.toggle('side-status', hasSideColumn());
  wm.fit();
}
// Rotating, folding, and unfolding change the window's size; anything else firing a resize
// (zooming the page, the keyboard) needn't re-lay out everything.
let lastSize = `${innerWidth}x${innerHeight}`;
function onResize() {
  fitHeight();
  const size = `${innerWidth}x${innerHeight}`;
  if (size === lastSize) return;
  lastSize = size;
  syncMode();
}

$('#btn-launcher').addEventListener('click', toggleLauncher);
$('#btn-controls').addEventListener('click', toggleControls);
$('#btn-switcher').addEventListener('click', toggleSwitcher);
$('#btn-home').addEventListener('click', () => { hideOverlays(); wm.minimizeAll(); });
$('#launcher-search').addEventListener('input', renderLauncher);
$('#launcher-search').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('#launcher-grid .app-icon')?.click();
});
$('#switcher').addEventListener('click', (event) => { if (event.target === event.currentTarget) hideOverlays(); });
$('#desktop').addEventListener('pointerdown', hideOverlays);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hideOverlays(); });

mobileQuery.addEventListener('change', syncMode);
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(syncMode, 300));
window.addEventListener('auth-changed', () => {
  closeProtectedApps();
  renderIcons(); // lock badges
});
let iconsTimer;
window.addEventListener('badges-changed', () => {
  clearTimeout(iconsTimer);
  iconsTimer = setTimeout(renderIcons, 200);
  checkReminders();
});
window.addEventListener('apps-changed', () => {
  renderIcons();
  renderLauncher();
  wm.prune();
});

syncMode();
renderIcons();
tickClock();
setInterval(tickClock, 10_000);

// Restore the windows that were open last time.
for (const saved of load('session', [])) wm.open(saved.appId, saved);
renderTaskbar();
whenAuthReady().then(() => { closeProtectedApps(); renderIcons(); checkReminders(); sticky.refresh(); });
