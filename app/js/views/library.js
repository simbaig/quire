// Library — animated 3D bookshelf, cover gallery and tracker list with filters.
import { S, STATUSES, MOODS, statusLabel, pct, total, isAudio, createShelf, renameShelf, deleteShelf, shelfOf } from '../store.js';
import { icon, esc, coverHTML, stars, bookColor, lum, hue, strHash, openSheet, fmtDate, pbar, emptyState, plural, confirmSheet, toast } from '../ui.js';
import { app, defineActions } from '../core.js';
import { promptName } from '../flows.js';
import { ACCEPT } from '../files.js';

const PREF = 'folio-library';
const BLANK = { view: 'shelf', status: 'all', shelf: '', sort: 'added', q: '', genre: '', rating: '', year: '', format: '', source: '', mood: '' };
let f = { ...BLANK };
try { f = { ...BLANK, ...JSON.parse(localStorage.getItem(PREF) || '{}'), q: '' }; } catch (e) { /* ignore */ }
const keep = () => { try { localStorage.setItem(PREF, JSON.stringify({ ...f, q: '' })); } catch (e) { /* ignore */ } };

const SORTS = [['added', 'Recently added'], ['title', 'Title A–Z'], ['author', 'Author'], ['rating', 'Highest rated'], ['finished', 'Recently finished'], ['pages', 'Longest first'], ['progress', 'Progress'], ['color', 'Rainbow 🌈']];
const lastName = (a) => { const n = String(a || '').split(',')[0].trim().split(' '); return n[n.length - 1] || ''; };
const finYears = (b) => [b.status === 'finished' ? b.finish : '', ...(b.history || []).map((h) => h.finish)].filter(Boolean).map((d) => d.slice(0, 4));

function filtered() {
  let list = S.books.slice();
  if (f.status !== 'all') list = list.filter((b) => b.status === f.status);
  const sh = f.shelf && shelfOf(f.shelf);
  if (f.shelf && !sh) f.shelf = '';
  if (sh) list = list.filter((b) => sh.books.includes(b.id));
  if (f.q) { const s = f.q.toLowerCase(); list = list.filter((b) => `${b.title} ${b.author} ${b.series} ${(b.tags || []).join(' ')}`.toLowerCase().includes(s)); }
  if (f.genre) list = list.filter((b) => (b.genres || []).includes(f.genre));
  if (f.rating) list = list.filter((b) => (f.rating === 'unrated' ? !b.rating : b.rating >= +f.rating));
  if (f.year) list = list.filter((b) => finYears(b).includes(f.year));
  if (f.format) list = list.filter((b) => b.format === f.format);
  if (f.source) list = list.filter((b) => b.source === f.source);
  if (f.mood) list = list.filter((b) => (b.moods || []).includes(f.mood));
  const by = {
    added: (a, b) => (b.added || '').localeCompare(a.added || '') || b.updated - a.updated,
    title: (a, b) => a.title.localeCompare(b.title),
    author: (a, b) => lastName(a.author).localeCompare(lastName(b.author)) || a.title.localeCompare(b.title),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0),
    finished: (a, b) => (b.finish || '').localeCompare(a.finish || ''),
    pages: (a, b) => total(b) - total(a),
    progress: (a, b) => pct(b) - pct(a),
    color: (a, b) => hue(bookColor(a)) - hue(bookColor(b)),
  }[f.sort] || (() => 0);
  return list.sort(by);
}
const activeFilters = () => ['genre', 'rating', 'year', 'format', 'source', 'mood'].filter((k) => f[k]).length;

