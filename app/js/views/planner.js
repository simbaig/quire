// Planner — reading calendar, monthly wrap-up & TBR, bingo, TBR jar, wishlist & budget, loans, series, journal, log.
import { S, today, ym, pad, pdate, addDays, dayMap, finishEvents, getBook, logProgress, deleteSession, ensureBingo, bingoLines, BINGO_PROMPTS, total, isAudio, pct, statusLabel, setStatus, touch, thisYear, save, MOODS, touchBingo, challengeProgress, saveChallenge, deleteChallenge, CHALLENGE_RULES, shelfOf } from '../store.js';
import { icon, esc, coverHTML, stars, ring, pbar, fmtDate, fmtMin, money, plural, openSheet, confirmSheet, toast, confetti, MONTHS_LONG, monthShort, sum, emptyState, bookColor } from '../ui.js';
import { app, defineActions } from '../core.js';
import { pickBook, openProgress, statusTag, STATUS_ICON } from '../flows.js';
import { vocabPage, allWords, dueWords } from './vocab.js';
import { todaysHighlights, highlightCount } from '../review.js';
import { hlColor } from '../highlights.js';

/* ================= challenges ================= */
const PRESETS = [
  { name: 'Read 5 classics', target: 5, rule: { type: 'genre', value: 'Classics' } },
  { name: '6 non-fiction books', target: 6, rule: { type: 'genre', value: 'Non-fiction' } },
  { name: '3 books over 500 pages', target: 3, rule: { type: 'longer', value: 500 } },
  { name: '5 short reads', target: 5, rule: { type: 'shorter', value: 250 } },
  { name: '5 audiobooks', target: 5, rule: { type: 'format', value: 'Audiobook' } },
  { name: '10 library books', target: 10, rule: { type: 'source', value: 'Library' } },
  { name: '4 books in a series', target: 4, rule: { type: 'series', value: '' } },
  { name: '12 books this year', target: 12, rule: { type: 'any', value: '' } },
];
function ruleText(r) {
  switch (r.type) {
    case 'genre': return `${r.value} books`;
    case 'format': return `${r.value}s`;
    case 'source': return `from ${r.value}`;
    case 'shelf': { const s = shelfOf(r.value); return s ? `on “${s.name}”` : 'on a deleted shelf'; }
    case 'mood': return `${r.value} books`;
    case 'author': return `by ${r.value}`;
    case 'longer': return `${r.value}+ pages`;
    case 'shorter': return `under ${r.value} pages`;
    case 'series': return 'books in a series';
    default: return 'any book';
  }
}
function challenges(year) {
  const list = S.challenges.filter((c) => String(c.year) === year);
  const years = [...new Set([thisYear(), ...S.challenges.map((c) => String(c.year))])].sort().reverse();
  const usable = PRESETS.filter((p) => (p.rule.type !== 'genre' || S.settings.genres.includes(p.rule.value)) && !list.some((c) => c.name === p.name));
  return `<div class="page">
    ${back('Challenges', `${year} reading goals`)}
    <div class="row between wrap gap rise" style="--i:1">
      <div class="chips">${years.map((y) => `<a class="chip ${y === year ? 'on' : ''}" href="#/planner/challenges?year=${y}">${y}</a>`).join('')}</div>
      <button class="btn sm btn-primary" data-act="chNew" data-y="${year}">${icon('plus')} New challenge</button>
    </div>
    ${list.length ? `<div class="ch-list">${list.map((c, i) => { const p = challengeProgress(c); return `<section class="card ch rise ${p.done ? 'done' : ''}" style="--i:${2 + i}">
      <div class="ch-head">
        ${ring(p.count / Math.max(1, c.target), { size: 54, stroke: 5, cls: p.done ? 'alt' : '', inner: p.done ? icon('check') : `<b>${p.count}</b>` })}
        <div class="grow"><h3>${esc(c.name)}</h3><div class="muted sm">${p.done ? `Done · ${plural(p.count, 'book')}` : `${p.count} of ${c.target}`} · ${esc(ruleText(c.rule))}</div></div>
        <button class="icon-btn sm" data-act="chEdit" data-id="${c.id}" aria-label="Edit challenge">${icon('edit')}</button>
      </div>
      ${p.books.length ? `<div class="ch-covers">${p.books.slice(0, 12).map((b) => `<a href="#/book/${b.id}">${coverHTML(b)}</a>`).join('')}${Array.from({ length: Math.max(0, Math.min(12, c.target) - p.books.length) }, () => '<span class="ch-slot"></span>').join('')}</div>` : `<p class="muted sm ch-empty">Books you finish in ${year} that match appear here automatically.</p>`}
    </section>`; }).join('')}</div>` : emptyState('target', 'No challenges yet', 'Make your own — like “5 classics” or “3 chunky books” — and they fill in as you finish books.', '')}
    ${usable.length ? `<h2 class="sec-title rise">Quick start</h2><div class="chips rise">${usable.map((p) => `<button class="chip" data-act="chPreset" data-y="${year}" data-n="${esc(p.name)}">${icon('plus')}${esc(p.name)}</button>`).join('')}</div>` : ''}
  </div>`;
}
function openChallenge(c, year) {
  const isNew = !c;
  c = c ? JSON.parse(JSON.stringify(c)) : { name: '', target: 5, year, rule: { type: 'genre', value: S.settings.genres[0] } };
  const valueField = (type, value) => {
    const sel = (opts) => `<select class="input" data-k="value">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    switch (type) {
      case 'genre': return sel(S.settings.genres.map((g) => [g, g]));
      case 'format': return sel(S.settings.formats.map((g) => [g, g]));
      case 'source': return sel(S.settings.sources.map((g) => [g, g]));
      case 'mood': return sel(MOODS.map((g) => [g, g]));
      case 'shelf': return S.shelves.length ? sel(S.shelves.map((s) => [s.id, s.name])) : '<p class="muted sm">Create a shelf in the Library first.</p>';
      case 'author': return `<input class="input" data-k="value" value="${esc(value || '')}" placeholder="Author name">`;
      case 'longer': case 'shorter': return `<input class="input" type="number" inputmode="numeric" data-k="value" value="${esc(value || (type === 'longer' ? 500 : 250))}">`;
      default: return '';
    }
  };
  openSheet({
    title: isNew ? 'New challenge' : 'Edit challenge',
    body: `<label class="field">Name<input class="input" data-k="name" value="${esc(c.name)}" placeholder="e.g. Read 5 classics" maxlength="60"></label>
      <div class="form-grid mt">
        <label class="field">Count books that are<select class="input" data-k="type">${CHALLENGE_RULES.map((r) => `<option value="${r.id}" ${r.id === c.rule.type ? 'selected' : ''}>${r.label}</option>`).join('')}</select></label>
        <label class="field" data-k="vwrap"><span data-k="vlabel">Which</span><span data-k="vfield">${valueField(c.rule.type, c.rule.value)}</span></label>
        <label class="field">Goal (books)<input class="input" type="number" min="1" inputmode="numeric" data-k="target" value="${c.target}"></label>
        <label class="field">Year<input class="input" type="number" data-k="year" value="${esc(c.year)}"></label>
      </div>
      <div class="row gap mt">${isNew ? '' : '<button class="btn btn-ghost danger-t" data-k="del">Delete</button>'}<span class="grow"></span><button class="btn btn-primary" data-k="save">${isNew ? 'Create' : 'Save'}</button></div>`,
    onMount(el, api) {
      const q = (k) => el.querySelector(`[data-k="${k}"]`);
      const sync = () => { const t = q('type').value; q('vfield').innerHTML = valueField(t, ''); q('vwrap').hidden = ['any', 'series'].includes(t); };
      q('vwrap').hidden = ['any', 'series'].includes(c.rule.type);
      q('type').onchange = sync;
      q('save').onclick = () => {
        const v = q('value');
        c.rule = { type: q('type').value, value: v ? v.value : '' };
        c.target = Math.max(1, +q('target').value || 1);
        c.year = q('year').value || year;
        c.name = q('name').value.trim() || `${c.target} × ${ruleText(c.rule)}`;
        saveChallenge(c); api.close(); toast(isNew ? 'Challenge created' : 'Challenge saved', 'target'); app.refresh();
      };
      if (q('del')) q('del').onclick = async () => { api.close(); if (await confirmSheet({ title: 'Delete this challenge?', text: 'Your books stay as they are.', ok: 'Delete', danger: true })) { deleteChallenge(c.id); app.refresh(); } };
    },
  });
}

let calYM = ym(today());
const shiftYM = (s, n) => { const d = pdate(`${s}-01`); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const ymLabel = (s) => { const d = pdate(`${s}-01`); return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`; };
const back = (title, sub = '') => `<header class="page-head rise"><div class="row gap-s"><a class="icon-btn" href="#/planner" aria-label="Back to planner">${icon('back')}</a><div><div class="eyebrow">${sub || 'Planner'}</div><h1>${title}</h1></div></div></header>`;
const mode = (arr) => { const m = {}; let best = '', n = 0; for (const x of arr) { m[x] = (m[x] || 0) + 1; if (m[x] > n) { n = m[x]; best = x; } } return best; };

/* ================= hub ================= */
function calendar(month) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const ws = S.settings.weekStart ?? 1, offset = (first.getDay() - ws + 7) % 7;
  const dm = dayMap(), t = today();
  const fins = {}; for (const e of finishEvents()) if (e.date && e.date.startsWith(month)) (fins[e.date] = fins[e.date] || []).push(e.b);
  const starts = {}; for (const b of S.books) if (b.start && b.start.startsWith(month)) (starts[b.start] = starts[b.start] || []).push(b);
  let max = 1;
  for (let d = 1; d <= days; d++) { const x = dm.get(`${month}-${pad(d)}`); if (x) max = Math.max(max, x.minutes || x.pages * 1.5); }
  const dows = Array.from({ length: 7 }, (_, i) => 'SMTWTFS'[(i + ws) % 7]);
  let cells = dows.map((d) => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < offset; i++) cells += '<div class="day out"></div>';
  for (let d = 1; d <= days; d++) {
    const k = `${month}-${pad(d)}`, x = dm.get(k), f = fins[k] || [], s = starts[k] || [];
    const score = x ? x.minutes || x.pages * 1.5 : 0;
    const lv = score ? Math.min(4, 1 + Math.round((3 * score) / max)) : 0;
    const tip = [x ? `${x.minutes ? fmtMin(x.minutes) : ''}${x.pages ? ` ${x.pages}p` : ''}`.trim() : '', f.length ? `finished ${f.map((b) => esc(b.title)).join(', ')}` : '', s.length ? `started ${s.map((b) => esc(b.title)).join(', ')}` : ''].filter(Boolean).join(' · ');
    cells += `<button class="day ${k === t ? 'today' : ''} ${k > t ? 'future' : ''}" style="--lv:${lv};--i:${d}" data-act="calDay" data-d="${k}" ${tip ? `data-tip="${fmtDate(k, false)} — ${tip}"` : ''}>
      <span class="n">${d}</span>
      ${f.length ? `<span class="day-cov">${coverHTML(f[0])}${f.length > 1 ? `<b class="more">+${f.length - 1}</b>` : ''}</span>` : ''}
      ${s.length ? '<i class="start-dot"></i>' : ''}
    </button>`;
  }
  return `<div class="cal">${cells}</div>`;
}

