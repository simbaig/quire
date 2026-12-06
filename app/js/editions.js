// Quire — one book, three editions. Your book's page count is the shared measure: the ebook's position
// and the audiobook's time are both mapped onto it, so reading a few pages on paper tells you where to
// pick up the ebook or the audiobook, and the other way round.
//
// Each mapping is a line through known points (edition fraction → page). It starts from where the main
// text begins and ends; every time you say "here I'm on page N" a point is added and the line bends to
// match, so it gets more exact the more you use it.

const r4 = (x) => Math.round(x * 10000) / 10000;
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

/** The page count every edition maps onto (0 when unknown, or when the book itself is tracked in minutes). */
export const sharedPages = (b) => (b.format === 'Audiobook' ? 0 : +b.pages || 0);

function edition(b, ed) { return ed === 'ebook' ? b.ebook : b.audio; }

/** Known points [fraction, page], sorted, consistent (a later page never sits at an earlier spot). */
function points(b, ed) {
  const pages = sharedPages(b), e = edition(b, ed) || {};
  const [fs, fe] = (ed === 'ebook' && Array.isArray(e.body)) ? e.body : [0, 1];
  const marks = (e.marks || []).filter((m) => Array.isArray(m) && m.length === 2);
  // the main text starts on page 1; where it ends is the point just after the last page
  const defaults = [[fs, 1], [fe, pages + 1]].filter(([f, p]) =>
    !marks.some(([mf, mp]) => (f < mf && p > mp) || (f > mf && p < mp) || Math.abs(f - mf) < 0.001));
  return [...defaults, ...marks].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}

function interp(pts, x, from, to) {
  if (pts.length < 2) return null;
  let i = 1;
  while (i < pts.length - 1 && x > pts[i][from]) i++;
  const a = pts[i - 1], c = pts[i];
  const span = c[from] - a[from];
  if (!span) return c[to];
  return a[to] + ((x - a[from]) / span) * (c[to] - a[to]);
}

/** The page you're on at this spot in the ebook or audiobook (fraction 0–1). */
export function pageAt(b, ed, frac) {
  const pages = sharedPages(b);
  if (!pages) return 0;
  const p = interp(points(b, ed), clampN(frac, 0, 1), 0, 1);
  return p == null ? Math.round(frac * pages) : clampN(Math.round(p), 0, pages);
}

/** Where in the ebook or audiobook (fraction 0–1) a page of your book is. */
export function fractionAt(b, ed, page) {
  const pages = sharedPages(b);
  if (!pages) return 0;
  const f = interp(points(b, ed), clampN(page, 0, pages), 1, 0);
  return clampN(f == null ? page / pages : f, 0, 1);
}

/** Remember that this spot in the edition is this page of your book. */
export function addMark(b, ed, frac, page) {
  const e = edition(b, ed);
  if (!e) return;
  frac = r4(clampN(frac, 0, 1)); page = Math.round(page);
  e.marks = (e.marks || [])
    .filter(([f, p]) => Math.abs(f - frac) > 0.003 && ((f < frac && p < page) || (f > frac && p > page)))
    .concat([[frac, page]])
    .sort((x, y) => x[0] - y[0])
    .slice(-12);
}

/* ---------------- audiobook ---------------- */
/** "3:42" from minutes. */
export const fmtTime = (min) => { const m = Math.max(0, Math.round(+min || 0)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
/** "11 h 32 min" from minutes. */
export const fmtLength = (min) => { const m = Math.round(+min || 0), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
/** Where to start listening for the page you're on (minutes). */
export const audioAt = (b) => (b.audio && b.audio.length ? Math.round(fractionAt(b, 'audio', +b.progress || 0) * b.audio.length) : 0);

/* ---------------- the ebook's main text ---------------- */
const FRONT = /^(cover|title( page)?|half[- ]title|copyright|contents|table of contents|dedication|epigraph|also by|praise|maps?|cast of characters|about this book|front ?matter)\b/i;
const BACK = /excerpt|preview|sneak peek|teaser|coming soon|also by|other (books|titles) by|more from|newsletter|sign up|copyright|reading group|discussion questions|book club guide/i;

/**
 * Where the story starts and ends in an ebook, as fractions of the file, so the ebook's front and back
 * extras (cover, contents, previews of other books…) don't push the page numbers out of line.
 */
export function bodyRange(book, sectionFractions) {
  const fr = (i) => (Number.isFinite(sectionFractions[i]) ? Math.max(0, sectionFractions[i] - Number.EPSILON) : null);
  const idx = (href) => { try { const r = href && book.resolveHref && book.resolveHref(href); return r && Number.isInteger(r.index) ? r.index : null; } catch (e) { return null; } };
  let start = null, end = null;
  const land = (book.landmarks || []).find((m) => /bodymatter|\btext\b/.test([].concat(m.type || []).join(' ')));
  if (land) start = idx(land.href);
  const toc = book.toc || [];
  if (start == null) { const first = toc.find((t) => !FRONT.test(String(t.label || '').trim())); if (first) start = idx(first.href); }
  if (start != null) {
    const back = toc.find((t) => { const i = idx(t.href); return i != null && i > start && BACK.test(String(t.label || '')); });
    if (back) { const i = idx(back.href); const f = fr(i); if (f != null && f > 0.75) end = i; }
  }
  const fs = start != null ? fr(start) : 0, fe = end != null ? fr(end) : 1;
  return fs != null && fe != null && fe - fs > 0.3 ? [r4(fs), r4(fe)] : [0, 1];
}

/** Print page numbers inside the ebook (from the publisher), if it has them. */
export const hasPrintPages = (book) => Array.isArray(book.pageList) && book.pageList.filter((p) => /^\d+$/.test(String(p.label || '').trim())).length > 20;
