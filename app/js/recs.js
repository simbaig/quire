// Quire — "What should I read?": mood matching on your own TBR + recommendations from your reading history.
import { S, finishEvents, total, isAudio, ym, today, pdate } from './store.js';

/* ---------- moods ---------- */
const GENRE_MOODS = {
  Fantasy: ['adventurous', 'mysterious', 'hopeful'],
  Romantasy: ['romantic', 'adventurous', 'tense'],
  Romance: ['romantic', 'lighthearted', 'cozy', 'funny', 'hopeful'],
  Mystery: ['mysterious', 'tense', 'cozy'],
  Thriller: ['tense', 'dark', 'mysterious'],
  'Sci-Fi': ['adventurous', 'challenging', 'reflective'],
  Horror: ['dark', 'tense', 'mysterious'],
  Historical: ['reflective', 'emotional', 'informative'],
  Literary: ['reflective', 'emotional', 'challenging', 'sad'],
  Contemporary: ['emotional', 'hopeful', 'lighthearted', 'cozy'],
  Classics: ['reflective', 'challenging'],
  'Young Adult': ['lighthearted', 'adventurous', 'hopeful', 'funny'],
  'Non-fiction': ['informative', 'reflective', 'challenging'],
  Memoir: ['reflective', 'inspiring', 'emotional'],
  'Self-help': ['inspiring', 'informative', 'hopeful'],
  Poetry: ['reflective', 'emotional', 'relaxing'],
};
export const MOOD_PICKS = ['cozy', 'dark', 'funny', 'romantic', 'mysterious', 'adventurous', 'emotional', 'hopeful', 'tense', 'reflective', 'informative', 'inspiring', 'lighthearted', 'relaxing'];

/** What you have learned from your own finished books: genre ratings, loved authors, moods you tag per genre. */
function profile() {
  const genre = {}, author = {}, genreMood = {};
  for (const e of finishEvents()) {
    const b = e.b, r = e.rating || b.rating || 0;
    for (const g of b.genres || []) {
      const x = (genre[g] = genre[g] || { n: 0, sum: 0, rated: 0 });
      x.n++; if (r) { x.sum += r; x.rated++; }
      for (const m of b.moods || []) { genreMood[g] = genreMood[g] || {}; genreMood[g][m] = (genreMood[g][m] || 0) + 1; }
    }
    const a = String(b.author || '').split(',')[0].trim();
    if (a && (r >= 4 || b.favorite)) { const x = (author[a.toLowerCase()] = author[a.toLowerCase()] || { name: a, best: b, r: 0 }); if (r >= x.r) { x.r = r; x.best = b; } }
  }
  for (const g of Object.keys(genre)) genre[g].avg = genre[g].rated ? genre[g].sum / genre[g].rated : 0;
  return { genre, author, genreMood };
}

function moodsFor(b, prof) {
  const s = new Set(b.moods || []);
  for (const g of b.genres || []) {
    for (const m of GENRE_MOODS[g] || []) s.add(m);
    // moods you tag on at least a third of your finished books in this genre (top 3)
    const learned = Object.entries(prof.genreMood[g] || {}).sort((a, b) => b[1] - a[1]);
    const need = Math.max(2, Math.ceil(((prof.genre[g] && prof.genre[g].n) || 0) / 3));
    for (const [m, n] of learned.slice(0, 3)) if (n >= need) s.add(m);
  }
  const d = `${b.title} ${b.description || ''}`.toLowerCase();
  if (/cozy|cosy|village|tea|bakery|bookshop/.test(d)) s.add('cozy');
  if (/murder|detective|mystery|secret/.test(d)) s.add('mysterious');
  if (/love|romance|heart/.test(d)) s.add('romantic');
  if (/war|grief|loss|death/.test(d)) { s.add('emotional'); s.add('sad'); }
  if (/funny|hilarious|comic|witty/.test(d)) s.add('funny');
  return s;
}

