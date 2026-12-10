// Quire — the ebook reader. Turn pages by tapping or clicking either side, with the arrow keys, or by
// scrolling. Highlights and notes, bookmarks, search, look-up, read aloud, footnotes in a pop-up, and
// your place kept in step with your book.
import { S, getBook, touch, save, touchSettings, addSession, today, uid, speed, DEFAULT_PAGES_PER_HOUR } from '../store.js';
import { app, defineActions } from '../core.js';
import { icon, esc, openSheet, cssVar, emptyState, clamp, reduced, toast, plural, fmtDate } from '../ui.js';
import { getFile, putFile, asFile, ACCEPT, fmtSize, getFolder, folderAccess, folderFile, pickFolder, canLinkFolder } from '../files.js';
import { loadFoliate, makeAnyBook, importEbooks } from '../ebook.js';
import { celebrateFinish } from '../flows.js';
import { fetchEbook, cloudState } from '../sync.js';
import { pageAt as edPage, fractionAt, addMark, bodyRange, hasPrintPages, sharedPages } from '../editions.js';
import { HL, hlColor, clip, editNote, exportNotes, copyText, sortNotes } from '../highlights.js';
import { openLookup } from '../lookup.js';
import { Speaker, speechSupported } from '../speech.js';

const DEF = { size: 100, lh: 1.5, font: 'publisher', page: 'app', flow: 'paginated', margin: 'm', align: 'book', cols: 'auto', anim: true, dim: 0, wake: true, pdfDark: false, zoom: 'fit-page', rate: 1, voice: '' };
/** The reader's settings: always the same object (missing ones filled in), so changes made anywhere stick. */
const rs = () => {
  const r = S.settings.reader && typeof S.settings.reader === 'object' ? S.settings.reader : (S.settings.reader = {});
  for (const k of Object.keys(DEF)) if (!(k in r)) r[k] = DEF[k];
  return r;
};
const PAGES = {
  paper: { bg: '#f8f4ea', fg: '#22201c', link: '#9a4a24', dark: false },
  sepia: { bg: '#f1e5c9', fg: '#4a3a26', link: '#8a4b1c', dark: false },
  grey: { bg: '#2b2b2b', fg: '#dcdcdc', link: '#9cc3ff', dark: true },
  night: { bg: '#000000', fg: '#c9c9c9', link: '#8ab4f8', dark: true },
};
const FONTS = {
  publisher: '',
  serif: "'Literata', Georgia, 'Iowan Old Style', 'Times New Roman', serif",
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  mono: "'SF Mono', Consolas, 'Liberation Mono', monospace",
};
// side margins (column gap, %) and the widest a line of text gets (px)
const MARGINS = { s: [4, 900], m: [6, 680], l: [11, 560] };
const RATES = [0.8, 1, 1.15, 1.3, 1.5, 1.75, 2];
const SLEEP = [0, 15, 30, 60];

let R = null; // the open book

/* ---------------- look ---------------- */
function colors() {
  const p = rs().page;
  if (PAGES[p]) return PAGES[p];
  const bg = cssVar('--bg') || '#000', fg = cssVar('--text') || '#eee';
  const dark = document.documentElement.style.colorScheme === 'dark' || getComputedStyle(document.documentElement).colorScheme === 'dark';
  return { bg, fg, link: cssVar('--accent') || fg, dark };
}

function bookCSS() {
  const st = rs(), c = colors(), font = FONTS[st.font] || '';
  return `
    ${st.font === 'serif' ? "@import url('https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,400..700;1,7..72,400..700&display=swap');" : ''}
    @namespace epub "http://www.idpf.org/2007/ops";
    html { color-scheme: ${c.dark ? 'dark' : 'light'}; font-size: ${st.size}% !important; }
    html, body { color: ${c.fg} !important; background: ${c.bg} !important; }
    ${c.dark ? 'body *:not(a):not(img):not(svg):not(svg *) { color: inherit !important; background-color: transparent !important; border-color: currentColor; }' : ''}
    a:link, a:visited { color: ${c.link} !important; }
    p, li, blockquote, dd, div { line-height: ${st.lh} !important; }
    ${font ? `body, p, div, span, li, blockquote, td, th, dd, dt, h1, h2, h3, h4, h5, h6 { font-family: ${font} !important; }` : ''}
    ${st.align === 'justify' ? 'p, li, dd { text-align: justify !important; }' : st.align === 'left' ? 'p, li, dd { text-align: start !important; }' : ''}
    p, li, blockquote, dd { -webkit-hyphens: auto; hyphens: auto; widows: 2; orphans: 2; }
    pre { white-space: pre-wrap !important; }
    img, svg, video { max-width: 100%; }
    ::selection { background: ${c.dark ? 'rgba(138, 180, 248, .38)' : 'rgba(255, 196, 0, .38)'}; }
    ::highlight(quire-tts) { background-color: ${c.dark ? 'rgba(255, 213, 79, .34)' : 'rgba(255, 190, 0, .4)'}; color: inherit; }
    aside[epub|type~="endnote"], aside[epub|type~="footnote"], aside[epub|type~="note"], aside[epub|type~="rearnote"] { display: none; }`;
}

/* Text size works by scaling the page's root size. Books that size their text in px, pt or keywords
   ("small") ignore that, so those sizes are rewritten as rem (16px = 1rem) when a chapter loads. */
const KEYWORD_REM = { 'xx-small': 0.5625, 'x-small': 0.625, small: 0.8125, medium: 1, large: 1.125, 'x-large': 1.5, 'xx-large': 2, 'xxx-large': 3 };
function toRem(v) {
  const m = /^(-?[\d.]+)(px|pt)$/.exec(String(v).trim());
  if (m) return `${+(+m[1] / (m[2] === 'pt' ? 12 : 16)).toFixed(4)}rem`;
  const k = KEYWORD_REM[String(v).trim()];
  return k ? `${k}rem` : null;
}
function relSizes(style) {
  const rem = style && style.fontSize && toRem(style.fontSize);
  if (rem) style.setProperty('font-size', rem, style.getPropertyPriority('font-size'));
}
function relFonts(doc) {
  const walk = (rules) => { for (const r of rules || []) { if (r.style) relSizes(r.style); if (r.cssRules) walk(r.cssRules); } };
  for (const sheet of doc.styleSheets) { try { walk(sheet.cssRules); } catch (e) { /* a sheet we can't read */ } }
  for (const el of doc.querySelectorAll('[style*="font"]')) relSizes(el.style);
}

/** The space above and below the text. Phones use the whole screen: just clear of the camera cutout and the gesture bar. */
function safeInsets() {
  const p = document.createElement('div');
  p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  document.body.appendChild(p);
  const cs = getComputedStyle(p), out = [parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0];
  p.remove();
  return out;
}
function pageMargin() {
  if (innerWidth >= 700 && innerHeight >= 560) return 52;
  const [top, bottom] = safeInsets();
  return Math.round(Math.max(top, bottom) + 22);
}

const layoutKey = () => `${document.documentElement.dataset.theme || ''}|${JSON.stringify(rs())}`;
function applyLayout() {
  if (!R || !R.view || !R.view.renderer) return;
  const st = rs(), r = R.view.renderer;
  R.layoutKey = layoutKey();
  // page colours restyle text; PDFs and comics keep their own look on the app's background
  const c = R.fixed ? { bg: cssVar('--bg') || '#000', fg: cssVar('--text') || '#eee', dark: true } : colors();
  const stage = document.querySelector('[data-rd-stage]');
  if (stage) {
    stage.style.background = c.bg; stage.style.colorScheme = c.dark ? 'dark' : 'light';
    // highlights: a marker look on light pages, a softer glow on dark ones
    stage.style.setProperty('--overlayer-highlight-opacity', c.dark ? '.34' : '.42');
    stage.style.setProperty('--overlayer-highlight-blend-mode', c.dark ? 'normal' : 'multiply');
  }
  const reader = document.querySelector('.reader');
  if (reader) {
    reader.style.setProperty('--rd-bg', c.bg); reader.style.setProperty('--rd-fg', c.fg);
    reader.style.setProperty('--rd-dim', String(clamp(+st.dim || 0, 0, 0.8)));
    reader.classList.toggle('pdf-dark', !!(R.fixed && st.pdfDark));
  }
  if (!reduced() && st.anim !== false) r.setAttribute('animated', ''); else r.removeAttribute('animated');
  if (R.fixed) { r.setAttribute('zoom', st.zoom === 'fit-width' ? 'fit-width' : 'fit-page'); return; }
  const [gap, width] = MARGINS[st.margin] || MARGINS.m;
  r.setAttribute('flow', st.flow);
  r.setAttribute('margin', `${pageMargin()}px`);
  r.setAttribute('gap', `${gap}%`);
  r.setAttribute('max-inline-size', `${width}px`);
  r.setAttribute('max-column-count', st.cols === 'one' ? '1' : '2');
  r.setStyles?.(bookCSS());
}
const isPaged = () => !!R && (R.fixed || rs().flow !== 'scrolled');

/* ---------------- where you are ----------------
   The ebook's own "locations" never become your page numbers. Its position (0–100%) is mapped onto the
   book's page count (your paperback's, if you track one), so paper and ebook stay in step, and only
   real page turns change your page: opening the book, or jumping somewhere to look, does not. */
