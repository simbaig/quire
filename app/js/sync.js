// Quire — accounts and sync (Supabase): sign up with email and password, and the library and uploaded
// ebooks follow you to every device. Every device keeps its own copy; on each sync the two copies are
// merged record by record (newest edit wins, deletions are remembered), so nothing is lost when both
// devices change things. Without an account, Quire works fully offline on one device.
import { S, hooks, applyState, getBook, touch } from './store.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { getFile, deleteFile, fileIds } from './files.js';

const BUCKET = 'ebooks';
const TABLE = 'libraries';
const LIB = new URL('../vendor/supabase/supabase.js', import.meta.url).href;
const HOME = () => `${location.origin}${location.pathname}`;

let sb = null, user = null, ready = false;
let busy = false, again = false, timer = 0, applying = false, last = 0, error = '', lastClean = 0;
const listeners = [];
const emit = (changed = false, event = '') => listeners.forEach((f) => f(syncState(), changed, event));

export const configured = () => !!(SUPABASE_URL && SUPABASE_KEY);
export const cloudState = () => ({ configured: configured(), ready, signedIn: !!user, email: user ? user.email : '', busy, last, error });
/** Older name, still used by the home header and the sync indicator. */
export const syncState = () => ({ connected: !!user, busy, last, error, email: user ? user.email : '' });
export const onSync = (fn) => listeners.push(fn);

/* ---------------- Supabase client ---------------- */
function loadLib() {
  if (window.supabase && window.supabase.createClient) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = LIB; s.onload = res; s.onerror = () => rej(new Error('Could not load the sign-in code (offline?).'));
    document.head.appendChild(s);
  });
}

const friendly = (e) => {
  const m = String((e && (e.message || e.error_description || e.msg)) || e || '');
  if (/fetch|network|Failed to fetch|NetworkError/i.test(m)) return new Error('Offline: Quire syncs again when you are back online.');
  if (/Invalid login credentials/i.test(m)) return new Error('That email and password don’t match an account.');
  if (/Email not confirmed/i.test(m)) return new Error('Confirm your email first: open the link Supabase sent you, then sign in.');
  if (/already registered|already exists/i.test(m)) return new Error('There is already an account with this email. Sign in instead.');
  if (/Password should be|weak password/i.test(m)) return new Error('Choose a longer password (at least 8 characters).');
  if (/rate limit|too many/i.test(m)) return new Error('Too many tries for now. Wait a few minutes and try again.');
  if (/JWT|expired|refresh/i.test(m)) return new Error('Your sign-in expired. Sign in again.');
  if (/relation .* does not exist|libraries/i.test(m)) return new Error('The account database is not set up yet (run supabase/setup.sql).');
  return new Error(m || 'Something went wrong.');
};

/* ---------------- sign up, sign in, sign out ---------------- */
export async function signUp(email, password) {
  const { data, error: e } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: HOME() } });
  if (e) throw friendly(e);
  // with email confirmation on, there is no session until the link is opened
  return { needsConfirm: !data.session };
}
export async function signIn(email, password) {
  const { error: e } = await sb.auth.signInWithPassword({ email, password });
  if (e) throw friendly(e);
}
export async function signOut() {
  await sb.auth.signOut().catch(() => {});
  user = null; last = 0; error = '';
  emit();
}
export async function sendReset(email) {
  const { error: e } = await sb.auth.resetPasswordForEmail(email, { redirectTo: HOME() });
  if (e) throw friendly(e);
}
export async function setNewPassword(password) {
  const { error: e } = await sb.auth.updateUser({ password });
  if (e) throw friendly(e);
}

/* ---------------- merging two copies of the library ---------------- */
const DATA_KEYS = ['books', 'sessions', 'bingo', 'shelves', 'challenges', 'deleted', 'settings', 'settingsAt'];
function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}
const fingerprint = (o) => stable(Object.fromEntries(DATA_KEYS.map((k) => [k, o[k]])));

/** Merge two copies of the data. Newest edit of each record wins; deletions are honoured. */
export function merge(a, b) {
  const del = {};
  for (const src of [a.deleted || {}, b.deleted || {}]) for (const [k, v] of Object.entries(src)) del[k] = Math.max(del[k] || 0, v);
  const cutoff = Date.now() - 180 * 864e5;
  for (const k of Object.keys(del)) if (del[k] < cutoff) delete del[k];
  const arr = (xs = [], ys = [], ts = (o) => o.updated || 0) => {
    const m = new Map();
    for (const o of xs) m.set(o.id, o);
    for (const o of ys) { const e = m.get(o.id); m.set(o.id, !e || ts(o) > ts(e) ? o : e); }
    return [...m.values()].filter((o) => !(del[o.id] && del[o.id] >= ts(o)));
  };
  const bingo = { ...(a.bingo || {}) };
  for (const [y, v] of Object.entries(b.bingo || {})) if (!bingo[y] || (v.updated || 0) > (bingo[y].updated || 0)) bingo[y] = v;
  const useB = (b.settingsAt || 0) > (a.settingsAt || 0);
  return {
    ...a,
    books: arr(a.books, b.books).sort((x, y) => String(y.added || '').localeCompare(String(x.added || '')) || (y.updated || 0) - (x.updated || 0)),
    sessions: arr(a.sessions, b.sessions, (o) => o.t || 0),
    shelves: arr(a.shelves, b.shelves),
    challenges: arr(a.challenges, b.challenges),
    bingo, deleted: del,
    settings: useB ? b.settings : a.settings,
    settingsAt: Math.max(a.settingsAt || 0, b.settingsAt || 0),
  };
}

