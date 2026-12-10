// Quire — quick actions: the + menu, adding a quote from anywhere, and holding a cover (or right-clicking it)
// for that book's actions. Built for the phone first: big rows, one thumb, a small buzz on Android.
import { S, getBook, lastActivity, STATUSES, statusLabel, setStatus, uid, today, touch, isAudio, total, pct } from './store.js';
import { openSheet, icon, esc, coverHTML, stars, toast, closeAllSheets } from './ui.js';
import { app, ACTIONS, defineActions } from './core.js';
import { openProgress, celebrateFinish } from './flows.js';
import { snapQuote } from './snap.js';

const reading = () => S.books.filter((b) => b.status === 'reading').sort((a, b) => lastActivity(b).localeCompare(lastActivity(a)));
const canScan = () => 'BarcodeDetector' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const where = (b) => (total(b) ? (isAudio(b) ? `${pct(b)}%` : `p. ${b.progress || 0} of ${total(b)}`) : statusLabel(b.status));

/* ---------------- the + menu ---------------- */
export function quickMenu() {
  const rd = reading().slice(0, 3);
  const withEbook = rd.find((b) => b.ebook);
  openSheet({
    title: 'Quick add', cls: 'small menu quick',
    body: `<div class="menu-list">
      ${rd.map((b) => `<button class="menu-i qm-book" data-q="progress" data-id="${b.id}">${coverHTML(b, 'xxs')}<span class="grow"><b>Update pages</b><small class="muted">${esc(b.title)} · ${where(b)}</small></span>${icon('bookmark')}</button>`).join('')}
      ${withEbook ? `<a class="menu-i" href="#/read/${withEbook.id}" data-close>${icon('bookOpen')}<span class="grow"><b>Continue reading</b><small class="muted">${esc(withEbook.title)}</small></span></a>` : ''}
      <button class="menu-i" data-q="quote">${icon('quote')}<span class="grow"><b>Add a quote</b><small class="muted">Snap it from the page or type it</small></span></button>
      ${canScan() ? `<button class="menu-i" data-q="scan">${icon('scan')}<span class="grow"><b>Scan a book</b><small class="muted">Point the camera at the barcode</small></span></button>` : ''}
      <a class="menu-i" href="#/add" data-close>${icon('plus')}<span class="grow"><b>Add a book</b><small class="muted">Search, upload an ebook or add by hand</small></span></a>
    </div>
    <p class="muted xs mt-s hide-touch">Shortcut: press <kbd>N</kbd> anywhere.</p>`,
    onMount(el, api) {
      el.addEventListener('click', (e) => {
        const x = e.target.closest('[data-q]'); if (!x) return;
        api.close();
        const k = x.dataset.q;
        if (k === 'progress') { const b = getBook(x.dataset.id); if (b) setTimeout(() => openProgress(b), 200); }
        else if (k === 'quote') setTimeout(() => addQuote(), 200);
        else if (k === 'scan') startScan();
      });
    },
  });
}
function startScan() {
  const go = () => { if (ACTIONS.addScan) ACTIONS.addScan(); };
  if (app.route.path === 'add') { go(); return; }
  app.go('#/add');
  setTimeout(go, 350);
}

/* ---------------- add a quote: pick the book, then snap it or type it ---------------- */
export function addQuote(book = null) {
  const list = [...reading(), ...S.books.filter((b) => b.status !== 'reading').sort((a, b) => lastActivity(b).localeCompare(lastActivity(a)))];
  if (!list.length) { toast('Add a book first', 'alert'); return; }
  let b = book || list[0];
  const unit = () => (isAudio(b) ? 'Minute' : 'Page');
  openSheet({
    title: 'Add a quote', cls: 'small',
    body: `${book ? `<p class="muted sm">${esc(b.title)}</p>` : `<label class="field">Book<select class="input" data-k="book">${list.map((x) => `<option value="${x.id}">${esc(x.title)}${x.status === 'reading' ? ' · reading' : ''}</option>`).join('')}</select></label>`}
      <label class="snap-pick mt-s">${icon('camera')}<b>Snap it from the page</b><small class="muted">Photo the page, tap the lines</small><input type="file" accept="image/*" capture="environment" data-k="file" hidden></label>
      <div class="or-line"><span>or type it</span></div>
      <textarea class="input" rows="3" data-k="text" placeholder="A line you loved…"></textarea>
      <div class="row gap-s mt-s"><label class="field pg-field"><span data-k="unit">${unit()}</span><input class="input" type="number" inputmode="numeric" data-k="page" value="${esc(b.progress || '')}"></label><button class="btn btn-primary grow" data-k="save">${icon('check')} Save quote</button></div>`,
    onMount(el, api) {
      const q = (k) => el.querySelector(`[data-k="${k}"]`);
      if (q('book')) q('book').onchange = () => { b = getBook(q('book').value) || b; q('page').value = b.progress || ''; q('unit').textContent = unit(); };
      q('file').onchange = () => { const f = q('file').files[0]; q('file').value = ''; if (!f) return; api.close(); setTimeout(() => snapQuote(b, f), 200); };
      q('save').onclick = () => {
        const text = q('text').value.trim();
        if (!text) { q('text').focus(); return; }
        b.notes = b.notes || [];
        b.notes.push({ id: uid(), type: 'quote', text, page: q('page').value.trim(), date: today() });
        touch(b); api.close(); toast('Quote saved to your journal', 'quote'); app.refresh();
      };
    },
  });
}

