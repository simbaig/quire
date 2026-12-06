// Quire — the ebook reader: pages or scrolling, contents, type and page colour, position kept per book.
import { S, getBook, touch, touchSettings, addSession, isAudio, today } from '../store.js';
import { app, defineActions } from '../core.js';
import { icon, esc, openSheet, cssVar, emptyState, clamp, reduced, toast } from '../ui.js';
import { getFile, putFile, asFile, ACCEPT, fmtSize, getFolder, folderAccess, folderFile, pickFolder, canLinkFolder } from '../files.js';
import { loadFoliate, makeAnyBook, importEbooks } from '../ebook.js';
import { celebrateFinish } from '../flows.js';
import { fetchEbook, cloudState } from '../sync.js';
import { pageAt as edPage, fractionAt, addMark, bodyRange, hasPrintPages, sharedPages } from '../editions.js';

const DEF = { size: 100, lh: 1.5, font: 'publisher', page: 'app', flow: 'paginated' };
const rs = () => (S.settings.reader = { ...DEF, ...(S.settings.reader || {}) });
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

let R = null; // the open reader: { view, book, b, ... }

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
    p, li, blockquote, dd { -webkit-hyphens: auto; hyphens: auto; widows: 2; orphans: 2; }
    pre { white-space: pre-wrap !important; }
    img, svg, video { max-width: 100%; }
    aside[epub|type~="endnote"], aside[epub|type~="footnote"], aside[epub|type~="note"], aside[epub|type~="rearnote"] { display: none; }`;
}

function applyLayout() {
  if (!R || !R.view || !R.view.renderer) return;
  const st = rs(), r = R.view.renderer;
  // page colours restyle text; PDFs and comics keep their own look on the app's background
  const c = R.fixed ? { bg: cssVar('--bg') || '#000', fg: cssVar('--text') || '#eee', dark: true } : colors();
  const stage = document.querySelector('[data-rd-stage]');
  if (stage) { stage.style.background = c.bg; stage.style.colorScheme = c.dark ? 'dark' : 'light'; }
  const reader = document.querySelector('.reader');
  if (reader) { reader.style.setProperty('--rd-bg', c.bg); reader.style.setProperty('--rd-fg', c.fg); }
  if (R.fixed) { r.setAttribute('zoom', 'fit-page'); return; }
  r.setAttribute('flow', st.flow);
  r.setAttribute('margin', '52px');
  r.setAttribute('gap', '6%');
  r.setAttribute('max-inline-size', '680px');
  r.setAttribute('max-column-count', '2');
  if (!reduced()) r.setAttribute('animated', ''); else r.removeAttribute('animated');
  r.setStyles?.(bookCSS());
}

/* ---------------- position, progress and the reading session ----------------
   The ebook's own "locations" never become your page numbers. Its position (0–100%) is mapped onto the
   book's page count (your paperback's, if you track one), so paper and ebook stay in step, and only
   real page turns change your page: opening the book does not. */
const flatItems = (items) => (items || []).flatMap((i) => [i, ...flatItems(i.subitems)]);
const BYTES_PER_PRINTED_PAGE = 2000; // foliate counts a location per 1500 bytes of the file's text and markup
/** Where the screen starts, as a fraction of the book (the page you're on, not the end of a two-page spread). */
function startFrac(d) {
  if (R.fixed) { const n = (d.section && d.section.total) || R.book.sections.length || 1; return n > 1 ? clamp(((d.section && d.section.current) || 0) / (n - 1), 0, 1) : 0; }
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
let saveT = 0;
function onRelocate(e) {
  if (!R) return;
  const d = e.detail || {}, b = R.b;
  const now = Date.now();
  R.active += Math.min(now - R.tick, 5 * 60 * 1000);
  R.tick = now;
  const endFrac = clamp(d.fraction || 0, 0, 1);
  const frac = startFrac(d);
  R.here = { d, frac };
  // a book with no page count yet: PDFs and comics have real pages; for text, estimate printed pages
  if (!(+b.pages)) {
    const est = R.fixed ? R.book.sections.length : Math.round((((d.location && d.location.total) || 0) * 1500) / BYTES_PER_PRINTED_PAGE);
    if (est > 0) { b.pages = est; b.pagesEstimated = !R.fixed; }
  }
  const cur = pageFor(d, frac);
  const still = R.settling || (R.openFrac != null && Math.abs(endFrac - R.openFrac) < 0.0004);
  const shown = still && +b.progress ? Math.min(+b.progress, +b.pages || Infinity) : cur; // until you turn a page, show your page
  // header and footer
  const chap = document.querySelector('[data-rd-chapter]');
  if (chap) chap.textContent = (d.tocItem && d.tocItem.label) || b.author || '';
  const slider = document.querySelector('[data-rd-slider]');
  if (slider && !R.sliding) slider.value = endFrac;
  const pctEl = document.querySelector('[data-rd-pct]'), locEl = document.querySelector('[data-rd-loc]');
  if (pctEl) pctEl.textContent = `${Math.round(endFrac * 100)}%`;
  if (locEl) locEl.textContent = shown ? `Page ${shown} of ${b.pages}${b.pagesEstimated ? ' (est.)' : ''}` : '';
  const fin = document.querySelector('[data-rd-finish]');
  if (fin) fin.hidden = !(endFrac > 0.985 && b.status !== 'finished');
  // where the file is open (written in a moment, not on every page turn)
  b.ebook = { ...(b.ebook || {}), cfi: d.cfi || b.ebook?.cfi || '', fraction: endFrac };
  // the spot the book opened at is not a page turn, so it never changes your page
  if (R.settling) { R.openFrac = endFrac; return; }
  if (R.openFrac != null && Math.abs(endFrac - R.openFrac) < 0.0004) return;
  R.openFrac = null;
  if (cur) { b.progress = cur; b.ebook.at = cur; R.lastCur = cur; }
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
function endSession() {
  if (!R) return;
  clearTimeout(saveT);
  saveSpot();
  R.active += Math.min(Date.now() - R.tick, 60 * 1000);
  const mins = Math.round(R.active / 60000);
  const from = R.startCur || 0, to = R.lastCur || from;
  if (mins >= 1 || to > from) addSession({ bookId: R.b.id, minutes: mins, pages: isAudio(R.b) ? 0 : Math.max(0, to - from), from, to, ebook: true });
}

/** Open the ebook at a page of your book. Returns true when it moved. */
async function goToPage(page) {
  const b = R.b, view = R.view;
  if (R.print) {
    const want = page - (+b.ebook.printOffset || 0);
    const items = flatItems(R.book.pageList).filter((p) => /^\d+$/.test(String(p.label || '').trim()));
    const item = items.find((p) => +p.label === want) || items.filter((p) => +p.label <= want).pop();
    if (item) { await view.goTo(item.href).catch(() => {}); return true; }
  }
  const f = fractionAt(b, 'ebook', page);
  if (R.fixed) { const n = R.book.sections.length; await view.goTo(Math.round(f * Math.max(0, n - 1))).catch(() => {}); return true; }
  if (R.here && Math.abs(f - R.here.frac) <= 0.002) return false;
  await view.goToFraction(f).catch(() => {});
  return true;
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
  const back = `<button class="btn" data-act="rdClose">Back</button>`;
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
  try { return await folderFile(dir, b.ebook.path); }
  catch (e) {
    status(`<p>Couldn't find <b>${esc(b.ebook.path || b.ebook.name)}</b> in your ${esc(dir.name)} folder. It may have been moved or renamed.</p><div class="row gap-s center wrap">${attachBtn()}${back}</div>`);
    bindAttach(root, b);
    return null;
  }
}