function wrapUp(month) {
  const fin = finishEvents().filter((e) => e.date.startsWith(month));
  const sess = S.sessions.filter((s) => s.date.startsWith(month));
  const mins = sum(sess, (s) => s.minutes);
  const pages = sum(fin.filter((e) => !isAudio(e.b)), (e) => total(e.b));
  const daysRead = new Set(sess.map((s) => s.date)).size;
  const rated = fin.filter((e) => e.rating);
  const avg = rated.length ? sum(rated, (e) => e.rating) / rated.length : 0;
  const best = rated.slice().sort((a, b) => b.rating - a.rating)[0];
  const genre = mode(fin.flatMap((e) => e.b.genres || []));
  const mood = mode(fin.flatMap((e) => e.b.moods || []));
  return `<section class="card wrap-card rise" style="--i:3">
    <div class="card-h"><h3>${MONTHS_LONG[pdate(`${month}-01`).getMonth()]} wrap-up</h3>${fin.length ? `<a class="btn sm" href="#/wrapped?m=${month}">${icon('play')} Play recap</a>` : ''}</div>
    <div class="kpis">
      <div><b data-count="${fin.length}">0</b><small>books</small></div>
      <div><b data-count="${pages}">0</b><small>pages</small></div>
      <div><b data-count="${(mins / 60).toFixed(1)}" data-dec="1">0</b><small>hours</small></div>
      <div><b data-count="${daysRead}">0</b><small>days read</small></div>
    </div>
    ${fin.length ? `<div class="wrap-covers">${fin.map((e) => `<a href="#/book/${e.b.id}" class="wc ${best && best.b === e.b ? 'best' : ''}">${best && best.b === e.b ? `<span class="crown">${icon('crown')}</span>` : ''}${coverHTML(e.b, 'tilt')}</a>`).join('')}</div>
    <div class="wrap-facts">${best ? `<span>${icon('crown')} Book of the month: <b>${esc(best.b.title)}</b></span>` : ''}${avg ? `<span>${icon('star')} Avg rating <b>${avg.toFixed(1)}</b></span>` : ''}${genre ? `<span>${icon('bookOpen')} Top genre <b>${esc(genre)}</b></span>` : ''}${mood ? `<span>${icon('heart')} Mood <b>${esc(mood)}</b></span>` : ''}</div>` : '<p class="muted sm">No finished books this month yet.</p>'}
  </section>`;
}

