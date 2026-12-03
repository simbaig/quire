// Add — search Google Books + Open Library, scan an ISBN barcode, or add by hand.
import { S, findDuplicate } from '../store.js';
import { ACCEPT, FORMAT_LIST } from '../files.js';
import { icon, esc, coverHTML, openSheet, toast } from '../ui.js';
import { defineActions } from '../core.js';
import { searchBooks } from '../api.js';
import { addFromResult, manualAdd } from '../flows.js';

let results = [], lastQ = '', preset = 'tbr', ctrl = null;
const IDEAS = ['Pride and Prejudice', 'Fourth Wing', 'The Secret History', 'Project Hail Mary', 'Circe', 'A Court of Thorns and Roses', 'The Night Circus', 'Atomic Habits'];

function resultsHTML() {
  if (!results.length) return '';
  return results.map((r, i) => {
    const dup = findDuplicate(r.title, r.author);
    return `<button class="res rise" style="--i:${Math.min(i, 14)}" data-act="addPick" data-i="${i}">
      ${coverHTML({ ...r, cover: (r.cover || '').replace(/-L\.jpg/, '-M.jpg'), coverAlt: r.alt || '', color: '' }, 'sm')}
      <span class="res-info"><b>${esc(r.title)}</b><span class="muted">${esc(r.author || 'Unknown author')}</span><small class="muted">${[r.year, r.pages ? `${r.pages} pages` : ''].filter(Boolean).join(' · ')}</small>${dup ? '<small class="in-lib">✓ in your library</small>' : ''}</span>
      <span class="res-add">${icon('plus')}</span>
    </button>`;
  }).join('');
}
const skeleton = () => Array.from({ length: 5 }, () => '<div class="res skel"><div class="cover sm"></div><span class="res-info"><i></i><i></i><i></i></span></div>').join('');

async function run(q, box) {
  q = q.trim();
  if (!q) { results = []; lastQ = ''; box.innerHTML = ''; return; }
  if (q === lastQ) return;
  lastQ = q;
  if (ctrl) ctrl.abort();
  ctrl = new AbortController();
  const mine = ctrl;
  box.innerHTML = skeleton();
  try {
    const r = await searchBooks(q, { signal: mine.signal });
    if (mine.signal.aborted) return;
    results = r;
    box.innerHTML = results.length ? resultsHTML() : `<div class="empty small"><p class="muted">No books found for “${esc(q)}”.</p><button class="btn" data-act="addManual">${icon('edit')} Add it by hand</button></div>`;
  } catch (e) {
    if (mine.signal.aborted || e.name === 'AbortError') return;
    lastQ = '';
    box.innerHTML = `<div class="empty small"><p class="muted">Couldn't reach the book catalogue — are you offline?</p><button class="btn" data-act="addManual">${icon('edit')} Add it by hand</button></div>`;
  }
}

export default {
  title: 'Add a book',
  render(ctx) {
    preset = ctx.query.status || 'tbr';
    const canScan = 'BarcodeDetector' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    return `<div class="page add-page">
      <header class="page-head rise"><div><div class="eyebrow">${preset === 'wishlist' ? 'Wishlist' : 'New book'}</div><h1>Find a book</h1></div></header>
      <div class="add-search rise" style="--i:1">
        <label class="search big">${icon('search')}<input type="search" data-addq placeholder="Title, author or ISBN" autocomplete="off" enterkeyhint="search" value="${esc(lastQ)}" aria-label="Search books"></label>
        ${canScan ? `<button class="icon-btn lg" data-act="addScan" aria-label="Scan barcode" data-tip="Scan a barcode">${icon('scan')}</button>` : ''}
      </div>
      <section class="upload-card rise" style="--i:1">
        <span class="upload-ic">${icon('bookOpen')}</span>
        <div class="grow"><b>Read your own ebooks here</b><div class="muted sm">Upload ${FORMAT_LIST} files, or drop them anywhere on this page.</div></div>
        <label class="btn btn-primary">${icon('upload')} Upload ebooks<input type="file" accept="${ACCEPT}" multiple data-ebook-input hidden></label>
      </section>
      <div class="chips scroll rise ideas" style="--i:2" ${lastQ ? 'hidden' : ''}>${IDEAS.map((x) => `<button class="chip" data-act="addIdea">${esc(x)}</button>`).join('')}</div>
      <div class="results" data-results>${resultsHTML()}</div>
      <div class="add-alt rise" style="--i:3">
        <button class="btn" data-act="addManual">${icon('edit')} Add by hand</button>
        <a class="btn btn-ghost" href="#/settings">${icon('upload')} Import from Goodreads / StoryGraph</a>
      </div>
      <p class="muted xs center-text mt">Book info from Google Books and Open Library.</p>
    </div>`;
  },
  mount(root) {
    const qi = root.querySelector('[data-addq]'), box = root.querySelector('[data-results]');
    let t;
    qi.addEventListener('input', () => {
      clearTimeout(t);
      root.querySelector('.ideas').hidden = !!qi.value.trim();
      t = setTimeout(() => run(qi.value, box), 450);
    });
    qi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(t); run(qi.value, box); qi.blur(); } });
    if (!lastQ && matchMedia('(hover: hover)').matches) setTimeout(() => qi.focus(), 300);
  },
};

function stopStream(v) { const s = v && v.srcObject; if (s) s.getTracks().forEach((x) => x.stop()); }

defineActions({
  addPick(el) { const r = results[+el.dataset.i]; if (r) addFromResult(r, preset); },
  addManual() { manualAdd(preset, { title: lastQ }); },
  addIdea(el) {
    const qi = document.querySelector('[data-addq]');
    qi.value = el.textContent;
    document.querySelector('.ideas').hidden = true;
    run(qi.value, document.querySelector('[data-results]'));
  },
  async addScan() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (e) { toast('Camera not available', 'alert'); return; }
    let alive = true;
    openSheet({
      title: 'Scan the barcode', cls: 'scan-sheet',
      body: '<div class="scanner"><video playsinline muted autoplay></video><div class="scan-line"></div></div><p class="muted sm center-text">Point your camera at the ISBN barcode on the back cover.</p>',
      onMount(el, api) {
        const v = el.querySelector('video');
        v.srcObject = stream;
        const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] });
        const loop = async () => {
          if (!alive) return;
          try {
            const codes = v.readyState >= 2 ? await det.detect(v) : [];
            const hit = codes.find((c) => /^97[89]\d{10}$/.test(c.rawValue)) || codes[0];
            if (hit) {
              alive = false; api.close();
              const qi = document.querySelector('[data-addq]');
              if (qi) { qi.value = hit.rawValue; run(hit.rawValue, document.querySelector('[data-results]')); }
              toast(`Found ISBN ${hit.rawValue}`, 'scan');
              return;
            }
          } catch (e) { /* frame not ready */ }
          setTimeout(loop, 250);
        };
        loop();
      },
      onClose() { alive = false; stopStream({ srcObject: stream }); },
    });
  },
});
