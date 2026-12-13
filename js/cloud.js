// Supabase backend: client, sign-in, and offline-first synced collections.
// If js/config.js is empty everything still works, just stored on this device only.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { load, save, remove, bigLoad, bigSave, bigRemove } from './storage.js';

const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/+esm';

let clientPromise = null;
let user = null;
let lastUserId = null; // the account last signed in here (kept after a sign-out, for unsynced changes)
let status = { state: 'local', message: '' }; // local | signed-out | syncing | synced | error

export const isConfigured = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const currentUser = () => user;
export const syncStatus = () => status;

function setStatus(state, message = '') {
  status = { state, message };
  window.dispatchEvent(new Event('sync-status'));
}

export function getClient() {
  if (!isConfigured()) return Promise.resolve(null);
  clientPromise ??= import(SUPABASE_JS)
    .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    }))
    .catch((err) => {
      clientPromise = null; // probably offline; try again later
      setStatus('error', 'Could not reach Supabase');
      console.warn(err);
      return null;
    });
  return clientPromise;
}

// Saving on this device failed (browser storage full): say so instead of failing silently.
let deviceFull = null;
window.addEventListener('storage-full', () => {
  deviceFull = 'This device is out of storage space, so some changes may not be kept here. They still upload while you\'re signed in.';
  if (user) report(); else setStatus('error', deviceFull);
});

// Resolves once we know whether someone is signed in (immediately if Supabase isn't configured).
let markAuthReady;
const authReady = new Promise((resolve) => { markAuthReady = resolve; });
export const whenAuthReady = () => authReady;

// True when an app marked `requiresSignIn` should ask for sign-in first.
// Without Supabase configured there is nothing to sign in to, so everything is open.
export const needsSignIn = () => isConfigured() && !user;

// Call once at startup.
export async function initCloud() {
  if (!isConfigured()) { markAuthReady(); return; }
  setStatus('signed-out');
  const client = await getClient();
  if (!client) { markAuthReady(); return; }
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') window.dispatchEvent(new Event('password-recovery'));
    const next = session?.user ?? null;
    if (next?.id !== user?.id) {
      user = next;
      if (user) lastUserId = user.id;
      setStatus(user ? 'synced' : 'signed-out');
      window.dispatchEvent(new Event('auth-changed'));
    }
    markAuthReady();
  });
  // Pick up changes made on other devices when coming back to the app.
  window.addEventListener('online', () => window.dispatchEvent(new Event('sync-now')));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') window.dispatchEvent(new Event('sync-now'));
  });
}

// ---- Auth -------------------------------------------------------------------
// One sign-in for the whole dashboard: every app reads the same session via currentUser().
async function auth() {
  const client = await getClient();
  if (!client) throw new Error('Can\'t reach the sign-in service. Check your connection.');
  return client.auth;
}

const redirectTo = () => location.origin + location.pathname;

export async function signIn(email, password) {
  const { error } = await (await auth()).signInWithPassword({ email, password });
  if (error) throw error;
}

// Returns true if the account still needs its email confirmed before signing in.
export async function signUp(email, password) {
  const { data, error } = await (await auth()).signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
  if (error) throw error;
  return !data.session;
}

export async function sendPasswordReset(email) {
  const { error } = await (await auth()).resetPasswordForEmail(email, { redirectTo: redirectTo() });
  if (error) throw error;
}

export async function updatePassword(password) {
  const { error } = await (await auth()).updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  const client = await getClient();
  await client?.auth.signOut();
}

// ---- Synced collections -------------------------------------------------------
// A list of records kept on this device (so it works offline and loads instantly)
// and mirrored to a Supabase table while signed in. Every table follows the same
// shape: primary key (user_id, id), plus whatever columns the app needs.
//
//   const store = createCollection({
//     table: 'notes', key: 'notes',
//     toRow: (note) => ({ id, title, ... }),   // JS object  -> table row
//     fromRow: (row) => ({ id, title, ... }),  // table row -> JS object
//     order: { column: 'updated_at', ascending: false },
//     big: true,  // optional: keep the device copy in IndexedDB (for thousands of records)
//   });
//
// Local changes are queued in an "outbox" and pushed when online + signed in.
// Safety rules (nothing you've made is ever dropped):
//   - every row is downloaded, page by page (Supabase sends at most 1,000 at a time)
//   - an outbox entry is only cleared once that record has actually been uploaded
//   - signing out keeps changes that haven't uploaded yet (for that account), and
//     uploads them when it signs in here again
//   - several open tabs keep each other up to date instead of overwriting each other
const PAGE_ROWS = 1000;