async function openBook(root, b) {
  status(`<div class="spinner"></div><p>Opening ${esc(b.title)}…</p>`);
  let file = null;
  if (b.ebook && b.ebook.source === 'folder') { file = await fileFromFolder(root, b); if (!file) return; }
  else file = await fileFromStore(root, b);
  if (!file) return;
  await openFile(root, b, file);
}

/** An uploaded ebook: from this device, or downloaded from your account. */
async function fileFromStore(root, b) {
  let rec = await getFile(b.id);
  if (!rec && b.ebook && b.ebook.cloud && cloudState().signedIn) {
    status(`<div class="spinner"></div><p>Downloading ${esc(b.title)}…</p>`);
    try { const blob = await fetchEbook(b); await putFile(b.id, blob, b.ebook.name); rec = await getFile(b.id); }
    catch (e) { status(`<p>${esc(e.message || 'Could not download this book.')}</p><button class="btn" data-act="rdClose">${icon('back')} Back</button>`); return null; }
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

async function openFile(root, b, file) {
  await loadFoliate();
  if (!R || R.b !== b) return;
  let book;
  try { book = await makeAnyBook(file); }
  catch (e) { console.warn(e); status(`<p>This file could not be opened. It may be damaged or protected with DRM.</p><button class="btn" data-act="rdClose">${icon('back')} Back</button>`); return; }
  if (!R || R.b !== b) return;
  const view = document.createElement('foliate-view');
  R.view = view; R.book = book; R.fixed = book.rendition?.layout === 'pre-paginated';
  // PDFs (and comics on a phone) read best one page at a time, fitted to the screen
  if (R.fixed && ((b.ebook && b.ebook.fmt === 'PDF') || innerWidth < 900)) book.rendition = { ...(book.rendition || {}), spread: 'none' };
  root.querySelector('.reader').classList.toggle('fixed', R.fixed);
  root.querySelector('[data-rd-stage]').append(view);
  await view.open(book);
  if (!R || R.view !== view) return;
  // the page renderer reports exactly where the screen starts inside a chapter; the view's own report comes first,
  // so handle it a moment later, once the renderer's detail is in
  R.fracs = view.getSectionFractions();
  view.renderer.addEventListener('relocate', (e) => { const x = e.detail || {}; R.sec = { index: x.index, fraction: x.fraction }; });
  view.addEventListener('relocate', (e) => queueMicrotask(() => onRelocate(e)));
  view.addEventListener('load', ({ detail: { doc } }) => {
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('click', (e) => { if (!e.target.closest('a') && !String(doc.getSelection && doc.getSelection())) toggleBars(); });
  });
  view.addEventListener('external-link', (e) => { e.preventDefault(); window.open(e.detail.a.href, '_blank', 'noopener'); });
  applyLayout();
  // line the ebook up with your book: the publisher's print pages if it has them, else its main text only
  R.print = !R.fixed && hasPrintPages(book);
  R.printItems = R.print ? await printItems(book).catch(() => null) : null;
  if (R.print && !(R.printItems && R.printItems.length)) R.print = false;
  if (!R.fixed) b.ebook.body = bodyRange(book, view.getSectionFractions());
  R.startCur = R.lastCur = +b.progress || 0;
  R.settling = true; R.openFrac = null;
  const cfi = b.ebook && b.ebook.cfi;
  try { await view.init({ lastLocation: cfi || undefined, showTextStart: !cfi }); }
  catch (e) { await view.init({ showTextStart: true }).catch(() => view.next()); }
  // your page moved on outside the reader (a paperback or audiobook update, or the file was just attached): open there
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
  if (R.fixed) document.querySelector('[data-act="rdSettings"]')?.setAttribute('hidden', '');
}

function onKey(e) {
  if (!R || !R.view || document.querySelector('.sheet-wrap')) return;
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); R.view.goLeft(); }
  else if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && rs().flow === 'paginated')) { e.preventDefault(); R.view.goRight(); }
  else if (k === 'Escape') app.go(`#/book/${R.b.id}`);
}
function toggleBars(force) {
  const el = document.querySelector('.reader');
  if (el) el.classList.toggle('bars-off', force === undefined ? !el.classList.contains('bars-off') : !force);
}

