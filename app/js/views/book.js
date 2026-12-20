// Book page — cover banner, status, progress, rating/spice/moods, review, quotes, characters, details, sessions.
import { S, touchSettings, STATUSES, MOODS, PACES, getBook, logProgress, setStatus, readAgain, deleteBook, deleteSession, total, isAudio, pct, timeLeft, daysBetween, today, ym, uid, touch, statusLabel, planFor, createShelf, toggleShelf } from '../store.js';
import { icon, esc, coverHTML, hdCover, stars, spice, ring, fmtDate, fmtMin, bookColor, plural, confirmSheet, toast, openSheet, burst, sum, money, emptyState } from '../ui.js';
import { app, defineActions } from '../core.js';
import { openProgress, celebrateFinish, changeCover, openPlan, planLine, promptName, addToList } from '../flows.js';
import { ACCEPT, getFile, deleteFile } from '../files.js';
import { ebookLine } from './reader.js';
import { sharedPages } from '../editions.js';
import { hlColor, exportNotes, editNote } from '../highlights.js';
import { cloudState, removeEbook } from '../sync.js';

const bookOf = (el) => { const w = el.closest('[data-book]'); return w ? getBook(w.dataset.book) : null; };
const opt = (list, cur) => [...new Set([...list, cur].filter(Boolean))].map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
/** The last option of a list menu: pick it to add a new entry (handled in app.js). */
export const otherOpt = '<option value="__new">Other…</option>';

/** Where the ebook file lives, in a few words. */
function ebookWhere(b) {
  const e = b.ebook, cs = cloudState();
  if (e.source === 'folder') return `In your ${esc(e.folder || 'ebooks')} folder on this computer`;
  if (e.local) return 'On this device only';
  if (!cs.signedIn) return 'On this device';
  if (S.settings.uploadEbooks === false) return 'On this device (saving ebooks to your account is off)';
  return e.cloud ? 'Saved to your account' : e.tooBig ? 'Over 50 MB, so it stays on this device' : 'Uploading to your account…';
}

/** Your book and its ebook in one place, kept on the same page. */
function editionsCard(b) {
  // a book tracked in minutes has no page count to share: just the ebook, if any
  if (isAudio(b)) {
    if (!b.ebook) return '';
    return `<section class="card ebook-card rise" style="--i:2">
      <span class="upload-ic">${icon('bookOpen')}</span>
      <div class="grow"><b>${esc(b.ebook.fmt || 'eBook')} ebook</b><div class="muted sm">${ebookLine(b)}<br>${ebookWhere(b)}</div></div>
      <div class="row gap-s"><a class="btn btn-primary" href="#/read/${b.id}">${icon('bookOpen')} Read</a><button class="icon-btn" data-act="bkEbookMenu" aria-label="Ebook file options">${icon('more')}</button></div>
    </section>`;
  }
  const pages = sharedPages(b), prog = +b.progress || 0;
  const main = b.format === 'eBook' ? 'Your page' : b.format;
  const ebookRow = b.ebook
    ? `<div class="ed-row"><span class="ed-ic">${icon('bookOpen')}</span>
        <div class="grow"><b>Ebook <span class="muted">· ${esc(b.ebook.fmt || '')}</span></b><div class="muted sm">${pages && prog ? `Opens at page ${prog}` : ebookLine(b)} · ${ebookWhere(b)}</div></div>
        <div class="row gap-s"><a class="btn sm btn-primary" href="#/read/${b.id}">${icon('bookOpen')} ${b.ebook.fraction > 0.001 ? 'Continue' : 'Read'}</a><button class="icon-btn sm" data-act="bkEbookMenu" aria-label="Ebook file options">${icon('more')}</button></div></div>`
    : `<div class="ed-row off"><span class="ed-ic">${icon('bookOpen')}</span>
        <div class="grow"><b>Ebook</b><div class="muted sm">Add the file to read it here, at your page</div></div>
        <label class="btn sm">${icon('upload')} Add file<input type="file" accept="${ACCEPT}" data-ebook-input data-attach="${b.id}" hidden></label></div>`;
  return `<section class="card editions rise" style="--i:2">
    <div class="card-h"><h3>${icon('layers')} ${b.format === 'eBook' ? 'Pages & ebook' : `${esc(b.format)} & ebook`}</h3><span class="muted xs">kept on the same page</span></div>
    <div class="ed-list">
      <div class="ed-row"><span class="ed-ic">${icon('bookmark')}</span>
        <div class="grow"><b>${esc(main)}</b><div class="muted sm">${pages ? `Page ${prog} of ${pages}` : 'Add the page count (in Details) to keep the editions in step'}</div></div>
        <button class="btn sm" data-act="bkProgress">${icon('bookmark')} Update</button></div>
      ${ebookRow}
    </div>
  </section>`;
}