/* ---------- shelf ---------- */
const spineW = (b) => (isAudio(b) ? 30 : Math.round(Math.max(24, Math.min(56, (total(b) || 300) / 11))));
const spineH = (b) => 150 + (strHash(b.id + b.title) % 40) + Math.min(10, (total(b) || 0) / 90);
function spine(b, i) {
  const c = bookColor(b), light = lum(c) > 0.36;
  const tip = `${esc(b.title)}${b.author ? ` · ${esc(lastName(b.author))}` : ''}${b.rating ? ` · ${b.rating}★` : ''}`;
  return `<a href="#/book/${b.id}" class="spine ${light ? 'light' : ''} sp-${strHash(b.title) % 4}" style="--c:${c};--w:${spineW(b)}px;--h:${spineH(b)}px;--i:${i}" data-tip="${tip}" aria-label="${esc(b.title)}">
    <span class="sp-t">${esc(b.title)}</span><span class="sp-a">${esc(lastName(b.author))}</span>
    ${b.status === 'reading' ? '<span class="sp-ribbon" aria-hidden="true"></span>' : ''}${b.favorite ? '<span class="sp-heart" aria-hidden="true">♥</span>' : ''}
  </a>`;
}
const DECOR = [
  '<div class="decor candle sm" aria-hidden="true"><i class="glow"></i><i class="flame"></i><i class="wick"></i><i class="wax"></i></div>',
  '<div class="decor plant" aria-hidden="true"><i class="leaf l1"></i><i class="leaf l2"></i><i class="leaf l3"></i><i class="pot"></i></div>',
  '<div class="decor stack" aria-hidden="true"><i></i><i></i><i></i></div>',
];
function packShelf(box, list) {
  const W = box.clientWidth - 40;
  const rows = []; let row = [], w = 0;
  for (const b of list) {
    const sw = spineW(b) + 3;
    if (w + sw > W && row.length) { rows.push({ row, w }); row = []; w = 0; }
    row.push(b); w += sw;
  }
  if (row.length) rows.push({ row, w });
  let i = 0;
  box.innerHTML = rows.map((r, ri) => `<div class="shelf-row"><div class="spines">${r.row.map((b) => spine(b, i++)).join('')}${W - r.w > 80 ? DECOR[ri % DECOR.length] : ''}</div><div class="board"></div></div>`).join('');
}

/* ---------- gallery + list ---------- */
const badge = (b) => `<span class="g-st st-${b.status}">${statusLabel(b.status)}</span>`;
function gallery(list) {
  return `<div class="gallery">${list.map((b, i) => `<a href="#/book/${b.id}" class="g-item rise" style="--i:${Math.min(i, 18)}">
    <div class="g-cover">${coverHTML(b, 'tilt')}${badge(b)}${b.favorite ? '<span class="g-fav">♥</span>' : ''}${b.status === 'reading' ? pbar(pct(b), 'thin') : ''}</div>
    <span class="g-t">${esc(b.title)}</span><span class="g-a">${esc(b.author)}</span>${b.rating ? stars(b.rating, { size: 12, gap: 1 }) : ''}
  </a>`).join('')}</div>`;
}
function listView(list) {
  return `<div class="tracker">${list.map((b, i) => `<a href="#/book/${b.id}" class="tr-row rise" style="--i:${Math.min(i, 18)}">
    ${coverHTML(b, 'xs')}
    <span class="tr-main"><b>${esc(b.title)}</b><small class="muted">${esc(b.author)}${b.series ? ` · ${esc(b.series)} #${esc(b.seriesNo)}` : ''}</small></span>
    <span class="tr-col">${badge(b)}</span>
    <span class="tr-col hide-sm">${(b.genres || []).slice(0, 2).map(esc).join(', ') || '—'}</span>
    <span class="tr-col hide-sm">${total(b) ? (isAudio(b) ? `${Math.round(total(b) / 60)}h` : `${total(b)}p`) : '—'}</span>
    <span class="tr-col">${b.rating ? stars(b.rating, { size: 12, gap: 1 }) : b.status === 'reading' ? `<b class="accent-t">${pct(b)}%</b>` : '<span class="muted">—</span>'}</span>
    <span class="tr-col hide-sm muted">${b.finish ? fmtDate(b.finish) : ''}</span>
  </a>`).join('')}</div>`;
}

