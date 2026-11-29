// Stats — the reading dashboard: goal, KPIs, books per month, genres, formats, moods, ratings, heatmap, highlights.
import { S, finishEvents, dayMap, streaks, speed, total, isAudio, thisYear, today, pdate, dstr, pad, daysBetween } from '../store.js';
import { icon, esc, coverHTML, ring, fmtMin, fmtDate, fmtNum, money, plural, sum, monthShort, emptyState } from '../ui.js';
import { app, defineActions } from '../core.js';

let year = thisYear();
let barMode = 'books';
const SERIES = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'];

function countBy(arr) { const m = new Map(); for (const x of arr) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); }

/* ---------- charts ---------- */
function barChart(vals, labels, unit) {
  const narrow = innerWidth < 640;
  const W = narrow ? Math.max(280, innerWidth - 70) : 640, H = narrow ? 190 : 220, pl = 30, pr = 6, pt = 14, pb = 26;
  const max = Math.max(1, ...vals);
  const nice = max <= 4 ? 4 : max <= 10 ? Math.ceil(max / 2) * 2 : Math.ceil(max / 5) * 5;
  const iw = W - pl - pr, ih = H - pt - pb, bw = (iw / vals.length) * 0.62, gap = iw / vals.length;
  const grid = [0, 0.5, 1].map((k) => { const y = pt + ih - ih * k; return `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="grid"/><text x="${pl - 8}" y="${y + 4}" class="ax" text-anchor="end">${fmtNum(nice * k)}</text>`; }).join('');
  const bars = vals.map((v, i) => {
    const h = (v / nice) * ih, x = pl + gap * i + (gap - bw) / 2, y = pt + ih - h, r = Math.min(4, bw / 2, h);
    const path = h > 0 ? `M${x},${pt + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${pt + ih} Z` : '';
    return `<g class="bar-g" data-tip="<b>${labels[i]}</b> · ${fmtNum(v)} ${unit}"><rect x="${pl + gap * i}" y="${pt}" width="${gap}" height="${ih}" fill="transparent"/>${path ? `<path d="${path}" class="bar" style="--i:${i}"/>` : ''}<text x="${x + bw / 2}" y="${H - 8}" class="ax" text-anchor="middle">${labels[i][0]}</text></g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${unit} per month">${grid}${bars}</svg>`;
}

function donut(entries, label) {
  if (!entries.length) return '<p class="muted sm">Nothing to show yet.</p>';
  const top = entries.slice(0, 5);
  const rest = sum(entries.slice(5), (e) => e[1]);
  if (rest) top.push(['Other', rest]);
  const tot = sum(top, (e) => e[1]);
  const R = 70, r = 46, C = 90;
  let a = -Math.PI / 2;
  const arcs = top.map(([k, v], i) => {
    const frac = v / tot, a2 = a + frac * Math.PI * 2;
    const large = a2 - a > Math.PI ? 1 : 0;
    const p = (ang, rad) => `${(C + Math.cos(ang) * rad).toFixed(2)},${(C + Math.sin(ang) * rad).toFixed(2)}`;
    const d = frac >= 0.9999
      ? `M${C},${C - R} A${R},${R} 0 1 1 ${C - 0.01},${C - R} L${C - 0.01},${C - r} A${r},${r} 0 1 0 ${C},${C - r} Z`
      : `M${p(a, R)} A${R},${R} 0 ${large} 1 ${p(a2, R)} L${p(a2, r)} A${r},${r} 0 ${large} 0 ${p(a, r)} Z`;
    const col = k === 'Other' ? 'var(--s-other)' : `var(${SERIES[i]})`;
    a = a2;
    return `<path d="${d}" fill="${col}" class="arc" data-tip="<b>${esc(k)}</b> · ${v} (${Math.round(frac * 100)}%)"/>`;
  }).join('');
  return `<div class="donut-wrap"><svg class="donut" viewBox="0 0 180 180" role="img" aria-label="${label}">${arcs}<text x="90" y="88" text-anchor="middle" class="d-num">${tot}</text><text x="90" y="106" text-anchor="middle" class="d-lab">${label}</text></svg>
    <ul class="legend">${top.map(([k, v], i) => `<li><i style="background:${k === 'Other' ? 'var(--s-other)' : `var(${SERIES[i]})`}"></i><span class="grow">${esc(k)}</span><b>${v}</b><small class="muted">${Math.round((v / tot) * 100)}%</small></li>`).join('')}</ul></div>`;
}

function hbars(entries, max = 8) {
  if (!entries.length) return '<p class="muted sm">Tag moods on your finished books to see this.</p>';
  const top = entries.slice(0, max), m = top[0][1];
  return `<div class="hbars">${top.map(([k, v], i) => `<div class="hb" data-tip="<b>${esc(k)}</b> · ${v}"><span class="hb-l">${esc(k)}</span><span class="hb-t"><i style="--w:${(v / m) * 100}%;--i:${i}"></i></span><b>${v}</b></div>`).join('')}</div>`;
}

function heatmap(yr) {
  const dm = dayMap();
  const allTime = yr === 'all';
  const end = allTime ? pdate(today()) : new Date(+yr, 11, 31);
  const start = allTime ? new Date(end.getFullYear(), end.getMonth(), end.getDate() - 364) : new Date(+yr, 0, 1);
  const ws = S.settings.weekStart ?? 1;
  const lead = (start.getDay() - ws + 7) % 7;
  let max = 1;
  for (const [k, v] of dm) if (k >= dstr(start) && k <= dstr(end)) max = Math.max(max, v.minutes || v.pages);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<i class="hm-x"></i>');
  const months = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const k = dstr(d), v = dm.get(k);
    const s = v ? v.minutes || v.pages : 0;
    const lv = s ? Math.min(4, 1 + Math.floor((3.999 * s) / max)) : 0;
    if (d.getDate() === 1) months.push({ col: Math.floor((cells.length) / 7), m: d.getMonth() });
    cells.push(`<i class="hm l${lv} ${k === today() ? 'now' : ''}" data-tip="<b>${fmtDate(k)}</b>${v ? ` · ${v.minutes ? fmtMin(v.minutes) : ''}${v.pages ? ` ${v.pages} pages` : ''}` : ' · no reading'}"></i>`);
  }
  const cols = Math.ceil(cells.length / 7);
  return `<div class="heat-scroll"><div class="heat" style="--cols:${cols}">
    <div class="hm-months">${months.map((m) => `<span style="grid-column:${m.col + 1}">${monthShort(m.m)}</span>`).join('')}</div>
    <div class="hm-grid">${cells.join('')}</div>
  </div></div>
  <div class="hm-key muted xs">Less <i class="hm l0"></i><i class="hm l1"></i><i class="hm l2"></i><i class="hm l3"></i><i class="hm l4"></i> More</div>`;
}

/* ---------- view ---------- */
export default {
  title: 'Stats',
  render() {
    const all = finishEvents();
    const years = [...new Set([thisYear(), ...all.filter((e) => e.date).map((e) => e.date.slice(0, 4)), ...S.sessions.map((s) => s.date.slice(0, 4))])].sort().reverse();
    if (year !== 'all' && !years.includes(year)) year = thisYear();
    const ev = year === 'all' ? all : all.filter((e) => e.date.startsWith(year));
    const sess = year === 'all' ? S.sessions : S.sessions.filter((s) => s.date.startsWith(year));
    const books = ev.map((e) => e.b);
    const pages = sum(books.filter((b) => !isAudio(b)), total);
    const listened = sum(books.filter(isAudio), total);
    const mins = sum(sess, (s) => s.minutes);
    const rated = ev.filter((e) => e.rating);
    const avg = rated.length ? sum(rated, (e) => e.rating) / rated.length : 0;
    const sk = streaks(), sp = speed();
    const dnf = S.books.filter((b) => b.status === 'dnf' && (year === 'all' || (b.dnfDate || b.updated && dstr(new Date(b.updated)) || '').startsWith(year))).length;
    const goal = +S.settings.goalBooks || 0, goalP = +S.settings.goalPages || 0;
    const spent = sum(S.books.filter((b) => b.purchased && b.price && (year === 'all' || b.purchased.startsWith(year))), (b) => b.price);

    // per month
    const perM = Array(12).fill(0), pagesM = Array(12).fill(0);
    for (const e of ev) if (e.date) { const m = +e.date.slice(5, 7) - 1; perM[m]++; if (!isAudio(e.b)) pagesM[m] += total(e.b); }
    const labels = Array.from({ length: 12 }, (_, i) => monthShort(i));

    const genres = countBy(books.flatMap((b) => (b.genres || []).slice(0, 1).length ? [b.genres[0]] : ['Unsorted']));
    const formats = countBy(books.map((b) => b.format));
    const moods = countBy(books.flatMap((b) => b.moods || []));
    const paces = countBy(books.map((b) => b.pace).filter(Boolean));
    const ratingBins = [1, 2, 3, 4, 5].map((s) => rated.filter((e) => Math.ceil(e.rating) === s).length);
    const authors = countBy(books.map((b) => (b.author || '').split(',')[0].trim()).filter(Boolean));

    const withLen = books.filter((b) => total(b) && !isAudio(b));
    const longest = withLen.slice().sort((a, b) => total(b) - total(a))[0];
    const shortest = withLen.slice().sort((a, b) => total(a) - total(b))[0];
    const timed = ev.filter((e) => e.b.start && e.date && !e.reread).map((e) => ({ b: e.b, d: daysBetween(e.b.start, e.date) + 1 })).filter((x) => x.d > 0);
    const fastest = timed.slice().sort((a, b) => a.d - b.d)[0];
    const top = rated.slice().sort((a, b) => b.rating - a.rating || (b.date || '').localeCompare(a.date || '')).slice(0, 5);
    const favs = books.filter((b) => b.favorite);

    const yCount = year === 'all' ? ev.length : ev.length;
    const expected = goal && year === thisYear() ? (goal * daysBetween(`${year}-01-01`, today())) / 365 : goal;
    const diff = Math.round(yCount - expected);
    const paceTxt = !goal || year === 'all' ? '' : yCount >= goal ? 'Goal complete. Everything from here is a bonus.'
      : year === thisYear() ? (diff > 0 ? `${plural(diff, 'book')} ahead of schedule` : diff === 0 ? 'Right on schedule' : `${plural(-diff, 'book')} behind — you've got this`)
      : `${plural(goal - yCount, 'book')} short of the goal`;

    if (!S.books.length) return `<div class="page">${emptyState('chart', 'Stats appear as you read', 'Finish a book or log a session and your dashboard comes alive.', `<a class="btn btn-primary" href="#/add">${icon('plus')} Add a book</a>`)}</div>`;

    return `<div class="page stats">
      <header class="page-head rise"><div><div class="eyebrow">Your reading life</div><h1>${year === 'all' ? 'All time' : `${year} in books`}</h1></div></header>
      <div class="chips scroll rise" style="--i:1">${years.map((y) => `<button class="chip ${y === year ? 'on' : ''}" data-act="statYear" data-y="${y}">${y}</button>`).join('')}<button class="chip ${year === 'all' ? 'on' : ''}" data-act="statYear" data-y="all">All time</button></div>

      <section class="card goal-card rise" style="--i:2">
        ${ring(goal && year !== 'all' ? yCount / goal : 1, { size: 150, stroke: 12, inner: `<b data-count="${yCount}">0</b><small>${year !== 'all' && goal ? `of ${goal} books` : 'books'}</small>` })}
        <div class="grow">
          <div class="eyebrow">${year === 'all' ? 'Every book you\'ve finished' : 'Reading goal'}</div>
          <div class="goal-txt serif">${year === 'all' ? `${plural(yCount, 'book')}, ${fmtNum(pages)} pages` : paceTxt || plural(yCount, 'book')}</div>
          ${goalP && year !== 'all' ? `<div class="muted sm mt-s">Pages goal: ${fmtNum(pages)} / ${fmtNum(goalP)}</div>` : ''}
          <div class="cover-mosaic mt-s">${books.slice(0, 18).map((b) => `<a href="#/book/${b.id}">${coverHTML(b)}</a>`).join('')}</div>
          ${year !== 'all' && yCount ? `<a class="btn btn-primary mt" href="#/wrapped?y=${year}">${icon('play')} Play your ${year} recap</a>` : ''}
        </div>
      </section>

      <section class="kpi-grid">
        ${[
          ['bookOpen', 'Pages read', pages, 0],
          ['clock', 'Hours read', mins / 60, 1],
          ['star', 'Avg rating', avg, 2],
          ['flame', 'Current streak', sk.current, 0, 'days'],
          ['crown', 'Longest streak', sk.longest, 0, 'days'],
          ['timer', 'Pages / hour', sp, 0],
          ['sound', 'Listened', listened / 60, 1, 'hrs'],
          ['tag', 'Spent on books', spent, 2, '', true],
          ['x', 'Did not finish', dnf, 0],
        ].map(([ic, l, v, dec, u = '', isMoney], i) => `<div class="kpi rise" style="--i:${3 + i}"><span class="kpi-ic">${icon(ic)}</span><b>${isMoney ? money(v) : `<span data-count="${(+v || 0).toFixed(dec)}" data-dec="${dec}">0</span>`}${u ? ` <small>${u}</small>` : ''}</b><small class="muted">${l}</small></div>`).join('')}
      </section>

      <section class="card rise" style="--i:6">
        <div class="card-h"><h3>${barMode === 'books' ? 'Books' : 'Pages'} per month</h3>
          <div class="seg sm"><button class="${barMode === 'books' ? 'on' : ''}" data-act="statBar" data-v="books">Books</button><button class="${barMode === 'pages' ? 'on' : ''}" data-act="statBar" data-v="pages">Pages</button></div></div>
        ${barChart(barMode === 'books' ? perM : pagesM, labels, barMode)}
      </section>

      <div class="b-grid">
        <section class="card rise" style="--i:7"><div class="card-h"><h3>Genres</h3></div>${donut(genres, 'books')}</section>
        <section class="card rise" style="--i:8"><div class="card-h"><h3>Formats</h3></div>${donut(formats, 'books')}</section>
      </div>

      <div class="b-grid">
        <section class="card rise" style="--i:9"><div class="card-h"><h3>Moods</h3></div>${hbars(moods)}</section>
        <section class="card rise" style="--i:10"><div class="card-h"><h3>Ratings</h3><span class="muted sm">${rated.length} rated</span></div>
          ${rated.length ? `<div class="hbars">${ratingBins.map((v, i) => `<div class="hb" data-tip="<b>${i + 1}★</b> · ${v} books"><span class="hb-l">${'★'.repeat(i + 1)}</span><span class="hb-t"><i style="--w:${(v / Math.max(1, ...ratingBins)) * 100}%;--i:${i}"></i></span><b>${v}</b></div>`).reverse().join('')}</div>` : '<p class="muted sm">Rate your finished books to see the spread.</p>'}
          ${paces.length ? `<div class="label mt">Pace</div><div class="pace-bar">${paces.map(([k, v], i) => `<span style="flex:${v};background:var(${SERIES[i]})" data-tip="<b>${k}</b> · ${v}"></span>`).join('')}</div><div class="legend row">${paces.map(([k, v], i) => `<span><i style="background:var(${SERIES[i]})"></i>${k} ${v}</span>`).join('')}</div>` : ''}
        </section>
      </div>

      <section class="card rise" style="--i:11">
        <div class="card-h"><h3>Reading days</h3><span class="muted sm">${plural(new Set(sess.map((s) => s.date)).size, 'day')} with reading</span></div>
        ${heatmap(year)}
      </section>

      <section class="card rise" style="--i:12">
        <div class="card-h"><h3>Highlights</h3></div>
        <div class="highs">
          ${longest ? `<a class="hi" href="#/book/${longest.id}">${coverHTML(longest, 'xs')}<span><small class="muted">Longest book</small><b>${esc(longest.title)}</b><small>${total(longest)} pages</small></span></a>` : ''}
          ${shortest && shortest !== longest ? `<a class="hi" href="#/book/${shortest.id}">${coverHTML(shortest, 'xs')}<span><small class="muted">Shortest book</small><b>${esc(shortest.title)}</b><small>${total(shortest)} pages</small></span></a>` : ''}
          ${fastest ? `<a class="hi" href="#/book/${fastest.b.id}">${coverHTML(fastest.b, 'xs')}<span><small class="muted">Fastest read</small><b>${esc(fastest.b.title)}</b><small>${plural(fastest.d, 'day')}</small></span></a>` : ''}
          ${authors[0] ? `<div class="hi"><span class="hi-ic">${icon('user')}</span><span><small class="muted">Most-read author</small><b>${esc(authors[0][0])}</b><small>${plural(authors[0][1], 'book')}</small></span></div>` : ''}
          ${withLen.length ? `<div class="hi"><span class="hi-ic">${icon('bookOpen')}</span><span><small class="muted">Average length</small><b>${Math.round(sum(withLen, total) / withLen.length)} pages</b></span></div>` : ''}
          ${favs.length ? `<div class="hi"><span class="hi-ic heart">♥</span><span><small class="muted">Favourites</small><b>${plural(favs.length, 'book')}</b></span></div>` : ''}
        </div>
        ${top.length ? `<div class="label mt">Top rated</div><div class="cover-row">${top.map((e) => `<a class="cr-item" href="#/book/${e.b.id}">${coverHTML(e.b, 'tilt')}<span class="cr-t">${e.rating}★</span></a>`).join('')}</div>` : ''}
      </section>
    </div>`;
  },
};

defineActions({
  statYear(el) { year = el.dataset.y; app.refresh(true); },
  statBar(el) { barMode = el.dataset.v; app.refresh(); },
});
