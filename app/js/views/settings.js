// Settings — profile, theme, goals, budget, custom genres/formats/sources, install, backup & import.
import { S, save, flush, exportData, importData, resetAll, addBook, findDuplicate, MOODS, total, isAudio, statusLabel, touchSettings } from '../store.js';
import { icon, esc, toast, confirmSheet, download, openSheet, plural, fmtDate } from '../ui.js';
import { app, defineActions, ACTIONS } from '../core.js';
import { colorize } from '../flows.js';
import { loadSample, removeSample } from '../sample.js';
import { cloudState, signOut } from '../sync.js';

export const THEMES = [
  { id: 'nothing', name: 'Nothing', tag: 'AMOLED black, red, dot matrix', c: ['#000000', '#f2f2f2', '#e8232f'] },
  { id: 'spotify', name: 'Spotify', tag: 'Near-black and green', c: ['#121212', '#ffffff', '#1ed760'] },
  { id: 'te', name: 'Teenage Engineering', tag: 'Hardware grey and orange', c: ['#e9e9e6', '#111111', '#ff5a00'] },
  { id: 'gumroad', name: 'Gumroad', tag: 'Pink, black outlines, hard shadows', c: ['#f4f4f0', '#000000', '#ff90e8'] },
  { id: 'win95', name: 'Windows 95', tag: 'Teal desktop, grey bevels', c: ['#008080', '#c0c0c0', '#000080'] },
];

const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;

export default {
  title: 'Settings',
  render() {
    const st = S.settings;
    const hasSample = S.books.some((b) => b.sample);
    return `<div class="page settings">
      <header class="page-head rise"><div class="row gap-s"><a class="icon-btn" href="#/" aria-label="Back">${icon('back')}</a><div><div class="eyebrow">Make it yours</div><h1>Settings</h1></div></div></header>

      <section class="card rise" style="--i:1">
        <div class="card-h"><h3>You</h3></div>
        <label class="field">Your name <span class="opt">used in the greeting</span><input class="input" data-setting="name" value="${esc(st.name)}" placeholder="Your name" data-refresh-nav></label>
      </section>

      <section class="card rise" style="--i:2">
        <div class="card-h"><h3>${icon('palette')} Theme</h3></div>
        <div class="themes">${THEMES.map((t) => `<button class="theme-card ${st.theme === t.id ? 'on' : ''}" data-act="setTheme" data-v="${t.id}">
          <span class="sw" style="background:${t.c[0]}"><i style="background:${t.c[1]}"></i><i style="background:${t.c[1]}"></i><b style="background:${t.c[2]}"></b></span>
          <span>${t.name}<small>${t.tag}</small></span></button>`).join('')}</div>
        <label class="field check mt"><input type="checkbox" data-setting="motion" data-type="bool" ${st.motion ? 'checked' : ''}> Animations</label>
        <label class="field check mt-s"><input type="checkbox" data-setting="particles" data-type="bool" ${st.particles ? 'checked' : ''}> Stars drifting in the background</label>
      </section>

      <section class="card rise" style="--i:3">
        <div class="card-h"><h3>${icon('target')} Goals</h3></div>
        <div class="form-grid">
          <label class="field">Books per year<input class="input" type="number" inputmode="numeric" data-setting="goalBooks" data-type="num" value="${st.goalBooks}"></label>
          <label class="field">Pages per year <span class="opt">optional</span><input class="input" type="number" inputmode="numeric" data-setting="goalPages" data-type="num" value="${st.goalPages || ''}"></label>
          <label class="field">Minutes per day<input class="input" type="number" inputmode="numeric" data-setting="dailyMinutes" data-type="num" value="${st.dailyMinutes}"></label>
          <label class="field">Week starts on<select class="input" data-setting="weekStart" data-type="num"><option value="1" ${st.weekStart === 1 ? 'selected' : ''}>Monday</option><option value="0" ${st.weekStart === 0 ? 'selected' : ''}>Sunday</option></select></label>
        </div>
      </section>

      <section class="card rise" style="--i:4">
        <div class="card-h"><h3>${icon('tag')} Book budget</h3></div>
        <div class="form-grid">
          <label class="field">Currency symbol<input class="input" data-setting="currency" value="${esc(st.currency)}" maxlength="4"></label>
          <label class="field">Monthly budget<input class="input" type="number" step="1" inputmode="decimal" data-setting="monthlyBudget" data-type="num" value="${st.monthlyBudget}"></label>
        </div>
      </section>

      <section class="card rise" style="--i:5">
        <div class="card-h"><h3>${icon('search')} Book search</h3></div>
        <p class="muted sm">Search uses Open Library, which is free and always on. Google Books results are added when Google allows them. For reliable Google results, paste a free API key from Google Cloud Console (APIs &amp; Services → enable “Books API” → Credentials).</p>
        <label class="field">Google Books API key <span class="opt">optional · stays on this device</span><input class="input" data-setting="gbKey" value="${esc(st.gbKey || '')}" placeholder="AIza…" autocomplete="off" spellcheck="false"></label>
      </section>



      <section class="card rise">
        <div class="card-h"><h3>${icon('phone')} Install on your phone or computer</h3></div>
        ${standalone ? '<p class="muted">You\'re using the installed app.</p>' : app.installPrompt ? `<p class="muted">Install Quire as an app. It opens full-screen and works offline.</p><button class="btn btn-primary" data-act="install">${icon('download')} Install Quire</button>` : isIOS ? '<p class="muted">On iPhone/iPad: open this page in <b>Safari</b>, tap the <b>Share</b> button, then <b>Add to Home Screen</b>.</p>' : '<p class="muted">In Chrome or Edge, use the <b>install icon</b> in the address bar (or menu → <b>Install app</b>). On Android, menu → <b>Add to Home screen</b>.</p>'}
      </section>

      <section class="card rise">
        <div class="card-h"><h3>${icon('file')} Your data</h3></div>
        <p class="muted sm">Everything is stored privately on this device. Export a backup now and then — and use it to move your library to another phone or computer.</p>
        <div class="btn-grid">
          <button class="btn" data-act="setExport">${icon('download')} Back up (JSON)</button>
          <label class="btn">${icon('upload')} Restore backup<input type="file" accept=".json,application/json" hidden data-restore></label>
          <button class="btn" data-act="setCSV">${icon('download')} Export spreadsheet (CSV)</button>
          <label class="btn">${icon('upload')} Import Goodreads / StoryGraph CSV<input type="file" accept=".csv,text/csv" hidden data-import></label>
          <label class="btn">${icon('quote')} Import Kindle highlights<input type="file" accept=".txt,text/plain" hidden data-clippings></label>
        </div>
        <div class="row gap-s wrap mt">
          ${hasSample ? `<button class="btn btn-ghost" data-act="rmSample">${icon('x')} Remove sample books</button>` : `<button class="btn btn-ghost" data-act="loadSample">${icon('library')} Load sample library</button>`}
          <button class="btn btn-ghost danger-t" data-act="setReset">${icon('trash')} Erase everything</button>
        </div>
        <p class="muted xs mt-s">${plural(S.books.length, 'book')} · ${plural(S.sessions.length, 'session')}</p>
      </section>
      <p class="muted xs center-text mt">Quire · your reading journal</p>
    </div>`;
  },
  mount(root) {
    const imp = root.querySelector('[data-import]'), rest = root.querySelector('[data-restore]');
    imp.addEventListener('change', async () => { const f = imp.files[0]; if (f) importCSV(await f.text()); imp.value = ''; });
    rest.addEventListener('change', async () => {
      const f = rest.files[0]; if (!f) return;
      try {
        const obj = JSON.parse(await f.text());
        if (!(await confirmSheet({ title: 'Restore this backup?', text: `It contains ${plural((obj.books || []).length, 'book')}. Your current library on this device will be replaced.`, ok: 'Restore' }))) return;
        await importData(obj); app.applyTheme(); toast('Backup restored', 'check'); app.refresh();
      } catch (e) { toast(e.message || 'Could not read that file', 'alert', 4000); }
      rest.value = '';
    });
  },
};