function monthTbr(month) {
  const list = S.books.filter((b) => b.plannedMonth === month);
  const done = list.filter((b) => b.status === 'finished').length;
  return `<section class="card rise" style="--i:4">
    <div class="card-h"><h3>Monthly TBR</h3><span class="muted sm">${list.length ? `${done} / ${list.length} read` : ''}</span></div>
    ${list.length ? pbar(list.length ? (done / list.length) * 100 : 0) : ''}
    <div class="mtbr">${list.map((b) => `<div class="mtbr-i ${b.status === 'finished' ? 'done' : ''}">
      <a href="#/book/${b.id}">${coverHTML(b, 'xs')}</a>
      <a href="#/book/${b.id}" class="grow"><b>${esc(b.title)}</b><small class="muted">${statusTag(b.status)}${b.status === 'reading' ? ` · ${pct(b)}%` : ''}</small></a>
      <button class="icon-btn sm" data-act="mtbrRemove" data-id="${b.id}" aria-label="Remove from month">${icon('x')}</button>
    </div>`).join('')}</div>
    <button class="btn sm mt-s" data-act="mtbrAdd">${icon('plus')} Plan a book for ${monthShort(pdate(`${month}-01`).getMonth())}</button>
  </section>`;
}

function tools() {
  const y = thisYear(), bg = S.bingo[y], filled = bg ? Object.keys(bg.cells).length + 1 : 0;
  const wl = S.books.filter((b) => b.status === 'wishlist');
  const loans = S.books.filter((b) => b.dueDate && !b.returned && b.status !== 'finished');
  const series = new Set(S.books.filter((b) => b.series).map((b) => b.series.trim().toLowerCase()));
  const notes = sum(S.books, (b) => (b.notes || []).length);
  const ch = S.challenges.filter((c) => String(c.year) === y);
  const chDone = ch.filter((c) => challengeProgress(c).done).length;
  const T = [
    ['#/next', 'sparkle', 'What should I read?', 'Mood match & picks for you'],
    ['challenges', 'target', 'Challenges', ch.length ? `${chDone} of ${ch.length} complete` : 'Set your own goals'],
    ['bingo', 'bingo', 'Reading bingo', bg ? `${filled}/25 squares` : 'Start your card'],
    ['jar', 'jar', 'TBR jar', `${plural(S.books.filter((b) => b.status === 'tbr').length, 'book')} inside`],
    ['wishlist', 'tag', 'Wishlist & budget', `${wl.length} · ${money(sum(wl, (b) => b.price))}`],
    ['loans', 'bank', 'Library loans', loans.length ? `${loans.length} out` : 'None out'],
    ['series', 'layers', 'Series tracker', plural(series.size, 'series', 'series')],
    ['journal', 'quote', 'Quotes & notes', plural(notes, 'entry', 'entries')],
    ['!hlReview', 'heart', 'Highlight review', highlightCount() ? (todaysHighlights().length ? `${plural(todaysHighlights().length, 'quote')} for today` : 'Done for today') : 'Your quotes, a few a day'],
    ['words', 'bookOpen', 'Vocabulary', allWords().length ? `${plural(allWords().length, 'word')}${dueWords().length ? ` · ${dueWords().length} to review` : ''}` : 'Words you look up'],
    ['log', 'history', 'Reading log', plural(S.sessions.length, 'session')],
  ];
  return `<div class="tools">${T.map(([k, ic, l, s], i) => (k.startsWith('!') ? `<button class="tool rise" style="--i:${5 + i}" data-act="${k.slice(1)}"><span class="tool-ic">${icon(ic)}</span><b>${l}</b><small class="muted">${s}</small></button>` : `<a class="tool rise" style="--i:${5 + i}" href="${k.startsWith('#') ? k : `#/planner/${k}`}"><span class="tool-ic">${icon(ic)}</span><b>${l}</b><small class="muted">${s}</small></a>`)).join('')}</div>`;
}