function stateCard(b) {
  const audio = isAudio(b), tot = total(b), p = pct(b);
  const sess = S.sessions.filter((s) => s.bookId === b.id);
  const mins = sum(sess, (s) => s.minutes);
  if (b.status === 'reading' || b.status === 'paused') {
    const left = timeLeft(b);
    const day = b.start ? daysBetween(b.start, today()) + 1 : 0;
    return `<section class="card prog-card rise" style="--i:2">
      ${ring(p / 100, { size: 116, stroke: 9, inner: `<b data-count="${p}">0</b><small>%</small>` })}
      <div class="prog-info">
        <div class="eyebrow">${b.status === 'paused' ? 'Paused — come back any time' : 'In progress'}</div>
        <div class="prog-big serif">${tot ? (audio ? `${fmtMin(b.progress)} <small>of ${fmtMin(tot)}</small>` : `Page ${b.progress || 0} <small>of ${tot}</small>`) : 'No length yet'}</div>
        <div class="muted sm">${[tot && p < 100 ? `${left.est ? '~' : ''}${fmtMin(left.min)} left` : '', b.start ? `day ${day} · started ${fmtDate(b.start, false)}` : '', mins ? `${fmtMin(mins)} read` : ''].filter(Boolean).join(' · ')}</div>
        <div class="row gap-s mt-s wrap">
          <button class="btn btn-primary" data-act="bkProgress">${icon('bookmark')} Update progress</button>
        </div>
        ${tot ? (b.target ? `<div class="plan-box">${planLine(b)}<div class="plan-meta muted xs">${(() => { const pl = planFor(b); return pl && !pl.overdue ? `${pl.perDay} ${audio ? 'min' : 'pages'} a day · ${plural(pl.daysLeft, 'day')} left` : ''; })()}<button class="link-sm" data-act="planEdit" data-id="${b.id}">change</button></div></div>`
          : `<button class="plan-cta" data-act="planEdit" data-id="${b.id}">${icon('calendar')}<span><b>Set a finish date</b><small class="muted">Get a daily page target to finish on time</small></span>${icon('next')}</button>`) : ''}
      </div>
    </section>`;
  }
  if (b.status === 'finished') {
    const days = b.start && b.finish ? daysBetween(b.start, b.finish) + 1 : 0;
    return `<section class="card done-card rise" style="--i:2">
      <div class="done-badge">${icon('check')}</div>
      <div class="grow">
        <div class="eyebrow">Finished${b.history.length ? ` · read ${b.history.length + 1} times` : ''}</div>
        <div class="prog-big serif">${b.finish ? fmtDate(b.finish) : 'Finished'}</div>
        <div class="muted sm">${[days ? `read in ${plural(days, 'day')}` : '', sess.length ? plural(sess.length, 'session') : '', mins ? fmtMin(mins) : ''].filter(Boolean).join(' · ')}</div>
        ${b.history.length ? `<div class="hist">${b.history.map((h) => `<span class="chip sm">${fmtDate(h.finish)}${h.rating ? ` · ${h.rating}★` : ''}</span>`).join('')}</div>` : ''}
      </div>
      <button class="btn" data-act="bkReadAgain">${icon('repeat')} Read again</button>
    </section>`;
  }
  if (b.status === 'dnf') {
    return `<section class="card rise" style="--i:2">
      <div class="eyebrow">Did not finish</div>
      <div class="form-grid mt-s">
        <label class="field">Stopped at ${audio ? 'minute' : 'page'}<input class="input" type="number" data-field="progress" data-type="num" value="${b.progress || ''}"></label>
        <label class="field wide-2">Why I set it aside<input class="input" data-field="dnfReason" value="${esc(b.dnfReason)}" placeholder="Not the right time, slow start…"></label>
      </div>
    </section>`;
  }
  if (b.status === 'wishlist') {
    return `<section class="card rise" style="--i:2">
      <div class="row between wrap gap"><div class="eyebrow">On your wishlist</div><button class="btn sm btn-primary" data-act="bkBought">${icon('check')} I bought it</button></div>
      <div class="form-grid mt-s">
        <label class="field">Price (${esc(S.settings.currency)})<input class="input" type="number" step="0.01" inputmode="decimal" data-field="price" value="${esc(b.price)}" placeholder="0.00"></label>
        <label class="field">Priority<select class="input" data-field="priority" data-type="num">${[[1, 'Must have ♥♥♥'], [2, 'Really want ♥♥'], [3, 'Someday ♥']].map(([v, l]) => `<option value="${v}" ${+b.priority === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field wide-2">Store link<input class="input" type="url" data-field="link" value="${esc(b.link)}" placeholder="https://"></label>
      </div>
      ${b.link ? `<a class="link-sm" href="${esc(b.link)}" target="_blank" rel="noopener">${icon('link')} Open store page</a>` : ''}
    </section>`;
  }
  const planned = b.plannedMonth === ym(today());
  return `<section class="card ready-card rise" style="--i:2">
    <div><div class="eyebrow">Up next</div><div class="serif lg">Ready when you are.</div>${tot ? `<div class="muted sm">${audio ? fmtMin(tot) : `${tot} pages`} · about ${fmtMin(timeLeft(b).min)} to read</div>` : ''}</div>
    <div class="row gap-s wrap">
      <button class="btn btn-primary" data-act="bkStatus" data-status="reading">${icon('bookOpen')} Start reading</button>
      <button class="btn ${planned ? 'on' : ''}" data-act="bkPlan">${icon('calendar')} ${planned ? 'Planned this month' : 'Plan for this month'}</button>
    </div>
  </section>`;
}

/* the page in tabs: what you see first, your notes, your sessions, the details. The tab you're on is kept per book. */
const TABS = [['overview', 'Overview'], ['notes', 'Notes'], ['sessions', 'Sessions'], ['details', 'Details']];
const tabFor = new Map();

/* The banner shows the sharpest cover it can get. Open Library covers top out around 300–500px, which is
   blurry at banner size. Google Books serves the same edition's cover at 1600px: we use the Google copy the
   book already has, or look one up by ISBN. Covers you uploaded or pasted yourself are never swapped. */
const isGoogle = (u) => /^https?:\/\/books\.google\./.test(u || '');
const isOpenLib = (u) => /covers\.openlibrary\.org/.test(u || '');
const hdTried = new Set();
async function sharpenBanner(root, b) {
  const imgs = [...root.querySelectorAll('.b-banner img')];
  const cur = imgs[0];
  if (!cur || !(isGoogle(b.cover) || isOpenLib(b.cover))) return;
  if (!cur.complete) await new Promise((r) => { cur.addEventListener('load', r, { once: true }); cur.addEventListener('error', r, { once: true }); });
  const curW = cur.naturalWidth || 0;
  if (curW >= 1000) return;
  let hd = b.coverHD || hdCover([b.cover, b.coverAlt].find(isGoogle) || '');
  const isbn = String(b.isbn || '').replace(/[-\s]/g, '');
  if (!hd && /^(\d{9}[\dX]|\d{13})$/i.test(isbn) && !hdTried.has(b.id)) {
    hdTried.add(b.id);
    try {
      const j = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&maxResults=1${(S.settings.gbKey || "").trim() ? `&key=${encodeURIComponent(S.settings.gbKey.trim())}` : ""}`).then((r) => (r.ok ? r.json() : null));
      const l = j && j.items && j.items[0] && j.items[0].volumeInfo && j.items[0].volumeInfo.imageLinks;
      const u = l && (l.thumbnail || l.smallThumbnail);
      if (u) hd = hdCover(u.replace(/^http:/, 'https:').replace('&edge=curl', ''));
    } catch (e) { /* offline or over the free limit: keep the cover we have */ }
  }
  if (!hd || hd === cur.currentSrc) return;
  const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = hd;
  try { await im.decode(); } catch (e) { return; }
  if (im.naturalWidth < curW * 1.3 || !root.isConnected) return;
  for (const i of imgs) { i.removeAttribute('data-alt'); i.src = hd; }
  if (b.coverHD !== hd) { b.coverHD = hd; touch(b); }
}