const band = (p) => (!p ? '' : p < 300 ? 'short' : p <= 500 ? 'medium' : 'long');

/**
 * Rank your own unread books for the moods you pick.
 * opts: { moods: [], length: ''|'short'|'medium'|'long', format: '', wishlist: bool }
 */
export function matchMood(opts = {}) {
  const prof = profile();
  const moods = opts.moods || [];
  const t = today(), curYm = ym(t);
  const pool = S.books.filter((b) => b.status === 'tbr' || b.status === 'paused' || (opts.wishlist && b.status === 'wishlist'));
  const out = [];
  for (const b of pool) {
    if (opts.format && b.format !== opts.format) continue;
    let score = 0;
    const why = [];
    const bm = moodsFor(b, prof);
    const hits = moods.filter((m) => bm.has(m));
    if (moods.length) {
      score += hits.length * 3 - (moods.length - hits.length) * 0.75;
      if (hits.length) why.push(hits.join(' · '));
    }
    const p = isAudio(b) ? 0 : total(b), bd = band(p);
    if (opts.length && bd) {
      if (bd === opts.length) { score += 2; why.push(bd === 'short' ? `short — ${p} pages` : bd === 'long' ? `a long one — ${p} pages` : `${p} pages`); }
      else score -= 2.5;
    }
    let bestG = null;
    for (const g of b.genres || []) { const x = prof.genre[g]; if (x && x.avg && (!bestG || x.avg > bestG.avg)) bestG = { g, ...x }; }
    if (bestG && bestG.avg >= 3.5) { score += (bestG.avg - 3) * 1.2; why.push(`you rate ${bestG.g} ${bestG.avg.toFixed(1)}★`); }
    const a = String(b.author || '').split(',')[0].trim().toLowerCase();
    if (prof.author[a]) { score += 2; why.push(`you loved ${prof.author[a].best.title}`); }
    if (b.series && S.books.some((x) => x !== b && x.series === b.series && (x.status === 'finished' || x.status === 'reading'))) { score += 1.5; why.push(`next in ${b.series}`); }
    if (b.plannedMonth === curYm) { score += 1.5; why.push('planned for this month'); }
    if (b.dueDate && !b.returned) { const d = Math.round((pdate(b.dueDate) - pdate(t)) / 864e5); if (d <= 10) { score += 1.2; why.push(d < 0 ? 'library copy is overdue' : `library copy due in ${d} days`); } }
    if (b.recommendedBy) { score += 0.6; why.push(`recommended by ${b.recommendedBy}`); }
    if (b.status === 'paused') { score += 0.4; why.push('you already started it'); }
    const ageDays = Math.max(0, (pdate(t) - pdate(b.added || t)) / 864e5);
    score += Math.min(0.8, ageDays / 400);
    out.push({ b, score, why: why.slice(0, 3), hits: hits.length });
  }
  out.sort((x, y) => y.score - x.score);
  const top = out.length ? out[0].score : 0;
  return out.map((r) => ({ ...r, label: r.score >= Math.max(5, top * 0.8) ? 'Great match' : r.score >= 2 ? 'Good match' : 'Could work' }));
}