const flatItems = (items) => (items || []).flatMap((i) => [i, ...flatItems(i.subitems)]);
const BYTES_PER_PRINTED_PAGE = 2000; // foliate counts a location per 1500 bytes of the file's text and markup
/** Where the screen starts, as a fraction of the book (the page you're on, not the end of a two-page spread). */
function startFrac(d) {
  if (R.fixed) { const n = (d.section && d.section.total) || R.book.sections.length || 1; return clamp(((d.section && d.section.current) || 0) / n, 0, 1); } // page i of n starts at i/n
  if (R.sec && R.fracs && Number.isInteger(R.sec.index) && R.fracs.length > R.sec.index) {
    const a = R.fracs[R.sec.index] - Number.EPSILON, c = (R.fracs[R.sec.index + 1] ?? 1) - Number.EPSILON;
    return clamp(a + clamp(R.sec.fraction || 0, 0, 1) * (c - a), 0, 1);
  }
  const l = d.location;
  return l && l.total ? clamp(l.current / l.total, 0, 1) : clamp(d.fraction || 0, 0, 1);
}
/** The publisher's print page at the top of the screen: the last page marker before it, or the first one just after. */
function printLabel(d) {
  const range = d.range, sec = R.sec;
  if (!range || !sec || !R.printItems) return 0;
  const doc = range.startContainer.ownerDocument || range.startContainer;
  const start = range.cloneRange(); start.collapse(true);
  let before = 0, after = 0;
  for (const it of R.printItems) {
    if (it.index !== sec.index) continue;
    let el = null;
    try { el = R.book.getTOCFragment(doc, it.frag); } catch (e) { el = null; }
    if (!el) continue;
    if (start.comparePoint(el, 0) <= 0) before = it.label;
    else if (!after && range.comparePoint(el, 0) === 0) after = it.label;
  }
  if (before || after) return before || after;
  const prev = R.printItems.filter((it) => it.index < sec.index).pop();
  return prev ? prev.label : 0;
}
/** Each numbered page marker in the ebook: its chapter (section), the element it points at, and its number. */
async function printItems(book) {
  const out = [];
  for (const p of flatItems(book.pageList)) {
    const label = String(p.label || '').trim();
    if (!/^\d+$/.test(label)) continue;
    const [id, frag] = (await book.splitTOCHref(p.href)) || [];
    const index = book.sections.findIndex((x) => x.id === id);
    if (index >= 0) out.push({ index, frag, label: +label });
  }
  return out;
}
/** The page of your book for this spot: the publisher's print page when the ebook has them, else the mapped page. */
function pageFor(d, frac) {
  const b = R.b, pages = sharedPages(b);
  if (R.print && printLabel(d)) return clamp(printLabel(d) + (+b.ebook.printOffset || 0), 0, pages || Infinity);
  return edPage(b, 'ebook', frac);
}
/** Roughly where each print page marker sits, as [fraction of the book, page]: a chapter's markers spread evenly through it. */
function printSpots(items) {
  const by = new Map();
  for (const it of items) { if (!by.has(it.index)) by.set(it.index, []); by.get(it.index).push(it.label); }
  const out = [];
  for (const [i, labels] of by) {
    const a = fracOfIndex(i), c = R.fracs && R.fracs[i + 1] != null ? R.fracs[i + 1] : 1;
    labels.forEach((l, k) => out.push([a + (k / labels.length) * (c - a), l]));
  }
  return out.sort((x, y) => x[0] - y[0]);
}
/** Is this spot in the story itself (not the cover, contents, or the extras at the back)? Only there do pages have numbers. */
function inMainText(f) {
  if (R.print && R.printAt && R.printAt.length && R.printItems && R.printItems.length) {
    const last = R.printItems[R.printItems.length - 1].index;
    const end = R.fracs && R.fracs[last + 1] != null ? R.fracs[last + 1] : 1;
    return f >= R.printAt[0][0] - 1e-6 && f < end - 1e-6;
  }
  const body = R.b.ebook && R.b.ebook.body;
  return Array.isArray(body) ? f >= body[0] - 1e-6 && f < body[1] - 1e-6 : true;
}
/** The page at any spot in the book, on the same scale as the page you're on (the publisher's pages when it has them). */
function pageAtFrac(f) {
  f = clamp(f, 0, 1);
  if (R.print && R.printAt && R.printAt.length) {
    let l = R.printAt[0][1];
    for (const [pf, pl] of R.printAt) { if (pf <= f + 1e-9) l = pl; else break; }
    return clamp(l + (+R.b.ebook.printOffset || 0), 0, sharedPages(R.b) || Infinity);
  }
  return edPage(R.b, 'ebook', f);
}
const fracOfIndex = (i) => (R.fixed ? i / Math.max(1, R.book.sections.length) : (R.fracs && R.fracs[i]) ?? 0);
/** How much of the book one screen shows. */
function screenSpan() {
  if (R.fixed) return 1 / Math.max(1, R.book.sections.length);
  const i = R.sec && R.sec.index;
  if (!Number.isInteger(i) || !R.fracs || !(R.sec.size > 0)) return 1 / Math.max(300, +R.b.pages || 300);
  return Math.max(1e-6, R.sec.size * ((R.fracs[i + 1] ?? 1) - R.fracs[i]));
}
const chapterLabel = () => String((R && R.here && R.here.d.tocItem && R.here.d.tocItem.label) || '').trim();

let saveT = 0;
function onRelocate(e) {
  if (!R || R.pad) return;
  const d = e.detail || {}, b = R.b;
  const now = Date.now();
  R.active += Math.min(now - R.tick, 5 * 60 * 1000);
  R.tick = now;
  const endFrac = clamp(d.fraction || 0, 0, 1);
  const frac = startFrac(d);
  R.here = { d, frac, endFrac };
  // a book with no page count yet: PDFs and comics have real pages; for text, estimate printed pages
  if (!(+b.pages)) {
    const est = R.fixed ? R.book.sections.length : Math.round((((d.location && d.location.total) || 0) * 1500) / BYTES_PER_PRINTED_PAGE);
    if (est > 0) { b.pages = est; b.pagesEstimated = !R.fixed; }
  }
  const cur = pageFor(d, frac);
  // laid out again (text size, margins, window size, pictures loading): the same place, not a page turn
  if (R.reason === 'anchor' && !R.settling && !R.jumping) { if (R.jumpFrac != null) R.jumpFrac = endFrac; else R.openFrac = endFrac; }
  const atOpen = R.settling || (R.openFrac != null && Math.abs(endFrac - R.openFrac) < 0.0004);
  R.shown = atOpen && +b.progress ? Math.min(+b.progress, +b.pages || Infinity) : cur; // until you turn a page, show your page
  if (['page', 'snap', 'navigation'].includes(R.reason)) hideSelBar();
  paintChrome(d, endFrac);
  // where the file is open (written in a moment, not on every page turn)
  b.ebook = { ...(b.ebook || {}), cfi: d.cfi || b.ebook?.cfi || '', fraction: endFrac };
  // you turned the page yourself while it was reading aloud: read from the new page
  if (R.speaker && R.speaker.active && !R.speaker.paused && ['page', 'snap'].includes(R.reason) && d.range) {
    clearTimeout(R.ttsT); R.ttsT = setTimeout(() => R && R.speaker && R.speaker.restartAt(R.here.d.range), 250);
  }
  // the spot the book opened at, or a spot you jumped to, is not a page turn, so it doesn't change your page
  if (R.settling) { R.openFrac = endFrac; return; }
  if (R.jumping) { R.jumping = false; R.jumpFrac = endFrac; R.prevCur = cur; return; }
  if (R.openFrac != null && Math.abs(endFrac - R.openFrac) < 0.0004) return;
  if (R.jumpFrac != null && Math.abs(endFrac - R.jumpFrac) < 0.0004) return;
  R.openFrac = null; R.jumpFrac = null;
  if (cur) {
    if (R.prevCur && cur > R.prevCur && cur - R.prevCur <= 4) R.readPages += cur - R.prevCur;
    R.prevCur = cur;
    b.progress = cur; b.ebook.at = cur; R.lastCur = cur;
    if (R.back && (++R.back.turns > 6 || cur === R.back.page)) hideBack(); // read on, or came back by yourself
  }
  clearTimeout(saveT);
  saveT = setTimeout(() => saveSpot(), 1500);
}
function saveSpot() {
  if (!R) return;
  const b = R.b;
  if (['tbr', 'wishlist', 'paused'].includes(b.status) && (R.lastCur || 0) > (R.startCur || 0)) { b.status = 'reading'; b.start = b.start || today(); }
  b.ebook.read = Date.now();
  touch(b);
}
/** Log this sitting: the time you spent and the pages you turned through. */
function endSession() {
  if (!R) return { mins: 0, pages: 0 };
  clearTimeout(saveT);
  saveSpot();
  R.active += Math.min(Date.now() - R.tick, 60 * 1000);
  R.tick = Date.now();
  const mins = Math.round(R.active / 60000), pages = R.readPages;
  const from = R.startCur || 0, to = R.lastCur || from;
  if (mins >= 1 || pages > 0) addSession({ bookId: R.b.id, minutes: mins, pages, from, to, ebook: true });
  return { mins, pages };
}

/* ---------------- header and footer ---------------- */
const fmtLeft = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
function timeLeft(frac, cur) {
  const pace = speed() || DEFAULT_PAGES_PER_HOUR;
  const mins = (p) => Math.max(1, Math.round((p * 60) / pace));
  const out = [];
  if (R.chapters && R.chapters.length) {
    const nx = R.chapters.find((c) => c.frac > frac + 1e-6);
    const body = R.b.ebook && R.b.ebook.body;
    const end = nx ? nx.frac : (Array.isArray(body) ? body[1] : 1);
    const inChap = pageAtFrac(end) - cur;
    out.push(`<span>${inChap <= 0 ? 'Last page of the chapter' : `${fmtLeft(mins(inChap))} left in chapter`}</span>`);
  }
  const inBook = Math.max(0, (+R.b.pages || 0) - cur);
  if (inBook > 0) out.push(`<span class="rl-book">${fmtLeft(mins(inBook))} left in book</span>`);
  return out.join('<i aria-hidden="true">·</i>');
}
function paintChrome(d, endFrac) {
  const b = R.b, shown = R.shown;
  const $ = (s) => document.querySelector(s);
  const chap = $('[data-rd-chapter]');
  if (chap) chap.textContent = (d.tocItem && d.tocItem.label) || b.author || '';
  const slider = $('[data-rd-slider]');
  if (slider && !R.sliding) slider.value = endFrac;
  const pctEl = $('[data-rd-pct]');
  if (pctEl && !R.sliding) pctEl.textContent = `${Math.round(endFrac * 100)}%`;
  const locEl = $('[data-rd-loc]');
  if (locEl) locEl.textContent = shown ? `Page ${shown} of ${b.pages}${b.pagesEstimated ? ' (est.)' : ''}` : '';
  const left = $('[data-rd-left]');
  if (left) left.innerHTML = shown && +b.pages ? timeLeft(R.here.frac, shown) : '';
  const fin = $('[data-rd-finish]');
  if (fin) fin.hidden = !(endFrac > 0.985 && b.status !== 'finished');
  const rd = $('.reader');
  if (rd) rd.style.setProperty('--rd-p', `${(endFrac * 100).toFixed(2)}%`);
  paintBookmark();
}
function toggleBars(force) {
  const el = document.querySelector('.reader');
  if (el) el.classList.toggle('bars-off', force === undefined ? !el.classList.contains('bars-off') : !force);
  hideSelBar();
}

/* ---------------- moving around ---------------- */
async function goToPage(page) {
  const b = R.b, view = R.view;
  if (R.print) {
    const want = page - (+b.ebook.printOffset || 0);
    const items = flatItems(R.book.pageList).filter((p) => /^\d+$/.test(String(p.label || '').trim()));
    const item = items.find((p) => +p.label === want) || items.filter((p) => +p.label <= want).pop();
    if (item) { await view.goTo(item.href).catch(() => {}); return true; }
  }
  const f = fractionAt(b, 'ebook', page);
  if (R.fixed) { const n = R.book.sections.length; await view.goTo(clamp(Math.floor(f * n + 1e-6), 0, Math.max(0, n - 1))).catch(() => {}); return true; }
  if (R.here && Math.abs(f - R.here.frac) <= 0.002) return false;
  await view.goToFraction(f).catch(() => {});
  return true;
}
function turn(dir) {
  if (!R || !R.view) return;
  hideSelBar();
  const v = R.view;
  const p = dir === 'left' ? v.goLeft() : dir === 'right' ? v.goRight() : dir === 'prev' ? v.prev() : v.next();
  Promise.resolve(p).catch(() => {});
}
/** Going somewhere to look (contents, search, a note, a link): offer the way back, and keep your page until you read on. */
function markJump() {
  if (!R || !R.here) return;
  if (!R.back) R.back = { cfi: R.here.d.cfi, page: R.shown || +R.b.progress || 0, turns: 0 };
  else R.back.turns = 0;
  R.jumping = true;
  clearTimeout(R.jumpT);
  R.jumpT = setTimeout(() => { if (R) R.jumping = false; }, 2500);
  hideSelBar();
  const el = document.querySelector('[data-rd-back]');
  if (el) { el.querySelector('b').textContent = R.back.page ? `page ${R.back.page}` : 'where you were'; el.hidden = false; }
}
function hideBack() {
  if (!R) return;
  R.back = null;
  const el = document.querySelector('[data-rd-back]');
  if (el) el.hidden = true;
}
function jumpTo(target) {
  if (!R || !R.view || target == null) return;
  markJump();
  const p = typeof target === 'number' ? R.view.goToFraction(target) : R.view.goTo(target);
  Promise.resolve(p).catch(() => {});
}
/** The previous or next chapter. */
function goChapter(dir) {
  if (!R || !R.view) return;
  const cs = R.chapters || [], f = R.here ? R.here.frac : 0;
  if (!cs.length) { const r = R.view.renderer; markJump(); Promise.resolve(dir > 0 ? r.nextSection?.() : r.prevSection?.()).catch(() => {}); return; }
  let target = null;
  if (dir > 0) target = cs.find((c) => c.frac > f + 1e-6);
  else {
    let i = -1;
    cs.forEach((c, j) => { if (c.frac <= f + 1e-6) i = j; });
    const cur = cs[i];
    target = cur && f - cur.frac > screenSpan() * 1.5 ? cur : cs[i - 1] || null;
  }
  if (target) jumpTo(target.href);
}