/** How far you are, under the title, while the book is open (reading or paused). */
function heroProgress(b) {
  const tot = total(b);
  if (!tot || !['reading', 'paused'].includes(b.status)) return '';
  const audio = isAudio(b), p = pct(b), left = timeLeft(b);
  return `<div class="b-prog"><div class="pbar thin" style="--p:${p}%"><i></i></div><small><span>${audio ? `${fmtMin(b.progress)} of ${fmtMin(tot)}` : `Page ${b.progress || 0} of ${tot}`} · ${p}%</span><span>${p < 100 ? `${left.est ? '~' : ''}${fmtMin(left.min)} left` : 'Done'}</span></small></div>`;
}

/** The shelf button (opens the list of shelves) and the thing you'd most likely do next. */
function heroActions(b) {
  const label = statusLabel(b.status);
  const shelf = `<button class="btn b-shelf" data-act="bkShelfPick" aria-haspopup="dialog" aria-label="Shelf: ${label}. Change shelf"><i class="dot st-${b.status}"></i>${label}${icon('down')}</button>`;
  const next = {
    reading: `<button class="btn btn-primary" data-act="bkProgress">${icon('bookmark')} Update pages</button>`,
    paused: `<button class="btn btn-primary" data-act="bkStatus" data-status="reading">${icon('play')} Resume</button>`,
    tbr: `<button class="btn btn-primary" data-act="bkStatus" data-status="reading">${icon('bookOpen')} Start reading</button>`,
    wishlist: `<button class="btn btn-primary" data-act="bkBought">${icon('check')} I bought it</button>`,
    dnf: `<button class="btn btn-primary" data-act="bkStatus" data-status="reading">${icon('repeat')} Try again</button>`,
  }[b.status] || '';
  const read = b.ebook && ['reading', 'paused'].includes(b.status) ? `<a class="icon-btn b-read" href="#/read/${b.id}" aria-label="Read the ebook" data-tip="Read">${icon('bookOpen')}</a>` : '';
  const rate = b.status === 'finished' ? `<div class="b-rate">${stars(b.rating, { size: 24, gap: 4, edit: true })}</div>` : '';
  return `<div class="b-actions">${shelf}${next}${read}${rate}</div>`;
}

/** While you're reading the book, "Update pages" stays at the bottom of the screen. */
function dock(b) {
  if (b.status !== 'reading') return '';
  const tot = total(b), audio = isAudio(b);
  return `<div class="b-dock" role="region" aria-label="Your progress"><span class="grow"><b>${tot ? (audio ? `${fmtMin(b.progress)} of ${fmtMin(tot)}` : `Page ${b.progress || 0} of ${tot}`) : 'Reading now'}</b><small class="muted">${tot ? `${pct(b)}% read` : 'Add the page count in Details'}</small></span>${b.ebook ? `<a class="btn sm" href="#/read/${b.id}">${icon('bookOpen')}<span class="hide-xs">Read</span></a>` : ''}<button class="btn sm btn-primary" data-act="bkProgress">${icon('bookmark')} Update pages</button></div>`;
}

