// Home — "the nook": currently reading, streak, goal, up next, quotes.
import { S, today, finishedWith, finishEvents, streaks, dayMap, timeLeft, pct, total, isAudio, ym, lastActivity, thisYear, pdate } from '../store.js';
import { icon, esc, coverHTML, ring, pbar, fmtMin, fmtDate, stars, greeting, plural, strHash } from '../ui.js';
import { app, defineActions } from '../core.js';
import { openProgress, planLine } from '../flows.js';
import { syncState, cloudState } from '../sync.js';
import { dueWords } from './vocab.js';
import { todaysHighlights } from '../review.js';

/** Account button: your initial when signed in, a person icon when not. */
export function accountBtn() {
  const st = cloudState();
  if (!st.configured) return '';
  return st.signedIn
    ? `<a class="icon-btn acct-btn" href="#/account" aria-label="Account" data-tip="${esc(st.email)}"><span>${esc((st.email || '?')[0].toUpperCase())}</span></a>`
    : `<a class="icon-btn" href="#/login" aria-label="Log in" data-tip="Log in or sign up">${icon('user')}</a>`;
}

/** Small cloud-sync status button (only when sync is on); app.js keeps it live. */
export function syncChip() {
  const st = syncState();
  if (!st.connected) return '';
  const cls = st.busy ? 'busy' : st.error ? 'err' : 'ok';
  const tip = st.busy ? 'Syncing…' : st.error ? `Sync problem: ${esc(st.error)}` : st.last ? 'Synced' : 'Sync on';
  return `<a class="icon-btn sync-chip ${cls}" href="#/settings" aria-label="${tip}" data-tip="${tip}">${icon(st.error ? 'alert' : 'repeat')}</a>`;
}

const PD_QUOTES = [
  ['I declare after all there is no enjoyment like reading!', 'Jane Austen, Pride and Prejudice'],
  ['There is no Frigate like a Book to take us Lands away.', 'Emily Dickinson'],
  ['I am no bird; and no net ensnares me.', 'Charlotte Brontë, Jane Eyre'],
  ['Whatever our souls are made of, his and mine are the same.', 'Emily Brontë, Wuthering Heights'],
  ['So we beat on, boats against the current, borne back ceaselessly into the past.', 'F. Scott Fitzgerald, The Great Gatsby'],
  ['Beware; for I am fearless, and therefore powerful.', 'Mary Shelley, Frankenstein'],
  ['It is a far, far better thing that I do, than I have ever done.', 'Charles Dickens, A Tale of Two Cities'],
];

function quoteOfDay() {
  const mine = [];
  for (const b of S.books) for (const n of b.notes || []) if (n.type === 'quote' && n.text) mine.push([n.text, `${b.title}${n.page ? `, p. ${n.page}` : ''}`, b.id]);
  const pool = mine.length ? mine : PD_QUOTES;
  return pool[strHash(today()) % pool.length];
}

function emptyHome() {
  return `<div class="page home">
    <header class="home-head rise"><div><div class="eyebrow">${fmtDate(today())}</div><h1>${greeting()}${S.settings.name ? `, <em>${esc(S.settings.name)}</em>` : ''}</h1></div>
    <span class="row gap-s">${accountBtn()}<a class="icon-btn" href="#/settings" aria-label="Settings">${icon('settings')}</a></span></header>
    <section class="hero-empty rise" style="--i:1">
      <div class="floating-books" aria-hidden="true"><span style="--r:0deg;--d:0s;--h:96px;--c:#9c4a2f"></span><span style="--r:0deg;--d:.12s;--h:110px;--c:#2f5d6b"></span><span style="--r:0deg;--d:.24s;--h:88px;--c:#b8862e"></span><span style="--r:0deg;--d:.36s;--h:104px;--c:#4f6f46"></span><span style="--r:12deg;--d:.5s;--h:92px;--c:#7a3b3b"></span></div>
      <h2>Start your reading journal</h2>
      <p class="muted">Keep track of what you're reading, what's next, and every book you've finished. Everything stays private on this device.</p>
      <div class="row gap center wrap mt">
        <a class="btn btn-primary" href="#/add">${icon('plus')} Add your first book</a>
        <button class="btn" data-act="loadSample">${icon('library')} Try a sample library</button>
      </div>
      <a class="link-sm mt" href="#/settings">Coming from Goodreads or StoryGraph? Import your library →</a>
    </section>
  </div>`;
}

