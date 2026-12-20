// Quire — book search (Open Library + Google Books) and cover colour extraction.
import { S } from './store.js';

let googleBlocked = false; // keyless Google quota is shared worldwide and often exhausted

const OL_FIELDS = 'key,title,author_name,cover_i,number_of_pages_median,first_publish_year,subject,isbn';

async function getJSON(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function gCover(links) {
  if (!links) return '';
  const u = links.thumbnail || links.smallThumbnail || '';
  return u.replace(/^http:/, 'https:').replace('&edge=curl', '');
}
const olIsbn = (isbn) => (/^(\d{9}[\dX]|\d{13})$/i.test(isbn) ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : '');
const isbnOf = (ids = []) => (ids.find((i) => i.type === 'ISBN_13') || ids.find((i) => i.type === 'ISBN_10') || {}).identifier || '';

export async function searchBooks(q, { signal } = {}) {
  const clean = q.replace(/[-\s]/g, '');
  const isIsbn = /^(97[89])?\d{9}[\dXx]$/.test(clean);
  const key = (S.settings.gbKey || '').trim();
  const gUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(isIsbn ? `isbn:${clean}` : q)}&maxResults=15&printType=books${key ? `&key=${encodeURIComponent(key)}` : ''}`;
  const oUrl = isIsbn
    ? `https://openlibrary.org/search.json?isbn=${clean}&fields=${OL_FIELDS}&limit=5`
    : `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=${OL_FIELDS}&limit=15`;
  const useGoogle = key || !googleBlocked;
  const [g, o] = await Promise.allSettled([useGoogle ? getJSON(gUrl, signal) : Promise.reject(new Error('skipped')), getJSON(oUrl, signal)]);
  if (g.status === 'rejected' && /HTTP (429|403)/.test(String(g.reason && g.reason.message)) && !key) googleBlocked = true;
  if (signal && signal.aborted) return [];
  const out = new Map();
  const put = (r) => {
    const k = `${norm(r.title)}|${norm((r.author || '').split(',')[0])}`;
    const ex = out.get(k);
    if (!ex) { out.set(k, r); return; }
    if (!ex.cover) ex.cover = r.cover; else if (r.cover && !ex.alt && r.cover !== ex.cover) ex.alt = r.cover;
    ex.pages = ex.pages || r.pages;
    ex.year = ex.year || r.year;
    ex.isbn = ex.isbn || r.isbn;
    ex.description = ex.description || r.description;
    ex.cats = [...new Set([...(ex.cats || []), ...(r.cats || [])])];
  };
  if (g.status === 'fulfilled') {
    for (const it of g.value.items || []) {
      const v = it.volumeInfo || {};
      if (!v.title) continue;
      const isbn = isbnOf(v.industryIdentifiers), thumb = gCover(v.imageLinks), big = thumb ? olIsbn(isbn) : '';
      put({ title: v.title, author: (v.authors || []).join(', '), cover: big || thumb, alt: big ? thumb : '', pages: v.pageCount || 0, year: String(v.publishedDate || '').slice(0, 4), isbn, cats: v.categories || [], description: String(v.description || '').replace(/<[^>]+>/g, '').slice(0, 1400), src: 'google' });
    }
  }
  if (o.status === 'fulfilled') {
    for (const d of o.value.docs || []) {
      if (!d.title) continue;
      put({ title: d.title, author: (d.author_name || []).slice(0, 2).join(', '), cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '', pages: d.number_of_pages_median || 0, year: String(d.first_publish_year || ''), isbn: (d.isbn || []).find((x) => x.length === 13) || '', cats: (d.subject || []).slice(0, 15), description: '', src: 'openlibrary' });
    }
  }
  if (g.status === 'rejected' && o.status === 'rejected') throw new Error('offline');
  return [...out.values()].slice(0, 18);
}

const GENRE_RULES = [
  [/romantasy/i, 'Romantasy'], [/fantasy|magic|dragons|fairies|fae\b|wizard/i, 'Fantasy'], [/romance|love stor/i, 'Romance'],
  [/myster|detective|whodunit|crime/i, 'Mystery'], [/thriller|suspense/i, 'Thriller'], [/science fiction|sci-fi|dystopi|space opera/i, 'Sci-Fi'],
  [/horror|ghost|vampire|gothic/i, 'Horror'], [/historical/i, 'Historical'], [/literary/i, 'Literary'], [/classic/i, 'Classics'],
  [/young adult|juvenile fiction|teen/i, 'Young Adult'], [/poetry|poems/i, 'Poetry'], [/memoir|autobiograph|biograph/i, 'Memoir'],
  [/self-help|self help|personal growth|productivity|habits/i, 'Self-help'],
  [/history|science|business|psychology|philosophy|economics|politic|nonfiction|non-fiction|social science|health|travel|cooking|true crime/i, 'Non-fiction'],
  [/contemporary|domestic fiction|family life/i, 'Contemporary'],
];
export function guessGenres(texts, allowed) {
  const s = (texts || []).join(' | ');
  const out = [];
  for (const [re, g] of GENRE_RULES) {
    if (re.test(s) && allowed.includes(g) && !out.includes(g)) out.push(g);
    if (out.length >= 2) break;
  }
  return out;
}