/* ---------- CSV ---------- */
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toDate = (s) => { const m = String(s || '').match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const fmtFrom = (s) => (/audio|audible/i.test(s) ? 'Audiobook' : /kindle|ebook|e-book|digital|nook|kobo/i.test(s) ? 'eBook' : /hardcover|hardback/i.test(s) ? 'Hardcover' : 'Paperback');

async function importCSV(text) {
  const rows = parseCSV(text.replace(/^﻿/, ''));
  const head = (rows.shift() || []).map((h) => h.trim());
  const ix = (n) => head.indexOf(n);
  const gr = head.includes('Exclusive Shelf'), sg = head.includes('Read Status');
  if (!gr && !sg) { toast('That CSV isn\'t a Goodreads or StoryGraph export', 'alert', 4200); return; }
  const added = []; let skipped = 0;
  for (const r of rows) {
    if (r.length < 4) continue;
    const g = (k) => (ix(k) >= 0 ? String(r[ix(k)] || '').trim() : '');
    let title = g('Title'); if (!title) continue;
    let series = '', seriesNo = '';
    const sm = title.match(/\s*\(([^()]+?),?\s*#(\d+(?:\.\d+)?)\)\s*$/);
    if (sm) { series = sm[1].trim(); seriesNo = sm[2]; title = title.slice(0, sm.index).trim(); }
    const author = gr ? g('Author') : g('Authors');
    if (findDuplicate(title, author)) { skipped++; continue; }
    let status, finish, rating, isbn, format, extra = {};
    if (gr) {
      const shelf = g('Exclusive Shelf').toLowerCase();
      status = shelf === 'read' ? 'finished' : shelf === 'currently-reading' ? 'reading' : /dnf|did-not-finish|abandon/.test(shelf) ? 'dnf' : 'tbr';
      finish = toDate(g('Date Read')); rating = +g('My Rating') || 0;
      isbn = g('ISBN13').replace(/[^0-9X]/gi, '') || g('ISBN').replace(/[^0-9X]/gi, '');
      format = fmtFrom(g('Binding'));
      extra = { pages: +g('Number of Pages') || 0, review: g('My Review').replace(/<br\s*\/?>/gi, '\n'), year: g('Original Publication Year') || g('Year Published'), added: toDate(g('Date Added')), owned: +g('Owned Copies') > 0, tags: g('Bookshelves').split(',').map((s) => s.trim()).filter((s) => s && !['read', 'to-read', 'currently-reading'].includes(s)) };
    } else {
      const rs = g('Read Status').toLowerCase();
      status = rs === 'read' ? 'finished' : rs === 'currently-reading' ? 'reading' : rs === 'did-not-finish' ? 'dnf' : rs === 'paused' ? 'paused' : 'tbr';
      finish = toDate(g('Last Date Read')); rating = +g('Star Rating') || 0;
      isbn = g('ISBN/UID').replace(/[^0-9X]/gi, '');
      format = fmtFrom(g('Format'));
      extra = { review: g('Review'), added: toDate(g('Date Added')), cw: g('Content Warnings'), owned: /yes/i.test(g('Owned?')), pace: g('Pace').toLowerCase(), moods: g('Moods').split(',').map((s) => s.trim().toLowerCase()).filter((m) => MOODS.includes(m)), tags: g('Tags').split(',').map((s) => s.trim()).filter(Boolean) };
    }
    const b = addBook({
      title, author, status, rating, isbn, format, series, seriesNo, ...extra,
      added: extra.added || undefined,
      cover: isbn && /^\d{10,13}X?$/i.test(isbn) ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : '',
      ...(status === 'finished' ? { finish, start: finish } : status === 'reading' ? { start: '' } : {}),
    });
    added.push(b);
  }
  await flush();
  toast(`Imported ${plural(added.length, 'book')}${skipped ? ` · ${skipped} already here` : ''}`, 'check', 4200);
  app.refresh();
  // spine colours in the background, a few at a time
  (async () => { for (let i = 0; i < added.length; i += 4) await Promise.all(added.slice(i, i + 4).map(colorize)); save(); })();
}

function exportCSV() {
  const cols = ['Title', 'Author', 'Status', 'Format', 'Pages/Minutes', 'Progress', 'Rating', 'Spice', 'Genres', 'Moods', 'Pace', 'Series', 'Series #', 'Source', 'Price', 'Bought', 'Started', 'Finished', 'Favourite', 'Tags', 'Review', 'ISBN'];
  const lines = [cols.join(',')];
  for (const b of S.books) lines.push([b.title, b.author, statusLabel(b.status), b.format, total(b), b.progress, b.rating, b.spice, b.genres.join('; '), b.moods.join('; '), b.pace, b.series, b.seriesNo, b.source, b.price, b.purchased, b.start, b.finish, b.favorite ? 'yes' : '', b.tags.join('; '), b.review, b.isbn].map(csvCell).join(','));
  download(`quire-library-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv');
}

defineActions({
  setTheme(el) { S.settings.theme = el.dataset.v; touchSettings(); app.applyTheme(); el.parentElement.querySelectorAll('.theme-card').forEach((c) => c.classList.toggle('on', c === el)); },
  setExport() { download(`quire-backup-${new Date().toISOString().slice(0, 10)}.json`, exportData()); toast('Backup downloaded', 'download'); },
  setCSV() { exportCSV(); },
  async setReset() {
    if (!(await confirmSheet({ title: 'Erase everything?', text: 'All books, sessions, notes and settings on this device will be deleted. Export a backup first if you might want them back.', ok: 'Erase everything', danger: true }))) return;
    if (cloudState().signedIn) await signOut();
    await resetAll(); app.applyTheme(); toast('Everything erased on this device', 'trash'); app.go('#/');
  },
  async loadSample() {
    const n = await loadSample(() => app.refresh());
    toast(`Added ${n} sample books — fetching covers…`, 'sparkle', 3200);
    app.go('#/'); app.refresh(true);
  },
  async rmSample() {
    if (!(await confirmSheet({ title: 'Remove the sample books?', text: 'Only the sample classics and their sessions are removed. Your own books stay.', ok: 'Remove' }))) return;
    const n = removeSample(); toast(`Removed ${plural(n, 'sample book')}`, 'check'); app.refresh();
  },
});