function readingCard(b, i) {
  const audio = isAudio(b), tot = total(b), p = pct(b), left = timeLeft(b);
  const where = tot ? (audio ? `${fmtMin(b.progress)} / ${fmtMin(tot)}` : `p. ${b.progress || 0} / ${tot}`) : 'Add the page count';
  return `<article class="rd-card rise" style="--i:${i + 2};--c:var(--accent)">
    <a href="#/book/${b.id}" class="rd-cover tilt-wrap">${coverHTML(b, 'tilt')}</a>
    <div class="rd-info">
      <a href="#/book/${b.id}" class="rd-title">${esc(b.title)}</a>
      <div class="muted sm">${esc(b.author)}</div>
      <div class="rd-prog">${pbar(p)}<div class="rd-meta"><span>${where}</span><b>${p}%</b></div></div>
      ${b.target ? planLine(b) : tot && p < 100 ? `<div class="muted xs">${left.est ? 'about ' : ''}${fmtMin(left.min)} left${left.est ? ' (est.)' : ''}</div>` : ''}
      <div class="row gap-s">
        <button class="btn sm ${b.ebook ? '' : 'btn-ink'}" data-act="quickProgress" data-id="${b.id}">${icon('bookmark')} Update pages</button>
        ${b.ebook ? `<a class="btn sm btn-ink" href="#/read/${b.id}">${icon('bookOpen')} Read</a>` : ''}
      </div>
    </div>
  </article>`;
}