/* ---------------- view ---------------- */
export default {
  title: 'Reading',
  focus: true,
  render({ params: [id] }) {
    const b = getBook(id);
    if (!b) return `<div class="page">${emptyState('alert', 'Book not found', 'It may have been deleted.', '<a class="btn" href="#/library">Back to library</a>')}</div>`;
    return `<div class="reader" data-book="${b.id}">
      <header class="rdr-top">
        <button class="icon-btn" data-act="rdClose" aria-label="Close the book">${icon('back')}</button>
        <div class="rdr-title"><b>${esc(b.title)}</b><small data-rd-chapter>${esc(b.author || '')}</small></div>
        <button class="icon-btn" data-act="rdToc" aria-label="Contents" data-tip="Contents">${icon('list')}</button>
        <button class="icon-btn rdr-aa" data-act="rdSettings" aria-label="Type and page settings" data-tip="Type and page">Aa</button>
      </header>
      <div class="rdr-stage" data-rd-stage><div class="rdr-status" data-rd-status><div class="spinner"></div><p>Opening ${esc(b.title)}…</p></div></div>
      <button class="rdr-zone prev" data-act="rdPrev" aria-label="Previous page"><span>${icon('back')}</span></button>
      <button class="rdr-zone next" data-act="rdNext" aria-label="Next page"><span>${icon('next')}</span></button>
      <footer class="rdr-bot">
        <button class="btn sm btn-primary" data-act="rdFinish" data-rd-finish hidden>${icon('check')} Mark as finished</button>
        <input class="rdr-slider" type="range" min="0" max="1" step="0.0005" value="${(b.ebook && b.ebook.fraction) || 0}" data-rd-slider aria-label="Position in the book">
        <div class="rdr-meta"><button class="rdr-loc" data-act="rdMatch" data-rd-loc data-tip="Not your page? Tap to match it" aria-label="Match the page to your book">${b.ebook ? esc(b.ebook.fmt || '') : ''}</button><span data-rd-pct>${Math.round(((b.ebook && b.ebook.fraction) || 0) * 100)}%</span></div>
      </footer>
    </div>`;
  },
  mount(root, { params: [id] }) {
    const b = getBook(id);
    if (!b) return;
    R = { b, view: null, book: null, fixed: false, active: 0, tick: Date.now(), startCur: +b.progress || 0, lastCur: +b.progress || 0, sliding: false, settling: true, openFrac: null };
    document.addEventListener('keydown', onKey);
    const slider = root.querySelector('[data-rd-slider]');
    slider.addEventListener('pointerdown', () => { R.sliding = true; });
    slider.addEventListener('change', () => { R.sliding = false; R.view && R.view.goToFraction(parseFloat(slider.value)); });
    slider.addEventListener('input', () => { const p = root.querySelector('[data-rd-pct]'); if (p) p.textContent = `${Math.round(slider.value * 100)}%`; });
    R.onVis = () => { if (!R) return; if (document.hidden) { R.active += Math.min(Date.now() - R.tick, 5 * 60 * 1000); saveSpot(); } R.tick = Date.now(); };
    document.addEventListener('visibilitychange', R.onVis);
    openBook(root, b).catch((e) => { console.error(e); status('<p>Something went wrong opening this book.</p>'); });
  },
  unmount() {
    if (!R) return;
    endSession();
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', R.onVis);
    try { R.view && R.view.close(); } catch (e) { /* already closed */ }
    try { R.book && R.book.destroy && R.book.destroy(); } catch (e) { /* nothing to free */ }
    R = null;
  },
};