/* ---------------- tap or click, scroll wheel, keys ---------------- */
/** Where a pointer event inside the book's page is, across the whole screen. */
function screenX(e, doc) {
  const fe = doc && doc.defaultView && doc.defaultView.frameElement;
  if (!fe) return e.clientX;
  const fr = fe.getBoundingClientRect();
  return fr.left + e.clientX * (fe.offsetWidth ? fr.width / fe.offsetWidth : 1);
}
function onDocClick(e, doc) {
  if (!R || e.button !== 0 || e.defaultPrevented) return;
  clearTimeout(R.clickT); // the second click of a double-click: the first one does nothing after all
  if (e.detail > 1) return; // a double or triple click selects a word or a paragraph
  if (e.target.closest && e.target.closest('a[href], button, input, select, textarea, label, summary, video, audio')) return;
  const sel = doc.getSelection && doc.getSelection();
  if (sel && !sel.isCollapsed && String(sel).trim()) return;
  if (Date.now() - (R.selClosedAt || 0) < 400) return; // that click just put a selection away
  const x = screenX(e, doc);
  // on a word, wait a moment: it may be the first half of a double-click to select it. On empty page, turn at once.
  // (a click on a highlight is handled first, by show-annotation)
  const hadSel = !!R.sel; // a click with the selection bar open only puts it away
  R.clickT = setTimeout(() => clickAt(x, hadSel), e.pointerType !== 'touch' && onWord(doc, e) ? 280 : 0);
}
/** Is the pointer on a word (where a double-click would select it), rather than on empty page? */
function onWord(doc, e) {
  try {
    let node = null, off = 0;
    if (doc.caretPositionFromPoint) { const p = doc.caretPositionFromPoint(e.clientX, e.clientY); if (p) { node = p.offsetNode; off = p.offset; } }
    else if (doc.caretRangeFromPoint) { const r = doc.caretRangeFromPoint(e.clientX, e.clientY); if (r) { node = r.startContainer; off = r.startOffset; } }
    if (!node || node.nodeType !== 3) return false;
    const r = doc.createRange();
    for (const [i, j] of [[off, off + 1], [off - 1, off]]) {
      if (i < 0 || j > node.length || !/\S/.test(node.data.slice(i, j))) continue;
      r.setStart(node, i); r.setEnd(node, j);
      for (const q of r.getClientRects()) if (e.clientX >= q.left - 3 && e.clientX <= q.right + 3 && e.clientY >= q.top - 3 && e.clientY <= q.bottom + 3) return true;
    }
    return false;
  } catch (err) { return true; }
}
/** With a mouse, an arrow shows on the side a click would turn to, and fades when the mouse rests. */
function hoverAt(e, doc) {
  if (!R || e.pointerType !== 'mouse') return;
  const el = document.querySelector('.reader');
  if (!el) return;
  const x = screenX(e, doc), on = isPaged() && !e.buttons && !R.sel;
  el.classList.toggle('hint-prev', on && x < innerWidth * 0.3);
  el.classList.toggle('hint-next', on && x > innerWidth * 0.7);
  clearTimeout(R.hintT);
  R.hintT = setTimeout(() => el.classList.remove('hint-prev', 'hint-next'), 1400);
}
/** Left third: back a page. Right third: forward. Middle: show or hide the bars. */
function clickAt(x, hadSel) {
  if (!R || Date.now() - (R.annotAt || 0) < 700) return;
  if (R.sel || hadSel) { hideSelBar(); return; }
  const W = innerWidth;
  if (isPaged() && x < W * 0.3) return turn('left');
  if (isPaged() && x > W * 0.7) return turn('right');
  toggleBars();
}

/** Scroll to turn pages: a mouse wheel turns a page a notch, a trackpad swipe turns one page however long it glides. */
function onWheel(e) {
  if (!R || !R.view || document.querySelector('.sheet-wrap:not(.closing)')) return;
  if (e.ctrlKey) { // pinch on a trackpad, or Ctrl + wheel: text size
    if (R.fixed) return;
    e.preventDefault();
    const now = Date.now();
    if (now - (R.zoomAt || 0) < 160) return;
    R.zoomAt = now;
    setSize(rs().size + (e.deltaY < 0 ? 10 : -10));
    return;
  }
  if (!isPaged()) return; // scrolling layout: the page scrolls as usual
  e.preventDefault();
  const w = R.wheel, now = performance.now();
  let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (e.deltaMode === 1) d *= 33; else if (e.deltaMode === 2) d *= 600;
  const abs = Math.abs(d);
  if (!abs) return;
  const legacy = Math.abs(e.wheelDeltaY || e.wheelDelta || 0);
  const notch = e.deltaMode !== 0 || (abs >= 50 && legacy >= 120 && legacy % 120 === 0);
  if (notch) {
    if (now - w.lastTurn < 240) return;
    w.lastTurn = now;
    turn(d > 0 ? 'next' : 'prev');
    return;
  }
  if (now - w.last > 220) { w.locked = false; w.acc = 0; } // a new swipe
  else if (w.locked && now - w.lastTurn > 500 && abs > w.prevAbs * 1.8 && abs > 10) { w.locked = false; w.acc = 0; } // a fresh flick at the tail of the last one
  w.last = now; w.prevAbs = abs;
  if (w.locked) return;
  w.acc += d;
  if (Math.abs(w.acc) >= 28) { w.locked = true; w.lastTurn = now; const fwd = w.acc > 0; w.acc = 0; turn(fwd ? 'next' : 'prev'); }
}

function onKey(e) {
  if (!R || !R.view) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
  if (document.querySelector('.sheet-wrap:not(.closing)')) return;
  if (e.altKey || e.metaKey) return;
  const k = e.key;
  if (e.ctrlKey) { if (k === 'f' || k === 'F') { e.preventDefault(); openSearch(); } return; }
  if ((k === ' ' || k === 'Enter') && t && t.closest && t.closest('button, a, [role="button"]')) return; // the focused button does its thing
  if (e.shiftKey && /^Arrow/.test(k)) return; // Shift + arrows select text
  const paged = isPaged();
  const keys = {
    ArrowLeft: () => turn('left'), ArrowRight: () => turn('right'),
    PageUp: () => turn('prev'), PageDown: () => turn('next'),
    ' ': () => turn(e.shiftKey ? 'prev' : 'next'),
    ArrowUp: paged ? () => turn('prev') : null, ArrowDown: paged ? () => turn('next') : null,
    '[': () => goChapter(-1), ']': () => goChapter(1),
    t: () => openPanel('toc'), c: () => openPanel('toc'), n: () => openPanel('hl'),
    b: () => toggleBookmark(), '/': () => openSearch(), s: () => openSearch(),
    a: () => openSettings(), r: () => toggleSpeech(), f: () => toggleFullscreen(), h: () => toggleBars(),
    '+': () => setSize(rs().size + 10), '=': () => setSize(rs().size + 10), '-': () => setSize(rs().size - 10),
    '?': () => showKeys(),
    Escape: () => {
      const picked = (R.view.renderer.getContents?.() || []).filter(({ doc }) => { const x = doc.getSelection(); return x && !x.isCollapsed; });
      if (R.sel || picked.length) { clearSel(); picked.forEach(({ doc }) => doc.getSelection().removeAllRanges()); hideSelBar(); } else if (document.querySelector('.reader.bars-off')) toggleBars(true);
      else app.go(`#/book/${R.b.id}`);
    },
  };
  const fn = keys[k && k.length === 1 ? k.toLowerCase() : k];
  if (!fn) return;
  e.preventDefault();
  fn();
}
function setSize(v) {
  const st = rs();
  st.size = clamp(v, 60, 220);
  touchSettings(); applyLayout();
  const el = document.querySelector('[data-rs-size-val]');
  if (el) el.textContent = `${st.size}%`;
  toast(`Text size ${st.size}%`, 'edit', 900);
}

const KEYS = [
  ['→ · Space · Page Down', 'Next page'], ['← · Shift+Space · Page Up', 'Previous page'], ['Scroll · swipe', 'Turn pages'],
  ['[ · ]', 'Previous or next chapter'], ['T', 'Contents'], ['N', 'Highlights and notes'], ['B', 'Bookmark this page'],
  ['/ · Ctrl+F', 'Search the book'], ['A', 'Type and page'], ['+ · −', 'Text size'], ['R', 'Read aloud or pause'],
  ['F', 'Full screen'], ['H', 'Hide or show the bars'], ['Esc', 'Close the book'], ['?', 'These shortcuts'],
];
function showKeys() {
  openSheet({
    title: 'Keyboard shortcuts', cls: 'small',
    body: `<dl class="keys">${KEYS.map(([k, v]) => `<dt>${k.split(' · ').map((x) => `<kbd>${esc(x)}</kbd>`).join(' ')}</dt><dd>${v}</dd>`).join('')}</dl>
      <p class="muted xs mt">Click or tap the left or right side of the page to turn it, and the middle to hide the bars.</p>`,
  });
}

