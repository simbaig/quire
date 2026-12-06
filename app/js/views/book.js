// Book page — 3D book, status, progress, rating/spice/moods, review, quotes, characters, details, sessions.
import { S, touchSettings, STATUSES, MOODS, PACES, getBook, logProgress, setStatus, readAgain, deleteBook, deleteSession, total, isAudio, pct, timeLeft, daysBetween, today, ym, uid, touch, statusLabel, planFor, createShelf, toggleShelf } from '../store.js';
import { icon, esc, coverHTML, stars, spice, ring, fmtDate, fmtMin, bookColor, plural, confirmSheet, toast, openSheet, burst, sum, money, emptyState } from '../ui.js';
import { app, defineActions } from '../core.js';
import { openProgress, celebrateFinish, changeCover, openPlan, planLine, promptName, addToList } from '../flows.js';
import { ACCEPT, getFile, deleteFile } from '../files.js';
import { ebookLine } from './reader.js';
import { sharedPages, audioAt, fmtTime, fmtLength, pageAt, addMark } from '../editions.js';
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

/** Paperback, ebook and audiobook in one place, kept on the same page. */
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
  const audioRow = b.audio && b.audio.length
    ? `<div class="ed-row"><span class="ed-ic">${icon('headphones')}</span>
        <div class="grow"><b>Audiobook <span class="muted">· ${fmtLength(b.audio.length)}</span></b><div class="muted sm">${pages ? `Listen from <b class="ed-time">${fmtTime(audioAt(b))}</b> for page ${prog}` : 'Add the page count to line it up'}</div></div>
        <div class="row gap-s"><button class="btn sm" data-act="bkAudioUpdate">${icon('headphones')} I listened</button><button class="icon-btn sm" data-act="bkAudioMenu" aria-label="Audiobook options">${icon('more')}</button></div></div>`
    : `<div class="ed-row off"><span class="ed-ic">${icon('headphones')}</span>
        <div class="grow"><b>Audiobook</b><div class="muted sm">Add its length to see where to listen from</div></div>
        <button class="btn sm" data-act="bkAudioEdit">${icon('plus')} Add</button></div>`;
  return `<section class="card editions rise" style="--i:2">
    <div class="card-h"><h3>${icon('layers')} Paperback, ebook & audiobook</h3><span class="muted xs">kept on the same page</span></div>
    <div class="ed-list">
      <div class="ed-row"><span class="ed-ic">${icon('bookmark')}</span>
        <div class="grow"><b>${esc(main)}</b><div class="muted sm">${pages ? `Page ${prog} of ${pages}` : 'Add the page count (in Details) to keep the editions in step'}</div></div>
        <button class="btn sm" data-act="bkProgress">${icon('bookmark')} Update</button></div>
      ${ebookRow}
      ${audioRow}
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

export default {
  title: 'Book',
  render({ params: [id] }) {
    const b = getBook(id);
    if (!b) return `<div class="page">${emptyState('alert', 'Book not found', 'It may have been deleted.', '<a class="btn" href="#/library">Back to library</a>')}</div>`;
    const st = S.settings, audio = isAudio(b), tot = total(b);
    const depth = Math.round(Math.max(16, Math.min(48, (audio ? 300 : tot || 300) / 11)));
    const sess = S.sessions.filter((s) => s.bookId === b.id).sort((a, c) => c.date.localeCompare(a.date) || c.t - a.t);
    const quotes = (b.notes || []).slice().reverse();
    const showSpice = b.spice || (b.genres || []).some((g) => /roman/i.test(g));

    return `<div class="page book-page" data-book="${b.id}">
    <section class="b-hero rise" style="--c:${bookColor(b)}">
      <div class="b-hero-bg" ${b.cover ? `style="background-image:url('${esc(b.cover)}')"` : ''}></div>
      <div class="b-top">
        <button class="icon-btn glassy" data-act="back" aria-label="Back">${icon('back')}</button>
        <span class="grow"></span>
        <button class="icon-btn glassy fav ${b.favorite ? 'on' : ''}" data-act="bkFav" aria-label="Favourite" data-tip="Favourite">${icon('heart')}</button>
        <button class="icon-btn glassy" data-act="bkMenu" aria-label="More">${icon('more')}</button>
      </div>
      <div class="b-hero-main">
        <div class="book3d" style="--d:${depth}px" data-act="bkSpin" title="Tap to spin">
          <div class="b3"><div class="f">${coverHTML(b)}</div><div class="sp"><span>${esc(b.title)}</span></div><div class="pg"></div><div class="bk"></div></div>
          <div class="b3-shadow"></div>
        </div>
        <div class="b-title">
          ${b.series ? `<div class="eyebrow">${esc(b.series)}${b.seriesNo ? ` · book ${esc(b.seriesNo)}${b.seriesTotal ? ` of ${esc(b.seriesTotal)}` : ''}` : ''}</div>` : ''}
          <h1>${esc(b.title)}</h1>
          <div class="b-author">${esc(b.author || 'Unknown author')}</div>
          <div class="b-meta">
            ${tot ? `<span>${audio ? fmtMin(tot) : `${tot} pages`}</span>` : ''}<span>${esc(b.format)}</span>${b.year ? `<span>${esc(b.year)}</span>` : ''}${(b.genres || []).map((g) => `<span>${esc(g)}</span>`).join('')}
          </div>
          ${b.rating ? `<div class="mt-s">${stars(b.rating, { size: 16, gap: 2 })}</div>` : ''}
        </div>
      </div>
      <div class="status-picker" role="radiogroup" aria-label="Shelf">
        ${STATUSES.map((s) => `<button class="st-btn ${b.status === s.id ? 'on' : ''}" role="radio" aria-checked="${b.status === s.id}" data-act="bkStatus" data-status="${s.id}"><i class="dot st-${s.id}"></i>${s.label}</button>`).join('')}
      </div>
    </section>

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

    <section class="card rise" style="--i:5">
      <div class="card-h"><h3>${icon('quote')} Quotes & thoughts</h3><span class="muted sm">${plural(quotes.length, 'entry', 'entries')}</span></div>
      <div class="note-add">
        <div class="seg sm" data-notetype><button class="on" data-act="bkNoteType" data-v="quote">Quote</button><button data-act="bkNoteType" data-v="thought">Thought</button></div>
        <textarea class="input" rows="2" data-note placeholder="Type a line you loved…"></textarea>
        <div class="row gap-s"><input class="input pg-in" type="number" inputmode="numeric" data-notepage placeholder="${audio ? 'min' : 'page'}" aria-label="Page"><button class="btn btn-primary" data-act="bkAddNote">${icon('plus')} Save</button></div>
      </div>
      <div class="notes">${quotes.map((n) => `<figure class="note ${n.type}"><button class="x" data-act="bkDelNote" data-id="${n.id}" aria-label="Delete">${icon('x')}</button>${n.type === 'quote' ? `<blockquote>${esc(n.text)}</blockquote>` : `<p class="hand">${esc(n.text)}</p>`}<figcaption>${n.page ? `${audio ? 'min' : 'p.'} ${esc(n.page)} · ` : ''}${fmtDate(n.date)}</figcaption></figure>`).join('')}</div>
    </section>

    <div class="b-grid">
      <section class="card rise" style="--i:6">
        <div class="card-h"><h3>Characters</h3></div>
        <div class="chars">${(b.characters || []).map((c, i) => `<div class="char"><span class="av" style="--h:${(i * 67) % 360}">${esc((c.name || '?')[0])}</span><span class="grow"><b>${esc(c.name)}</b><small class="muted">${esc(c.note)}</small></span><button class="icon-btn sm" data-act="bkDelChar" data-i="${i}" aria-label="Remove">${icon('x')}</button></div>`).join('') || '<p class="muted sm">Keep track of who\'s who.</p>'}</div>
        <div class="char-add"><input class="input" data-charname placeholder="Name"><input class="input" data-charnote placeholder="Who are they?"><button class="icon-btn" data-act="bkAddChar" aria-label="Add character">${icon('plus')}</button></div>
      </section>

      <section class="card rise" style="--i:7">
        <div class="card-h"><h3>Reading sessions</h3><span class="muted sm">${fmtMin(sum(sess, (s) => s.minutes))}</span></div>
        ${sess.length ? `<div class="sess-list">${sess.slice(0, 30).map((s) => `<div class="sess"><span class="sess-d">${fmtDate(s.date, false)}</span><span class="grow">${s.minutes ? `<b>${fmtMin(s.minutes)}</b>` : ''}${s.pages ? ` · ${s.pages} pages` : ''}${s.to ? ` <span class="muted">→ ${audio ? fmtMin(s.to) : `p. ${s.to}`}</span>` : ''}${s.note ? `<small class="muted d-block">${esc(s.note)}</small>` : ''}</span>${s.mood ? `<span class="sess-m">${s.mood}</span>` : ''}<button class="icon-btn sm" data-act="bkDelSession" data-id="${s.id}" aria-label="Delete session">${icon('trash')}</button></div>`).join('')}</div>` : '<p class="muted sm">Sessions appear here when you update progress or use the reading timer.</p>'}
      </section>
    </div>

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
    </div>`;
  },
  mount(root) {
    const hero = root.querySelector('.b-hero'), bk = root.querySelector('.book3d');
    if (!hero || !bk || !matchMedia('(hover: hover)').matches) return;
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      bk.style.setProperty('--by', `${-32 + ((e.clientX - r.left) / r.width - 0.5) * 40}deg`);
      bk.style.setProperty('--bx', `${6 - ((e.clientY - r.top) / r.height - 0.5) * 16}deg`);
    });
    hero.addEventListener('pointerleave', () => { bk.style.removeProperty('--by'); bk.style.removeProperty('--bx'); });
  },
};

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
  /* ---------- the audiobook edition ---------- */
  bkAudioEdit(el) {
    const b = getBook(el.dataset.id) || bookOf(el);
    const len = (b.audio && b.audio.length) || 0;
    openSheet({
      title: len ? 'Audiobook length' : 'Add the audiobook', cls: 'small',
      body: `<p class="muted sm">How long is the audiobook? It's on the audiobook's page in your app or store (for example 11 h 32 min).</p>
        <div class="form-grid mt-s"><label class="field">Hours<input class="input" type="number" inputmode="numeric" min="0" data-k="h" value="${len ? Math.floor(len / 60) : ''}" placeholder="11"></label>
        <label class="field">Minutes<input class="input" type="number" inputmode="numeric" min="0" max="59" data-k="m" value="${len ? len % 60 : ''}" placeholder="32"></label></div>
        <div class="row gap end mt"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-k="ok">Save</button></div>`,
      onMount(sheet, api) {
        const q = (k) => sheet.querySelector(`[data-k="${k}"]`);
        setTimeout(() => q('h').focus(), 320);
        q('ok').onclick = () => {
          const mins = Math.max(0, Math.round(+q('h').value || 0)) * 60 + Math.max(0, Math.round(+q('m').value || 0));
          if (!mins) { q('h').focus(); return; }
          b.audio = { ...(b.audio || { marks: [], at: 0 }), length: mins };
          touch(b); api.close(); toast('Audiobook added: it follows your page now', 'headphones'); app.refresh();
        };
      },
    });
  },
  bkAudioUpdate(el) {
    const b = getBook(el.dataset.id) || bookOf(el);
    if (!b || !b.audio || !b.audio.length) return;
    const pages = sharedPages(b), len = b.audio.length;
    const start = audioAt(b);
    const what = /paperback|hardcover/i.test(b.format) ? `your ${b.format.toLowerCase()}` : 'your book';
    openSheet({
      title: 'Where are you in the audiobook?', cls: 'small',
      body: `<p class="muted sm">Type the time the audiobook shows. Quire moves your page there, and the ebook opens at the same spot.</p>
        <div class="form-grid mt-s"><label class="field">Hours<input class="input" type="number" inputmode="numeric" min="0" data-k="h" value="${Math.floor(start / 60)}"></label>
        <label class="field">Minutes<input class="input" type="number" inputmode="numeric" min="0" max="59" data-k="m" value="${start % 60}"></label></div>
        <p class="sm mt-s" data-k="say"></p>
        <label class="field mt-s">Page in ${what} at this point <span class="opt">optional, lines the audiobook up exactly</span><input class="input" type="number" inputmode="numeric" min="0" max="${pages}" data-k="p" placeholder=""></label>
        <div class="row gap end mt"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-k="ok">${icon('check')} Save</button></div>`,
      onMount(sheet, api) {
        const q = (k) => sheet.querySelector(`[data-k="${k}"]`);
        const mins = () => Math.min(len, Math.max(0, Math.round(+q('h').value || 0) * 60 + Math.round(+q('m').value || 0)));
        const show = () => { const p = pageAt(b, 'audio', mins() / len); q('say').innerHTML = pages ? `That's about <b>page ${p}</b> of ${pages}.` : ''; q('p').placeholder = pages ? String(p) : ''; };
        q('h').oninput = show; q('m').oninput = show; show();
        q('ok').onclick = () => {
          const m = mins(), f = m / len;
          let page = pageAt(b, 'audio', f);
          if (q('p').value !== '' && pages) { page = Math.max(0, Math.min(pages, Math.round(+q('p').value))); addMark(b, 'audio', f, page); }
          const listened = Math.max(0, m - (+b.audio.at || 0));
          b.audio.at = m;
          const r = pages ? logProgress(b, page, { minutes: listened }) : { done: false, delta: 0 };
          touch(b); api.close();
          if (r.done) celebrateFinish(b);
          else { toast(pages ? `Page ${page}${r.delta > 0 ? ` (+${plural(r.delta, 'page')})` : ''}` : 'Saved', 'headphones'); app.refresh(); }
        };
      },
    });
  },
  bkAudioMenu(el) {
    const b = bookOf(el);
    openSheet({
      cls: 'small menu',
      body: `<div class="menu-list" data-book="${b.id}">
        <button class="menu-i" data-act="bkAudioUpdate" data-close>${icon('headphones')} Update where I am</button>
        <button class="menu-i" data-act="bkAudioEdit" data-close>${icon('edit')} Change the length</button>
        <button class="menu-i danger-t" data-act="bkAudioRemove" data-close>${icon('trash')} Remove the audiobook</button>
      </div>`,
    });
  },
  bkAudioRemove(el) { const b = bookOf(el); delete b.audio; touch(b); toast('Audiobook removed', 'trash'); app.refresh(); },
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
