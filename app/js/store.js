// Quire — data store. One document kept in IndexedDB (falls back to localStorage).

export const DEFAULT_GENRES = ['Fantasy', 'Romantasy', 'Romance', 'Mystery', 'Thriller', 'Sci-Fi', 'Horror', 'Historical', 'Literary', 'Contemporary', 'Classics', 'Young Adult', 'Non-fiction', 'Memoir', 'Self-help', 'Poetry'];
export const DEFAULT_FORMATS = ['Paperback', 'Hardcover', 'eBook', 'Audiobook'];
export const DEFAULT_SOURCES = ['Bought', 'Library', 'Borrowed', 'Gift', 'Kindle Unlimited', 'ARC'];
export const MOODS = ['adventurous', 'challenging', 'cozy', 'dark', 'emotional', 'funny', 'hopeful', 'informative', 'inspiring', 'lighthearted', 'mysterious', 'reflective', 'relaxing', 'romantic', 'sad', 'tense'];
export const PACES = ['slow', 'medium', 'fast'];
export const REACTIONS = ['😍', '🥹', '😭', '🤯', '😂', '😱', '🔥', '😴'];
export const STATUSES = [
  { id: 'reading', label: 'Reading' },
  { id: 'tbr', label: 'Up next' },
  { id: 'finished', label: 'Finished' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'paused', label: 'Paused' },
  { id: 'dnf', label: 'DNF' },
];
export const statusLabel = (id) => (STATUSES.find((s) => s.id === id) || {}).label || id;

/* ---------------- dates ---------------- */
export const pad = (n) => String(n).padStart(2, '0');
export const dstr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => dstr();
export const pdate = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const addDays = (s, n) => { const d = pdate(s); d.setDate(d.getDate() + n); return dstr(d); };
export const daysBetween = (a, b) => Math.round((pdate(b) - pdate(a)) / 864e5);
export const ym = (s) => String(s || '').slice(0, 7);
export const thisYear = () => today().slice(0, 4);