/** Average "interesting" colour of a cover, tuned to look good on a book spine. */
export function extractColor(url) {
  return new Promise((res) => {
    if (!url) return res(null);
    const img = new Image();
    let done = false;
    const finish = (v) => { if (!done) { done = true; res(v); } };
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        if (img.naturalWidth < 12) return finish(null);
        const c = document.createElement('canvas'); c.width = 24; c.height = 36;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, 24, 36);
        const d = x.getImageData(0, 0, 24, 36).data;
        let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2];
          const mx = Math.max(R, G, B), mn = Math.min(R, G, B), sat = mx ? (mx - mn) / mx : 0, l = (mx + mn) / 510;
          const wt = 0.12 + sat * sat * 1.6 * (1 - Math.abs(l - 0.5) * 1.3);
          r += R * wt; g += G * wt; b += B * wt; w += wt;
        }
        finish(tune(r / w, g / w, b / w));
      } catch (e) { finish(null); }
    };
    img.onerror = () => finish(null);
    setTimeout(() => finish(null), 9000);
    img.src = url;
  });
}
function tune(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0, l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  s = Math.min(0.75, Math.max(s, 0.22)); l = Math.min(0.52, Math.max(l, 0.24));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return '#' + [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}

/** Other covers for a book: every edition Google Books and Open Library know with a cover, newest
 *  Google first. Returns { covers: [{ src: url to save, thumb: small url for the picker, from, label }], googleOff }. */
export async function findCovers(b, { signal } = {}) {
  const key = (S.settings.gbKey || '').trim();
  const title = (b.title || '').trim(), author = ((b.author || '').split(',')[0] || '').trim();
  if (!title) return { covers: [], googleOff: false };
  const gq = `intitle:${title}${author ? ` inauthor:${author}` : ''}`;
  const gUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gq)}&maxResults=40&printType=books${key ? `&key=${encodeURIComponent(key)}` : ''}`;
  const oUrl = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}${author ? `&author=${encodeURIComponent(author)}` : ''}&fields=key,cover_i,title&limit=3`;
  const [g, o] = await Promise.allSettled([key || !googleBlocked ? getJSON(gUrl, signal) : Promise.reject(new Error('skipped')), getJSON(oUrl, signal)]);
  if (g.status === 'rejected' && /HTTP (429|403)/.test(String(g.reason && g.reason.message)) && !key) googleBlocked = true;
  const out = [], seen = new Set();
  const add = (c) => { if (c.src && !seen.has(c.src)) { seen.add(c.src); out.push(c); } };
  if (g.status === 'fulfilled') {
    for (const it of g.value.items || []) {
      const v = it.volumeInfo || {}, t = gCover(v.imageLinks);
      if (t) add({ src: t, thumb: t, from: 'Google Books', label: [v.publisher, String(v.publishedDate || '').slice(0, 4), (v.language || '').toUpperCase()].filter(Boolean).join(' · ') });
    }
  }
  if (o.status === 'fulfilled') {
    const works = (o.value.docs || []).filter((d) => d.key).slice(0, 2);
    for (const d of works) if (d.cover_i) add({ src: `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`, thumb: `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`, from: 'Open Library', label: '' });
    const eds = await Promise.allSettled(works.map((d) => getJSON(`https://openlibrary.org${d.key}/editions.json?limit=60`, signal)));
    for (const e of eds) {
      if (e.status !== 'fulfilled') continue;
      for (const ed of e.value.entries || []) for (const id of (ed.covers || []).filter((n) => n > 0).slice(0, 1)) {
        add({ src: `https://covers.openlibrary.org/b/id/${id}-L.jpg`, thumb: `https://covers.openlibrary.org/b/id/${id}-M.jpg`, from: 'Open Library', label: [ed.publishers && ed.publishers[0], (ed.publish_date || '').match(/\d{4}/)?.[0]].filter(Boolean).join(' · ') });
      }
    }
  }
  if (!out.length && g.status === 'rejected' && o.status === 'rejected') throw new Error('offline');
  return { covers: out.slice(0, 60), googleOff: g.status === 'rejected' };
}