function hub() {
  return `<div class="page planner">
    <header class="page-head rise"><div><div class="eyebrow">Reading calendar</div><h1>Planner</h1></div></header>
    <section class="card cal-card rise" style="--i:1">
      <div class="cal-nav"><button class="icon-btn" data-act="calPrev" aria-label="Previous month">${icon('back')}</button><h2>${ymLabel(calYM)}</h2><button class="icon-btn" data-act="calNext" aria-label="Next month">${icon('next')}</button></div>
      ${calendar(calYM)}
      <div class="cal-legend muted xs"><span><i class="lg-cov"></i> finished</span><span><i class="start-dot"></i> started</span><span><i class="lg-heat"></i> reading time</span>${calYM !== ym(today()) ? '<button class="link-sm" data-act="calToday">Back to today</button>' : ''}</div>
    </section>
    <div class="b-grid">${wrapUp(calYM)}${monthTbr(calYM)}</div>
    <h2 class="sec-title rise" style="--i:5">Bookish tools</h2>
    ${tools()}
  </div>`;
}

/* ================= bingo ================= */
function bingo(year) {
  const bg = ensureBingo(year), lines = bingoLines(year), inLine = new Set(lines.flat());
  const filled = Object.keys(bg.cells).length + 1;
  const years = [...new Set([thisYear(), ...Object.keys(S.bingo)])].sort().reverse();
  return `<div class="page bingo-page">
    ${back('Reading bingo', year)}
    <div class="row between wrap gap rise" style="--i:1">
      <div class="chips">${years.map((y) => `<a class="chip ${y === year ? 'on' : ''}" href="#/planner/bingo?year=${y}">${y}</a>`).join('')}</div>
      <div class="muted sm"><b>${filled}</b>/25 squares · <b>${lines.length}</b> bingo${lines.length === 1 ? '' : 's'}</div>
    </div>
    <div class="bingo rise" style="--i:2" data-year="${year}">
      ${bg.prompts.map((p, i) => {
        const b = i === 12 ? null : getBook(bg.cells[i]);
        return `<button class="bcell ${i === 12 ? 'free' : ''} ${b ? 'filled' : ''} ${inLine.has(i) ? 'line' : ''}" style="--i:${i}" data-act="bingoCell" data-i="${i}">
          ${b ? coverHTML(b) : ''}<span class="bp">${esc(p)}</span>
        </button>`;
      }).join('')}
    </div>
    <div class="row gap center wrap mt rise" style="--i:3"><button class="btn" data-act="bingoShuffle">${icon('shuffle')} New prompts</button></div>
    <p class="muted sm center-text">Tap a square to match a book to it or rewrite the prompt. Five in a row — any direction — is a bingo.</p>
  </div>`;
}

