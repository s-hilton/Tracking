// Settings that sync between devices: appearance, the sticky note, and each app's saved
// views, filters, and spreadsheet columns. Same shape as load/save in storage.js:
//
//   const ui = loadSetting('notes:ui', {});
//   saveSetting('notes:ui', { tab: 'all' });
//   onSetting('notes:ui', (value) => …); // when it changes (e.g. from another device)
//
// Stored in the user_settings table, one row per key. Device-only things (window
// positions, which fit one screen, and caches that can be downloaded again) still use
// storage.js.
import { createCollection } from './cloud.js';
import { load, remove } from './storage.js';

const store = createCollection({
  table: 'user_settings',
  key: 'settings',
  toRow: (s) => ({ id: s.id, value: s.value ?? null, updated_at: new Date(s.updated ?? Date.now()).toISOString() }),
  fromRow: (r) => ({ id: r.id, value: r.value, updated: Date.parse(r.updated_at) }),
});

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Settings go in and come out as copies: if an app kept a reference and changed it later,
// the stored value would change with it, and the next save would look like no change.
const copy = (v) => (v == null || typeof v !== 'object' ? v : JSON.parse(JSON.stringify(v)));

// Settings saved before they synced lived in localStorage under the same key: move each
// one over the first time it's asked for.
function adopt(key) {
  if (store.get(key)) return;
  const old = load(key, undefined);
  if (old === undefined) return;
  store.upsert({ id: key, value: old, updated: Date.now() });
  remove(key);
}

export function loadSetting(key, fallback) {
  adopt(key);
  const found = store.get(key);
  return found && found.value != null ? copy(found.value) : fallback;
}

export function saveSetting(key, value) {
  if (same(store.get(key)?.value, value)) return; // unchanged: nothing to upload
  store.upsert({ id: key, value: copy(value), updated: Date.now() });
}

export function onSetting(key, fn) {
  let last = JSON.stringify(store.get(key)?.value);
  return store.subscribe(() => {
    const now = JSON.stringify(store.get(key)?.value);
    if (now !== last) { last = now; fn(copy(store.get(key)?.value)); }
  });
}