function content(list) {
  if (!S.books.length) return emptyState('library', 'Your shelves are empty', 'Add a book and watch it appear on the shelf.', `<a class="btn btn-primary" href="#/add">${icon('plus')} Add a book</a>`);
  if (!list.length) return emptyState('search', 'No books match', 'Try another shelf, search or filter.', '<button class="btn" data-act="libClear">Clear filters</button>');
  if (f.view === 'grid') return gallery(list);
  if (f.view === 'list') return listView(list);
  return '<div class="shelf" data-shelf></div>';
}

let ro = null;
export default {
  title: 'Library',
  render(ctx) {
    if (ctx.query.status) { f.status = ctx.query.status; f.shelf = ''; keep(); history.replaceState(null, '', '#/library'); }
    const list = filtered();
    const counts = Object.fromEntries(STATUSES.map((s) => [s.id, S.books.filter((b) => b.status === s.id).length]));
    const nf = activeFilters();
    return `<div class="page library">
      <header class="page-head rise"><div><div class="eyebrow">${plural(S.books.length, 'book')}</div><h1>Library</h1></div>
        <div class="seg" role="tablist" aria-label="View">
          ${[['shelf', 'library', 'Shelf'], ['grid', 'grid', 'Gallery'], ['list', 'list', 'Tracker']].map(([v, ic, l]) => `<button class="${f.view === v ? 'on' : ''}" data-act="libView" data-v="${v}" aria-label="${l}" data-tip="${l}">${icon(ic)}<span class="hide-sm">${l}</span></button>`).join('')}
        </div>
      </header>
      <div class="chips scroll rise" style="--i:1">
        <button class="chip ${f.status === 'all' && !f.shelf ? 'on' : ''}" data-act="libStatus" data-s="all">All <span class="n">${S.books.length}</span></button>
        ${STATUSES.map((s) => `<button class="chip ${f.status === s.id && !f.shelf ? 'on' : ''}" data-act="libStatus" data-s="${s.id}"><i class="dot st-${s.id}"></i>${s.label} <span class="n">${counts[s.id]}</span></button>`).join('')}
        <span class="chip-sep" aria-hidden="true"></span>
        ${S.shelves.map((sh) => `<button class="chip ${f.shelf === sh.id ? 'on' : ''}" data-act="libShelf" data-id="${sh.id}">${icon('layers')}${esc(sh.name)} <span class="n">${sh.books.filter((id) => S.books.some((b) => b.id === id)).length}</span></button>`).join('')}
        <button class="chip" data-act="libNewShelf">${icon('plus')} Shelf</button>
      </div>
      ${f.shelf && shelfOf(f.shelf) ? `<div class="shelf-bar rise" style="--i:2">${icon('layers')}<b>${esc(shelfOf(f.shelf).name)}</b><span class="grow"></span><button class="btn sm btn-ghost" data-act="libRenameShelf">${icon('edit')} Rename</button><button class="btn sm btn-ghost danger-t" data-act="libDeleteShelf">${icon('trash')} Delete</button></div>` : ''}
      <div class="lib-tools rise" style="--i:2">
        <label class="search">${icon('search')}<input type="search" placeholder="Search title, author, series, tag" value="${esc(f.q)}" data-libq aria-label="Search library"></label>
        <button class="btn icon-txt ${nf ? 'has' : ''}" data-act="libFilters">${icon('filter')}<span class="hide-sm">Filters</span>${nf ? `<b class="badge">${nf}</b>` : ''}</button>
        <label class="btn icon-txt" data-tip="Upload ebooks">${icon('upload')}<span class="hide-sm">Upload</span><input type="file" accept="${ACCEPT}" multiple data-ebook-input hidden></label>
        <select class="input sort" data-libsort aria-label="Sort">${SORTS.map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div class="lib-content rise" style="--i:3" data-libc>${content(list)}</div>
    </div>`;
  },
  mount(root) {
    const box = root.querySelector('[data-libc]');
    const draw = () => { const list = filtered(); box.innerHTML = content(list); const sh = box.querySelector('[data-shelf]'); if (sh) packShelf(sh, list); };
    const sh = root.querySelector('[data-shelf]');
    if (sh) packShelf(sh, filtered());
    const qi = root.querySelector('[data-libq]');
    let t;
    qi.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { f.q = qi.value.trim(); box.classList.add('static'); draw(); }, 160); });
    root.querySelector('[data-libsort]').addEventListener('change', (e) => { f.sort = e.target.value; keep(); draw(); });
    if (ro) ro.disconnect();
    let lastW = box.clientWidth;
    ro = new ResizeObserver(() => { if (Math.abs(box.clientWidth - lastW) > 20 && f.view === 'shelf') { lastW = box.clientWidth; box.classList.add('static'); draw(); } });
    ro.observe(box);
  },
  unmount() { if (ro) { ro.disconnect(); ro = null; } },
};