export default {
  title: 'Book',
  render({ params: [id] }) {
    const b = getBook(id);
    if (!b) return `<div class="page">${emptyState('alert', 'Book not found', 'It may have been deleted.', '<a class="btn" href="#/library">Back to library</a>')}</div>`;
    const st = S.settings, audio = isAudio(b), tot = total(b);
    const sess = S.sessions.filter((s) => s.bookId === b.id).sort((a, c) => c.date.localeCompare(a.date) || c.t - a.t);
    const quotes = (b.notes || []).slice().reverse();
    const showSpice = b.spice || (b.genres || []).some((g) => /roman/i.test(g));
    const tab = tabFor.get(b.id) || 'overview';

    return `<div class="page book-page ${b.status === 'reading' ? 'has-dock' : ''}" data-book="${b.id}">
    <section class="b-hero banner rise" style="--c:${bookColor(b)}">
      <div class="b-banner ${b.cover ? 'has-art' : ''}" aria-hidden="true">${b.cover ? ['bb-fill', 'bb-art'].map((k) => `<img class="${k}" src="${esc(hdCover(b.cover))}" data-alt="${esc(b.cover)}" data-fallback alt="" decoding="async" fetchpriority="high" referrerpolicy="no-referrer">`).join('') : ''}</div>
      <div class="b-top">
        <button class="icon-btn glassy" data-act="back" aria-label="Back">${icon('back')}</button>
        <span class="grow"></span>
        <button class="icon-btn glassy fav ${b.favorite ? 'on' : ''}" data-act="bkFav" aria-label="Favourite" data-tip="Favourite">${icon('heart')}</button>
        <button class="icon-btn glassy" data-act="bkMenu" aria-label="More">${icon('more')}</button>
      </div>
      <div class="b-hero-main">
        <div class="b-title">
          ${b.series ? `<div class="eyebrow">${esc(b.series)}${b.seriesNo ? ` · book ${esc(b.seriesNo)}${b.seriesTotal ? ` of ${esc(b.seriesTotal)}` : ''}` : ''}</div>` : ''}
          <h1>${esc(b.title)}</h1>
          <div class="b-author">${esc(b.author || 'Unknown author')}</div>
          <div class="b-facts">${[esc(b.format), tot ? (audio ? fmtMin(tot) : `${tot} pages`) : '', esc(b.year || ''), (b.genres || []).map(esc).join(', ')].filter(Boolean).map((x) => `<span>${x}</span>`).join('')}${b.rating && b.status !== 'finished' ? `<span>${stars(b.rating, { size: 13, gap: 1 })}</span>` : ''}</div>
          ${heroProgress(b)}
          ${heroActions(b)}
        </div>
      </div>
    </section>

    <nav class="b-tabs" role="tablist" aria-label="Book sections">${TABS.map(([k, l]) => `<button role="tab" class="b-tab ${tab === k ? 'on' : ''}" aria-selected="${tab === k}" data-act="bkTab" data-v="${k}">${l}${k === 'notes' && quotes.length ? ` <span class="n">${quotes.length}</span>` : ''}${k === 'sessions' && sess.length ? ` <span class="n">${sess.length}</span>` : ''}</button>`).join('')}</nav>
    <div class="b-panels" data-panels>
      <div class="b-panel" data-panel="overview" role="tabpanel" aria-label="overview" ${tab === 'overview' ? '' : 'hidden'}>
    ${editionsCard(b)}
    ${stateCard(b)}
    <div class="b-grid">
      <section class="card rise" style="--i:3">
        <div class="card-h"><h3>Rating & feelings</h3>${b.rating ? `<span class="muted sm">${b.rating} / 5</span>` : ''}</div>
        <div class="rate-row">${stars(b.rating, { size: 32, gap: 5, edit: true })}<button class="link-sm" data-act="bkClearRating">clear</button></div>
        <div class="label mt">Spice ${showSpice ? '' : '<span class="opt">for romance readers</span>'}</div>
        ${spice(b.spice, true)}
        <div class="label mt">Pace</div>
        <div class="seg cap">${PACES.map((p) => `<button class="${b.pace === p ? 'on' : ''}" data-act="bkPace" data-v="${p}">${p}</button>`).join('')}</div>
        <div class="label mt">Moods</div>
        <div class="chips">${MOODS.map((m) => `<button class="chip sm ${b.moods.includes(m) ? 'on' : ''}" data-act="bkMood" data-v="${m}">${m}</button>`).join('')}</div>
      </section>

      <section class="card rise" style="--i:4">
        <div class="card-h"><h3>My review</h3><span class="muted xs" data-saved></span></div>
        <textarea class="journal" data-field="review" data-live placeholder="What stayed with you? Favourite moments, how it made you feel…">${esc(b.review)}</textarea>
        <label class="field mt-s">Content warnings <span class="opt">for future-you</span><input class="input" data-field="cw" value="${esc(b.cw)}" placeholder="e.g. grief, violence"></label>
      </section>
    </div>

      </div>
      <div class="b-panel" data-panel="notes" role="tabpanel" aria-label="notes" ${tab === 'notes' ? '' : 'hidden'}>
    <section class="card rise" style="--i:5">
      <div class="card-h"><h3>${icon('quote')} Quotes & thoughts</h3><span class="row gap-s"><span class="muted sm">${plural(quotes.length, 'entry', 'entries')}</span>${quotes.length || (b.words || []).length ? `<button class="btn sm btn-ghost" data-act="bkExportNotes" data-tip="Copy or download as Markdown">${icon('download')} Export</button>` : ''}</span></div>
      <div class="note-add">
        <div class="seg sm" data-notetype><button class="on" data-act="bkNoteType" data-v="quote">Quote</button><button data-act="bkNoteType" data-v="thought">Thought</button></div>
        <textarea class="input" rows="2" data-note placeholder="Type a line you loved…"></textarea>
        <div class="row gap-s"><input class="input pg-in" type="number" inputmode="numeric" data-notepage placeholder="${audio ? 'min' : 'page'}" aria-label="Page"><button class="btn" data-act="snapQuote" data-id="${b.id}" aria-label="Snap a quote from the page" data-tip="Snap a quote from the page">${icon('camera')}<span class="hide-sm">Snap</span></button><button class="btn btn-primary" data-act="bkAddNote">${icon('plus')} Save</button></div>
      </div>
      <div class="notes">${quotes.map((n) => `<figure class="note ${n.type}${n.color ? ' hl' : ''}" ${n.color ? `style="--hl:${hlColor(n)}"` : ''}><button class="x" data-act="bkDelNote" data-id="${n.id}" aria-label="Delete">${icon('x')}</button>${n.type === 'quote' ? `<blockquote>${esc(n.text)}</blockquote>` : `<p class="hand">${esc(n.text)}</p>`}${n.note ? `<p class="note-thought">${esc(n.note)}</p>` : ''}<figcaption>${n.fav ? '<span class="fav-mark" aria-label="Favourite">♥</span> ' : ''}${n.page ? `${audio ? 'min' : 'p.'} ${esc(n.page)} · ` : ''}${fmtDate(n.date)}${n.chapter ? ` · ${esc(n.chapter)}` : ''}${n.kindle ? ' · Kindle' : ''}${n.cfi ? `<span class="note-acts">${b.ebook ? `<button class="link-sm" data-act="bkReadAt" data-id="${n.id}">Open in book</button>` : ''}<button class="link-sm" data-act="bkNoteEdit" data-id="${n.id}">${n.note ? 'Edit note' : 'Add note'}</button></span>` : ''}</figcaption></figure>`).join('')}</div>
    </section>

    <div class="b-grid one">
      <section class="card rise" style="--i:6">
        <div class="card-h"><h3>Characters</h3></div>
        <div class="chars">${(b.characters || []).map((c, i) => `<div class="char"><span class="av" style="--h:${(i * 67) % 360}">${esc((c.name || '?')[0])}</span><span class="grow"><b>${esc(c.name)}</b><small class="muted">${esc(c.note)}</small></span><button class="icon-btn sm" data-act="bkDelChar" data-i="${i}" aria-label="Remove">${icon('x')}</button></div>`).join('') || '<p class="muted sm">Keep track of who\'s who.</p>'}</div>
        <div class="char-add"><input class="input" data-charname placeholder="Name"><input class="input" data-charnote placeholder="Who are they?"><button class="icon-btn" data-act="bkAddChar" aria-label="Add character">${icon('plus')}</button></div>
      </section>

    </div>
      </div>
      <div class="b-panel" data-panel="sessions" role="tabpanel" aria-label="sessions" ${tab === 'sessions' ? '' : 'hidden'}>
    <div class="b-grid one">
      <section class="card rise" style="--i:7">
        <div class="card-h"><h3>Reading sessions</h3><span class="muted sm">${fmtMin(sum(sess, (s) => s.minutes))}</span></div>
        ${sess.length ? `<div class="sess-list">${sess.slice(0, 30).map((s) => `<div class="sess"><span class="sess-d">${fmtDate(s.date, false)}</span><span class="grow">${s.minutes ? `<b>${fmtMin(s.minutes)}</b>` : ''}${s.pages ? ` · ${s.pages} pages` : ''}${s.to ? ` <span class="muted">→ ${audio ? fmtMin(s.to) : `p. ${s.to}`}</span>` : ''}${s.note ? `<small class="muted d-block">${esc(s.note)}</small>` : ''}</span>${s.mood ? `<span class="sess-m">${s.mood}</span>` : ''}<button class="icon-btn sm" data-act="bkDelSession" data-id="${s.id}" aria-label="Delete session">${icon('trash')}</button></div>`).join('')}</div>` : '<p class="muted sm">Sessions appear here when you update progress or log reading in the Planner.</p>'}
      </section>
    </div>
      </div>
      <div class="b-panel" data-panel="details" role="tabpanel" aria-label="details" ${tab === 'details' ? '' : 'hidden'}>
    <section class="card rise" style="--i:8">
      <div class="card-h"><h3>Details</h3></div>
      <div class="form-grid">
        <label class="field wide-2">Title<input class="input" data-field="title" data-refresh value="${esc(b.title)}"></label>
        <label class="field">Author<input class="input" data-field="author" value="${esc(b.author)}"></label>
        <label class="field">${audio ? 'Length (minutes)' : 'Pages'}<input class="input" type="number" inputmode="numeric" data-field="pages" data-type="num" data-refresh value="${b.pages || ''}"></label>
        <label class="field">Format<select class="input" data-field="format" data-refresh data-list="formats">${opt(st.formats, b.format)}${otherOpt}</select></label>
        <label class="field">Source<select class="input" data-field="source" data-refresh data-list="sources"><option value="">—</option>${opt(st.sources, b.source)}${otherOpt}</select></label>
        ${b.source === 'Library' || b.dueDate ? `<label class="field">Library due date<input class="input" type="date" data-field="dueDate" value="${esc(b.dueDate)}"></label>` : ''}
        <label class="field">Price paid (${esc(st.currency)})<input class="input" type="number" step="0.01" inputmode="decimal" data-field="price" value="${esc(b.price)}"></label>
        <label class="field">Bought on<input class="input" type="date" data-field="purchased" value="${esc(b.purchased)}"></label>
        <label class="field">Started<input class="input" type="date" data-field="start" value="${esc(b.start)}"></label>
        <label class="field">Finished<input class="input" type="date" data-field="finish" data-refresh value="${esc(b.finish)}"></label>
        <label class="field">Series<input class="input" data-field="series" value="${esc(b.series)}" placeholder="Series name"></label>
        <label class="field">Book # <input class="input" data-field="seriesNo" value="${esc(b.seriesNo)}" placeholder="1"></label>
        <label class="field">Books in series<input class="input" type="number" data-field="seriesTotal" value="${esc(b.seriesTotal)}"></label>
        <label class="field">Planned for month<input class="input" type="month" data-field="plannedMonth" value="${esc(b.plannedMonth)}"></label>
        <label class="field">Recommended by<input class="input" data-field="recommendedBy" value="${esc(b.recommendedBy)}"></label>
        <label class="field">Tags <span class="opt">comma separated</span><input class="input" data-field="tags" data-type="list" value="${esc((b.tags || []).join(', '))}"></label>
        <label class="field">Published<input class="input" data-field="year" value="${esc(b.year)}"></label>
        <label class="field">ISBN<input class="input" data-field="isbn" value="${esc(b.isbn)}"></label>
        <label class="field check"><input type="checkbox" data-field="owned" data-type="bool" ${b.owned ? 'checked' : ''}> I own a copy</label>
      </div>
      <div class="label mt">Shelves</div>
      <div class="chips">${S.shelves.map((sh) => `<button class="chip sm ${sh.books.includes(b.id) ? 'on' : ''}" data-act="bkShelf" data-v="${sh.id}">${icon('layers')}${esc(sh.name)}</button>`).join('')}<button class="chip sm" data-act="bkNewShelf">${icon('plus')} New shelf</button></div>
      <div class="label mt">Genres</div>
      <div class="chips" data-genres>${[...new Set([...st.genres, ...b.genres])].map((g) => `<button class="chip sm ${b.genres.includes(g) ? 'on' : ''}" data-act="bkGenre" data-v="${esc(g)}">${esc(g)}</button>`).join('')}<button class="chip sm" data-act="bkNewGenre">${icon('plus')} New genre</button></div>
      <p class="muted xs mt-s">Long-press a genre (or right-click) to remove it from your list.</p>
      ${b.description ? `<details class="desc mt"><summary>About this book</summary><p>${esc(b.description)}</p></details>` : ''}
    </section>

    <div class="row gap center wrap mt rise" style="--i:9">
      ${b.ebook ? '' : `<label class="btn ">${icon('upload')} Attach an ebook file<input type="file" accept="${ACCEPT}" data-ebook-input data-attach="${b.id}" hidden></label>`}
      <button class="btn" data-act="bkCover">${icon('image')} Change cover</button>
      <button class="btn btn-ghost danger-t" data-act="bkDelete">${icon('trash')} Delete book</button>
    </div>
      </div>
    </div>
    ${dock(b)}
    </div>`;
  },
  mount(root) {
    const bk = getBook(root.querySelector('[data-book]')?.dataset.book || root.dataset?.book);
    if (bk) sharpenBanner(root, bk);
    const panels = root.querySelector('[data-panels]');
    if (panels) swipeTabs(panels);
    // the pinned progress bar only shows once the hero's own buttons have scrolled away
    const acts = root.querySelector('.b-actions'), dk = root.querySelector('.b-dock');
    if (acts && dk && 'IntersectionObserver' in window) {
      dk.classList.add('away');
      new IntersectionObserver(([e]) => dk.classList.toggle('away', e.isIntersecting)).observe(acts);
    }
  },
};