/* ---------------- selecting text: highlight, note, look up, copy, find, read aloud ---------------- */
const HOLD_MS = 300; // a touch held this long may select text (phones start a selection at about 500 ms)
function lockSelect(doc, on) {
  const s = doc.documentElement && doc.documentElement.style;
  if (!s) return;
  for (const p of ['-webkit-user-select', 'user-select']) on ? s.setProperty(p, 'none', 'important') : s.removeProperty(p);
}
function onSelChange(doc, index) {
  if (!R) return;
  clearTimeout(R.selT);
  R.selT = setTimeout(() => {
    if (!R || R.pointerDown) return;
    const sel = doc.getSelection();
    const text = sel && sel.rangeCount && !sel.isCollapsed ? String(sel).replace(/\s+/g, ' ').trim() : '';
    if (!text) { if (R.sel && !R.sel.note && R.sel.doc === doc) hideSelBar(true); return; }
    showSelBar({ doc, index, range: sel.getRangeAt(0).cloneRange(), text });
  }, matchMedia('(pointer: coarse)').matches ? 450 : 160);
}
function showSelBar(s) {
  const bar = document.querySelector('[data-selbar]');
  if (!bar || !R) return;
  R.sel = s;
  const n = s.note, cur = n ? n.color || 'yellow' : '';
  bar.innerHTML = `<div class="sb-colors">${Object.entries(HL).map(([k, c]) => `<button class="sb-dot ${cur === k ? 'on' : ''}" style="--hl:${c}" data-sb="color" data-v="${k}" aria-label="Highlight ${k}" data-tip="${k[0].toUpperCase()}${k.slice(1)}"></button>`).join('')}</div>
    <span class="sb-sep" aria-hidden="true"></span>
    <button data-sb="note" aria-label="${n && n.note ? 'Edit note' : 'Add a note'}" data-tip="Note">${icon('edit')}</button>
    <button data-sb="define" aria-label="Look up" data-tip="Look up">${icon('bookOpen')}</button>
    <button data-sb="copy" aria-label="Copy" data-tip="Copy">${icon('copy')}</button>
    ${n ? `<button data-sb="delete" aria-label="Remove highlight" data-tip="Remove">${icon('trash')}</button>` : `<button data-sb="find" aria-label="Find in book" data-tip="Find in book">${icon('search')}</button>${R.fixed || !speechSupported() ? '' : `<button data-sb="speak" aria-label="Read aloud from here" data-tip="Read from here">${icon('sound')}</button>`}`}`;
  bar.hidden = false;
  placeSelBar(s);
}
function placeSelBar(s) {
  const bar = document.querySelector('[data-selbar]');
  if (!bar || bar.hidden) return;
  let rects = [];
  try { rects = [...s.range.getClientRects()].filter((r) => r.width > 0 && r.height > 0); } catch (e) { rects = []; }
  const fe = s.doc.defaultView && s.doc.defaultView.frameElement;
  const fr = fe ? fe.getBoundingClientRect() : { left: 0, top: 0, width: 1 };
  const k = fe && fe.offsetWidth ? fr.width / fe.offsetWidth : 1;
  const bw = bar.offsetWidth, bh = bar.offsetHeight;
  if (!rects.length) { bar.style.left = `${(innerWidth - bw) / 2}px`; bar.style.top = '72px'; return; }
  const L = Math.min(...rects.map((r) => r.left)), Rt = Math.max(...rects.map((r) => r.right));
  const top = fr.top + rects[0].top * k, bottom = fr.top + rects[rects.length - 1].bottom * k;
  const cx = fr.left + ((L + Rt) / 2) * k;
  // phones show their own copy menu above the text, so go below it there
  let y = matchMedia('(pointer: coarse)').matches ? bottom + 16 : top - bh - 10;
  if (y < 62) y = bottom + 12;
  if (y + bh > innerHeight - 74) y = Math.max(62, top - bh - 10);
  bar.style.left = `${clamp(cx - bw / 2, 8, innerWidth - bw - 8)}px`;
  bar.style.top = `${Math.round(y)}px`;
}
function hideSelBar(collapsed) {
  if (!R) return;
  const bar = document.querySelector('[data-selbar]');
  if (bar && !bar.hidden) { bar.hidden = true; if (collapsed) R.selClosedAt = Date.now(); }
  R.sel = null;
}
function clearSel(s = R && R.sel) { try { if (s) s.doc.getSelection().removeAllRanges(); } catch (e) { /* the page is gone */ } }
/** The sentence a selection is in, for the dictionary and your vocabulary. */
function sentenceOf(s) {
  try {
    const node = s.range.startContainer;
    const el = (node.nodeType === 1 ? node : node.parentElement).closest('p, li, blockquote, dd, td, h1, h2, h3, h4, h5, h6, div') || node.parentElement;
    const text = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    const word = s.text.toLowerCase();
    const parts = text.match(/[^.!?…]+[.!?…]+["'”’)]*|[^.!?…]+$/g) || [text];
    const hit = parts.find((p) => p.toLowerCase().includes(word)) || text;
    return hit.trim().slice(0, 300);
  } catch (e) { return ''; }
}
async function selAction(act, v) {
  const s = R && R.sel;
  if (!s) return;
  const b = R.b;
  if (act === 'color') {
    if (s.note) { s.note.color = v; touch(b); R.view.addAnnotation({ value: s.note.cfi }).catch(() => {}); hideSelBar(); }
    else addHighlight(s, v);
    return;
  }
  if (act === 'note') { const n = s.note || addHighlight(s, 'yellow', true); hideSelBar(); if (n) editNote(b, n); return; }
  if (act === 'copy') { const ok = await copyText(s.text); clearSel(s); hideSelBar(); if (ok) toast('Copied', 'check', 1200); return; }
  if (act === 'define') { const ctx = sentenceOf(s); clearSel(s); hideSelBar(); openLookup(s.text, { lang: R.lang, context: ctx, book: b, page: R.shown || '' }); return; }
  if (act === 'find') { clearSel(s); hideSelBar(); openSearch(s.text, true); return; }
  if (act === 'speak') { const range = s.range; clearSel(s); hideSelBar(); toggleSpeech(range); return; }
  if (act === 'delete') removeHighlight(s.note);
}

/* ---------------- highlights ---------------- */
function sectionOf(cfi) {
  if (R.hlIndex.has(cfi)) return R.hlIndex.get(cfi);
  let i = null;
  try { const r = R.view.resolveCFI(cfi); i = r && Number.isInteger(r.index) ? r.index : null; } catch (e) { i = null; }
  R.hlIndex.set(cfi, i);
  return i;
}
function addHighlight(s, color, quiet) {
  let cfi;
  try { cfi = R.view.getCFI(s.index, s.range); } catch (e) { toast("Couldn't highlight here", 'alert'); return null; }
  const b = R.b;
  if (!Array.isArray(b.notes)) b.notes = [];
  const n = { id: uid(), type: 'quote', text: s.text.slice(0, 4000), page: String(R.shown || ''), date: today(), cfi, color, chapter: chapterLabel() };
  b.notes.push(n);
  touch(b);
  R.hlIndex.set(cfi, s.index);
  R.view.addAnnotation({ value: cfi }).catch(() => {});
  clearSel(s); hideSelBar();
  if (!quiet) toast('Highlighted. It’s in your quotes too.', 'quote', 1900);
  return n;
}
function removeHighlight(n) {
  if (!n || !R) return;
  const b = R.b;
  b.notes = (b.notes || []).filter((x) => x !== n);
  touch(b);
  if (n.cfi) R.view.deleteAnnotation({ value: n.cfi }).catch(() => {});
  hideSelBar();
  toast('Highlight removed', 'trash', 1400);
}

/* ---------------- bookmarks ---------------- */
function bookmarkHere() {
  if (!R || !R.here) return null;
  const f = R.here.frac, span = screenSpan();
  return (R.b.bookmarks || []).find((m) => m.frac >= f - 1e-6 && m.frac < f + span - 1e-7) || null;
}
function paintBookmark() {
  const on = !!bookmarkHere();
  const btn = document.querySelector('[data-act="rdMark"]');
  if (btn) { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); }
  const rib = document.querySelector('[data-rd-ribbon]');
  if (rib) rib.hidden = !on;
}
function toggleBookmark() {
  if (!R || !R.here) return;
  const b = R.b;
  b.bookmarks = Array.isArray(b.bookmarks) ? b.bookmarks : [];
  const at = bookmarkHere();
  if (at) { b.bookmarks = b.bookmarks.filter((m) => m !== at); toast('Bookmark removed', 'bookmark', 1300); }
  else {
    const text = String(R.here.d.range || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    b.bookmarks.push({ id: uid(), cfi: R.here.d.cfi, frac: R.here.frac, page: R.shown || 0, label: chapterLabel(), text, date: today() });
    toast(R.shown ? `Page ${R.shown} bookmarked` : 'Bookmarked', 'bookmark', 1300);
  }
  touch(b);
  paintBookmark();
}

/* ---------------- footnotes in a pop-up ---------------- */
const isSup = (el) => !!el && el.nodeType === 1 && (el.matches('sup') || /^(super|top|text-top)$/.test(el.ownerDocument.defaultView.getComputedStyle(el).verticalAlign));
function isNoteRef(a) {
  const types = new Set(String(a.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || '').split(/\s+/));
  const roles = new Set(String(a.getAttribute('role') || '').split(/\s+/));
  if (['doc-noteref', 'doc-biblioref', 'doc-glossref'].some((r) => roles.has(r)) || ['noteref', 'biblioref', 'glossref'].some((x) => types.has(x))) return true;
  if (types.has('backlink') || roles.has('doc-backlink')) return false;
  try { return isSup(a) || (a.children.length === 1 && isSup(a.children[0])) || isSup(a.parentElement); } catch (e) { return false; }
}
async function showFootnote(href) {
  const t = await Promise.resolve(R.book.resolveHref(href));
  if (!t || !Number.isInteger(t.index)) throw new Error('nowhere');
  const doc = await R.book.sections[t.index].createDocument();
  let el = t.anchor ? t.anchor(doc) : null;
  if (el && el.nodeType !== 1) el = el.startContainer ? (el.startContainer.nodeType === 1 ? el.startContainer : el.startContainer.parentElement) : null;
  if (!el) throw new Error('no note');
  // climb out of the little link or span to the note itself
  const INLINE = 'a, span, sup, sub, em, strong, i, b, small, big';
  let block = el;
  while (block.matches(INLINE) && block.parentElement && block.parentElement !== doc.body) block = block.parentElement;
  if (block === doc.body || block.matches(INLINE)) block = el.nextElementSibling || block;
  const paras = [...block.querySelectorAll('p, li, dd')].map((p) => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const text = paras.length ? paras : [block.textContent.replace(/\s+/g, ' ').trim()];
  if (!text.join('').trim()) throw new Error('empty');
  openSheet({
    title: 'Note', cls: 'small fn-sheet',
    body: `<div class="fn-text">${text.slice(0, 14).map((p) => `<p>${esc(p.slice(0, 2400))}</p>`).join('')}</div>
      <div class="row end mt"><button class="btn sm btn-ghost" data-k="go">Go to the note ${icon('next')}</button></div>`,
    onMount(el2, api) { el2.querySelector('[data-k="go"]').onclick = () => { api.close(); jumpTo(href); }; },
  });
}
function onLink(e) {
  if (!R) return;
  const { a, href } = e.detail || {};
  if (a && isNoteRef(a)) {
    e.preventDefault();
    showFootnote(href).catch(() => jumpTo(href));
    return;
  }
  markJump();
}

/* ---------------- contents, highlights and bookmarks ---------------- */
async function computeChapters() {
  const out = [], byHref = new Map();
  const walk = async (items, depth) => {
    for (const it of items || []) {
      if (it.href) {
        try {
          const t = await Promise.resolve(R.book.resolveHref(it.href));
          if (t && Number.isInteger(t.index)) { const f = fracOfIndex(t.index); byHref.set(it.href, f); out.push({ frac: f, label: String(it.label || '').trim(), href: it.href, depth }); }
        } catch (e) { /* not in this book */ }
      }
      if (it.subitems && it.subitems.length) await walk(it.subitems, depth + 1);
      if (!R) return;
    }
  };
  await walk(R.book.toc, 0);
  if (!R) return;
  out.sort((a, b) => a.frac - b.frac || a.depth - b.depth);
  const ded = [];
  for (const c of out) if (!ded.length || c.frac > ded[ded.length - 1].frac + 1e-9) ded.push(c);
  R.chapters = ded; R.tocFrac = byHref;
  // chapter marks along the slider
  const ticks = document.querySelector('[data-rd-ticks]');
  if (ticks) ticks.innerHTML = ded.filter((c) => c.depth === 0 && c.frac > 0.002 && c.frac < 0.998).slice(0, 80).map((c) => `<i style="--f:${c.frac}"></i>`).join('');
}
const chapterAt = (f) => { let c = null; for (const x of R.chapters || []) { if (x.frac <= f + 1e-9) c = x; else break; } return c; };

function tocHTML(items, cur, depth = 0) {
  const pg = (it) => { const f = R.tocFrac && R.tocFrac.get(it.href); return f != null && sharedPages(R.b) && inMainText(f) ? `<span class="toc-pg">${pageAtFrac(f)}</span>` : ''; };
  return `<ul class="toc-list${depth ? ' sub' : ''}">${items.map((it) => `<li><button class="toc-item ${cur && cur === it.href ? 'on' : ''}" data-href="${esc(it.href || '')}" ${it.href ? '' : 'disabled'}><span>${esc(String(it.label || '').trim() || 'Untitled')}</span>${pg(it)}</button>${it.subitems && it.subitems.length ? tocHTML(it.subitems, cur, depth + 1) : ''}</li>`).join('')}</ul>`;
}
function openPanel(tab = 'toc') {
  if (!R || !R.book) return;
  const b = R.b, toc = R.book.toc || [];
  const hls = sortNotes((b.notes || []).filter((n) => n.cfi));
  const bms = [...(b.bookmarks || [])].sort((x, y) => (x.frac || 0) - (y.frac || 0));
  const cur = R.view.lastLocation && R.view.lastLocation.tocItem && R.view.lastLocation.tocItem.href;
  const meta = (x) => [x.page ? `p. ${x.page}` : '', x.chapter || x.label ? esc(x.chapter || x.label) : '', fmtDate(x.date, false)].filter(Boolean).join(' · ');
  const tabs = [['toc', 'Contents', 0], ['hl', 'Highlights', hls.length], ['bm', 'Bookmarks', bms.length]];
  openSheet({
    title: esc(b.title), cls: 'panel',
    body: `<div class="seg pnl-tabs" data-k="tabs">${tabs.map(([k, l, n]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}${n ? ` <small>${n}</small>` : ''}</button>`).join('')}</div>
      <div class="pnl" data-pane="toc" ${tab === 'toc' ? '' : 'hidden'}>${toc.length ? `<nav class="toc">${tocHTML(toc, cur)}</nav>` : '<p class="muted">This book has no table of contents. Use the slider at the bottom to move through it.</p>'}</div>
      <div class="pnl" data-pane="hl" ${tab === 'hl' ? '' : 'hidden'}>${hls.length ? `<div class="row end"><button class="btn sm btn-ghost" data-k="export">${icon('download')} Export notes</button></div><div class="hl-list">${hls.map((n) => `<button class="hl-item" style="--hl:${hlColor(n)}" data-go="${esc(n.cfi)}"><blockquote>${esc(clip(n.text, 320))}</blockquote>${n.note ? `<p class="hl-note">${icon('edit')} ${esc(n.note)}</p>` : ''}<small>${meta(n)}</small></button>`).join('')}</div>` : `<div class="pnl-empty">${icon('edit')}<p>Select any text in the book to highlight it, add a note or look it up.</p></div>`}</div>
      <div class="pnl" data-pane="bm" ${tab === 'bm' ? '' : 'hidden'}>${bms.length ? `<div class="hl-list">${bms.map((m) => `<div class="bm-item"><button class="hl-item bm" data-go="${esc(m.cfi)}">${m.text ? `<span class="bm-text">${esc(clip(m.text, 160))}</span>` : ''}<small>${meta(m)}</small></button><button class="icon-btn sm" data-del="${m.id}" aria-label="Remove bookmark">${icon('x')}</button></div>`).join('')}</div>` : `<div class="pnl-empty">${icon('bookmark')}<p>Tap the bookmark at the top (or press B) to keep a page you want to come back to.</p></div>`}</div>`,
    onMount(el, api) {
      el.querySelector('[data-k="tabs"]').addEventListener('click', (e) => {
        const t = e.target.closest('[data-tab]');
        if (!t) return;
        el.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === t));
        el.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== t.dataset.tab; });
      });
      el.addEventListener('click', (e) => {
        const toc2 = e.target.closest('.toc-item[data-href]');
        if (toc2) { api.close(); jumpTo(toc2.dataset.href); return; }
        const go = e.target.closest('[data-go]');
        if (go) { api.close(); jumpTo(go.dataset.go); return; }
        const del = e.target.closest('[data-del]');
        if (del) { b.bookmarks = (b.bookmarks || []).filter((m) => m.id !== del.dataset.del); touch(b); del.closest('.bm-item').remove(); paintBookmark(); return; }
        if (e.target.closest('[data-k="export"]')) { api.close(); exportNotes(b); }
      });
      el.querySelector('.toc-item.on')?.scrollIntoView({ block: 'center' });
    },
  });
}

/* ---------------- search ---------------- */
function openSearch(q0 = '', run = false) {
  if (!R || !R.view) return;
  const prev = R.search;
  let picked = false;
  openSheet({
    title: 'Search the book', cls: 'search-sheet',
    body: `<form class="srch" data-k="form"><input class="input" type="search" data-k="q" placeholder="A word, a name, a phrase" value="${esc(q0 || (prev && prev.q) || '')}" enterkeyhint="search" autocomplete="off" spellcheck="false"><button class="btn btn-primary" type="submit">${icon('search')}<span>Search</span></button></form>
      <div class="srch-prog" data-k="prog" hidden><i></i></div>
      <p class="muted sm srch-count" data-k="count"></p>
      <div class="srch-res" data-k="res"></div>`,
    onMount(el, api) {
      const input = el.querySelector('[data-k="q"]'), res = el.querySelector('[data-k="res"]'), count = el.querySelector('[data-k="count"]');
      const prog = el.querySelector('[data-k="prog"]'), bar = prog.querySelector('i');
      const groupHTML = (g) => `<div class="srch-g"><div class="eyebrow">${esc(g.label || 'Untitled')}</div>${g.items.map((it) => `<button class="srch-item" data-go="${esc(it.cfi)}">${esc(it.pre)}<mark>${esc(it.match)}</mark>${esc(it.post)}</button>`).join('')}</div>`;
      const showAll = (s) => { res.innerHTML = s.groups.map(groupHTML).join(''); count.textContent = s.done ? (s.count ? `${plural(s.count, 'match', 'matches')}${s.capped ? ' (showing the first 500)' : ''}` : 'No matches') : ''; };
      async function go(q) {
        q = q.trim();
        if (!q) return;
        const token = (R.searchToken = (R.searchToken || 0) + 1);
        const s = (R.search = { q, groups: [], count: 0, done: false, capped: false });
        res.innerHTML = ''; count.textContent = 'Searching…'; prog.hidden = false; bar.style.width = '0%';
        try {
          for await (const r of R.view.search({ query: q, matchCase: false, matchDiacritics: false, matchWholeWords: false })) {
            if (!R || R.searchToken !== token) return;
            if (r === 'done') break;
            if (r.progress != null) { bar.style.width = `${Math.round(r.progress * 100)}%`; continue; }
            if (r.subitems) {
              const g = { label: r.label, items: r.subitems.slice(0, 500 - s.count).map((x) => ({ cfi: x.cfi, pre: (x.excerpt && x.excerpt.pre) || '', match: (x.excerpt && x.excerpt.match) || q, post: (x.excerpt && x.excerpt.post) || '' })) };
              s.groups.push(g); s.count += g.items.length;
              res.insertAdjacentHTML('beforeend', groupHTML(g));
              count.textContent = `${plural(s.count, 'match', 'matches')} so far…`;
              if (s.count >= 500) { s.capped = true; break; }
            }
          }
        } catch (e) { console.warn(e); }
        if (!R || R.searchToken !== token) return;
        s.done = true; prog.hidden = true;
        showAll(s);
      }
      el.querySelector('[data-k="form"]').addEventListener('submit', (e) => { e.preventDefault(); input.blur(); go(input.value); });
      res.addEventListener('click', (e) => { const x = e.target.closest('[data-go]'); if (!x) return; picked = true; api.close(); jumpTo(x.dataset.go); });
      if (run && q0) go(q0);
      else if (prev && prev.done && (!q0 || q0 === prev.q)) showAll(prev);
      setTimeout(() => { if (!run) { input.focus(); input.select(); } }, 320);
    },
    onClose() { if (R) { R.searchToken = (R.searchToken || 0) + 1; if (!picked) try { R.view.clearSearch(); } catch (e) { /* nothing drawn */ } } },
  });
}

/* ---------------- read aloud ---------------- */
function isVisible(range) {
  try {
    const v = R && R.here && R.here.d.range;
    if (!v || v.startContainer.ownerDocument !== range.startContainer.ownerDocument) return false;
    return v.isPointInRange(range.startContainer, range.startOffset) && v.isPointInRange(range.endContainer, range.endOffset);
  } catch (e) { return false; }
}
function toggleSpeech(range) {
  if (!R || !R.view) return;
  if (R.fixed) { toast('Read aloud works with text books, not PDFs or comics', 'alert', 3000); return; }
  if (!speechSupported()) { toast('Read aloud isn’t available in this browser', 'alert', 3000); return; }
  if (!R.speaker) {
    R.speaker = new Speaker({
      view: R.view, lang: R.lang, rate: rs().rate, voice: rs().voice, isVisible, onState: paintTts,
      onError: (err) => toast(err === 'not-allowed' ? 'Tap play to start reading aloud' : err === 'no-text' ? 'There’s no text to read here' : 'Read aloud stopped', 'sound', 2800),
    });
  }
  if (range) R.speaker.start(range);
  else R.speaker.toggle(R.here && R.here.d.range);
}
function paintTts() {
  if (!R) return;
  const bar = document.querySelector('[data-tts]'), sp = R.speaker, on = !!(sp && sp.active);
  document.querySelector('[data-act="rdSpeak"]')?.classList.toggle('on', on);
  if (!bar) return;
  bar.hidden = !on;
  if (!on) { clearTimeout(R.sleepT); R.sleepAt = 0; paintSleep(); return; }
  const play = bar.querySelector('[data-tts-play]');
  play.innerHTML = icon(sp.paused ? 'play' : 'pause');
  play.setAttribute('aria-label', sp.paused ? 'Resume reading aloud' : 'Pause reading aloud');
  bar.querySelector('[data-tts-rate]').textContent = `${rs().rate}×`;
}
function paintSleep() {
  const el = document.querySelector('[data-tts-sleep] span');
  if (el && R) el.textContent = R.sleepAt ? `${Math.max(1, Math.round((R.sleepAt - Date.now()) / 60000))}m` : '';
}
function voicePicker() {
  if (!R || !R.speaker) return;
  const voices = R.speaker.voices();
  if (!voices.length) { toast('No voices found on this device', 'alert'); return; }
  const lang = String(R.lang || navigator.language || 'en').toLowerCase().split('-')[0];
  const mine = voices.filter((v) => String(v.lang).toLowerCase().startsWith(lang)), rest = voices.filter((v) => !mine.includes(v));
  const cur = (R.speaker.pickVoice() || {}).name;
  const row = (v) => `<button class="voice ${v.name === cur ? 'on' : ''}" data-v="${esc(v.name)}"><b>${esc(v.name)}</b><small>${esc(v.lang)}${v.localService ? '' : ' · online'}</small></button>`;
  openSheet({
    title: 'Voice', cls: 'small',
    body: `<div class="voices">${mine.map(row).join('')}${rest.length ? `<details ${mine.length ? '' : 'open'}><summary class="muted sm">Other languages (${rest.length})</summary>${rest.map(row).join('')}</details>` : ''}</div>
      <p class="muted xs mt">Voices come from your device and browser. Ones marked “natural” sound best (Edge has many).</p>`,
    onMount(el, api) {
      el.addEventListener('click', (e) => {
        const x = e.target.closest('[data-v]');
        if (!x || !R || !R.speaker) return;
        rs().voice = x.dataset.v; touchSettings();
        R.speaker.setVoice(x.dataset.v);
        api.close();
        toast(`Voice: ${esc(x.dataset.v)}`, 'sound', 1600);
      });
    },
  });
}

/* ---------------- keep the screen on, full screen ---------------- */
async function keepAwake() {
  if (!R) return;
  try {
    if (rs().wake !== false && 'wakeLock' in navigator && !document.hidden) {
      if (!R.wake) { R.wake = await navigator.wakeLock.request('screen'); R.wake.addEventListener?.('release', () => { if (R) R.wake = null; }); }
    } else if (R.wake) { await R.wake.release(); R.wake = null; }
  } catch (e) { /* not allowed right now */ }
}
function toggleFullscreen() {
  if (!document.fullscreenEnabled) { toast('Full screen isn’t available here', 'alert', 2000); return; }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
function paintFs() {
  const btn = document.querySelector('[data-act="rdFull"]'), on = !!document.fullscreenElement;
  if (btn) { btn.innerHTML = icon(on ? 'shrink' : 'expand'); btn.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); }
}

/* ---------------- opening the book ---------------- */
function status(html) { const s = document.querySelector('[data-rd-status]'); if (s) { s.innerHTML = html; s.hidden = !html; } }

const attachBtn = () => `<label class="btn">${icon('upload')} Choose the file<input type="file" accept="${ACCEPT}" data-rd-attach hidden></label>`;
function bindAttach(root, b) {
  const inp = root.querySelector('[data-rd-attach]');
  if (inp) inp.addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; await importEbooks([f], { attachTo: b }); app.refresh(); });
}

/** A folder-linked ebook: read it straight from the folder on this computer. */
async function fileFromFolder(root, b) {
  const name = esc(b.ebook.folder || 'ebooks');
  const back = '<button class="btn" data-act="rdClose">Back</button>';
  const dir = await getFolder();
  if (!dir) {
    status(`<p>This ebook is read from your <b>${name}</b> folder, which isn't linked on this device.</p>
      <div class="row gap-s center wrap">${canLinkFolder() ? `<button class="btn btn-primary" data-rd-link>${icon('folder')} Link the folder</button>` : ''}${attachBtn()}${back}</div>`);
    bindAttach(root, b);
    root.querySelector('[data-rd-link]')?.addEventListener('click', async () => { try { await pickFolder(); openBook(root, b); } catch (e) { /* cancelled */ } });
    return null;
  }
  if (!(await folderAccess(dir))) {
    status(`<p>Quire needs your permission to read your <b>${esc(dir.name)}</b> folder again.</p>
      <div class="row gap-s center wrap"><button class="btn btn-primary" data-rd-allow>${icon('folder')} Allow reading the folder</button>${back}</div>`);
    root.querySelector('[data-rd-allow]').addEventListener('click', async () => { if (await folderAccess(dir, true)) openBook(root, b); });
    return null;
  }
  try { return await folderFile(dir, b.ebook.path); } catch (e) {
    status(`<p>Couldn't find <b>${esc(b.ebook.path || b.ebook.name)}</b> in your ${esc(dir.name)} folder. It may have been moved or renamed.</p><div class="row gap-s center wrap">${attachBtn()}${back}</div>`);
    bindAttach(root, b);
    return null;
  }
}

async function openBook(root, b) {
  status(`<div class="spinner"></div><p>Opening ${esc(b.title)}…</p>`);
  let file = null;
  if (b.ebook && b.ebook.source === 'folder') { file = await fileFromFolder(root, b); if (!file) return; } else file = await fileFromStore(root, b);
  if (!file) return;
  await openFile(root, b, file);
}

/** An uploaded ebook: from this device, or downloaded from your account. */
async function fileFromStore(root, b) {
  let rec = await getFile(b.id);
  if (!rec && b.ebook && b.ebook.cloud && cloudState().signedIn) {
    status(`<div class="spinner"></div><p>Downloading ${esc(b.title)}…</p>`);
    try { const blob = await fetchEbook(b); await putFile(b.id, blob, b.ebook.name); rec = await getFile(b.id); } catch (e) { status(`<p>${esc(e.message || 'Could not download this book.')}</p><button class="btn" data-act="rdClose">${icon('back')} Back</button>`); return null; }
  }
  if (!rec) {
    const why = b.ebook && b.ebook.cloud ? 'This book is stored in your account. Sign in on this device to read it here.'
      : b.ebook && b.ebook.local ? 'This ebook is kept on another device only.' : 'The ebook file for this book is not on this device.';
    status(`<p>${esc(why)}</p><div class="row gap-s center wrap">${attachBtn()}<button class="btn" data-act="rdClose">Back</button></div>`);
    bindAttach(root, b);
    return null;
  }
  return asFile(rec);
}

/** A spot to open at, asked for by another page (a highlight's "Open in book"). */
function takeGoto(id) {
  try {
    const raw = sessionStorage.getItem('quire-goto');
    if (!raw) return null;
    sessionStorage.removeItem('quire-goto');
    const g = JSON.parse(raw);
    return g && g.id === id && g.cfi ? g.cfi : null;
  } catch (e) { return null; }
}
const langOf = (book) => { const l = book.metadata && book.metadata.language; return String((Array.isArray(l) ? l[0] : l) || ''); };

async function openFile(root, b, file) {
  await loadFoliate();
  if (!R || R.b !== b) return;
  let book;
  try { book = await makeAnyBook(file); } catch (e) { console.warn(e); status(`<p>This file could not be opened. It may be damaged or protected with DRM.</p><button class="btn" data-act="rdClose">${icon('back')} Back</button>`); return; }
  if (!R || R.b !== b) return;
  R.Overlayer = (await import('../../vendor/foliate-js/overlayer.js')).Overlayer;
  const view = document.createElement('foliate-view');
  R.view = view; R.book = book; R.fixed = book.rendition?.layout === 'pre-paginated';
  // PDFs (and comics on a phone) read best one page at a time, fitted to the screen
  if (R.fixed && ((b.ebook && b.ebook.fmt === 'PDF') || innerWidth < 900)) book.rendition = { ...(book.rendition || {}), spread: 'none' };
  root.querySelector('.reader').classList.toggle('fixed', R.fixed);
  root.querySelector('[data-rd-stage]').prepend(view);
  await view.open(book);
  if (!R || R.view !== view) return;
  R.fracs = view.getSectionFractions();
  R.lang = (view.language && view.language.canonical) || langOf(book);
  // the page renderer reports exactly where the screen starts inside a chapter; the view's own report comes first,
  // so handle it a moment later, once the renderer's detail is in
  view.renderer.addEventListener('relocate', (e) => {
    const x = e.detail || {};
    R.sec = { index: x.index, fraction: x.fraction, size: x.size }; R.reason = x.reason;
    // between chapters the pages slide past a blank spacer page: it is not a place in the book
    R.pad = !R.fixed && Number.isFinite(x.fraction) && (x.fraction >= 1 || x.fraction < 0);
  });
  view.addEventListener('relocate', (e) => queueMicrotask(() => onRelocate(e)));
  view.addEventListener('load', ({ detail: { doc, index } }) => {
    if (!R.fixed) relFonts(doc);
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('click', (e) => onDocClick(e, doc));
    doc.addEventListener('wheel', onWheel, { passive: false });
    doc.addEventListener('selectionchange', () => onSelChange(doc, index));
    doc.addEventListener('pointermove', (e) => hoverAt(e, doc));
    doc.addEventListener('pointerdown', (e) => {
      if (!R) return;
      if (e.pointerType === 'mouse') { R.pointerDown = true; return; }
      if (e.pointerType !== 'touch') return;
      // on a touch screen only a held finger selects text: a quick tap (or the browser's tap-to-search) can't pick a word
      const sel = doc.getSelection();
      if (!sel || sel.isCollapsed) lockSelect(doc, true);
      clearTimeout(R.holdT);
      R.holdT = setTimeout(() => lockSelect(doc, false), HOLD_MS);
    });
    doc.addEventListener('pointerup', (e) => { if (!R) return; R.pointerDown = false; clearTimeout(R.holdT); if (e.pointerType === 'mouse') onSelChange(doc, index); });
    doc.addEventListener('pointercancel', () => { if (R) { R.pointerDown = false; clearTimeout(R.holdT); } });
  });
  view.addEventListener('external-link', (e) => { e.preventDefault(); window.open(e.detail.a.href, '_blank', 'noopener'); });
  view.addEventListener('link', onLink);
  // highlights: drawn when their chapter is shown, opened when tapped
  view.addEventListener('draw-annotation', (e) => {
    const { draw, annotation } = e.detail;
    const n = R && (R.b.notes || []).find((x) => x.cfi === annotation.value);
    draw(R.Overlayer.highlight, { color: hlColor(n) });
  });
  view.addEventListener('create-overlay', (e) => {
    if (!R) return;
    const { index } = e.detail;
    for (const n of R.b.notes || []) if (n.cfi && sectionOf(n.cfi) === index) R.view.addAnnotation({ value: n.cfi }).catch(() => {});
  });
  view.addEventListener('show-annotation', (e) => {
    if (!R) return;
    R.annotAt = Date.now();
    const { value, index, range } = e.detail;
    const n = (R.b.notes || []).find((x) => x.cfi === value);
    if (n && range) showSelBar({ doc: range.startContainer.ownerDocument, index, range, text: n.text, note: n });
  });
  applyLayout();
  // line the ebook up with your book: the publisher's print pages if it has them, else its main text only
  R.print = !R.fixed && hasPrintPages(book);
  R.printItems = R.print ? await printItems(book).catch(() => null) : null;
  if (R.print && !(R.printItems && R.printItems.length)) R.print = false;
  R.printAt = R.print ? printSpots(R.printItems) : null;
  if (!R.fixed) b.ebook.body = bodyRange(book, view.getSectionFractions());
  R.startCur = R.lastCur = R.prevCur = +b.progress || 0;
  R.settling = true; R.openFrac = null;
  const cfi = b.ebook && b.ebook.cfi;
  try { await view.init({ lastLocation: cfi || undefined, showTextStart: !cfi }); } catch (e) { await view.init({ showTextStart: true }).catch(() => view.next()); }
  // your page moved on outside the reader (a page update, or the file was just attached): open there
  const pages = sharedPages(b), prog = +b.progress || 0;
  let jumped = false;
  if (pages && prog && b.ebook) {
    const moved = prog !== b.ebook.at;
    // your page is the truth: open there if it moved on elsewhere, or if the spot the file resumed at isn't that page
    const here = R.here ? pageFor(R.here.d, R.here.frac) : -1;
    if (moved || Math.abs(here - prog) > 1) { const went = await goToPage(prog); jumped = went && moved; }
    b.ebook.at = prog;
  }
  await new Promise((r) => setTimeout(r, 150));
  if (!R || R.view !== view) return;
  R.settling = false;
  R.openFrac = (view.lastLocation && view.lastLocation.fraction) ?? R.openFrac;
  if (jumped) toast(`Opened at page ${prog}, where you are in the book`, 'bookmark', 3200);
  status('');
  R.tick = Date.now();
  document.querySelector('.reader')?.classList.add('ready');
  if (R.fixed) { document.querySelector('[data-act="rdSpeak"]')?.setAttribute('hidden', ''); }
  computeChapters().then(() => { if (R && R.here) paintChrome(R.here.d, R.here.endFrac); }).catch(() => {});
  // opened from a highlight on the book page: go there, with the way back to your page
  const want = takeGoto(b.id);
  if (want) jumpTo(want);
  else if (!localStorage.getItem('quire-reader-tips')) {
    try { localStorage.setItem('quire-reader-tips', '1'); } catch (e) { /* private mode */ }
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) toast('Turn pages with the arrow keys, the scroll wheel or a click on either side. Press ? for all shortcuts.', 'bookOpen', 6500);
    else toast('Tap either side to turn the page. Hold a word to highlight or look it up.', 'bookOpen', 5500);
  }
}

/* ---------------- type and page ---------------- */
function openSettings() {
  if (!R) return;
  const st = rs();
  const seg = (key, opts) => `<div class="seg" data-rs="${key}">${opts.map(([v, l]) => `<button class="${String(st[key]) === String(v) ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const common = `
    <div class="field">Brightness<input type="range" class="rs-dim" min="0" max="0.7" step="0.05" value="${0.7 - Math.min(0.7, +st.dim || 0)}" data-rs-dim aria-label="Brightness"></div>
    <div class="field">Page-turn animation${seg('anim', [['true', 'On'], ['false', 'Off']])}</div>
    <div class="field">Keep the screen on while reading${seg('wake', [['true', 'On'], ['false', 'Off']])}</div>
    <button class="link-sm" data-k="keys">${icon('grid')} Keyboard shortcuts</button>`;
  const body = R.fixed
    ? `<div class="rs-grid">
        <div class="field">Fit${seg('zoom', [['fit-page', 'Whole page'], ['fit-width', 'Page width']])}</div>
        <div class="field">Dark pages <span class="opt">flips white pages to black</span>${seg('pdfDark', [['false', 'Off'], ['true', 'On']])}</div>
        ${common}</div>`
    : `<div class="rs-grid">
        <div class="field">Text size<div class="row gap-s"><button class="btn sm" data-rs-size="-10" aria-label="Smaller text">A−</button><b class="rs-size" data-rs-size-val>${st.size}%</b><button class="btn sm" data-rs-size="10" aria-label="Larger text">A+</button></div></div>
        <div class="field">Font${seg('font', [['publisher', 'Book'], ['serif', 'Serif'], ['sans', 'Sans'], ['mono', 'Mono']])}</div>
        <div class="field">Line spacing${seg('lh', [['1.3', 'Tight'], ['1.5', 'Normal'], ['1.8', 'Loose']])}</div>
        <div class="field">Margins${seg('margin', [['s', 'Narrow'], ['m', 'Normal'], ['l', 'Wide']])}</div>
        <div class="field">Text alignment${seg('align', [['book', 'As the book'], ['left', 'Left'], ['justify', 'Justified']])}</div>
        <div class="field">Page${seg('page', [['app', 'Theme'], ['paper', 'Paper'], ['sepia', 'Sepia'], ['grey', 'Grey'], ['night', 'Night']])}</div>
        <div class="field">Layout${seg('flow', [['paginated', 'Pages'], ['scrolled', 'Scroll']])}</div>
        <div class="field" data-cols ${st.flow === 'scrolled' ? 'hidden' : ''}>Columns on wide screens${seg('cols', [['auto', 'Two'], ['one', 'One']])}</div>
        ${common}</div>`;
  openSheet({
    title: 'Type and page', body,
    onMount: (el) => {
      el.addEventListener('click', (e) => {
        const st = rs();
        if (e.target.closest('[data-k="keys"]')) { showKeys(); return; }
        const sz = e.target.closest('[data-rs-size]');
        if (sz) { st.size = clamp(st.size + +sz.dataset.rsSize, 60, 220); el.querySelector('[data-rs-size-val]').textContent = `${st.size}%`; touchSettings(); applyLayout(); return; }
        const bt = e.target.closest('[data-rs] button');
        if (!bt) return;
        const key = bt.parentElement.dataset.rs, v = bt.dataset.v;
        st[key] = key === 'lh' ? +v : v === 'true' ? true : v === 'false' ? false : v;
        bt.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === bt));
        if (key === 'flow') { const c = el.querySelector('[data-cols]'); if (c) c.hidden = v === 'scrolled'; }
        touchSettings(); applyLayout();
        if (key === 'wake') keepAwake();
      });
      const dim = el.querySelector('[data-rs-dim]');
      dim.addEventListener('input', () => { rs().dim = Math.round((0.7 - +dim.value) * 100) / 100; applyLayout(); });
      dim.addEventListener('change', () => touchSettings());
    },
  });
}

/* ---------------- view ---------------- */
export default {
  title: 'Reading',
  focus: true,
  /** A quiet refresh (covers arrived, another device's changes synced): keep the book open and take in the changes. */
  refresh() {
    if (!R || !R.view || !R.book || R.settling) return false; // still opening, or showing a message: start over
    const fresh = getBook(R.b.id);
    if (!fresh) { app.go('#/library'); return true; }
    if (fresh !== R.b) adoptBook(fresh);
    if (layoutKey() !== R.layoutKey) applyLayout();
    if (R.here) paintChrome(R.here.d, R.here.endFrac);
    return true;
  },
  render({ params: [id] }) {
    const b = getBook(id);
    if (!b) return `<div class="page">${emptyState('alert', 'Book not found', 'It may have been deleted.', '<a class="btn" href="#/library">Back to library</a>')}</div>`;
    const frac = (b.ebook && b.ebook.fraction) || 0;
    return `<div class="reader" data-book="${b.id}">
      <header class="rdr-top">
        <button class="icon-btn" data-act="rdClose" aria-label="Close the book" data-tip="Close (Esc)">${icon('back')}</button>
        <div class="rdr-title"><b>${esc(b.title)}</b><small data-rd-chapter>${esc(b.author || '')}</small></div>
        <button class="icon-btn" data-act="rdSearch" aria-label="Search the book" data-tip="Search (/)">${icon('search')}</button>
        <button class="icon-btn" data-act="rdSpeak" aria-label="Read aloud" data-tip="Read aloud (R)" ${speechSupported() ? '' : 'hidden'}>${icon('sound')}</button>
        <button class="icon-btn rdr-bm" data-act="rdMark" aria-label="Bookmark this page" aria-pressed="false" data-tip="Bookmark (B)">${icon('bookmark')}</button>
        <button class="icon-btn" data-act="rdToc" aria-label="Contents, highlights and bookmarks" data-tip="Contents and notes (T)">${icon('list')}</button>
        <button class="icon-btn rdr-aa" data-act="rdSettings" aria-label="Type and page settings" data-tip="Type and page (A)">Aa</button>
        ${document.fullscreenEnabled ? `<button class="icon-btn rdr-fs" data-act="rdFull" aria-label="Full screen" data-tip="Full screen (F)">${icon('expand')}</button>` : ''}
      </header>
      <div class="rdr-stage" data-rd-stage><div class="rdr-status" data-rd-status><div class="spinner"></div><p>Opening ${esc(b.title)}…</p></div><span class="rdr-ribbon" data-rd-ribbon hidden></span><div class="rdr-dim" aria-hidden="true"></div></div>
      <button class="rdr-zone prev" data-act="rdPrev" aria-label="Previous page"><span>${icon('back')}</span></button>
      <button class="rdr-zone next" data-act="rdNext" aria-label="Next page"><span>${icon('next')}</span></button>
      <div class="sel-bar" data-selbar role="toolbar" aria-label="Highlight, note and more" hidden></div>
      <button class="rdr-back" data-act="rdBack" data-rd-back hidden>${icon('back')} Back to <b>page</b></button>
      <div class="tts-bar" data-tts role="group" aria-label="Read aloud" hidden>
        <button class="icon-btn sm" data-act="ttsSkip" data-dir="-1" aria-label="Previous paragraph">${icon('skipBack')}</button>
        <button class="icon-btn tts-play" data-act="ttsPlay" data-tts-play aria-label="Pause reading aloud">${icon('pause')}</button>
        <button class="icon-btn sm" data-act="ttsSkip" data-dir="1" aria-label="Next paragraph">${icon('skipFwd')}</button>
        <button class="tts-pill" data-act="ttsRate" data-tts-rate aria-label="Reading speed" data-tip="Speed">1×</button>
        <button class="icon-btn sm" data-act="ttsVoice" aria-label="Choose a voice" data-tip="Voice">${icon('user')}</button>
        <button class="tts-pill" data-act="ttsSleep" data-tts-sleep aria-label="Sleep timer" data-tip="Sleep timer">${icon('moon')}<span></span></button>
        <button class="icon-btn sm" data-act="ttsStop" aria-label="Stop reading aloud">${icon('x')}</button>
      </div>
      <footer class="rdr-bot">
        <button class="btn sm btn-primary" data-act="rdFinish" data-rd-finish hidden>${icon('check')} Mark as finished</button>
        <div class="rdr-track"><div class="rdr-ticks" data-rd-ticks aria-hidden="true"></div><input class="rdr-slider" type="range" min="0" max="1" step="0.0005" value="${frac}" data-rd-slider aria-label="Position in the book"><div class="rdr-scrub" data-rd-scrub hidden></div></div>
        <div class="rdr-meta"><button class="rdr-loc" data-act="rdMatch" data-rd-loc data-tip="Not your page? Tap to match it" aria-label="Match the page to your book">${b.ebook ? esc(b.ebook.fmt || '') : ''}</button><span class="rdr-left" data-rd-left></span><span data-rd-pct>${Math.round(frac * 100)}%</span></div>
      </footer>
      <div class="rdr-thin" aria-hidden="true"><i></i></div>
    </div>`;
  },
  mount(root, { params: [id] }) {
    const b = getBook(id);
    if (!b) return;
    R = {
      b, view: null, book: null, fixed: false, active: 0, tick: Date.now(), startCur: +b.progress || 0, lastCur: +b.progress || 0, prevCur: +b.progress || 0,
      readPages: 0, sliding: false, settling: true, openFrac: null, jumping: false, jumpFrac: null, back: null,
      wheel: { acc: 0, last: 0, lastTurn: 0, prevAbs: 0, locked: false }, hlIndex: new Map(), chapters: [], tocFrac: new Map(),
      sel: null, speaker: null, wake: null, lang: '', sleepAt: 0,
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', paintFs);
    // the slider: where you'd land, while you drag
    const slider = root.querySelector('[data-rd-slider]'), scrub = root.querySelector('[data-rd-scrub]');
    const scrubAt = () => {
      if (!R) return;
      const f = +slider.value, ch = R.chapters.length ? chapterAt(f) : null;
      const pg = R.book && sharedPages(R.b) && inMainText(f) ? pageAtFrac(f) : 0;
      scrub.innerHTML = `<b>${pg ? `Page ${pg}` : `${Math.round(f * 100)}%`}</b>${ch && ch.label ? `<small>${esc(clip(ch.label, 46))}</small>` : ''}`;
      scrub.hidden = false;
      const r = slider.getBoundingClientRect(), tr = slider.parentElement.getBoundingClientRect();
      scrub.style.left = `${clamp(r.left - tr.left + 9 + f * (r.width - 18), 60, tr.width - 60)}px`;
      const p = root.querySelector('[data-rd-pct]');
      if (p) p.textContent = `${Math.round(f * 100)}%`;
    };
    slider.addEventListener('pointerdown', () => { R.sliding = true; });
    slider.addEventListener('input', () => { R.sliding = true; scrubAt(); });
    slider.addEventListener('change', () => { scrub.hidden = true; R.sliding = false; jumpTo(parseFloat(slider.value)); });
    slider.addEventListener('blur', () => { scrub.hidden = true; });
    // tap or click the page margins, and scroll anywhere on the page
    const stage = root.querySelector('[data-rd-stage]');
    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('click', (e) => { if (e.target.closest('.rdr-status, button, a, input, label')) return; clickAt(e.clientX); });
    stage.addEventListener('pointermove', (e) => hoverAt(e, null));
    // the selection toolbar keeps the selection when you press its buttons
    const bar = root.querySelector('[data-selbar]');
    bar.addEventListener('pointerdown', (e) => e.preventDefault());
    bar.addEventListener('click', (e) => { const x = e.target.closest('[data-sb]'); if (x) selAction(x.dataset.sb, x.dataset.v); });
    // buttons clicked with a mouse let go of focus, so Space and the arrow keys keep turning pages
    root.addEventListener('click', (e) => { if (e.detail > 0 && e.target.closest('button')) setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'BUTTON' && root.contains(a)) a.blur(); }, 0); });
    R.onVis = () => {
      if (!R) return;
      if (document.hidden) { R.active += Math.min(Date.now() - R.tick, 5 * 60 * 1000); saveSpot(); } else keepAwake();
      R.tick = Date.now();
    };
    document.addEventListener('visibilitychange', R.onVis);
    R.onResize = () => { hideSelBar(); const r = R && !R.fixed && R.view && R.view.renderer; if (r && r.getAttribute('margin') !== `${pageMargin()}px`) r.setAttribute('margin', `${pageMargin()}px`); };
    addEventListener('resize', R.onResize);
    keepAwake();
    openBook(root, b).catch((e) => { console.error(e); status('<p>Something went wrong opening this book.</p>'); });
  },
  unmount() {
    if (!R) return;
    const { mins, pages } = endSession();
    if (R.speaker) R.speaker.stop();
    if (R.wake) R.wake.release().catch(() => {});
    clearTimeout(R.sleepT); clearTimeout(R.selT); clearTimeout(R.jumpT); clearTimeout(R.ttsT); clearTimeout(R.hintT); clearTimeout(R.clickT); clearTimeout(R.holdT);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', paintFs);
    document.removeEventListener('visibilitychange', R.onVis);
    removeEventListener('resize', R.onResize);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    try { R.view && R.view.close(); } catch (e) { /* already closed */ }
    try { R.book && R.book.destroy && R.book.destroy(); } catch (e) { /* nothing to free */ }
    R = null;
    if (pages >= 1 || mins >= 2) {
      const what = [pages ? plural(pages, 'page') : '', mins ? `${mins} min` : ''].filter(Boolean).join(' in ');
      setTimeout(() => toast(`Nice reading: ${what}`, 'bookOpen', 3200), 380);
    }
  },
};

/* ---------------- changes from elsewhere ----------------
   Syncing brings in a fresh copy of every book. The reader keeps the book open and reads on with the newer copy;
   if your page moved on on another device, it follows you there. */
function adoptBook(fresh) {
  const old = R.b;
  if ((old.updated || 0) >= (fresh.updated || 0)) {
    // the copy open here is as new (it may have moved on while the sync ran): it stays the one that's kept
    const i = S.books.indexOf(fresh);
    if (i >= 0) { S.books[i] = old; save(); }
    return;
  }
  R.b = fresh;
  fresh.ebook = { ...(old.ebook || {}), ...(fresh.ebook || {}) };
  if (old.ebook && Array.isArray(old.ebook.body)) fresh.ebook.body = old.ebook.body;
  // highlights made or removed elsewhere
  const had = new Set((old.notes || []).filter((n) => n.cfi).map((n) => n.cfi)), has = new Set();
  for (const n of fresh.notes || []) if (n.cfi) { has.add(n.cfi); R.view.addAnnotation({ value: n.cfi }).catch(() => {}); }
  for (const v of had) if (!has.has(v)) R.view.deleteAnnotation({ value: v }).catch(() => {});
  const was = +old.progress || 0, now = +fresh.progress || 0;
  if (now && now !== was && sharedPages(fresh)) followPage(now);
}
/** Go to your page without counting it as a page turn, like opening the book there. */
async function followPage(page) {
  const view = R.view;
  R.settling = true; R.openFrac = null;
  const went = await goToPage(page);
  await new Promise((r) => setTimeout(r, 150));
  if (!R || R.view !== view) return;
  R.settling = false;
  R.openFrac = (view.lastLocation && view.lastLocation.fraction) ?? R.openFrac;
  R.lastCur = R.prevCur = page;
  R.b.ebook.at = page;
  if (R.here) paintChrome(R.here.d, R.here.endFrac);
  if (went) toast(`Moved to page ${page}, where you are in the book`, 'bookmark', 3200);
}

/* ---------------- actions ---------------- */
defineActions({
  rdClose() { app.go(R ? `#/book/${R.b.id}` : '#/library'); },
  rdMatch() {
    if (!R || !R.here || !sharedPages(R.b)) return;
    const b = R.b, cur = pageFor(R.here.d, R.here.frac);
    const what = /paperback|hardcover/i.test(b.format) ? `your ${b.format.toLowerCase()}` : 'your book';
    openSheet({
      title: 'Match your page', cls: 'small',
      body: `<p class="muted sm">Not the page you're on in ${what}? Type the right page and Quire lines the ebook up with it. Each match makes it more exact.</p>
        <label class="field">Page in ${what}<input class="input" type="number" inputmode="numeric" min="0" max="${+b.pages}" value="${cur}" data-k="p"></label>
        <div class="row gap end mt"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-k="ok">Match page</button></div>`,
      onMount(el, api) {
        const inp = el.querySelector('[data-k="p"]');
        setTimeout(() => { inp.focus(); inp.select(); }, 320);
        const go = () => {
          const p = clamp(Math.round(+inp.value || 0), 0, +b.pages);
          if (!R || R.b !== b) return api.close();
          if (R.print && printLabel(R.here.d)) b.ebook.printOffset = p - printLabel(R.here.d);
          else addMark(b, 'ebook', R.here.frac, p);
          b.progress = p; b.ebook.at = p; R.lastCur = p; R.prevCur = p; R.shown = p;
          touch(b);
          const loc = document.querySelector('[data-rd-loc]');
          if (loc) loc.textContent = `Page ${p} of ${b.pages}${b.pagesEstimated ? ' (est.)' : ''}`;
          api.close(); toast(`Matched: this is page ${p}`, 'check');
        };
        el.querySelector('[data-k="ok"]').onclick = go;
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      },
    });
  },
  rdPrev() { turn('left'); },
  rdNext() { turn('right'); },
  rdBack() { if (!R || !R.back) return; const { cfi } = R.back; hideBack(); R.jumping = false; R.jumpFrac = null; Promise.resolve(R.view.goTo(cfi)).catch(() => {}); },
  rdToc() { openPanel('toc'); },
  rdSearch() { openSearch(); },
  rdMark() { toggleBookmark(); },
  rdSpeak() { toggleSpeech(); },
  rdFull() { toggleFullscreen(); },
  rdSettings() { openSettings(); },
  async rdFinish() {
    if (!R) return;
    const b = R.b;
    endSession();
    R.active = 0; R.tick = Date.now(); R.startCur = R.lastCur; R.readPages = 0;
    celebrateFinish(b);
  },
  ttsPlay() { if (R && R.speaker) { if (R.speaker.paused) R.speaker.resume(); else R.speaker.pause(); } },
  ttsSkip(el) { if (R && R.speaker) R.speaker.skip(+el.dataset.dir); },
  ttsStop() { if (R && R.speaker) R.speaker.stop(); },
  ttsVoice() { voicePicker(); },
  ttsRate() {
    if (!R || !R.speaker) return;
    const st = rs(), i = RATES.indexOf(+st.rate);
    st.rate = RATES[(i + 1) % RATES.length];
    touchSettings();
    R.speaker.setRate(st.rate);
    paintTts();
  },
  ttsSleep() {
    if (!R) return;
    R.sleepStep = R.sleepAt ? ((R.sleepStep || 0) + 1) % SLEEP.length : 1;
    const next = SLEEP[R.sleepStep];
    clearTimeout(R.sleepT);
    R.sleepAt = next ? Date.now() + next * 60000 : 0;
    if (next) R.sleepT = setTimeout(() => { if (R && R.speaker) { R.speaker.pause(); R.sleepAt = 0; paintSleep(); toast('Sleep timer: reading paused', 'moon', 4000); } }, next * 60000);
    paintSleep();
    toast(next ? `Stops reading in ${next} min` : 'Sleep timer off', 'moon', 1400);
  },
});

/** Shown on the book page: what we know about the attached file. */
export const ebookLine = (b) => (b.ebook ? [b.ebook.size ? fmtSize(b.ebook.size) : '', b.ebook.fraction > 0.001 ? `${Math.round(b.ebook.fraction * 100)}% read` : 'Not opened yet'].filter(Boolean).join(' · ') : '');
