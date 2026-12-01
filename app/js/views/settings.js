// Settings — profile, theme, goals, budget, custom genres/formats/sources, install, backup & import.
import { S, save, flush, exportData, importData, resetAll, addBook, findDuplicate, MOODS, total, isAudio, statusLabel, touchSettings } from '../store.js';
import { icon, esc, toast, confirmSheet, download, openSheet, plural, fmtDate } from '../ui.js';
import { app, defineActions, ACTIONS } from '../core.js';
import { colorize } from '../flows.js';
import { loadSample, removeSample } from '../sample.js';
import { syncState, connect, disconnect, syncNow, syncToken, qrSvg } from '../sync.js';

const ago = (ts) => {
  if (!ts) return 'not yet';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return fmtDate(new Date(ts).toISOString().slice(0, 10));
};
function syncCard() {
  const st = syncState();
  if (!st.connected) {
    return `<section class="card rise" id="sync">
      <div class="card-h"><h3>${icon('repeat')} Sync between devices</h3></div>
      <p class="muted sm">Keep your phone and computer in step. Quire keeps a private copy of your library in a secret GitHub Gist (free) and merges the changes from each device automatically.</p>
      <ol class="steps">
        <li>Sign in to GitHub, or create a free account.</li>
        <li><a href="https://github.com/settings/tokens/new?scopes=gist&amp;description=Quire%20sync" target="_blank" rel="noopener">Create a sync code</a>. The “gist” box is already ticked — choose an expiry (“No expiration” is easiest), press <b>Generate token</b> and copy it.</li>
        <li>Paste it here, then use the same code on your other device.</li>
      </ol>
      <div class="row gap-s mt-s"><input class="input" type="password" data-synctoken placeholder="Paste your sync code (ghp_…)" autocomplete="off" spellcheck="false"><button class="btn btn-primary" data-act="syncConnect">Connect</button></div>
      ${'BarcodeDetector' in window ? `<button class="btn sm btn-ghost mt-s" data-act="syncScan">${icon('scan')} Scan the code from my other device</button>` : ''}
      <p class="muted xs mt-s">The code stays on this device and is only sent to GitHub.</p>
    </section>`;
  }
  return `<section class="card rise" id="sync">
    <div class="card-h"><h3>${icon('repeat')} Sync between devices</h3><span class="sync-pill ${st.error ? 'err' : 'ok'}">${st.error ? 'Problem' : 'On'}</span></div>
    <p class="sm">${st.error ? `<span class="danger-t">${esc(st.error)}</span>` : `Last synced ${ago(st.last)}.`}</p>
    <p class="muted sm">Changes upload about a second after you make them. The app checks for the other device's changes when you open it, when you come back to it, and every 30 seconds while it's open.</p>
    <p class="muted xs">This copy of Quire: <b>${esc(location.host + location.pathname.replace(/index\.html$/, ''))}</b> — use the same address on every device you sync.</p>
    <div class="row gap-s wrap mt-s"><button class="btn btn-primary" data-act="syncNow">${icon('repeat')} Sync now</button><button class="btn" data-act="syncLink">${icon('phone')} Link another device</button><button class="btn btn-ghost danger-t" data-act="syncOff">Turn off</button></div>
  </section>`;
}

export const THEMES = [
  { id: 'nothing', name: 'Nothing', tag: 'AMOLED black, red, dot matrix', c: ['#000000', '#f2f2f2', '#e8232f'] },
  { id: 'kindle', name: 'Kindle', tag: 'E-ink paper, greyscale covers', c: ['#efefea', '#121212', '#121212'] },
  { id: 'spotify', name: 'Spotify', tag: 'Near-black and green', c: ['#121212', '#ffffff', '#1ed760'] },
  { id: 'letterboxd', name: 'Letterboxd', tag: 'Slate, green stars', c: ['#14181c', '#ddeeff', '#00e054'] },
  { id: 'te', name: 'Teenage Engineering', tag: 'Hardware grey and orange', c: ['#e9e9e6', '#111111', '#ff5a00'] },
];

const listEditor = (key, label, hint) => `<div class="card rise">
  <div class="card-h"><h3>${label}</h3><span class="muted xs">${hint}</span></div>
  <div class="chips">${S.settings[key].map((g) => `<span class="chip sm on">${esc(g)}<button class="chip-x" data-act="setRm" data-list="${key}" data-v="${esc(g)}" aria-label="Remove ${esc(g)}">${icon('x')}</button></span>`).join('')}</div>
  <div class="row gap-s mt-s"><input class="input" placeholder="Add ${label.toLowerCase().replace(/s$/, '')}…" data-new="${key}"><button class="btn" data-act="setAdd" data-list="${key}">${icon('plus')} Add</button></div>
</div>`;