// Every collection, so the sync dot can say how things stand across the whole dashboard.
const collections = new Set();
// One status for the dashboard: a problem anywhere wins, then anything still uploading.
function report() {
  if (!user) return;
  const list = [...collections];
  const problems = [deviceFull, ...list.map((c) => c.problem())].filter(Boolean);
  const waiting = list.reduce((n, c) => n + c.waiting(), 0);
  if (problems.length) setStatus('error', problems[0]);
  else if (waiting || list.some((c) => c.syncing())) setStatus('syncing', waiting ? `${waiting} change${waiting === 1 ? '' : 's'} waiting to upload` : '');
  else setStatus('synced');
}
// How many changes on this device haven't reached the cloud yet.
export const waitingChanges = () => [...collections].reduce((n, c) => n + c.waiting(), 0);
const UPLOAD_BATCH = 500;
const DELETE_BATCH = 100;

export function createCollection({ table, key, fallback = [], toRow, fromRow, order, big = false }) {
  const outboxKey = `${key}:outbox`;
  const stashKey = (id) => `${key}:unsynced:${id}`;
  const legacy = load(key, null); // big collections used to live in localStorage
  let fromFallback = legacy == null; // still showing the built-in starter data, untouched
  let items = legacy ?? fallback;
  let outbox = load(outboxKey, {}); // id -> { op: 'upsert' | 'delete', v }
  let version = Math.max(0, ...Object.values(outbox).map((e) => e.v || 0));
  let flushTimer = null;
  let retryTimer = null;
  let writeTimer = null;
  let syncing = null;
  const listeners = new Set();
  let problem = null; // why the last sync didn't finish, if it didn't
  const me = { table, waiting: () => (user ? Object.keys(outbox).length : 0), problem: () => (user ? problem : null), syncing: () => Boolean(syncing) };
  collections.add(me);
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`webtop:${key}`) : null;

  // Big collections: read the device copy from IndexedDB (moving it out of localStorage
  // the first time). Everything that touches the cloud waits for this.
  const ready = !big ? Promise.resolve() : (async () => {
    const stored = await bigLoad(key, null);
    if (stored != null) { items = stored; fromFallback = false; } else if (legacy != null) {
      if (await bigSave(key, legacy)) remove(key);
    }
    emit();
  })();

  const emit = () => listeners.forEach((fn) => fn(items));
  const announce = () => channel?.postMessage('changed');

  // Save the device copy. Big collections write to IndexedDB a moment later (one write
  // for a burst of changes).
  function persist() {
    fromFallback = false;
    if (!big) { if (save(key, items)) announce(); return; }
    clearTimeout(writeTimer);
    writeTimer = setTimeout(writeNow, 150);
  }
  async function writeNow() {
    clearTimeout(writeTimer);
    writeTimer = null;
    if (await bigSave(key, items)) announce();
  }

  // The outbox is shared by every tab: merge in entries another tab added before saving.
  function saveOutbox(cleared = new Set()) {
    const stored = load(outboxKey, {});
    for (const [id, entry] of Object.entries(stored)) if (!(id in outbox) && !cleared.has(id)) outbox[id] = entry;
    save(outboxKey, outbox);
  }

  // Another tab changed the data: pick up its copy.
  channel?.addEventListener('message', async () => {
    outbox = { ...load(outboxKey, {}), ...outbox };
    const fresh = big ? await bigLoad(key, null) : load(key, null);
    if (fresh == null) return;
    // Take the other tab's copy, plus anything queued here that it doesn't have yet,
    // so a record waiting to upload is never dropped.
    const there = new Set(fresh.map((i) => i.id));
    const missing = items.filter((i) => !there.has(i.id) && outbox[i.id]?.op === 'upsert');
    items = [...missing, ...fresh.filter((i) => outbox[i.id]?.op !== 'delete')];
    if (missing.length) persist();
    emit();
  });

  function queueAll() {
    items.forEach((item) => { if (!outbox[item.id]) outbox[item.id] = { op: 'upsert', v: ++version }; });
  }

  function queue(ids, op) {
    [].concat(ids).forEach((id) => { outbox[id] = { op, v: ++version }; });
    saveOutbox();
    report();
    clearTimeout(flushTimer);
    flushTimer = setTimeout(() => sync(false), 800);
  }

  // Upload one batch. If the server turns it down because of what's in it (rather than
  // a dropped connection), split it to find the records it won't take, upload the rest,
  // and return the ones that failed. They stay queued and get tried again later.
  async function send(client, rows, budget) {
    const { error } = await client.from(table).upsert(rows, { onConflict: 'user_id,id' });
    if (!error) return [];
    // No code = network trouble; out of budget = every row fails the same way (e.g. a
    // column the table doesn't have yet). Either way, try the whole thing again later.
    if (!error.code || budget.left <= 0) throw error;
    if (rows.length === 1) return [{ id: rows[0].id, error }];
    budget.left -= 2;
    const mid = rows.length >> 1;
    return [...await send(client, rows.slice(0, mid), budget), ...await send(client, rows.slice(mid), budget)];
  }

  async function flush(client) {
    const entries = Object.entries(outbox);
    if (!entries.length) return [];
    const byId = new Map(items.map((item) => [item.id, item]));
    // Only records this tab actually has can be uploaded; others stay queued (another
    // tab, or a reload, will upload them).
    const ups = entries.filter(([id, e]) => e.op === 'upsert' && byId.has(id));
    const dels = entries.filter(([, e]) => e.op === 'delete');
    const failed = [];
    const budget = { left: 40 };
    const done = [];
    const clear = () => {
      // Only clear entries that were sent and weren't changed again while we were uploading.
      const cleared = new Set();
      for (const [id, entry] of done) if (outbox[id]?.v === entry.v) { delete outbox[id]; cleared.add(id); }
      saveOutbox(cleared);
      done.length = 0;
    };
    try {
      for (let i = 0; i < ups.length; i += UPLOAD_BATCH) {
        const batch = ups.slice(i, i + UPLOAD_BATCH);
        const bad = await send(client, batch.map(([id]) => ({ ...toRow(byId.get(id)), user_id: user.id })), budget);
        const badIds = new Set(bad.map((b) => b.id));
        failed.push(...bad);
        done.push(...batch.filter(([id]) => !badIds.has(id)));
        clear(); // progress is kept even if a later batch fails
      }
      for (let i = 0; i < dels.length; i += DELETE_BATCH) {
        const batch = dels.slice(i, i + DELETE_BATCH);
        const { error } = await client.from(table).delete().eq('user_id', user.id).in('id', batch.map(([id]) => id));
        if (error) throw error;
        done.push(...batch);
        clear();
      }
    } finally {
      clear();
    }
    return failed;
  }

  // Download every row, a page at a time: the server hands back at most ~1000 rows per
  // request, and stopping there used to drop everyone's oldest cards. Pages go by id so
  // a row that changes mid-download can't shift the pages; keep going until a page comes
  // back empty, in case the server's page size is smaller than ours.
  async function fetchRemote(client) {
    const rows = [];
    for (;;) {
      const { data, error } = await client.from(table).select('*')
        .order('id', { ascending: true })
        .range(rows.length, rows.length + PAGE_ROWS - 1);
      if (error) throw error;
      if (!data.length) break;
      rows.push(...data);
    }
    if (order) { // then put them in the order the app asked for
      const dir = order.ascending ? 1 : -1;
      const val = (r) => r[order.column] ?? '';
      rows.sort((x, y) => (val(x) < val(y) ? -dir : val(x) > val(y) ? dir : 0));
    }
    return rows.map(fromRow);
  }

  function merge(remote) {
    // Keep local edits that haven't been uploaded yet.
    const pending = items.filter((item) => outbox[item.id]?.op === 'upsert');
    items = [
      ...pending,
      ...remote.filter((r) => !outbox[r.id]),
    ];
    persist();
    emit();
  }

  // Changes this account made here that hadn't uploaded when it was signed out.
  async function restoreStash() {
    const stash = await bigLoad(stashKey(user.id), null);
    if (!stash) return;
    const ids = new Set(stash.items.map((i) => i.id));
    items = [...stash.items, ...items.filter((i) => !ids.has(i.id))];
    for (const [id, entry] of Object.entries(stash.outbox)) outbox[id] = { op: entry.op, v: ++version };
    saveOutbox();
    persist();
    emit();
    await bigRemove(stashKey(user.id));
  }

  // full = also download; otherwise just upload pending changes.
  async function sync(full = true) {
    if (!user) return;
    if (syncing) return syncing;
    syncing = (async () => {
      await ready;
      const client = await getClient();
      if (!client) return;
      try {
        report();
        await restoreStash();
        // First sign-in on this device: upload what was created before signing in.
        // Untouched starter data is never uploaded: the cloud copy is the source of
        // truth, so something you deleted can't come back from another device.
        const marker = `${key}:synced:${user.id}`;
        const firstSync = !load(marker, false);
        if (firstSync && !fromFallback) queueAll();
        const failed = await flush(client);
        if (full || firstSync) merge(await fetchRemote(client));
        save(marker, true);
        clearTimeout(retryTimer);
        problem = null;
        if (failed.length) {
          // Kept on this device and tried again in a few minutes.
          console.warn(`Some ${table} records couldn't upload`, failed);
          problem = `${failed.length} change${failed.length === 1 ? '' : 's'} couldn't upload (${failed[0].error.message}). ${failed.length === 1 ? 'It is' : 'They are'} kept on this device and will be tried again.`;
          retryTimer = setTimeout(() => sync(false), 5 * 60000);
        }
        report();
      } catch (err) {
        console.warn(`Sync failed for ${table}`, err);
        problem = navigator.onLine === false
          ? 'Offline: changes are kept on this device and upload when you\'re back online'
          : `${err.message || 'Sync failed'}. Changes are kept on this device; trying again shortly`;
        report();
        // Try again shortly (e.g. a table that's still being created, or a flaky connection).
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => sync(), 30000);
      }
    })().finally(() => { syncing = null; report(); });
    return syncing;
  }

  window.addEventListener('auth-changed', async () => {
    if (user) {
      sync();
      return;
    }
    // Signed out: forget this account's data on this device, but set aside anything
    // that hadn't uploaded yet, to upload when the same account signs in here again.
    await ready;
    const waiting = Object.entries(outbox);
    if (waiting.length && lastUserId) {
      const byId = new Map(items.map((i) => [i.id, i]));
      await bigSave(stashKey(lastUserId), {
        items: waiting.filter(([id, e]) => e.op === 'upsert' && byId.has(id)).map(([id]) => byId.get(id)),
        outbox: Object.fromEntries(waiting),
      });
    }
    clearTimeout(writeTimer);
    items = fallback;
    fromFallback = true;
    outbox = {};
    remove(key);
    remove(outboxKey);
    if (big) bigRemove(key);
    emit();
  });
  window.addEventListener('sync-now', () => sync());
  window.addEventListener('pagehide', () => {
    if (writeTimer) writeNow();
    if (Object.keys(outbox).length) sync(false);
  });

  return {
    all: () => items,
    get: (id) => items.find((item) => item.id === id),
    // Resolves once the device copy has loaded (big collections load asynchronously).
    ready: () => ready,
    upsert(item) {
      const index = items.findIndex((i) => i.id === item.id);
      if (index === -1) items.unshift(item);
      else items[index] = item;
      persist();
      queue(item.id, 'upsert');
      emit();
    },
    // Add or replace many records at once (one save, one upload), e.g. an import.
    upsertMany(list) {
      if (!list.length) return;
      const byId = new Map(list.map((item) => [item.id, item]));
      const have = new Set(items.map((i) => i.id));
      items = [...list.filter((item) => !have.has(item.id)), ...items.map((i) => byId.get(i.id) ?? i)];
      persist();
      queue(list.map((item) => item.id), 'upsert');
      emit();
    },
    remove(id) {
      items = items.filter((item) => item.id !== id);
      persist();
      queue(id, 'delete');
      emit();
    },
    // fn(items) runs whenever the data changes, here or from the server. Returns an unsubscribe function.
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
