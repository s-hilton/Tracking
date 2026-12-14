// Move icons around: drag one to a new spot (with a mouse, or press and hold on a phone,
// then drag). Alt + arrow keys move the focused icon too. The order is saved as a setting
// (so it syncs between devices) under the key you give.
//
//   arrange(container, 'desktop:icons');   // container holds .app-icon[data-app] buttons
//   inOrder(apps, 'desktop:icons')          // the apps sorted by the saved order
import { loadSetting, saveSetting } from './synced.js';

const HOLD_MS = 350;   // press and hold this long on a touch screen to pick an icon up
const SLOP = 8;        // pixels a mouse moves before a press becomes a drag

let busy = false;
// True while an icon is being dragged (so the icons aren't redrawn under your finger).
export const arranging = () => busy;

// Apps in the saved order; ones not in it yet keep their usual place after the rest.
export function inOrder(apps, key) {
  const order = loadSetting(key, []);
  const rank = new Map(order.map((id, i) => [id, i]));
  return apps
    .map((app, i) => ({ app, i, r: rank.has(app.id) ? rank.get(app.id) : order.length + i }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.app);
}

export function arrange(container, key) {
  if (container.dataset.arranged) return; // listeners are on the container: once is enough
  container.dataset.arranged = '1';
  let drag = null; // { el, x0, y0, dx, dy, moved, pointerId, hold }

  const icons = () => [...container.querySelectorAll(':scope > .app-icon[data-app]')];
  const keep = () => saveSetting(key, icons().map((el) => el.dataset.app));
  const columnFlow = () => getComputedStyle(container).gridAutoFlow.includes('column');

  function start(e) {
    drag.moved = true;
    busy = true;
    const r = drag.el.getBoundingClientRect();
    drag.ox = e.clientX - r.left; drag.oy = e.clientY - r.top;
    drag.el.classList.add('dragging');
    container.classList.add('arranging');
    drag.el.setPointerCapture?.(drag.pointerId);
    navigator.vibrate?.(10);
  }

  function move(e) {
    const { el } = drag;
    el.style.transform = 'none';
    // Which icon is under the pointer: put the dragged one before or after it.
    const over = document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest?.('.app-icon[data-app]')).find((n) => n && n !== el && n.parentElement === container);
    if (over) {
      const r = over.getBoundingClientRect();
      const after = columnFlow()
        ? (e.clientX > r.right || (e.clientX >= r.left && e.clientY > r.top + r.height / 2))
        : (e.clientY > r.bottom || (e.clientY >= r.top && e.clientX > r.left + r.width / 2));
      const ref = after ? over.nextElementSibling : over;
      if (ref !== el && el.nextElementSibling !== ref) container.insertBefore(el, ref);
    }
    const now = el.getBoundingClientRect();
    el.style.transform = `translate(${e.clientX - drag.ox - now.left}px, ${e.clientY - drag.oy - now.top}px)`;
  }

  function end() {
    if (!drag) return;
    clearTimeout(drag.hold);
    const { el, moved } = drag;
    drag = null;
    if (!moved) return;
    el.classList.remove('dragging');
    el.style.transform = '';
    container.classList.remove('arranging');
    busy = false;
    keep();
    // The press that ended a drag isn't a click: don't open the app.
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
  }

  container.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.app-icon[data-app]');
    if (!el || el.parentElement !== container || e.button > 0) return;
    drag = { el, x0: e.clientX, y0: e.clientY, moved: false, pointerId: e.pointerId, touch: e.pointerType !== 'mouse' };
    if (drag.touch) drag.hold = setTimeout(() => { if (drag && !drag.moved) start(e); }, HOLD_MS);
  });
  container.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved) {
      const far = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > SLOP;
      if (drag.touch) { if (far) { clearTimeout(drag.hold); drag = null; } return; } // a scroll, not a hold
      if (!far) return;
      start(e);
    }
    move(e);
  });
  container.addEventListener('pointerup', end);
  container.addEventListener('pointercancel', end);
  // Once an icon is picked up on a touch screen, the finger moves it instead of scrolling.
  container.addEventListener('touchmove', (e) => { if (drag?.moved) e.preventDefault(); }, { passive: false });
  // Holding an icon shouldn't open the phone's own menu (copy, share …).
  container.addEventListener('contextmenu', (e) => { if (e.target.closest('.app-icon[data-app]')) e.preventDefault(); });

  // Keyboard: Alt + arrows move the focused icon one place.
  container.addEventListener('keydown', (e) => {
    const el = e.target.closest?.('.app-icon[data-app]');
    if (!el || !e.altKey || !e.key.startsWith('Arrow')) return;
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    const sib = back ? el.previousElementSibling : el.nextElementSibling;
    if (!sib?.matches('.app-icon[data-app]')) return;
    e.preventDefault();
    container.insertBefore(el, back ? sib : sib.nextElementSibling);
    el.focus();
    keep();
  });
}
