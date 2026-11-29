// Quire — the running reading-session timer (survives reloads).
const K = 'folio-timer';
let t = null;
try { t = JSON.parse(localStorage.getItem(K)) || null; } catch (e) { t = null; }
const persist = () => { try { if (t) localStorage.setItem(K, JSON.stringify(t)); else localStorage.removeItem(K); } catch (e) { /* storage blocked */ } };

export const timer = {
  get: () => t,
  ensure(bookId, startPage = 0) {
    if (!t || t.bookId !== bookId) { t = { bookId, acc: 0, since: null, running: false, target: (t && t.target) || 30, startPage, goalHit: false }; persist(); }
    return t;
  },
  play() { if (!t || t.running) return; t.since = Date.now(); t.running = true; persist(); },
  pause() { if (!t || !t.running) return; t.acc += Date.now() - t.since; t.since = null; t.running = false; persist(); },
  elapsed() { return !t ? 0 : t.acc + (t.running ? Date.now() - t.since : 0); },
  setTarget(m) { if (t) { t.target = m; t.goalHit = false; persist(); } },
  markGoal() { if (t) { t.goalHit = true; persist(); } },
  clear() { t = null; persist(); },
};
export const fmtClock = (ms) => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`;
};