/* ================= jar ================= */
const PROMPT_CARDS = [
  ['The shortest book on your TBR', (l) => l.filter((b) => total(b)).sort((a, b) => total(a) - total(b))[0]],
  ['The longest one — be brave', (l) => l.filter((b) => total(b)).sort((a, b) => total(b) - total(a))[0]],
  ["The book that's waited the longest", (l) => l.slice().sort((a, b) => a.added.localeCompare(b.added))[0]],
  ['Your newest addition', (l) => l.slice().sort((a, b) => b.added.localeCompare(a.added))[0]],
  ["Continue a series you've started", (l) => l.find((b) => b.series && S.books.some((x) => x.series === b.series && x.status === 'finished'))],
  ['A library book, before it’s due', (l) => l.find((b) => b.source === 'Library')],
  ['A gift someone gave you', (l) => l.find((b) => b.source === 'Gift')],
  ['Something someone recommended', (l) => l.find((b) => b.recommendedBy)],
  ['A fantasy escape', (l) => l.find((b) => b.genres.some((g) => /fantas/i.test(g)))],
  ['Something romantic', (l) => l.find((b) => b.genres.some((g) => /roman/i.test(g)))],
  ['A mystery to solve', (l) => l.find((b) => b.genres.some((g) => /myster|thrill/i.test(g)))],
  ['Something true', (l) => l.find((b) => b.genres.some((g) => /non-fic|memoir|self/i.test(g)))],
  ['A classic', (l) => l.find((b) => b.genres.includes('Classics'))],
  ['Under 300 pages', (l) => l.filter((b) => total(b) && total(b) < 300 && !isAudio(b)).sort(() => Math.random() - 0.5)[0]],
  ['An audiobook for a long walk', (l) => l.find((b) => isAudio(b))],
  ['The one planned for this month', (l) => l.find((b) => b.plannedMonth === ym(today()))],
  ['Fate decides — totally random', (l) => l[(Math.random() * l.length) | 0]],
];
let jarPick = null, jarPrompt = '';
function jarList(fl = {}) {
  return S.books.filter((b) => b.status === 'tbr' && (!fl.genre || b.genres.includes(fl.genre)) && (!fl.len || (total(b) && total(b) <= +fl.len)) && (!fl.format || b.format === fl.format));
}
let jarF = { genre: '', len: '', format: '' };
function jar() {
  const list = jarList(jarF);
  const slips = list.slice(0, 26);
  return `<div class="page jar-page">
    ${back('TBR jar', 'Pick my next read')}
    <div class="jar-stage rise" style="--i:1">
      <div class="jar" data-jar>
        <div class="jar-lid"></div>
        <div class="jar-body">${slips.map((b, i) => `<i class="slip" style="--c:${bookColor(b)};--r:${(i * 47) % 70 - 35}deg;--x:${(i * 37) % 80 + 4}%;--y:${92 - Math.floor(i / 4) * 12 - ((i * 13) % 8)}%"></i>`).join('')}</div>
        <div class="jar-shine"></div>
        <div class="jar-label">TBR<br><small>${list.length}</small></div>
      </div>
      <div class="jar-result" data-jarres>${jarPick ? resultCard(jarPick, jarPrompt) : ''}</div>
    </div>
    <div class="form-grid rise" style="--i:2">
      <label class="field">Genre<select class="input" data-jf="genre"><option value="">Any</option>${S.settings.genres.map((g) => `<option ${jarF.genre === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
      <label class="field">Length<select class="input" data-jf="len"><option value="">Any length</option>${[[250, 'Under 250 pages'], [400, 'Under 400 pages'], [600, 'Under 600 pages']].map(([v, l]) => `<option value="${v}" ${+jarF.len === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Format<select class="input" data-jf="format"><option value="">Any</option>${S.settings.formats.map((g) => `<option ${jarF.format === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
    </div>
    <div class="row gap center wrap mt rise" style="--i:3">
      <button class="btn btn-primary" data-act="jarDip" ${list.length ? '' : 'disabled'}>${icon('shuffle')} Lucky dip</button>
      <button class="btn" data-act="jarCard" ${list.length ? '' : 'disabled'}>${icon('file')} Draw a prompt card</button>
    </div>
    ${list.length ? '' : '<p class="muted center-text mt">No books in your TBR match. Add some to “Up next” first.</p>'}
  </div>`;
}
function resultCard(b, prompt) {
  return `<div class="pick-card">
    <div class="pc-inner">
      ${prompt ? `<div class="eyebrow">${esc(prompt)}</div>` : '<div class="eyebrow">The jar has spoken</div>'}
      <a href="#/book/${b.id}">${coverHTML(b, 'md')}</a>
      <h3 class="serif">${esc(b.title)}</h3><div class="muted sm">${esc(b.author)}${total(b) ? ` · ${isAudio(b) ? fmtMin(total(b)) : `${total(b)} pages`}` : ''}</div>
      <div class="row gap-s center mt-s"><button class="btn btn-primary sm" data-act="jarStart" data-id="${b.id}">${icon('bookOpen')} Start reading</button></div>
    </div>
  </div>`;
}

/* ================= wishlist & budget ================= */
function wishlist() {
  const st = S.settings, m = ym(today()), y = thisYear();
  const wl = S.books.filter((b) => b.status === 'wishlist').sort((a, b) => (+a.priority || 2) - (+b.priority || 2) || (+a.price || 0) - (+b.price || 0));
  const bought = S.books.filter((b) => b.purchased && b.price);
  const spentM = sum(bought.filter((b) => b.purchased.startsWith(m)), (b) => b.price);
  const spentY = sum(bought.filter((b) => b.purchased.startsWith(y)), (b) => b.price);
  const budget = +st.monthlyBudget || 0;
  const wlTotal = sum(wl, (b) => b.price);
  const hearts = (p) => '♥'.repeat(4 - (+p || 2));
  return `<div class="page">
    ${back('Wishlist & budget', 'Books to buy')}
    <section class="card budget rise" style="--i:1">
      ${ring(budget ? spentM / budget : 0, { size: 104, stroke: 9, cls: spentM > budget && budget ? 'over' : '', inner: `<b>${budget ? Math.round((spentM / budget) * 100) : 0}%</b><small>of budget</small>` })}
      <div class="grow">
        <div class="eyebrow">${MONTHS_LONG[new Date().getMonth()]} book budget</div>
        <div class="prog-big serif">${money(spentM)} <small>of ${money(budget)}</small></div>
        <div class="muted sm">${budget ? (spentM > budget ? `${money(spentM - budget)} over — the books were worth it` : `${money(budget - spentM)} left to spend`) : 'Set a monthly budget in settings'} · ${money(spentY)} this year</div>
      </div>
    </section>
    <div class="row between wrap gap mt rise" style="--i:2"><h2 class="sec-title">Wishlist <small class="muted">${plural(wl.length, 'book')} · ${money(wlTotal)}</small></h2><a class="btn sm btn-primary" href="#/add?status=wishlist">${icon('plus')} Add to wishlist</a></div>
    ${wl.length ? `<div class="wl">${wl.map((b, i) => `<div class="wl-i rise" style="--i:${3 + Math.min(i, 12)}" data-book="${b.id}">
      <a href="#/book/${b.id}">${coverHTML(b, 'sm tilt')}</a>
      <a href="#/book/${b.id}" class="grow"><b>${esc(b.title)}</b><small class="muted d-block">${esc(b.author)}</small><span class="prio" data-tip="Priority">${hearts(b.priority)}</span></a>
      <span class="wl-price">${b.price ? money(b.price) : '<span class="muted">—</span>'}</span>
      <label class="bought" data-tip="Mark as bought"><input type="checkbox" data-act="bkBought"><span>${icon('check')}</span></label>
    </div>`).join('')}</div>` : emptyState('tag', 'Nothing on the wishlist', 'Books you want to buy, with prices and priority.', '')}
    ${bought.length ? `<h2 class="sec-title mt rise" style="--i:6">Recent purchases</h2><div class="card rise" style="--i:6"><div class="purchases">${bought.sort((a, b) => b.purchased.localeCompare(a.purchased)).slice(0, 12).map((b) => `<a href="#/book/${b.id}" class="pur"><span class="grow">${esc(b.title)}</span><span class="muted sm">${fmtDate(b.purchased, false)}</span><b>${money(b.price)}</b></a>`).join('')}</div></div>` : ''}
  </div>`;
}

/* ================= loans ================= */
function loans() {
  const t = today();
  const out = S.books.filter((b) => b.dueDate && !b.returned).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = S.books.filter((b) => b.returned).slice(0, 15);
  return `<div class="page">
    ${back('Library loans', 'Borrowed books')}
    <div class="row end rise" style="--i:1"><button class="btn sm btn-primary" data-act="loanAdd">${icon('plus')} Track a loan</button></div>
    ${out.length ? `<div class="loans">${out.map((b, i) => { const d = Math.round((pdate(b.dueDate) - pdate(t)) / 864e5); return `<div class="loan card rise ${d < 0 ? 'late' : d <= 3 ? 'soon' : ''}" style="--i:${2 + i}">
      <a href="#/book/${b.id}">${coverHTML(b, 'sm')}</a>
      <div class="grow"><a href="#/book/${b.id}"><b>${esc(b.title)}</b></a><div class="muted sm">${esc(b.author)}</div>
        <div class="due">${d < 0 ? `Overdue by ${plural(-d, 'day')}` : d === 0 ? 'Due today' : `Due in ${plural(d, 'day')}`} · ${fmtDate(b.dueDate)}</div>
        ${b.status === 'reading' ? pbar(pct(b), 'thin') : ''}
      </div>
      <div class="col gap-s"><button class="btn sm" data-act="loanRenew" data-id="${b.id}">+7 days</button><button class="btn sm" data-act="loanReturn" data-id="${b.id}">${icon('check')} Returned</button></div>
    </div>`; }).join('')}</div>` : emptyState('bank', 'No books borrowed', 'Track due dates so you never pay a late fee again.', '')}
    ${done.length ? `<h2 class="sec-title mt">Returned</h2><div class="card"><div class="purchases">${done.map((b) => `<a href="#/book/${b.id}" class="pur"><span class="grow">${esc(b.title)}</span><span class="muted sm">${statusLabel(b.status)}</span></a>`).join('')}</div></div>` : ''}
  </div>`;
}

/* ================= series ================= */
function series() {
  const groups = {};
  for (const b of S.books) if (b.series) { const k = b.series.trim(); (groups[k] = groups[k] || []).push(b); }
  const list = Object.entries(groups).map(([name, books]) => {
    books.sort((a, b) => (parseFloat(a.seriesNo) || 99) - (parseFloat(b.seriesNo) || 99));
    const totalN = Math.max(books.length, ...books.map((b) => +b.seriesTotal || 0));
    const read = books.filter((b) => b.status === 'finished' || b.history.length).length;
    const next = books.find((b) => b.status !== 'finished' && !b.history.length);
    return { name, books, totalN, read, next };
  }).sort((a, b) => (b.read / b.totalN) - (a.read / a.totalN));
  return `<div class="page">
    ${back('Series tracker', 'Never lose your place')}
    ${list.length ? list.map((s, i) => `<section class="card series rise" style="--i:${1 + i}">
      <div class="card-h"><h3>${esc(s.name)}</h3><span class="muted sm">${s.read} / ${s.totalN} read</span></div>
      ${pbar((s.read / s.totalN) * 100)}
      <div class="series-row">${s.books.map((b) => `<a href="#/book/${b.id}" class="sr-b ${b.status === 'finished' || b.history.length ? 'read' : ''}"><span class="sr-n">#${esc(b.seriesNo || '?')}</span>${coverHTML(b, 'tilt')}<span class="sr-st st-${b.status}" title="${statusLabel(b.status)}">${b.status === 'finished' ? icon('check') : ''}</span></a>`).join('')}${Array.from({ length: Math.max(0, s.totalN - s.books.length) }, () => '<span class="sr-b ghost"><span class="cover"></span></span>').join('')}</div>
      ${s.next ? `<div class="muted sm mt-s">Next up: <a href="#/book/${s.next.id}"><b>${esc(s.next.title)}</b></a></div>` : '<div class="muted sm mt-s">Series complete</div>'}
    </section>`).join('') : emptyState('layers', 'No series yet', 'Add a series name and number in a book\'s details and it will show up here.', '<a class="btn" href="#/library">Go to library</a>')}
  </div>`;
}

/* ================= journal ================= */
let jType = 'all';
function journal() {
  const items = [];
  for (const b of S.books) {
    for (const n of b.notes || []) items.push({ ...n, b });
    if (b.review) items.push({ id: `r-${b.id}`, type: 'review', text: b.review, date: b.finish || b.added, b });
  }
  items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const shown = items.filter((x) => jType === 'all' || x.type === jType);
  return `<div class="page">
    ${back('Quotes & notes', 'Your reading journal')}
    <div class="row gap-s wrap rise jn-tools" style="--i:1"><label class="btn sm" data-tip="The My Clippings.txt file from your Kindle">${icon('upload')} Import Kindle highlights<input type="file" accept=".txt,text/plain" hidden data-clippings></label></div>
    <div class="seg rise mt-s" style="--i:1">${[['all', 'All'], ['quote', 'Quotes'], ['thought', 'Thoughts'], ['review', 'Reviews']].map(([k, l]) => `<button class="${jType === k ? 'on' : ''}" data-act="jType" data-v="${k}">${l}</button>`).join('')}</div>
    ${shown.length ? `<div class="masonry mt">${shown.map((n, i) => `<a href="#/book/${n.b.id}" class="jn ${n.type} rise" style="--i:${2 + Math.min(i, 14)};--c:${bookColor(n.b)}">
      ${n.type === 'quote' ? `<span class="qmark">“</span><blockquote ${n.color ? `class="hl" style="--hl:${hlColor(n)}"` : ''}>${esc(n.text)}</blockquote>${n.note ? `<p class="jn-note">${esc(n.note)}</p>` : ''}` : n.type === 'review' ? `<div class="eyebrow">Review</div><p>${esc(n.text.length > 320 ? `${n.text.slice(0, 320)}…` : n.text)}</p>` : `<p class="hand">${esc(n.text)}</p>`}
      <footer>${coverHTML(n.b, 'xxs')}<span><b>${esc(n.b.title)}</b><small class="muted d-block">${n.page ? `p. ${esc(n.page)} · ` : ''}${fmtDate(n.date)}</small></span></footer>
    </a>`).join('')}</div>` : emptyState('quote', 'Your journal is empty', 'Save quotes and thoughts from any book page — they collect here.', '')}
  </div>`;
}

/* ================= log ================= */
function log() {
  const byDay = {};
  for (const s of S.sessions) (byDay[s.date] = byDay[s.date] || []).push(s);
  const days = Object.keys(byDay).sort().reverse().slice(0, 60);
  return `<div class="page">
    ${back('Reading log', plural(S.sessions.length, 'session'))}
    <div class="row end rise" style="--i:1"><button class="btn sm btn-primary" data-act="logAdd">${icon('plus')} Log reading</button></div>
    ${days.length ? days.map((d, i) => { const ss = byDay[d]; return `<section class="log-day rise" style="--i:${2 + Math.min(i, 12)}">
      <div class="log-h"><b>${fmtDate(d)}</b><span class="muted sm">${[sum(ss, (s) => s.minutes) ? fmtMin(sum(ss, (s) => s.minutes)) : '', sum(ss, (s) => s.pages) ? `${sum(ss, (s) => s.pages)} pages` : ''].filter(Boolean).join(' · ')}</span></div>
      ${ss.map((s) => { const b = getBook(s.bookId); return b ? `<div class="sess card"><a href="#/book/${b.id}">${coverHTML(b, 'xxs')}</a><a href="#/book/${b.id}" class="grow"><b>${esc(b.title)}</b><small class="muted d-block">${[s.minutes ? fmtMin(s.minutes) : '', s.pages ? `${s.pages} pages` : '', s.to ? (s.audio ? `to ${fmtMin(s.to)}` : `to p. ${s.to}`) : ''].filter(Boolean).join(' · ')}${s.note ? ` — ${esc(s.note)}` : ''}</small></a>${s.mood ? `<span class="sess-m">${s.mood}</span>` : ''}<button class="icon-btn sm" data-act="logDel" data-id="${s.id}" aria-label="Delete">${icon('trash')}</button></div>` : ''; }).join('')}
    </section>`; }).join('') : emptyState('history', 'No sessions yet', 'Update your pages as you read and each update shows up here.', '')}
  </div>`;
}

/* ================= view ================= */
export default {
  title: 'Planner',
  render({ params: [sub], query }) {
    switch (sub) {
      case 'bingo': return bingo(query.year || thisYear());
      case 'jar': return jar();
      case 'wishlist': return wishlist();
      case 'loans': return loans();
      case 'series': return series();
      case 'journal': return journal();
      case 'words': return vocabPage(back);
      case 'log': return log();
      case 'challenges': return challenges(query.year || thisYear());
      default: return hub();
    }
  },
  mount(root, { params: [sub] }) {
    if (sub === 'jar') root.querySelectorAll('[data-jf]').forEach((s) => s.addEventListener('change', () => { jarF[s.dataset.jf] = s.value; jarPick = null; app.refresh(); }));
  },
};

function bingoCount(y) { return bingoLines(y).length; }
defineActions({
  chNew(el) { openChallenge(null, el.dataset.y); },
  chEdit(el) { const c = S.challenges.find((x) => x.id === el.dataset.id); if (c) openChallenge(c, String(c.year)); },
  chPreset(el) {
    const p = PRESETS.find((x) => x.name === el.dataset.n); if (!p) return;
    saveChallenge({ name: p.name, target: p.target, rule: { ...p.rule }, year: el.dataset.y });
    toast(`Challenge added: ${esc(p.name)}`, 'target'); app.refresh();
  },
  calPrev() { calYM = shiftYM(calYM, -1); app.refresh(true); },
  calNext() { calYM = shiftYM(calYM, 1); app.refresh(true); },
  calToday() { calYM = ym(today()); app.refresh(true); },
  calDay(el) {
    const d = el.dataset.d;
    const ss = S.sessions.filter((s) => s.date === d);
    const fin = finishEvents().filter((e) => e.date === d);
    const st = S.books.filter((b) => b.start === d);
    const cands = S.books.filter((b) => ['reading', 'paused', 'tbr'].includes(b.status));
    openSheet({
      title: fmtDate(d),
      body: `${fin.length ? `<div class="label">Finished</div>${fin.map((e) => `<a class="pick-row" href="#/book/${e.b.id}" data-close>${coverHTML(e.b, 'xs')}<span class="grow"><b>${esc(e.b.title)}</b>${e.rating ? stars(e.rating, { size: 12, gap: 1 }) : ''}</span></a>`).join('')}` : ''}
        ${st.length ? `<div class="label mt-s">Started</div>${st.map((b) => `<a class="pick-row" href="#/book/${b.id}" data-close>${coverHTML(b, 'xs')}<span class="grow"><b>${esc(b.title)}</b></span></a>`).join('')}` : ''}
        ${ss.length ? `<div class="label mt-s">Reading</div>${ss.map((s) => { const b = getBook(s.bookId); return b ? `<div class="pick-row">${coverHTML(b, 'xs')}<span class="grow"><b>${esc(b.title)}</b><small class="muted">${[s.minutes ? fmtMin(s.minutes) : '', s.pages ? `${s.pages} pages` : ''].filter(Boolean).join(' · ')}</small></span>${s.mood || ''}</div>` : ''; }).join('')}` : ''}
        ${!fin.length && !st.length && !ss.length ? '<p class="muted">A quiet day.</p>' : ''}
        ${d <= today() && cands.length ? `<details class="mt"><summary class="btn sm">${icon('plus')} Log reading for this day</summary>
          <div class="form-grid mt-s"><label class="field wide-2">Book<select class="input" data-k="book">${cands.map((b) => `<option value="${b.id}">${esc(b.title)}</option>`).join('')}</select></label>
          <label class="field">Pages read<input class="input" type="number" inputmode="numeric" data-k="pages"></label><label class="field">Minutes<input class="input" type="number" inputmode="numeric" data-k="mins"></label></div>
          <button class="btn btn-primary wide mt-s" data-k="save">Save</button></details>` : ''}`,
      onMount(el, api) {
        const sv = el.querySelector('[data-k="save"]');
        if (sv) sv.onclick = () => {
          const b = getBook(el.querySelector('[data-k="book"]').value);
          const p = +el.querySelector('[data-k="pages"]').value || 0, m = +el.querySelector('[data-k="mins"]').value || 0;
          if (!p && !m) return;
          logProgress(b, (+b.progress || 0) + (isAudio(b) ? m : p), { minutes: m, date: d });
          api.close(); toast('Reading logged', 'check'); app.refresh();
        };
      },
    });
  },
  mtbrAdd() {
    pickBook({
      title: `Plan for ${ymLabel(calYM)}`,
      filter: (b) => ['tbr', 'reading', 'paused', 'wishlist'].includes(b.status) && b.plannedMonth !== calYM,
      empty: 'Add books to “Up next” first.',
      onPick: (b) => { b.plannedMonth = calYM; touch(b); toast(`Planned for ${ymLabel(calYM)}`, 'calendar'); app.refresh(); },
    });
  },
  mtbrRemove(el) { const b = getBook(el.dataset.id); b.plannedMonth = ''; touch(b); app.refresh(); },
  bingoCell(el) {
    const y = el.closest('[data-year]').dataset.year, i = +el.dataset.i, bg = ensureBingo(y);
    const cur = getBook(bg.cells[i]);
    openSheet({
      title: 'Bingo square',
      body: `<label class="field">Prompt<input class="input" data-k="p" value="${esc(bg.prompts[i])}"></label>
        ${i === 12 ? '<p class="muted sm">The free space is always filled.</p>' : `<div class="label mt">Book</div>${cur ? `<div class="pick-row">${coverHTML(cur, 'xs')}<span class="grow"><b>${esc(cur.title)}</b></span><button class="btn sm" data-k="clr">Remove</button></div>` : '<p class="muted sm">No book yet.</p>'}
        <button class="btn wide mt-s" data-k="pick">${icon('bookOpen')} ${cur ? 'Choose a different book' : 'Choose a book'}</button>`}
        <button class="btn btn-primary wide mt" data-k="save">Save prompt</button>`,
      onMount(sh, api) {
        const q = (k) => sh.querySelector(`[data-k="${k}"]`);
        q('save').onclick = () => { bg.prompts[i] = q('p').value.trim() || bg.prompts[i]; touchBingo(y); api.close(); app.refresh(); };
        if (q('clr')) q('clr').onclick = () => { delete bg.cells[i]; touchBingo(y); api.close(); app.refresh(); };
        if (q('pick')) q('pick').onclick = () => {
          api.close();
          pickBook({
            title: bg.prompts[i],
            filter: (b) => ['finished', 'reading'].includes(b.status) || b.history.length,
            empty: 'Finish (or start) a book first, then match it to a square.',
            onPick: (b) => {
              const before = bingoCount(y);
              bg.cells[i] = b.id; touchBingo(y);
              const after = bingoCount(y);
              app.refresh();
              if (after > before) { confetti({ count: 200 }); toast(after === 12 ? 'Blackout — every square filled' : 'Bingo!', 'bingo', 3500); }
            },
          });
        };
      },
    });
  },
  async bingoShuffle(el) {
    const y = document.querySelector('[data-year]').dataset.year, bg = ensureBingo(y);
    if (Object.keys(bg.cells).length && !(await confirmSheet({ title: 'Shuffle prompts?', text: 'Your matched books stay in their squares, but the prompts change.', ok: 'Shuffle' }))) return;
    const pool = [...BINGO_PROMPTS].sort(() => Math.random() - 0.5).slice(0, 24);
    pool.splice(12, 0, bg.prompts[12]);
    bg.prompts = pool; touchBingo(y); app.refresh(true);
  },
  jarDip() { drawJar(null); },
  jarCard() { drawJar(PROMPT_CARDS); },
  jarStart(el) { const b = getBook(el.dataset.id); setStatus(b, 'reading'); jarPick = null; confetti({ count: 90 }); toast('Moved to Reading', 'bookOpen'); app.go(`#/book/${b.id}`); },
  loanAdd() {
    pickBook({
      title: 'Which book did you borrow?', filter: (b) => !b.dueDate || b.returned,
      onPick: (b) => { b.source = 'Library'; b.dueDate = addDays(today(), 21); b.returned = false; touch(b); toast('Due in 3 weeks — change it on the book page', 'bank'); app.refresh(); },
    });
  },
  loanRenew(el) { const b = getBook(el.dataset.id); b.dueDate = addDays(b.dueDate > today() ? b.dueDate : today(), 7); touch(b); toast(`Renewed until ${fmtDate(b.dueDate, false)}`, 'repeat'); app.refresh(); },
  loanReturn(el) { const b = getBook(el.dataset.id); b.returned = true; touch(b); toast('Marked as returned', 'check'); app.refresh(); },
  jType(el) { jType = el.dataset.v; app.refresh(true); },
  logAdd() { pickBook({ title: 'What did you read?', filter: (b) => ['reading', 'paused', 'tbr'].includes(b.status), onPick: openProgress }); },
  async logDel(el) { if (await confirmSheet({ title: 'Delete this session?', text: 'Book progress stays as it is.', ok: 'Delete', danger: true })) { deleteSession(el.dataset.id); app.refresh(); } },
});

function drawJar(cards) {
  const list = jarList(jarF);
  if (!list.length) return;
  let pick = null, prompt = '';
  if (cards) {
    const deck = cards.slice().sort(() => Math.random() - 0.5);
    for (const [p, fn] of deck) { const b = fn(list); if (b) { pick = b; prompt = p; break; } }
  }
  if (!pick) { pick = list[(Math.random() * list.length) | 0]; prompt = cards ? 'Fate decides — totally random' : ''; }
  if (jarPick && list.length > 1 && pick === jarPick && !cards) pick = list.filter((b) => b !== jarPick)[(Math.random() * (list.length - 1)) | 0];
  jarPick = pick; jarPrompt = prompt;
  const j = document.querySelector('[data-jar]'), res = document.querySelector('[data-jarres]');
  res.innerHTML = '';
  j.classList.remove('shake'); void j.offsetWidth; j.classList.add('shake');
  setTimeout(() => { j.classList.remove('shake'); res.innerHTML = resultCard(pick, prompt); res.firstElementChild.classList.add('reveal'); }, 900);
}