/** Show one tab. dir: 1 = came from the right (swiped left), -1 = from the left, 0 = no slide. */
function showTab(k, dir = 0) {
  const page = document.querySelector('.book-page');
  if (!page || !TABS.some(([x]) => x === k)) return;
  tabFor.set(page.dataset.book, k);
  page.querySelectorAll('.b-tab').forEach((t) => {
    const on = t.dataset.v === k;
    t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on));
    if (on) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  page.querySelectorAll('.b-panel').forEach((p) => {
    const on = p.dataset.panel === k;
    p.hidden = !on;
    p.classList.remove('slide-l', 'slide-r');
    if (on && dir) { void p.offsetWidth; p.classList.add(dir > 0 ? 'slide-l' : 'slide-r'); }
  });
  // scrolled down past the tabs: start the new tab at its top, just under them
  const bar = page.querySelector('.b-tabs'), stick = parseFloat(getComputedStyle(bar).top) || 0, top = bar.getBoundingClientRect().top;
  if (top <= stick + 1) scrollTo({ top: scrollY + top - stick, behavior: 'instant' });
}
/** On a touch screen, swipe sideways across the page to move between tabs. */
function swipeTabs(el) {
  let s = null;
  el.addEventListener('pointerdown', (e) => {
    s = null;
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    if (e.target.closest('input, textarea, select, [data-stars], [data-spice], .chips.scroll, .range')) return;
    s = { x: e.clientX, y: e.clientY, t: Date.now() };
  }, { passive: true });
  el.addEventListener('pointercancel', () => { s = null; });
  el.addEventListener('pointerup', (e) => {
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y, quick = Date.now() - s.t < 900;
    s = null;
    if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const cur = TABS.findIndex(([k]) => k === (tabFor.get(document.querySelector('.book-page')?.dataset.book) || 'overview'));
    const next = TABS[cur + (dx < 0 ? 1 : -1)];
    if (next) showTab(next[0], dx < 0 ? 1 : -1);
  });
}