export default {
  title: 'Home',
  render() {
    const st = S.settings;
    if (!S.books.length) return emptyHome();
    const t = today(), y = thisYear();
    const reading = S.books.filter((b) => b.status === 'reading').sort((a, b) => lastActivity(b).localeCompare(lastActivity(a)));
    const finY = finishedWith(y);
    const goal = +st.goalBooks || 0;
    const dm = dayMap(), td = dm.get(t) || { minutes: 0, pages: 0 };
    const sk = streaks();
    const start = new Date(+y, 0, 1), end = new Date(+y + 1, 0, 1);
    const expected = goal ? (goal * (pdate(t) - start)) / (end - start) : 0;
    const diff = Math.round(finY.length - expected);
    const curYm = ym(t);
    const upNext = S.books.filter((b) => b.status === 'tbr').sort((a, b) => (b.plannedMonth === curYm) - (a.plannedMonth === curYm) || a.added.localeCompare(b.added)).slice(0, 12);
    const loans = S.books.filter((b) => b.dueDate && b.status !== 'finished' && !b.returned).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3);
    const recent = finishEvents().filter((e) => e.date).slice(0, 10);
    const q = quoteOfDay();
    const dailyGoal = +st.dailyMinutes || 0;
    const mo = new Date().getMonth();
    const recapYear = mo === 11 ? y : mo === 0 ? String(+y - 1) : '';
    const recap = recapYear && finishedWith(recapYear).length ? recapYear : '';
    // last 7 days dots
    const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return { k, on: dm.has(k), l: 'SMTWTFS'[d.getDay()] }; });

    return `<div class="page home">
      <header class="home-head rise">
        <div><div class="eyebrow">${fmtDate(t)}</div><h1>${greeting()}${st.name ? `, <em>${esc(st.name)}</em>` : ''}</h1></div>
        <div class="row gap-s">
          ${app.installPrompt ? `<button class="icon-btn glow-btn" data-act="install" aria-label="Install app" data-tip="Install Quire">${icon('phone')}</button>` : ''}
          ${syncChip()}
          ${accountBtn()}
          <a class="icon-btn" href="#/settings" aria-label="Settings">${icon('settings')}</a>
        </div>
      </header>

      <section class="today-strip rise" style="--i:1">
        <div class="tile streak ${sk.current ? 'lit' : ''}">
          <div class="flame-wrap">${icon('flame')}</div>
          <div><div class="big"><span data-count="${sk.current}">0</span> <small>day streak</small></div><div class="muted xs">${sk.readToday ? 'You read today' : sk.current ? 'Read today to keep it going' : 'Read today to start a streak'}</div></div>
          <div class="week-dots">${week.map((d) => `<i class="${d.on ? 'on' : ''} ${d.k === t ? 'today' : ''}" data-tip="${fmtDate(d.k, false)}">${d.l}</i>`).join('')}</div>
        </div>
        <div class="tile">
          ${ring(dailyGoal ? td.minutes / dailyGoal : 0, { size: 58, stroke: 6, inner: `<b>${Math.round(td.minutes)}</b><small>min</small>` })}
          <div><div class="tile-l">Today</div><div class="muted xs">${dailyGoal ? (td.minutes >= dailyGoal ? 'Daily goal met' : `${fmtMin(dailyGoal - td.minutes)} to your goal`) : 'No daily goal set'}${td.pages ? ` · ${td.pages} pages` : ''}</div></div>
        </div>
        <a class="tile" href="#/stats">
          ${ring(goal ? finY.length / goal : 0, { size: 58, stroke: 6, cls: 'alt', inner: `<b>${finY.length}</b><small>/${goal || '∞'}</small>` })}
          <div><div class="tile-l">${y} goal</div><div class="muted xs">${goal ? (finY.length >= goal ? 'Goal reached' : diff > 0 ? `${plural(diff, 'book')} ahead` : diff < 0 ? `${plural(-diff, 'book')} behind` : 'Right on track') : 'Set a goal in settings'}</div></div>
        </a>
      </section>

      <section class="section">
        <div class="sec-head rise" style="--i:2"><h2>Currently reading</h2><a href="#/library?status=reading">See all</a></div>
        ${reading.length ? `<div class="rd-carousel">${reading.map(readingCard).join('')}</div>` : `<div class="card soft rise center-text" style="--i:2"><p class="muted">Nothing on the nightstand right now.</p><div class="row gap center wrap"><a class="btn sm btn-primary" href="#/next">${icon('sparkle')} What should I read?</a><a class="btn sm" href="#/library?status=tbr">Browse up next</a></div></div>`}
      </section>

      ${recap ? `<a class="recap-banner rise" style="--i:3" href="#/wrapped?y=${recap}">
        <span class="rb-covers">${finishedWith(recap).slice(0, 3).map((e) => coverHTML(e.b)).join('')}</span>
        <span class="grow"><span class="eyebrow">Your ${recap} recap is ready</span><b>See your year in books</b></span>${icon('play')}
      </a>` : ''}

      ${loans.length ? `<section class="section rise" style="--i:3"><div class="loan-strip">${loans.map((b) => { const d = Math.round((pdate(b.dueDate) - pdate(t)) / 864e5); return `<a href="#/planner/loans" class="loan-chip ${d < 0 ? 'late' : d <= 3 ? 'soon' : ''}">${icon('bank')}<span><b>${esc(b.title)}</b> ${d < 0 ? `overdue by ${plural(-d, 'day')}` : d === 0 ? 'due today' : `due in ${plural(d, 'day')}`}</span></a>`; }).join('')}</div></section>` : ''}

      ${(() => { const h = todaysHighlights(); return h.length ? `<button class="vocab-nudge hl-nudge rise" style="--i:3" data-act="hlReview"><span class="vn-ic">${icon('quote')}</span><span class="grow"><b>Today’s highlights</b><small class="muted d-block">${plural(h.length, 'quote')} from your books to look back on. Swipe through in a minute.</small></span>${icon('next')}</button>` : ''; })()}

      ${dueWords().length ? `<a class="vocab-nudge rise" style="--i:3" href="#/planner/words"><span class="vn-ic">${icon('bookOpen')}</span><span class="grow"><b>${plural(dueWords().length, 'word')} to review</b><small class="muted d-block">Words you looked up while reading. A minute of flashcards keeps them.</small></span>${icon('next')}</a>` : ''}

      <section class="section">
        <div class="sec-head rise" style="--i:4"><h2>Up next</h2><span class="row gap"><a href="#/next">What should I read?</a><a href="#/library?status=tbr">${plural(S.books.filter((b) => b.status === 'tbr').length, 'book')}</a></span></div>
        ${upNext.length ? `<div class="cover-row rise" style="--i:4">${upNext.map((b) => `<a href="#/book/${b.id}" class="cr-item">${coverHTML(b, 'tilt')}${b.plannedMonth === curYm ? `<span class="pin" data-tip="Planned for this month">${icon('calendar')}</span>` : ''}<span class="cr-t">${esc(b.title)}</span></a>`).join('')}<a href="#/add" class="cr-item cr-add"><span>${icon('plus')}</span></a></div>` : `<div class="card soft rise" style="--i:4"><p class="muted">Your TBR is empty — <a href="#/add">add something you're excited about</a>.</p></div>`}
      </section>

      <section class="section rise" style="--i:5">
        <figure class="quote-card" ${q[2] ? `data-href="#/book/${q[2]}"` : ''}>
          <div class="eyebrow q-lab">${q[2] ? 'From your quote journal' : 'Quote of the day'}</div>
          <blockquote>“${esc(q[0])}”</blockquote>
          <figcaption>— ${esc(q[1])}</figcaption>
        </figure>
      </section>

      ${recent.length ? `<section class="section">
        <div class="sec-head rise" style="--i:6"><h2>Recently finished</h2><a href="#/library?status=finished">All</a></div>
        <div class="cover-row rise" style="--i:6">${recent.map((e) => `<a href="#/book/${e.b.id}" class="cr-item">${coverHTML(e.b, 'tilt')}<span class="cr-stars">${e.rating ? stars(e.rating, { size: 11, gap: 1 }) : '<span class="muted xs">unrated</span>'}</span><span class="cr-t muted">${fmtDate(e.date, false)}</span></a>`).join('')}</div>
      </section>` : ''}
    </div>`;
  },
};

defineActions({
  quickProgress(el) { const b = S.books.find((x) => x.id === el.dataset.id); if (b) openProgress(b); },
  async install() {
    const p = app.installPrompt; if (!p) return;
    p.prompt();
    const r = await p.userChoice.catch(() => null);
    app.installPrompt = null;
    if (r && r.outcome === 'accepted') app.refresh();
  },
});
