// What should I read? — mood matching on your own TBR + new-book recommendations from your reading history.
import { S, getBook, setStatus, addBook, findDuplicate, total, isAudio, statusLabel } from '../store.js';
import { icon, esc, coverHTML, toast, confetti, emptyState, plural } from '../ui.js';
import { app, defineActions } from '../core.js';
import { matchMood, discover, tasteSummary, MOOD_PICKS, GENRES_WITH_SUBJECTS } from '../recs.js';
import { colorize } from '../flows.js';

let tab = 'mood';
const sel = { moods: [], length: '', format: '', wishlist: false };
let cache = null; // { key, rows }
let pickGenres = [];
let loading = null;

function moodTab() {
  const res = matchMood(sel);
  const pool = S.books.filter((b) => b.status === 'tbr' || b.status === 'paused').length;
  return `
  <section class="card rise" style="--i:2">
    <div class="card-h"><h3>How do you want to feel?</h3><span class="muted xs">pick up to 3</span></div>
    <div class="chips">${MOOD_PICKS.map((m) => `<button class="chip ${sel.moods.includes(m) ? 'on' : ''}" data-act="nxMood" data-v="${m}">${m}</button>`).join('')}</div>
    <div class="nx-filters">
      <div><div class="label mt">Length</div><div class="seg">${[['', 'Any'], ['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']].map(([v, l]) => `<button class="${sel.length === v ? 'on' : ''}" data-act="nxLen" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div><div class="label mt">Format</div><div class="seg">${[['', 'Any'], ...S.settings.formats.map((f) => [f, f])].map(([v, l]) => `<button class="${sel.format === v ? 'on' : ''}" data-act="nxFmt" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div></div>
    </div>
    <label class="field check mt"><input type="checkbox" data-act="nxWl" ${sel.wishlist ? 'checked' : ''}> Include my wishlist</label>
  </section>
  ${!pool && !sel.wishlist ? `<div class="mt">${emptyState('bookmark', 'Your TBR is empty', 'Add books to Up next, or find something new in Discover.', `<button class="btn btn-primary" data-act="nxTab" data-v="discover">${icon('search')} Discover new books</button>`)}</div>`
    : `<div class="sec-head mt rise" style="--i:3"><h2>${sel.moods.length || sel.length || sel.format ? 'Best matches' : 'Picked for you'}</h2><span class="muted sm">${plural(res.length, 'book')} to choose from</span></div>
  <div class="nx-list">${res.slice(0, 8).map((r, i) => `<article class="nx-item rise" style="--i:${4 + i}">
      <a href="#/book/${r.b.id}" class="nx-cover">${coverHTML(r.b, 'tilt')}</a>
      <div class="nx-body">
        <div class="nx-top"><span class="nx-badge ${i === 0 ? 'top' : ''}">${i === 0 ? 'Best pick' : r.label}</span>${r.b.status !== 'tbr' ? `<span class="muted xs">${statusLabel(r.b.status)}</span>` : ''}</div>
        <a href="#/book/${r.b.id}" class="nx-title">${esc(r.b.title)}</a>
        <div class="muted sm">${esc(r.b.author)}${total(r.b) ? ` · ${isAudio(r.b) ? `${Math.round(total(r.b) / 60)}h listen` : `${total(r.b)} pages`}` : ''}</div>
        ${r.why.length ? `<div class="nx-why">${r.why.map((w) => `<span>${esc(w)}</span>`).join('')}</div>` : ''}
        <div class="row gap-s nx-actions"><button class="btn sm btn-primary" data-act="nxStart" data-id="${r.b.id}">${icon('bookOpen')} Start reading</button><a class="btn sm" href="#/book/${r.b.id}">Details</a></div>
      </div>
    </article>`).join('')}</div>`}`;
}

function discoverTab() {
  const t = tasteSummary();
  const hasTaste = t.genres.length || t.authors.length;
  const basis = [t.genres.slice(0, 3).map((g) => g.g).join(', '), t.authors.slice(0, 2).map((a) => a.name).join(', ')].filter(Boolean);
  return `
  <section class="card soft rise" style="--i:2">
    ${hasTaste ? `<div class="row between wrap gap"><div class="muted sm">Based on what you've read${basis[0] ? `: <b>${esc(basis[0])}</b>` : ''}${basis[1] ? ` · loved <b>${esc(basis[1])}</b>` : ''}</div><button class="btn sm" data-act="nxRefresh">${icon('repeat')} Refresh</button></div>`
      : `<div class="label">Finish and rate a few books for personal picks. Meanwhile, choose genres you like:</div><div class="chips">${GENRES_WITH_SUBJECTS.filter((g) => S.settings.genres.includes(g)).map((g) => `<button class="chip ${pickGenres.includes(g) ? 'on' : ''}" data-act="nxGenre" data-v="${esc(g)}">${esc(g)}</button>`).join('')}</div>`}
  </section>
  <div data-disc class="disc">${skeletonRows()}</div>
  <p class="muted xs center-text mt">Suggestions from Open Library. Books already in your library are left out.</p>`;
}
const skeletonRows = () => Array.from({ length: 2 }, () => `<section class="disc-row"><div class="sk-line"></div><div class="cover-row">${Array.from({ length: 6 }, () => '<div class="cr-item"><div class="cover sk"></div></div>').join('')}</div></section>`).join('');

function rowsHTML(rows) {
  if (!rows.length) return emptyState('search', 'No suggestions yet', 'Try again in a moment, or rate a few more books.', '');
  return rows.map((r, ri) => `<section class="disc-row rise" style="--i:${ri}">
    <div class="sec-head"><div><h2>${esc(r.title)}</h2><div class="muted sm">${esc(r.sub)}</div></div></div>
    <div class="cover-row">${r.items.map((it, ii) => { const dup = findDuplicate(it.title, it.author); return `<div class="cr-item disc-item">
      ${coverHTML({ ...it, color: '' }, 'tilt')}
      <span class="cr-t"><b>${esc(it.title)}</b></span><span class="muted xs ellip">${esc(it.author)}${it.year ? ` · ${it.year}` : ''}</span>
      ${dup ? '<span class="in-lib xs">In your library</span>' : `<div class="disc-acts"><button class="btn sm" data-act="discAdd" data-r="${ri}" data-i="${ii}" data-s="tbr" aria-label="Add to Up next" data-tip="Add to Up next">${icon('plus')}</button><button class="btn sm" data-act="discAdd" data-r="${ri}" data-i="${ii}" data-s="wishlist" aria-label="Add to wishlist" data-tip="Add to wishlist">${icon('tag')}</button></div>`}
    </div>`; }).join('')}</div>
  </section>`).join('');
}

async function loadDiscover(box, force = false) {
  const key = JSON.stringify([S.books.length, pickGenres]);
  if (!force && cache && cache.key === key) { box.innerHTML = rowsHTML(cache.rows); return; }
  if (loading) loading.abort();
  const ctrl = new AbortController(); loading = ctrl;
  box.innerHTML = skeletonRows();
  try {
    const rows = await discover({ signal: ctrl.signal, genresOverride: pickGenres });
    if (ctrl.signal.aborted) return;
    cache = { key, rows };
    if (document.body.contains(box)) box.innerHTML = rowsHTML(rows);
  } catch (e) {
    if (ctrl.signal.aborted) return;
    box.innerHTML = emptyState('alert', 'Could not load suggestions', 'Check your connection and try again.', `<button class="btn" data-act="nxRefresh">${icon('repeat')} Try again</button>`);
  }
}

export default {
  title: 'What to read',
  render(ctx) {
    if (ctx.query.tab) tab = ctx.query.tab;
    return `<div class="page next-page">
      <header class="page-head rise"><div><div class="eyebrow">Pick your next book</div><h1>What should I read?</h1></div></header>
      <div class="row between wrap gap rise" style="--i:1">
        <div class="seg">${[['mood', 'heart', 'Match my mood'], ['discover', 'search', 'Discover new']].map(([v, ic, l]) => `<button class="${tab === v ? 'on' : ''}" data-act="nxTab" data-v="${v}">${icon(ic)}${l}</button>`).join('')}</div>
        <a class="btn sm btn-ghost" href="#/planner/jar">${icon('jar')} TBR jar</a>
      </div>
      ${tab === 'discover' ? discoverTab() : moodTab()}
    </div>`;
  },
  mount(root) {
    const box = root.querySelector('[data-disc]');
    if (box) loadDiscover(box);
  },
};

defineActions({
  nxTab(el) { tab = el.dataset.v; history.replaceState(null, '', `#/next?tab=${tab}`); app.refresh(true); },
  nxMood(el) {
    const v = el.dataset.v;
    if (sel.moods.includes(v)) sel.moods = sel.moods.filter((m) => m !== v);
    else { sel.moods.push(v); if (sel.moods.length > 3) sel.moods.shift(); }
    app.refresh();
  },
  nxLen(el) { sel.length = el.dataset.v; app.refresh(); },
  nxFmt(el) { sel.format = el.dataset.v; app.refresh(); },
  nxWl(el) { sel.wishlist = el.checked; app.refresh(); },
  nxStart(el) {
    const b = getBook(el.dataset.id); if (!b) return;
    setStatus(b, 'reading'); confetti({ count: 80 });
    toast('Moved to Reading', 'bookOpen'); app.go(`#/book/${b.id}`);
  },
  nxRefresh() { const box = document.querySelector('[data-disc]'); if (box) loadDiscover(box, true); },
  nxGenre(el) { const g = el.dataset.v; pickGenres = pickGenres.includes(g) ? pickGenres.filter((x) => x !== g) : [...pickGenres, g].slice(-3); app.refresh(); },
  discAdd(el) {
    if (!cache) return;
    const row = cache.rows[+el.dataset.r], it = row && row.items[+el.dataset.i];
    if (!it || findDuplicate(it.title, it.author)) return;
    const genre = row.kind === 'genre' ? row.title.replace(/ you might like$/, '') : '';
    const b = addBook({ title: it.title, author: it.author, cover: it.cover, pages: it.pages || 0, year: String(it.year || ''), status: el.dataset.s, genres: genre && S.settings.genres.includes(genre) ? [genre] : [] });
    colorize(b);
    toast(`Added to ${statusLabel(el.dataset.s)}`, el.dataset.s === 'wishlist' ? 'tag' : 'bookmark');
    const acts = el.closest('.disc-acts');
    if (acts) acts.outerHTML = '<span class="in-lib xs">Added</span>';
  },
});