/* ---------- discover new books ---------- */
const SUBJECT = {
  Fantasy: 'fantasy', Romantasy: 'fantasy_romance', Romance: 'romance', Mystery: 'mystery_and_detective_stories', Thriller: 'thrillers',
  'Sci-Fi': 'science_fiction', Horror: 'horror', Historical: 'historical_fiction', Literary: 'literary_fiction', Classics: 'classic_literature',
  Contemporary: 'contemporary_fiction', 'Young Adult': 'young_adult_fiction', 'Non-fiction': 'nonfiction', Memoir: 'memoir', 'Self-help': 'self-help', Poetry: 'poetry',
};
const SKIP = /collection|complete|works of|novels|stories of|omnibus|box ?set|boxed|anthology|selected|volume|vol\.|summary|study guide|cliffs|sparknotes/i;
const cov = (id) => (id ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : '');
async function getJSON(url, signal) { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }
function daySeed(s) { let h = 0; for (const c of s + today()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function rotate(list, seed) { if (!list.length) return list; const k = seed % list.length; return [...list.slice(k), ...list.slice(0, k)]; }

export function tasteSummary() {
  const prof = profile();
  const genres = Object.entries(prof.genre).map(([g, x]) => ({ g, w: x.n * (x.avg ? x.avg / 3 : 1), ...x })).sort((a, b) => b.w - a.w);
  const authors = Object.values(prof.author).sort((a, b) => b.r - a.r);
  return { genres, authors };
}

/** Rows of book suggestions you don't own yet: loved authors, favourite genres, trending. */
export async function discover({ signal, genresOverride } = {}) {
  const simple = (t) => String(t).toLowerCase().replace(/\b(the|a|an|of|and|or)\b/g, '').replace(/[^a-z0-9]/g, '');
  const owned = S.books.map((b) => simple(b.title));
  const seen = new Set();
  const keep = (x) => {
    if (!x.title || !x.cover || SKIP.test(x.title) || /\/|theatre|edition|adaptation|graphic novel|illustrated/i.test(x.title)) return false;
    x.title = x.title.replace(/\s*[[(][^\])]*[\])]\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const s = simple(x.title);
    if (!s || seen.has(s) || owned.includes(s) || owned.some((o) => o.length >= 6 && s.includes(o))) return false;
    seen.add(s); return true;
  };
  const { genres, authors } = tasteSummary();
  const tasks = [];
  for (const a of authors.slice(0, 3)) {
    tasks.push(getJSON(`https://openlibrary.org/search.json?author=${encodeURIComponent(a.name)}&sort=editions&limit=25&fields=title,author_name,cover_i,first_publish_year,number_of_pages_median`, signal)
      .then((j) => ({ kind: 'author', title: `Because you loved ${a.best.title}`, sub: `More from ${a.name}`, items: (j.docs || []).map((d) => ({ title: d.title, author: (d.author_name || [a.name])[0], cover: cov(d.cover_i), year: d.first_publish_year || '', pages: d.number_of_pages_median || 0 })) })));
  }
  const gList = genresOverride && genresOverride.length ? genresOverride : genres.slice(0, 3).map((x) => x.g);
  for (const g of gList) {
    const slug = SUBJECT[g]; if (!slug) continue;
    const recent = g === 'Classics' ? '' : '&published_in=1980-2026';
    tasks.push(getJSON(`https://openlibrary.org/subjects/${slug}.json?limit=60${recent}`, signal)
      .then((j) => ({ kind: 'genre', title: `${g} you might like`, sub: 'Popular with readers on Open Library', items: rotate((j.works || []).map((w) => ({ title: w.title, author: (w.authors && w.authors[0] && w.authors[0].name) || '', cover: cov(w.cover_id), year: w.first_publish_year || '', pages: 0 })), daySeed(g)) })));
  }
  tasks.push(getJSON('https://openlibrary.org/trending/weekly.json?limit=40', signal)
    .then((j) => ({ kind: 'trending', title: 'Trending this week', sub: 'What readers are opening right now', items: (j.works || []).map((w) => ({ title: w.title, author: (w.author_name || [''])[0], cover: cov(w.cover_i), year: w.first_publish_year || '', pages: 0 })) })));
  const res = await Promise.allSettled(tasks);
  if (res.every((r) => r.status === 'rejected')) throw new Error('offline');
  return res.filter((r) => r.status === 'fulfilled').map((r) => ({ ...r.value, items: r.value.items.filter(keep).slice(0, 12) })).filter((r) => r.items.length);
}
export const GENRES_WITH_SUBJECTS = Object.keys(SUBJECT);