defineActions({
  libView(el) { f.view = el.dataset.v; keep(); app.refresh(true); },
  libStatus(el) { f.status = el.dataset.s; f.shelf = ''; keep(); app.refresh(true); },
  libShelf(el) { f.shelf = f.shelf === el.dataset.id ? '' : el.dataset.id; f.status = 'all'; keep(); app.refresh(true); },
  async libNewShelf() {
    const name = await promptName({ title: 'New shelf', label: 'Shelf name', placeholder: 'e.g. Comfort reads, Book club', ok: 'Create shelf' });
    if (!name) return;
    const sh = createShelf(name);
    f.shelf = sh.id; f.status = 'all'; keep();
    toast('Shelf created — add books from each book’s page', 'layers', 3200);
    app.refresh(true);
  },
  async libRenameShelf() {
    const sh = shelfOf(f.shelf); if (!sh) return;
    const name = await promptName({ title: 'Rename shelf', label: 'Shelf name', value: sh.name, ok: 'Rename' });
    if (name) { renameShelf(sh, name); app.refresh(); }
  },
  async libDeleteShelf() {
    const sh = shelfOf(f.shelf); if (!sh) return;
    if (!(await confirmSheet({ title: 'Delete this shelf?', text: `<b>${esc(sh.name)}</b> will be removed. The books themselves stay in your library.`, ok: 'Delete shelf', danger: true }))) return;
    deleteShelf(sh.id); f.shelf = ''; keep(); toast('Shelf deleted', 'trash'); app.refresh(true);
  },
  libClear() { Object.assign(f, { ...BLANK, view: f.view, sort: f.sort }); keep(); app.refresh(true); },
  libFilters() {
    const years = [...new Set(S.books.flatMap(finYears))].sort().reverse();
    const sel = (k, label, opts) => `<label class="field">${label}<select class="input" data-f="${k}"><option value="">Any</option>${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(f[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select></label>`;
    openSheet({
      title: 'Filter your books',
      body: `<div class="form-grid">
        ${sel('genre', 'Genre', S.settings.genres)}
        ${sel('rating', 'Rating', [['5', '★★★★★ only'], ['4', '4★ and up'], ['3', '3★ and up'], ['unrated', 'Not rated yet']])}
        ${sel('year', 'Year read', years)}
        ${sel('format', 'Format', S.settings.formats)}
        ${sel('source', 'Source', S.settings.sources)}
        ${sel('mood', 'Mood', MOODS)}
      </div>
      <div class="row gap end mt"><button class="btn btn-ghost" data-k="clear">Clear all</button><button class="btn btn-primary" data-k="apply">${icon('check')} Show books</button></div>`,
      onMount(el, api) {
        el.querySelector('[data-k="apply"]').onclick = () => { el.querySelectorAll('[data-f]').forEach((s) => { f[s.dataset.f] = s.value; }); keep(); api.close(); app.refresh(true); };
        el.querySelector('[data-k="clear"]').onclick = () => { ['genre', 'rating', 'year', 'format', 'source', 'mood'].forEach((k) => { f[k] = ''; }); keep(); api.close(); app.refresh(true); };
      },
    });
  },
});