/* ---------------- actions ---------------- */
function tocHTML(items, cur, depth = 0) {
  return `<ul class="toc-list${depth ? ' sub' : ''}">${items.map((it) => `<li><button class="toc-item ${cur && cur === it.href ? 'on' : ''}" data-href="${esc(it.href || '')}" ${it.href ? '' : 'disabled'}>${esc(String(it.label || '').trim() || 'Untitled')}</button>${it.subitems && it.subitems.length ? tocHTML(it.subitems, cur, depth + 1) : ''}</li>`).join('')}</ul>`;
}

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
          b.progress = p; b.ebook.at = p; R.lastCur = p;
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
  rdPrev() { R && R.view && R.view.goLeft(); },
  rdNext() { R && R.view && R.view.goRight(); },
  rdToc() {
    if (!R || !R.book) return;
    const toc = R.book.toc || [];
    const cur = R.view.lastLocation && R.view.lastLocation.tocItem && R.view.lastLocation.tocItem.href;
    openSheet({
      title: 'Contents',
      body: toc.length ? `<nav class="toc">${tocHTML(toc, cur)}</nav>` : '<p class="muted">This book has no table of contents. Use the slider at the bottom to move through it.</p>',
      onMount: (el, api) => {
        el.addEventListener('click', (e) => { const t = e.target.closest('.toc-item[data-href]'); if (!t) return; R.view.goTo(t.dataset.href).catch(() => {}); api.close(); });
        el.querySelector('.toc-item.on')?.scrollIntoView({ block: 'center' });
      },
    });
  },
  rdSettings() {
    const st = rs();
    const seg = (key, opts) => `<div class="seg" data-rs="${key}">${opts.map(([v, l]) => `<button class="${String(st[key]) === String(v) ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
    openSheet({
      title: 'Type and page',
      body: `<div class="rs-grid">
        <div class="field">Text size<div class="row gap-s"><button class="btn sm" data-rs-size="-10" aria-label="Smaller text">A−</button><b class="rs-size" data-rs-size-val>${st.size}%</b><button class="btn sm" data-rs-size="10" aria-label="Larger text">A+</button></div></div>
        <div class="field">Font${seg('font', [['publisher', 'Book'], ['serif', 'Serif'], ['sans', 'Sans'], ['mono', 'Mono']])}</div>
        <div class="field">Line spacing${seg('lh', [['1.3', 'Tight'], ['1.5', 'Normal'], ['1.8', 'Loose']])}</div>
        <div class="field">Page${seg('page', [['app', 'Theme'], ['paper', 'Paper'], ['sepia', 'Sepia'], ['grey', 'Grey'], ['night', 'Night']])}</div>
        <div class="field">Layout${seg('flow', [['paginated', 'Pages'], ['scrolled', 'Scroll']])}</div>
      </div>`,
      onMount: (el) => {
        el.addEventListener('click', (e) => {
          const sz = e.target.closest('[data-rs-size]');
          if (sz) { st.size = clamp(st.size + +sz.dataset.rsSize, 60, 220); el.querySelector('[data-rs-size-val]').textContent = `${st.size}%`; touchSettings(); applyLayout(); return; }
          const bt = e.target.closest('[data-rs] button');
          if (!bt) return;
          const key = bt.parentElement.dataset.rs;
          st[key] = key === 'lh' ? +bt.dataset.v : bt.dataset.v;
          bt.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === bt));
          touchSettings(); applyLayout();
        });
      },
    });
  },
  async rdFinish() {
    if (!R) return;
    const b = R.b;
    endSession();
    R.active = 0; R.tick = Date.now(); R.startCur = R.lastCur;
    celebrateFinish(b);
  },
});

/** Shown on the book page: what we know about the attached file. */
export const ebookLine = (b) => (b.ebook ? [b.ebook.size ? fmtSize(b.ebook.size) : '', b.ebook.fraction > 0.001 ? `${Math.round(b.ebook.fraction * 100)}% read` : 'Not opened yet'].filter(Boolean).join(' · ') : '');
