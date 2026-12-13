// Thin wrapper around localStorage. Everything is namespaced so the app
// can find (and erase) its own data without touching anything else.
const PREFIX = 'webtop:';

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// Returns false when it couldn't be saved (e.g. this browser's storage is full).
export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn('Could not save', key, err);
    window.dispatchEvent(new CustomEvent('storage-full', { detail: { key } }));
    return false;
  }
}

export function remove(key) {
  try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

export async function clearAll() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
  await bigClear();
}

// ---- Big data: IndexedDB --------------------------------------------------------------
// localStorage holds only ~5 MB for the whole dashboard, so large collections (thousands
// of cards) are kept in IndexedDB instead, which has room for far more. Same keys, async.
let dbPromise = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('webtop', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}
async function tx(mode, fn) {
  const store = (await db()).transaction('kv', mode).objectStore('kv');
  return new Promise((resolve, reject) => {
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export const bigLoad = async (key, fallback) => {
  try { const v = await tx('readonly', (s) => s.get(PREFIX + key)); return v === undefined ? fallback : v; } catch { return fallback; }
};
export const bigSave = async (key, value) => {
  try { await tx('readwrite', (s) => s.put(value, PREFIX + key)); return true; } catch (err) {
    console.warn('Could not save', key, err);
    window.dispatchEvent(new CustomEvent('storage-full', { detail: { key } }));
    return false;
  }
};
export const bigRemove = async (key) => { try { await tx('readwrite', (s) => s.delete(PREFIX + key)); } catch { /* ignore */ } };
async function bigClear() { try { await tx('readwrite', (s) => s.clear()); } catch { /* ignore */ } }

// crypto.randomUUID only exists in secure contexts, so keep a fallback
// for testing on a phone over plain http on the local network.
export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
