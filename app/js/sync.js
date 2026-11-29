// Quire — keep phone and computer in sync through a private (secret) GitHub Gist.
// Every device keeps its own copy; on each sync the two copies are merged record by record
// (newest edit wins, deletions are remembered), so nothing is lost when both devices change things.
import { S, hooks, applyState } from './store.js';

const KEY = 'quire-sync';
const FILE = 'quire.json';
const DESC = 'Quire sync — private reading journal data';
let cfg = null;
try { cfg = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { cfg = null; }
let busy = false, again = false, timer = 0, applying = false;
const listeners = [];
const persist = () => { try { if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg)); else localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ } };
const emit = (changed = false) => listeners.forEach((f) => f(syncState(), changed));

export const syncState = () => (cfg ? { connected: true, last: cfg.last || 0, error: cfg.error || '', busy } : { connected: false, busy: false });
export const onSync = (fn) => listeners.push(fn);
export const syncToken = () => (cfg ? cfg.token : '');

async function gh(path, { method = 'GET', body, token = cfg && cfg.token } = {}) {
  let r;
  try {
    r = await fetch(`https://api.github.com${path}`, {
      method, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) { throw new Error('Offline — will sync when you are back online.'); }
  if (r.status === 401) throw new Error('GitHub did not accept this code. Make sure it has the “gist” permission and has not expired.');
  if (r.status === 403 || r.status === 429) throw new Error('GitHub is busy right now — will try again shortly.');
  if (!r.ok) throw new Error(`GitHub error ${r.status}`);
  return r.status === 204 ? null : r.json();
}

async function readRemote() {
  const g = await gh(`/gists/${cfg.gistId}`);
  const f = g.files && g.files[FILE];
  if (!f) return null;
  let txt = f.content;
  if (f.truncated) txt = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
  try { return JSON.parse(txt); } catch (e) { return null; }
}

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

export async function syncNow() {
  if (!cfg) return false;
  if (busy) { again = true; return false; }
  busy = true; emit();
  let changed = false;
  try {
    const local = JSON.parse(JSON.stringify(S));
    const remote = await readRemote();
    const merged = remote ? merge(local, remote) : local;
    const fp = fingerprint(merged);
    changed = fp !== fingerprint(local);
    if (changed) { applying = true; await applyState(merged); applying = false; }
    if (!remote || fp !== fingerprint(remote)) {
      await gh(`/gists/${cfg.gistId}`, { method: 'PATCH', body: { files: { [FILE]: { content: JSON.stringify({ app: 'quire', syncedAt: new Date().toISOString(), ...merged }) } } } });
    }
    cfg.last = Date.now(); cfg.error = '';
  } catch (e) {
    if (cfg) cfg.error = e.message;
    throw e;
  } finally {
    busy = false; applying = false; persist(); emit(changed);
    if (again) { again = false; setTimeout(() => syncNow().catch(() => {}), 500); }
  }
  return changed;
}

/** Link this device using a GitHub token with the "gist" permission. */
export async function connect(token) {
  token = String(token || '').trim();
  if (!token) throw new Error('Paste your sync code first.');
  let gistId = '';
  for (let page = 1; page <= 5 && !gistId; page++) {
    const list = await gh(`/gists?per_page=100&page=${page}`, { token });
    const hit = list.find((g) => g.files && g.files[FILE] && String(g.description || '').startsWith('Quire sync'));
    if (hit) gistId = hit.id;
    if (list.length < 100) break;
  }
  if (!gistId) {
    const g = await gh('/gists', { method: 'POST', token, body: { description: DESC, public: false, files: { [FILE]: { content: JSON.stringify({ app: 'quire', ...S }) } } } });
    gistId = g.id;
  }
  cfg = { token, gistId, last: 0, error: '' };
  persist();
  await syncNow();
}
export function disconnect() { cfg = null; persist(); emit(); }

/** Start automatic syncing: on launch, a few seconds after changes, when the app comes back to the foreground, and when the network returns. */
export function initSync() {
  let dirty = false;
  const run = () => { dirty = false; return syncNow().catch(() => {}); };
  // upload quickly after a change (short pause so a burst of edits goes up together)
  hooks.afterSave = () => {
    if (!cfg || applying) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(run, 1200);
  };
  // leaving the app or switching tabs: send pending changes right away; coming back: pull the latest
  document.addEventListener('visibilitychange', () => {
    if (!cfg) return;
    if (document.hidden) { if (dirty) { clearTimeout(timer); run(); } }
    else if (Date.now() - (cfg.last || 0) > 3000) run();
  });
  addEventListener('pageshow', () => { if (cfg && Date.now() - (cfg.last || 0) > 3000) run(); });
  addEventListener('online', () => { if (cfg) run(); });
  // while the app is open, check for changes from the other device every 30 seconds
  setInterval(() => { if (cfg && !document.hidden) run(); }, 30000);
  if (cfg) run();
}

/** QR code (SVG) for linking another device. Loaded on demand. */
export async function qrSvg(text) {
  if (!window.qrcode) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
      s.onload = res; s.onerror = () => rej(new Error('Could not load the QR generator (offline?).'));
      document.head.appendChild(s);
    });
  }
  const q = window.qrcode(0, 'M');
  q.addData(text); q.make();
  return q.createSvgTag(5, 2);
}