/* hold a genre chip (or right-click it) to remove that genre from the list */
let genreHeld = false, holdT = 0;
async function removeGenre(g) {
  if (!S.settings.genres.includes(g)) return;
  if (S.settings.genres.length <= 1) { toast('Keep at least one genre', 'alert'); return; }
  if (!(await confirmSheet({ title: `Remove “${esc(g)}” from your genres?`, text: 'It disappears from genre pickers and filters. Books already tagged with it keep the tag.', ok: 'Remove genre', danger: true }))) return;
  S.settings.genres = S.settings.genres.filter((x) => x !== g);
  touchSettings(); app.refresh();
}
document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest && e.target.closest('[data-act="bkGenre"]');
  if (!c) return;
  genreHeld = false; clearTimeout(holdT);
  holdT = setTimeout(() => { genreHeld = true; if (navigator.vibrate) navigator.vibrate(12); removeGenre(c.dataset.v); }, 550);
});
for (const ev of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(ev, () => clearTimeout(holdT), true);
document.addEventListener('contextmenu', (e) => {
  const c = e.target.closest && e.target.closest('[data-act="bkGenre"]');
  if (c) { e.preventDefault(); clearTimeout(holdT); removeGenre(c.dataset.v); }
});

defineActions({
  back() { if (history.length > 1) history.back(); else app.go('#/library'); },
  bkTab(el) {
    const cur = TABS.findIndex(([k]) => k === (tabFor.get(bookOf(el)?.id) || 'overview')), to = TABS.findIndex(([k]) => k === el.dataset.v);
    showTab(el.dataset.v, to === cur ? 0 : to > cur ? 1 : -1);
  },
  bkFav(el) { const b = bookOf(el); b.favorite = !b.favorite; touch(b); el.classList.toggle('on', b.favorite); if (b.favorite) burst(el); },
  bkSpin(el) { el.classList.remove('spin'); void el.offsetWidth; el.classList.add('spin'); setTimeout(() => el.classList.remove('spin'), 1300); },
  bkStatus(el) {
    const b = bookOf(el), s = el.dataset.status;
    if (s === b.status) return;
    if (s === 'finished') { celebrateFinish(b); return; }
    setStatus(b, s);
    toast(`Moved to ${statusLabel(s)}`, s === 'reading' ? 'bookOpen' : 'check');
    app.refresh();
  },
  bkProgress(el) { openProgress(bookOf(el)); },
  bkShelfPick(el) {
    const b = bookOf(el);
    openSheet({
      title: 'Move to shelf',
      cls: 'small menu',
      body: `<div class="menu-list" data-book="${b.id}">${STATUSES.map((s) => `<button class="menu-i ${b.status === s.id ? 'on' : ''}" data-act="bkStatus" data-status="${s.id}" data-close><i class="dot st-${s.id}"></i><span class="grow">${s.label}</span>${b.status === s.id ? icon('check') : ''}</button>`).join('')}</div>`,
    });
  },
  planEdit(el) { const b = getBook(el.dataset.id) || bookOf(el); if (b) openPlan(b); },
  bkShelf(el) {
    const b = bookOf(el), sh = S.shelves.find((s) => s.id === el.dataset.v);
    if (!b || !sh) return;
    const on = toggleShelf(sh, b.id);
    el.classList.toggle('on', on);
    toast(on ? `Added to ${esc(sh.name)}` : `Removed from ${esc(sh.name)}`, 'layers', 1600);
  },
  async bkNewShelf(el) {
    const b = bookOf(el);
    const name = await promptName({ title: 'New shelf', label: 'Shelf name', placeholder: 'e.g. Comfort reads', ok: 'Create shelf' });
    if (!name) return;
    const sh = createShelf(name);
    if (b) toggleShelf(sh, b.id);
    toast(`Shelf “${esc(name)}” created`, 'layers');
    app.refresh();
  },
  async bkReadAgain(el) {
    const b = bookOf(el);
    if (await confirmSheet({ title: 'Read it again?', text: `Your first read stays in the history. Progress on <b>${esc(b.title)}</b> starts over today.`, ok: 'Start reread' })) { readAgain(b); toast('Reread started', 'repeat'); app.refresh(); }
  },
  bkPlan(el) { const b = bookOf(el); const m = ym(today()); b.plannedMonth = b.plannedMonth === m ? '' : m; touch(b); toast(b.plannedMonth ? 'Added to this month\'s TBR' : 'Removed from this month', 'calendar'); app.refresh(); },
  bkBought(el) { const b = bookOf(el); b.owned = true; b.purchased = b.purchased || today(); if (!b.source) b.source = 'Bought'; setStatus(b, 'tbr'); toast('Moved to Up next — happy reading!', 'tag'); app.refresh(); },
  bkClearRating(el) { const b = bookOf(el); b.rating = 0; touch(b); app.refresh(); },
  bkPace(el) { const b = bookOf(el); b.pace = b.pace === el.dataset.v ? '' : el.dataset.v; touch(b); el.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === b.pace)); },
  bkMood(el) { const b = bookOf(el), v = el.dataset.v; b.moods = b.moods.includes(v) ? b.moods.filter((x) => x !== v) : [...b.moods, v]; touch(b); el.classList.toggle('on'); },
  bkGenre(el) {
    if (genreHeld) { genreHeld = false; return; } const b = bookOf(el), v = el.dataset.v; b.genres = b.genres.includes(v) ? b.genres.filter((x) => x !== v) : [...b.genres, v]; touch(b); el.classList.toggle('on'); },
  bkNoteType(el) { el.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === el)); const ta = el.closest('.note-add').querySelector('[data-note]'); ta.placeholder = el.dataset.v === 'quote' ? 'Type a line you loved…' : 'What are you thinking right now?'; },
  bkAddNote(el) {
    const b = bookOf(el), box = el.closest('.note-add');
    const text = box.querySelector('[data-note]').value.trim();
    if (!text) { box.querySelector('[data-note]').focus(); return; }
    b.notes.push({ id: uid(), type: box.querySelector('[data-notetype] .on').dataset.v, text, page: box.querySelector('[data-notepage]').value, date: today() });
    touch(b); toast('Saved to your journal', 'quote'); app.refresh();
  },
  bkExportNotes(el) { const b = bookOf(el); if (b) exportNotes(b); },
  bkReadAt(el) {
    const b = bookOf(el), n = b && (b.notes || []).find((x) => x.id === el.dataset.id);
    if (!n || !n.cfi) return;
    try { sessionStorage.setItem('quire-goto', JSON.stringify({ id: b.id, cfi: n.cfi })); } catch (e) { /* private mode */ }
    app.go(`#/read/${b.id}`);
  },
  bkNoteEdit(el) { const b = bookOf(el), n = b && (b.notes || []).find((x) => x.id === el.dataset.id); if (n) editNote(b, n, () => app.refresh()); },
  bkDelNote(el) { const b = bookOf(el); b.notes = b.notes.filter((n) => n.id !== el.dataset.id); touch(b); app.refresh(); },
  bkAddChar(el) {
    const b = bookOf(el), card = el.closest('.card');
    const name = card.querySelector('[data-charname]').value.trim();
    if (!name) return;
    b.characters.push({ name, note: card.querySelector('[data-charnote]').value.trim() });
    touch(b); app.refresh();
  },
  bkDelChar(el) { const b = bookOf(el); b.characters.splice(+el.dataset.i, 1); touch(b); app.refresh(); },
  async bkDelSession(el) { if (await confirmSheet({ title: 'Delete this session?', text: 'Your book progress stays as it is.', ok: 'Delete', danger: true })) { deleteSession(el.dataset.id); app.refresh(); } },
  bkCover(el) { changeCover(bookOf(el)); },
  async bkNewGenre(el) {
    const b = bookOf(el);
    const name = await promptName({ title: 'New genre', label: 'Genre', placeholder: 'e.g. Cozy fantasy', ok: 'Add genre' });
    if (!name) return;
    const g = addToList('genres', name);
    if (b && !b.genres.includes(g)) { b.genres.push(g); touch(b); }
    app.refresh();
  },
  bkEbookLocal(el) {
    const b = bookOf(el);
    b.ebook.local = !b.ebook.local;
    if (b.ebook.local && b.ebook.cloud) { removeEbook(b.id).catch(() => {}); b.ebook.cloud = false; }
    touch(b); toast(b.ebook.local ? 'This ebook stays on this device only' : 'This ebook will be saved to your account', 'check', 3000); app.refresh();
  },
  bkEbookMenu(el) {
    const b = bookOf(el);
    openSheet({
      cls: 'small menu',
      body: `<div class="menu-list" data-book="${b.id}">
        <a class="menu-i" href="#/read/${b.id}" data-close>${icon('bookOpen')} Read</a>
        <label class="menu-i">${icon('upload')} Replace with another file<input type="file" accept="${ACCEPT}" data-ebook-input data-attach="${b.id}" hidden></label>
        ${b.ebook.source === 'folder' ? '' : `<button class="menu-i" data-act="bkEbookLocal" data-close>${icon('phone')} ${b.ebook.local ? 'Save to my account too' : 'Keep on this device only'}</button>`}
        <button class="menu-i" data-act="bkEbookSave" data-close>${icon('download')} Save a copy of the file</button>
        <button class="menu-i danger-t" data-act="bkEbookRemove" data-close>${icon('trash')} Remove the file (keep the book)</button>
      </div>`,
    });
  },
  async bkEbookSave(el) {
    const b = bookOf(el), rec = await getFile(b.id);
    if (!rec) { toast('The file is not on this device yet. Open the book once to download it.', 'alert', 4000); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(rec.blob); a.download = rec.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  async bkEbookRemove(el) {
    const b = bookOf(el);
    if (!(await confirmSheet({ title: 'Remove the ebook file?', text: `The file for <b>${esc(b.title)}</b> is removed from this device${cloudState().signedIn ? ' and from your account' : ''}. The book, your notes and reading history stay.`, ok: 'Remove file', danger: true }))) return;
    await deleteFile(b.id).catch(() => {});
    if (b.ebook.cloud) removeEbook(b.id).catch(() => {});
    delete b.ebook; touch(b); toast('Ebook file removed', 'trash'); app.refresh();
  },
  async bkDelete(el) {
    const b = bookOf(el);
    if (await confirmSheet({ title: 'Delete this book?', text: `<b>${esc(b.title)}</b>, its notes and reading sessions will be removed from this device. This can't be undone.`, ok: 'Delete book', danger: true })) {
      deleteBook(b.id); deleteFile(b.id).catch(() => {}); toast('Book deleted', 'trash'); app.go('#/library');
    }
  },
  bkMenu(el) {
    const b = bookOf(el);
    const planned = b.plannedMonth === ym(today());
    openSheet({
      cls: 'small menu',
      body: `<div class="menu-list" data-book="${b.id}">
        ${b.ebook ? `<a class="menu-i" href="#/read/${b.id}" data-close>${icon('bookOpen')} Read the ebook</a>` : `<label class="menu-i">${icon('upload')} Attach an ebook file<input type="file" accept="${ACCEPT}" data-ebook-input data-attach="${b.id}" hidden></label>`}
        <button class="menu-i" data-act="bkProgress" data-close>${icon('bookmark')} Update progress</button>
        <button class="menu-i" data-act="bkPlan" data-close>${icon('calendar')} ${planned ? 'Remove from' : 'Add to'} this month's TBR</button>
        <button class="menu-i" data-act="bkCover" data-close>${icon('image')} Change cover</button>
        ${b.status === 'finished' ? `<button class="menu-i" data-act="bkReadAgain" data-close>${icon('repeat')} Read again</button>` : ''}
        <button class="menu-i danger-t" data-act="bkDelete" data-close>${icon('trash')} Delete book</button>
      </div>`,
    });
  },
});