/* ---------------- hold a cover (or right-click it): that book's actions ---------------- */
export function bookActions(b) {
  if (!b) return;
  openSheet({
    cls: 'small menu book-acts',
    body: `<div class="ba" data-book="${b.id}">
      <div class="ba-head">${coverHTML(b, 'xs')}<span class="grow"><b>${esc(b.title)}</b><small class="muted">${esc(b.author || '')}${total(b) && b.status === 'reading' ? ` · ${where(b)}` : ''}</small></span></div>
      <div class="ba-st" role="radiogroup" aria-label="Shelf">${STATUSES.map((s) => `<button class="chip sm ${b.status === s.id ? 'on' : ''}" role="radio" aria-checked="${b.status === s.id}" data-st="${s.id}"><i class="dot st-${s.id}"></i>${s.label}</button>`).join('')}</div>
      <div class="ba-rate">${stars(b.rating, { size: 30, gap: 6, edit: true })}</div>
      <div class="menu-list">
        <button class="menu-i" data-b="progress">${icon('bookmark')} Update pages</button>
        ${b.ebook ? `<a class="menu-i" href="#/read/${b.id}" data-close>${icon('bookOpen')} ${b.ebook.fraction > 0.001 ? 'Continue reading' : 'Read the ebook'}</a>` : ''}
        <button class="menu-i" data-b="quote">${icon('quote')} Add a quote</button>
        <a class="menu-i" href="#/book/${b.id}" data-close>${icon('next')} Open the book page</a>
      </div>
    </div>`,
    onMount(el, api) {
      el.addEventListener('click', (e) => {
        const st = e.target.closest('[data-st]');
        if (st) {
          const s = st.dataset.st;
          if (s === b.status) return;
          api.close();
          if (s === 'finished') { celebrateFinish(b); return; }
          setStatus(b, s); toast(`Moved to ${statusLabel(s)}`, s === 'reading' ? 'bookOpen' : 'check'); app.refresh();
          return;
        }
        const x = e.target.closest('[data-b]'); if (!x) return;
        api.close();
        if (x.dataset.b === 'progress') setTimeout(() => openProgress(b), 200);
        else if (x.dataset.b === 'quote') setTimeout(() => addQuote(b), 200);
      });
    },
    onClose: () => app.refresh(),
  });
}

const BOOK_LINK = 'a[href^="#/book/"]';
const bookOfLink = (a) => getBook((a.getAttribute('href') || '').split('/')[2] || '');
let hold = null, heldAt = 0;
function fire(a) {
  if (hold) { clearTimeout(hold.t); hold = null; }
  if (Date.now() - heldAt < 800) return;
  const b = bookOfLink(a);
  if (!b) return;
  heldAt = Date.now();
  if (navigator.vibrate) navigator.vibrate(12);
  closeAllSheets();
  bookActions(b);
}
const cancel = () => { if (hold) { clearTimeout(hold.t); hold = null; } };
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || !e.isPrimary) return;
  const a = e.target.closest && e.target.closest(BOOK_LINK);
  if (!a || a.closest('.sheet')) return;
  cancel();
  hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => fire(a), 480) };
}, { passive: true });
document.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) cancel(); }, { passive: true });
for (const ev of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(ev, cancel, { capture: true, passive: true });
// right-click on a computer; Android also sends this on a long press
document.addEventListener('contextmenu', (e) => {
  const a = e.target.closest && e.target.closest(BOOK_LINK);
  if (!a || a.closest('.sheet')) return;
  e.preventDefault();
  fire(a);
});
// the tap that ends a long press doesn't also open the book
document.addEventListener('click', (e) => {
  if (Date.now() - heldAt > 700) return;
  if (e.target.closest && e.target.closest(BOOK_LINK)) { e.preventDefault(); e.stopPropagation(); }
}, true);

/* ---------------- N for the + menu; home-screen icon shortcuts ---------------- */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'n' && e.key !== 'N') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
  if (document.querySelector('.sheet-wrap:not(.closing)') || document.querySelector('.reader')) return;
  e.preventDefault();
  quickMenu();
});

/** ./#/?quick=progress | read | quote — from the app icon's long-press menu. */
export function handleQuick(kind) {
  const rd = reading();
  if (kind === 'progress') { if (rd.length === 1) openProgress(rd[0]); else quickMenu(); }
  else if (kind === 'read') { const b = rd.find((x) => x.ebook) || S.books.filter((x) => x.ebook).sort((a, c) => lastActivity(c).localeCompare(lastActivity(a)))[0]; if (b) app.go(`#/read/${b.id}`); else toast('No ebook to continue yet', 'bookOpen'); }
  else if (kind === 'quote') addQuote();
}

defineActions({
  quickMenu() { quickMenu(); },
  addQuote(el) { addQuote(el && el.dataset.id ? getBook(el.dataset.id) : null); },
  snapQuote(el) { const b = getBook(el.dataset.id); if (b) snapQuote(b); },
});