const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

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
        <label class="field check mt-s"><input type="checkbox" data-setting="particles" data-type="bool" ${st.particles ? 'checked' : ''}> Floating dust in the background</label>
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

      ${listEditor('genres', 'Genres', 'used for filters & stats')}
      ${listEditor('formats', 'Formats', '“Audiobook” tracks minutes')}
      ${listEditor('sources', 'Sources', '“Library” enables due dates')}

      ${syncCard()}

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
  setAdd(el) {
    const k = el.dataset.list, inp = document.querySelector(`[data-new="${k}"]`), v = inp.value.trim();
    if (!v || S.settings[k].includes(v)) return;
    S.settings[k].push(v); touchSettings(); app.refresh();
  },
  setRm(el) {
    const k = el.dataset.list;
    if (S.settings[k].length <= 1) return;
    S.settings[k] = S.settings[k].filter((x) => x !== el.dataset.v); touchSettings(); app.refresh();
  },
  async syncConnect() {
    const inp = document.querySelector('[data-synctoken]');
    const tok = inp ? inp.value.trim() : '';
    if (!tok) { if (inp) inp.focus(); toast('Paste your sync code first', 'alert'); return; }
    toast('Connecting to GitHub…', 'repeat', 1800);
    try { await connect(tok); toast('Sync is on — this device is linked', 'check', 3200); }
    catch (e) { toast(esc(e.message), 'alert', 5000); }
    app.refresh();
  },
  async syncNow() {
    try { const changed = await syncNow(); toast(changed ? 'Synced — new changes pulled in' : 'Everything is up to date', 'check'); }
    catch (e) { toast(esc(e.message), 'alert', 5000); }
    app.refresh();
  },
  async syncOff() {
    if (!(await confirmSheet({ title: 'Turn off sync on this device?', text: 'Your books stay here and in your Gist. Other devices keep syncing.', ok: 'Turn off' }))) return;
    disconnect(); toast('Sync turned off on this device', 'check'); app.refresh();
  },
  async syncLink() {
    const tok = syncToken();
    openSheet({
      title: 'Link another device', cls: 'small',
      body: `<p class="muted sm">On your other device open <b>Settings → Sync between devices</b>, then scan this code or paste it.</p>
        <div class="qr" data-qr><div class="muted sm">Loading…</div></div>
        <div class="row gap-s mt-s"><input class="input" type="password" value="${esc(tok)}" readonly data-k="tok"><button class="btn" data-k="copy">${icon('file')} Copy</button></div>
        <p class="note-warn">${icon('alert')}<span>This code unlocks your Quire data. Only scan it with your own devices and don't share screenshots of it.</span></p>`,
      onMount(el) {
        qrSvg(tok).then((svg) => { el.querySelector('[data-qr]').innerHTML = svg; }).catch((e) => { el.querySelector('[data-qr]').innerHTML = `<p class="muted sm">${esc(e.message)} Use Copy instead.</p>`; });
        el.querySelector('[data-k="copy"]').onclick = async () => { try { await navigator.clipboard.writeText(tok); toast('Code copied', 'check'); } catch (e) { const i = el.querySelector('[data-k="tok"]'); i.type = 'text'; i.select(); } };
      },
    });
  },
  async syncScan() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (e) { toast('Camera not available', 'alert'); return; }
    let alive = true;
    openSheet({
      title: 'Scan the sync code', cls: 'scan-sheet',
      body: '<div class="scanner"><video playsinline muted autoplay></video><div class="scan-line"></div></div><p class="muted sm center-text">On your other device: Settings → Sync → Link another device.</p>',
      onMount(el, api) {
        const v = el.querySelector('video');
        v.srcObject = stream;
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        const loop = async () => {
          if (!alive) return;
          try {
            const codes = v.readyState >= 2 ? await det.detect(v) : [];
            if (codes[0] && codes[0].rawValue) {
              alive = false; api.close();
              const inp = document.querySelector('[data-synctoken]');
              if (inp) inp.value = codes[0].rawValue;
              ACTIONS.syncConnect();
              return;
            }
          } catch (e) { /* frame not ready */ }
          setTimeout(loop, 250);
        };
        loop();
      },
      onClose() { alive = false; stream.getTracks().forEach((t) => t.stop()); },
    });
  },
  setExport() { download(`quire-backup-${new Date().toISOString().slice(0, 10)}.json`, exportData()); toast('Backup downloaded', 'download'); },
  setCSV() { exportCSV(); },
  async setReset() {
    if (!(await confirmSheet({ title: 'Erase everything?', text: 'All books, sessions, notes and settings on this device will be deleted. Export a backup first if you might want them back.', ok: 'Erase everything', danger: true }))) return;
    disconnect();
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