/* ---------------- ids ---------------- */
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------------- persistence ---------------- */
const DB = 'folio', OS = 'kv', KEY = 'state', LS = 'folio-backup';
let dbp = null;
function idb() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(OS);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function idbGet(k) {
  const d = await idb();
  return new Promise((res, rej) => { const q = d.transaction(OS, 'readonly').objectStore(OS).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
async function idbSet(k, v) {
  const d = await idb();
  return new Promise((res, rej) => { const t = d.transaction(OS, 'readwrite'); t.objectStore(OS).put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}

export const S = {};

function defaults() {
  return {
    v: 1, books: [], sessions: [], bingo: {}, shelves: [], challenges: [], deleted: {}, settingsAt: 0, created: Date.now(),
    settings: {
      name: '', theme: 'nothing', particles: false, goalBooks: 24, goalPages: 0, dailyMinutes: 30,
      currency: '$', monthlyBudget: 40, weekStart: 1, motion: true, gbKey: '',
      genres: [...DEFAULT_GENRES], formats: [...DEFAULT_FORMATS], sources: [...DEFAULT_SOURCES],
    },
  };
}

export function bookDefaults() {
  return {
    id: uid(), title: '', author: '', cover: '', coverAlt: '', coverHD: '', color: '', pages: 0, progress: 0,
    format: 'Paperback', status: 'tbr', genres: [], tags: [], moods: [], pace: '',
    rating: 0, spice: 0, favorite: false, review: '', notes: [], characters: [], bookmarks: [], words: [],
    series: '', seriesNo: '', seriesTotal: '', source: '', price: '', priority: 2, link: '',
    owned: false, purchased: '', dueDate: '', recommendedBy: '', cw: '',
    start: '', finish: '', dnfReason: '', history: [], plannedMonth: '', target: '',
    isbn: '', year: '', description: '', added: today(), updated: Date.now(),
  };
}
const normBook = (b) => Object.assign(bookDefaults(), b);

function hydrate(data) {
  const d = defaults();
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, d, data || {});
  S.settings = Object.assign(d.settings, (data && data.settings) || {});
  S.books = (S.books || []).map(normBook);
  S.sessions = S.sessions || [];
  S.bingo = S.bingo || {};
  S.shelves = S.shelves || [];
  S.challenges = S.challenges || [];
  S.deleted = S.deleted || {};
  S.settingsAt = S.settingsAt || 0;
}
/** Replace the whole state (used by sync) and persist it. */
export async function applyState(data) { hydrate(data); await flush(); }

export async function load() {
  let data = null;
  try { data = await idbGet(KEY); } catch (e) { console.warn('IndexedDB unavailable', e); }
  if (!data) { try { const raw = localStorage.getItem(LS); if (raw) data = JSON.parse(raw); } catch (e) { /* ignore */ } }
  hydrate(data);
}

let saveT = null;
export const hooks = { afterSave: null };
export function save() { clearTimeout(saveT); saveT = setTimeout(flush, 250); }
export async function flush() {
  clearTimeout(saveT);
  try { await idbSet(KEY, S); }
  catch (e) {
    try { await idbSet(KEY, JSON.parse(JSON.stringify(S))); }
    catch (e2) { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (_) { console.error('Could not save', e2); } }
  }
  if (hooks.afterSave) hooks.afterSave();
}
/** Remember a deletion so sync removes it on other devices too. */
export const tomb = (id) => { S.deleted[id] = Date.now(); };
export function touchSettings() { S.settingsAt = Date.now(); save(); }
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

export function exportData() { return JSON.stringify({ app: 'folio', exported: new Date().toISOString(), ...S }, null, 1); }
export async function importData(obj) {
  if (!obj || !Array.isArray(obj.books)) throw new Error('This file does not look like a Quire backup.');
  delete obj.app; delete obj.exported;
  hydrate(obj);
  await flush();
}
export async function resetAll() { hydrate(null); await flush(); }

/* ---------------- books ---------------- */
export const getBook = (id) => S.books.find((b) => b.id === id);
export const isAudio = (b) => b.format === 'Audiobook';
export const total = (b) => +b.pages || 0;
export const pct = (b) => (b.status === 'finished' ? 100 : total(b) ? Math.min(100, Math.round(((+b.progress || 0) / total(b)) * 100)) : 0);
export const normKey = (t, a) => `${String(t).toLowerCase().replace(/[^a-z0-9]/g, '')}|${String(a).toLowerCase().split(',')[0].replace(/[^a-z]/g, '')}`;
export const findDuplicate = (t, a) => S.books.find((b) => normKey(b.title, b.author) === normKey(t, a));

export function addBook(data) {
  const b = normBook({ ...data, id: uid(), added: data.added || today(), updated: Date.now() });
  if (b.status === 'reading' && data.start === undefined) b.start = today();
  if (b.status === 'finished') {
    if (data.finish === undefined) b.finish = today(); // an explicit '' means "finished, date unknown" (imports)
    if (data.start === undefined) b.start = b.finish;
    b.progress = total(b);
  }
  S.books.unshift(b);
  save();
  return b;
}
export function deleteBook(id) {
  tomb(id);
  for (const s of S.sessions) if (s.bookId === id) tomb(s.id);
  S.books = S.books.filter((b) => b.id !== id);
  S.sessions = S.sessions.filter((s) => s.bookId !== id);
  for (const y of Object.keys(S.bingo)) {
    const cells = S.bingo[y].cells || {};
    for (const k of Object.keys(cells)) if (cells[k] === id) { delete cells[k]; S.bingo[y].updated = Date.now(); }
  }
  for (const sh of S.shelves) if (sh.books.includes(id)) { sh.books = sh.books.filter((x) => x !== id); sh.updated = Date.now(); }
  save();
}
export function touch(b) { b.updated = Date.now(); save(); }

/** Change status and keep dates consistent. Returns true when the book just became finished. */
export function setStatus(b, st) {
  const prev = b.status;
  if (prev === st) return false;
  b.status = st;
  const t = today();
  if (st === 'reading') { if (!b.start) b.start = t; if (prev === 'finished') b.finish = ''; }
  if (st === 'finished') { b.start = b.start || t; b.finish = b.finish || t; b.progress = total(b) || b.progress; }
  if (st === 'dnf') b.dnfDate = t;
  if (st !== 'finished' && prev === 'finished' && st !== 'reading') b.finish = '';
  touch(b);
  return st === 'finished';
}

export function readAgain(b) {
  if (b.status === 'finished' && b.finish) b.history.push({ start: b.start, finish: b.finish, rating: b.rating });
  b.status = 'reading'; b.start = today(); b.finish = ''; b.progress = 0;
  touch(b);
}

/* ---------------- sessions ---------------- */
export function addSession(s) {
  const x = { id: uid(), date: today(), minutes: 0, pages: 0, from: 0, to: 0, mood: '', note: '', t: Date.now(), ...s };
  S.sessions.push(x);
  save();
  return x;
}
export function deleteSession(id) { tomb(id); S.sessions = S.sessions.filter((s) => s.id !== id); save(); }

/** Update progress (pages, or minutes for audiobooks), log a session, return { done, delta }. */
export function logProgress(b, value, { minutes = 0, mood = '', note = '', date = today() } = {}) {
  const tot = total(b);
  let v = Math.max(0, Math.round(+value || 0));
  if (tot) v = Math.min(v, tot);
  const from = +b.progress || 0;
  const delta = v - from;
  b.progress = v;
  if (['tbr', 'wishlist', 'paused'].includes(b.status)) { b.status = 'reading'; b.start = b.start || date; }
  if (b.status === 'reading' && !b.start) b.start = date;
  const audio = isAudio(b);
  // no minutes typed in: estimate them from your pace, so time read (and the daily goal) still counts
  const typed = Math.max(0, Math.round(+minutes || 0));
  const est = !typed && !audio && delta > 0 ? estimateMinutes(delta) : 0;
  const mins = typed || est || (audio ? Math.max(0, delta) : 0);
  if (delta > 0 || mins > 0 || note || mood) {
    addSession({ bookId: b.id, date, minutes: mins, pages: audio ? 0 : Math.max(0, delta), from, to: v, mood, note, audio, ...(est ? { estimated: true } : {}) });
  }
  touch(b);
  return { done: !!tot && v >= tot && b.status !== 'finished', delta };
}

/* ---------------- derived ---------------- */
/** Every finish event (rereads included), newest first. Undated finishes have date ''. */
export function finishEvents() {
  const ev = [];
  for (const b of S.books) {
    for (const h of b.history || []) if (h.finish) ev.push({ b, date: h.finish, rating: h.rating || 0, reread: true });
    if (b.status === 'finished') ev.push({ b, date: b.finish || '', rating: b.rating });
  }
  return ev.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
export const finishedWith = (prefix) => finishEvents().filter((e) => (prefix ? (e.date || '').startsWith(prefix) : true));

export function dayMap() {
  const m = new Map();
  for (const s of S.sessions) {
    let d = m.get(s.date);
    if (!d) { d = { minutes: 0, pages: 0, count: 0, books: new Set() }; m.set(s.date, d); }
    d.minutes += +s.minutes || 0; d.pages += +s.pages || 0; d.count++; d.books.add(s.bookId);
  }
  return m;
}

export function streaks() {
  const days = new Set(S.sessions.map((s) => s.date));
  let cur = 0, d = today();
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { cur++; d = addDays(d, -1); }
  let longest = 0, run = 0, prev = null;
  for (const x of [...days].sort()) { run = prev && addDays(prev, 1) === x ? run + 1 : 1; longest = Math.max(longest, run); prev = x; }
  return { current: cur, longest, readToday: days.has(today()) };
}

/** Pages per hour from timed sessions (0 when not enough data). */
/** Your reading pace in pages an hour, from sessions where the time was really measured (0 = not known yet). */
export function speed() {
  let p = 0, m = 0;
  for (const s of S.sessions) if (s.minutes > 0 && s.pages > 0 && !s.estimated) { p += s.pages; m += s.minutes; }
  return m >= 15 ? p / (m / 60) : 0;
}
/** Page updates logged before minutes were estimated: give them estimated minutes once. Returns how many. */
export function backfillMinutes() {
  let n = 0;
  for (const x of S.sessions) {
    if (x.audio || x.ebook || !(+x.pages > 0) || +x.minutes > 0) continue;
    x.minutes = estimateMinutes(+x.pages); x.estimated = true; n++;
  }
  if (n) save();
  return n;
}
/** A typical pace until Quire knows yours: 40 pages an hour, about 1.5 minutes a page. */
export const DEFAULT_PAGES_PER_HOUR = 40;
/** How long reading this many pages probably took, from your pace. Capped at 3 hours: a big catch-up update isn't one sitting. */
export const estimateMinutes = (pages) => (pages > 0 ? Math.min(180, Math.max(1, Math.round((pages * 60) / (speed() || DEFAULT_PAGES_PER_HOUR)))) : 0);
/** Minutes left for a book. est = true when using the default speed. */
export function timeLeft(b) {
  const left = Math.max(0, total(b) - (+b.progress || 0));
  if (isAudio(b)) return { min: left, est: false };
  const sp = speed();
  return { min: (left / (sp || 40)) * 60, est: !sp };
}
export function lastActivity(b) {
  let last = b.start || b.added || '';
  for (const s of S.sessions) if (s.bookId === b.id && s.date > last) last = s.date;
  return last;
}

/* ---------------- bingo ---------------- */
export const BINGO_PROMPTS = [
  'Set by the sea', 'A debut novel', 'Over 500 pages', 'Under 200 pages', 'Has a map inside', 'Translated book',
  'From the library', 'Recommended by a friend', 'Published this year', 'A classic', 'One-word title', 'Colour in the title',
  'Made you cry', 'Cozy mystery', 'Part of a series', 'Set somewhere you want to go', 'Has a dragon', 'An audiobook',
  'New-to-you author', 'Non-fiction', 'Bought it for the cover', 'Set in winter', 'Oldest book on your TBR', 'A retelling',
  'Poetry or short stories', 'Number in the title', 'Enemies to lovers', 'Set at a school', 'Dark academia vibes', 'A memoir',
  'Written over 100 years ago', 'Under 4 hours to read', 'Blue cover', 'Book club pick', 'Found-family story', 'A villain narrator',
];
export function ensureBingo(year) {
  if (!S.bingo[year]) {
    const pool = [...BINGO_PROMPTS].sort(() => Math.random() - 0.5).slice(0, 24);
    pool.splice(12, 0, 'Free space: a comfort reread');
    S.bingo[year] = { prompts: pool, cells: {}, updated: 1 };
    save();
  }
  return S.bingo[year];
}
export function touchBingo(year) { if (S.bingo[year]) S.bingo[year].updated = Date.now(); save(); }
export const BINGO_LINES = (() => {
  const L = [];
  for (let i = 0; i < 5; i++) { L.push([0, 1, 2, 3, 4].map((j) => i * 5 + j)); L.push([0, 1, 2, 3, 4].map((j) => j * 5 + i)); }
  L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return L;
})();
export function bingoLines(year) {
  const bg = S.bingo[year]; if (!bg) return [];
  const filled = (i) => i === 12 || !!bg.cells[i];
  return BINGO_LINES.filter((l) => l.every(filled));
}

/* ---------------- finish-by plans ---------------- */
/** Daily target for a book with a finish date. Units are pages (minutes for audiobooks). */
export function planFor(b) {
  if (!b.target || b.status === 'finished' || !total(b)) return null;
  const t = today();
  const daysLeft = daysBetween(t, b.target) + 1; // today counts
  const audio = isAudio(b);
  const doneToday = S.sessions.filter((s) => s.bookId === b.id && s.date === t).reduce((n, s) => n + (audio ? +s.minutes || 0 : +s.pages || 0), 0);
  const left = Math.max(0, total(b) - (+b.progress || 0));
  if (daysLeft <= 0) return { overdue: true, left, daysLeft, perDay: left, doneToday, todayLeft: left, onTrack: false };
  const remainingAtDayStart = Math.max(0, left + doneToday);
  const perDay = Math.max(1, Math.ceil(remainingAtDayStart / daysLeft));
  return { overdue: false, left, daysLeft, perDay, doneToday, todayLeft: Math.max(0, perDay - doneToday), onTrack: doneToday >= perDay || left === 0 };
}

/* ---------------- custom shelves ---------------- */
export function createShelf(name) {
  const sh = { id: uid(), name: String(name).trim().slice(0, 40), books: [], updated: Date.now() };
  S.shelves.push(sh); save();
  return sh;
}
export function toggleShelf(sh, bookId) {
  sh.books = sh.books.includes(bookId) ? sh.books.filter((x) => x !== bookId) : [...sh.books, bookId];
  sh.updated = Date.now(); save();
  return sh.books.includes(bookId);
}
export function renameShelf(sh, name) { sh.name = String(name).trim().slice(0, 40) || sh.name; sh.updated = Date.now(); save(); }
export function deleteShelf(id) { tomb(id); S.shelves = S.shelves.filter((s) => s.id !== id); save(); }
export const shelfOf = (id) => S.shelves.find((s) => s.id === id);

/* ---------------- reading challenges ---------------- */
export const CHALLENGE_RULES = [
  { id: 'any', label: 'Any book' },
  { id: 'genre', label: 'Genre' },
  { id: 'format', label: 'Format' },
  { id: 'source', label: 'Source' },
  { id: 'shelf', label: 'On a shelf' },
  { id: 'mood', label: 'Mood' },
  { id: 'author', label: 'Author' },
  { id: 'longer', label: 'At least N pages' },
  { id: 'shorter', label: 'Under N pages' },
  { id: 'series', label: 'Part of a series' },
];
export function ruleMatches(rule, b) {
  const v = rule.value;
  switch (rule.type) {
    case 'genre': return (b.genres || []).includes(v);
    case 'format': return b.format === v;
    case 'source': return b.source === v;
    case 'shelf': { const sh = shelfOf(v); return !!sh && sh.books.includes(b.id); }
    case 'mood': return (b.moods || []).includes(v);
    case 'author': return String(b.author || '').toLowerCase().includes(String(v || '').toLowerCase());
    case 'longer': return !isAudio(b) && total(b) >= +v;
    case 'shorter': return !isAudio(b) && total(b) > 0 && total(b) < +v;
    case 'series': return !!b.series;
    default: return true;
  }
}
export function challengeProgress(c) {
  const seen = new Set(), books = [];
  for (const e of finishEvents()) {
    if (!e.date.startsWith(String(c.year)) || seen.has(e.b.id) || !ruleMatches(c.rule, e.b)) continue;
    seen.add(e.b.id); books.push(e.b);
  }
  return { count: books.length, books, done: books.length >= c.target };
}
export function saveChallenge(c) {
  c.updated = Date.now();
  if (!c.id) { c.id = uid(); S.challenges.push(c); }
  save();
  return c;
}
export function deleteChallenge(id) { tomb(id); S.challenges = S.challenges.filter((c) => c.id !== id); save(); }