/* ---------------- sync ---------------- */
export async function syncNow() {
  if (!sb || !user) return false;
  if (busy) { again = true; return false; }
  busy = true; emit();
  let changed = false;
  try {
    const local = JSON.parse(JSON.stringify(S));
    const { data: row, error: e1 } = await sb.from(TABLE).select('data').eq('user_id', user.id).maybeSingle();
    if (e1) throw friendly(e1);
    const remote = row && row.data && Array.isArray(row.data.books) ? row.data : null;
    const merged = remote ? merge(local, remote) : local;
    const fp = fingerprint(merged);
    changed = fp !== fingerprint(local);
    if (changed) { applying = true; await applyState(merged); applying = false; }
    if (!remote || fp !== fingerprint(remote)) {
      const { error: e2 } = await sb.from(TABLE).upsert({ user_id: user.id, data: { app: 'quire', ...merged }, updated_at: new Date().toISOString() });
      if (e2) throw friendly(e2);
    }
    last = Date.now(); error = '';
    await syncFiles();
  } catch (e) {
    error = (e && e.message) || 'Sync failed.';
    throw e;
  } finally {
    busy = false; applying = false; emit(changed);
    if (again) { again = false; setTimeout(() => syncNow().catch(() => {}), 500); }
  }
  return changed;
}

/* ---------------- ebook files ---------------- */
const pathOf = (id) => `${user.id}/${id}`;

/** Upload ebooks that are only on this device; tidy files of books deleted anywhere. */
async function syncFiles() {
  const here = new Set(await fileIds().catch(() => []));
  for (const id of here) if (!getBook(id)) await deleteFile(id).catch(() => {});
  for (const b of S.books) {
    if (!b.ebook || b.ebook.cloud || b.ebook.tooBig || b.ebook.local || b.ebook.source === 'folder' || S.settings.uploadEbooks === false || !here.has(b.id)) continue;
    const rec = await getFile(b.id);
    if (!rec) continue;
    const { error: e } = await sb.storage.from(BUCKET).upload(pathOf(b.id), rec.blob, { upsert: true, contentType: rec.type || 'application/octet-stream' });
    if (e) {
      if (/maximum allowed size|too large|413|Payload/i.test(e.message || '')) { b.ebook.tooBig = true; touch(b); continue; }
      throw friendly(e);
    }
    b.ebook.cloud = true; touch(b);
  }
  // remove stored files whose book was deleted (checked at most every 10 minutes)
  if (Date.now() - lastClean > 10 * 60 * 1000) {
    lastClean = Date.now();
    const { data: list } = await sb.storage.from(BUCKET).list(user.id, { limit: 1000 });
    const gone = (list || []).map((o) => o.name).filter((n) => n && !getBook(n));
    if (gone.length) await sb.storage.from(BUCKET).remove(gone.map(pathOf));
  }
}

/** Remove a book's file from the account (the book itself stays). */
export async function removeEbook(id) {
  if (!sb || !user) return;
  await sb.storage.from(BUCKET).remove([pathOf(id)]);
}

/** Download a book's file from the account. */
export async function fetchEbook(b) {
  if (!sb || !user) throw new Error('Sign in to get this book from your account.');
  const { data, error: e } = await sb.storage.from(BUCKET).download(pathOf(b.id));
  if (e || !data) throw new Error('Could not download this book from your account.');
  return data;
}

/* ---------------- start ---------------- */
/** Messages Supabase puts in the address after an email link, e.g. an expired link. */
function linkError() {
  const p = new URLSearchParams(location.search);
  const h = new URLSearchParams(location.hash.replace(/^#\/?/, '').split('?').pop());
  return p.get('error_description') || h.get('error_description') || '';
}
function cleanAddress() {
  if (location.search && /[?&](code|error|error_code|error_description|type)=/.test(location.search)) {
    history.replaceState(null, '', location.pathname + (location.hash && !/error|access_token/.test(location.hash) ? location.hash : '#/'));
  }
}

export async function initSync() {
  try { localStorage.removeItem('quire-sync'); } catch (e) { /* the old GitHub sync is gone */ }
  // drop files of books deleted while this device was offline or signed out
  fileIds().then((ids) => ids.forEach((id) => { if (!getBook(id)) deleteFile(id).catch(() => {}); })).catch(() => {});
  if (!configured()) { ready = true; emit(); return; }
  const hadCode = /[?&]code=/.test(location.search);
  const linkErr = linkError();
  try {
    await loadLib();
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'quire-auth' },
    });
    sb.auth.onAuthStateChange((event, session) => {
      user = session ? session.user : null;
      // never call Supabase from inside this callback: hand off to the next tick
      setTimeout(() => {
        if (event === 'PASSWORD_RECOVERY') emit(false, 'recovery');
        else if (event === 'SIGNED_IN') { emit(false, 'signed-in'); syncNow().catch(() => {}); }
        else if (event === 'SIGNED_OUT') emit(false, 'signed-out');
        else emit();
      }, 0);
    });
    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
  } catch (e) {
    error = friendly(e).message;
  }
  ready = true;
  cleanAddress();
  if (linkErr) emit(false, `link-error:${linkErr}`);
  else if (hadCode && !user) emit(false, 'confirmed');
  else emit();

  // upload quickly after a change (short pause so a burst of edits goes up together)
  let dirty = false;
  const run = () => { dirty = false; return syncNow().catch(() => {}); };
  hooks.afterSave = () => {
    if (!user || applying) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(run, 1200);
  };
  // leaving the app: send pending changes right away; coming back: pull the latest
  document.addEventListener('visibilitychange', () => {
    if (!user) return;
    if (document.hidden) { if (dirty) { clearTimeout(timer); run(); } }
    else if (Date.now() - last > 3000) run();
  });
  addEventListener('online', () => { if (user) run(); });
  setInterval(() => { if (user && !document.hidden) run(); }, 30000);
  if (user) run();
}
