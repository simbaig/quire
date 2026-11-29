// Recap stories — your year (or month) in books as animated slides, plus a shareable image.
import { S, finishEvents, total, isAudio, daysBetween, thisYear } from '../store.js';
import { icon, esc, coverHTML, stars, fmtNum, MONTHS_LONG, monthShort, sum, bookColor, toast, confetti, reduced, cssVar, plural } from '../ui.js';
import { app, defineActions } from '../core.js';

const DUR = 5200;
let data = null;
const P = { i: 0, n: 0, start: 0, before: 0, paused: false, raf: 0, downAt: 0 };
let keyHandler = null;

const countBy = (arr) => { const m = new Map(); for (const x of arr) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };

function compute(q) {
  const m = q.m && /^\d{4}-\d{2}$/.test(q.m) ? q.m : '';
  const y = m ? m.slice(0, 4) : (q.y && /^\d{4}$/.test(q.y) ? q.y : thisYear());
  const prefix = m || y;
  const monthName = m ? MONTHS_LONG[+m.slice(5, 7) - 1] : '';
  const ev = finishEvents().filter((e) => e.date && e.date.startsWith(prefix));
  const books = ev.map((e) => e.b);
  const sess = S.sessions.filter((s) => s.date.startsWith(prefix));
  const rated = ev.filter((e) => e.rating);
  const days = [...new Set(sess.map((s) => s.date))].sort();
  let longest = 0, run = 0, prev = null;
  for (const d of days) { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  const perM = Array(12).fill(0);
  if (!m) for (const e of ev) perM[+e.date.slice(5, 7) - 1]++;
  return {
    m, y, label: m ? `${monthName} ${y}` : y, monthName, ev, books,
    pages: sum(books.filter((b) => !isAudio(b)), total),
    minutes: sum(sess, (s) => s.minutes),
    avg: rated.length ? sum(rated, (e) => e.rating) / rated.length : 0,
    top: rated.slice().sort((a, b) => b.rating - a.rating || (b.b.favorite ? 1 : 0) - (a.b.favorite ? 1 : 0))[0] || null,
    genres: countBy(books.map((b) => (b.genres || [])[0])),
    moods: countBy(books.flatMap((b) => b.moods || [])),
    authors: countBy(books.map((b) => String(b.author || '').split(',')[0].trim())),
    perM, bestM: perM.indexOf(Math.max(...perM)), longest, daysRead: days.length,
    prevCount: m ? null : finishEvents().filter((e) => e.date && e.date.startsWith(String(+y - 1))).length,
    goal: +S.settings.goalBooks || 0,
  };
}

const A = (html, d = 0, cls = '') => `<div class="a ${cls}" style="--d:${d}s">${html}</div>`;

function slides(d) {
  const out = [];
  const n = d.books.length;
  const fan = d.books.slice(0, 5);
  out.push(['intro', `
    <div class="fan">${fan.map((b, i) => `<div class="fan-b" style="--k:${i - (fan.length - 1) / 2}">${coverHTML(b)}</div>`).join('')}</div>
    ${A(`<div class="eyebrow">${d.m ? 'Your month in books' : 'Your year in books'}</div>`, 0.3)}
    ${A(`<h1 class="st-h">${d.m ? esc(d.monthName) : esc(d.y)}<br><em>in books</em></h1>`, 0.45)}
    ${A('<p class="muted">Tap to continue · hold to pause</p>', 0.9)}`]);
  const sub = d.m
    ? (n > 1 ? `About one every ${Math.max(1, Math.round(30 / n))} days.` : 'One good book is a good month.')
    : d.goal ? `${Math.round((n / d.goal) * 100)}% of your ${d.goal}-book goal${d.prevCount ? ` · ${n >= d.prevCount ? `${n - d.prevCount} more` : `${d.prevCount - n} fewer`} than ${+d.y - 1}` : ''}.`
      : d.prevCount ? `${d.prevCount} the year before.` : '';
  out.push(['count', `
    ${A('<div class="eyebrow">You finished</div>', 0.1)}
    ${A(`<div class="big-num" data-count="${n}">0</div>`, 0.25)}
    ${A(`<h2 class="st-h2">${n === 1 ? 'book' : 'books'}</h2>`, 0.45)}
    ${A(`<p class="muted">${esc(sub)}</p>`, 0.7)}`]);
  if (d.pages || d.minutes) {
    const hrs = d.minutes / 60;
    out.push(['time', `
      ${A('<div class="eyebrow">That adds up to</div>', 0.1)}
      ${d.pages ? A(`<div class="stat-line"><b data-count="${d.pages}">0</b><span>pages turned</span></div>`, 0.3) : ''}
      ${hrs >= 1 ? A(`<div class="stat-line"><b data-count="${hrs.toFixed(0)}">0</b><span>hours with a book</span></div>`, 0.55) : ''}
      ${hrs >= 24 ? A(`<p class="muted">That's ${fmtNum(hrs / 24, 1)} full days of reading.</p>`, 0.85) : d.pages ? A(`<p class="muted">A stack about ${Math.max(1, Math.round(d.pages * 0.006))} cm tall.</p>`, 0.85) : ''}`]);
  }
  if (d.genres.length) {
    const tot = sum(d.genres, (g) => g[1]);
    out.push(['genres', `
      ${A('<div class="eyebrow">Your favourite shelf</div>', 0.1)}
      ${A(`<h1 class="st-h">${esc(d.genres[0][0])}</h1>`, 0.25)}
      <div class="g-bars">${d.genres.slice(0, 5).map(([g, c], i) => A(`<div class="g-bar"><span>${esc(g)}</span><i><b style="--w:${(c / d.genres[0][1]) * 100}%"></b></i><em>${Math.round((c / tot) * 100)}%</em></div>`, 0.5 + i * 0.12)).join('')}</div>`]);
  }
  if (d.moods.length) {
    out.push(['moods', `
      ${A('<div class="eyebrow">It mostly felt</div>', 0.1)}
      <div class="mood-words">${d.moods.slice(0, 3).map(([m], i) => A(`<span>${esc(m)}</span>`, 0.3 + i * 0.3)).join('')}</div>`]);
  }
  if (d.top) {
    const b = d.top.b;
    out.push(['fav', `
      ${A('<div class="eyebrow">Your favourite read</div>', 0.1)}
      ${A(`<div class="fav-cover">${coverHTML(b)}</div>`, 0.25, 'pop')}
      ${A(`<h2 class="st-h2">${esc(b.title)}</h2><div class="muted">${esc(b.author)}</div>`, 0.55)}
      ${d.top.rating ? A(stars(d.top.rating, { size: 24, gap: 4 }), 0.75) : ''}
      ${b.review ? A(`<p class="fav-quote">“${esc(b.review.slice(0, 140))}${b.review.length > 140 ? '…' : ''}”</p>`, 0.95) : ''}`]);
  }
  if (!d.m && n) {
    const max = Math.max(1, ...d.perM);
    const ties = d.perM.filter((c) => c === max).length;
    out.push(['months', `
      ${A(`<div class="eyebrow">${ties >= 3 ? 'Month by month' : 'Your busiest month'}</div>`, 0.1)}
      ${A(`<h1 class="st-h">${ties >= 3 ? 'Steady all year' : MONTHS_LONG[d.bestM]}</h1>`, 0.25)}
      <div class="m-bars">${d.perM.map((c, i) => `<div class="m-bar ${c === max && (ties < 3 || c > 0) ? 'best' : ''}"><i style="--h:${(c / max) * 100}%;--d:${0.5 + i * 0.05}s"></i><span>${monthShort(i)[0]}</span></div>`).join('')}</div>`]);
  }
  if (d.longest || d.authors.length) {
    out.push(['habits', `
      ${A('<div class="eyebrow">Reading habits</div>', 0.1)}
      ${d.longest ? A(`<div class="stat-line"><b data-count="${d.longest}">0</b><span>day longest streak</span></div>`, 0.3) : ''}
      ${d.daysRead ? A(`<div class="stat-line"><b data-count="${d.daysRead}">0</b><span>days with reading</span></div>`, 0.5) : ''}
      ${d.authors[0] && d.authors[0][1] > 1 ? A(`<div class="stat-line"><b>${esc(d.authors[0][0])}</b><span>your most-read author · ${plural(d.authors[0][1], 'book')}</span></div>`, 0.7) : ''}`]);
  }
  if (n > 1) {
    out.push(['collage', `
      ${A(`<div class="eyebrow">${plural(n, 'book')}, one shelf</div>`, 0.1)}
      <div class="collage">${d.books.slice(0, 24).map((b, i) => A(coverHTML(b), 0.2 + i * 0.06)).join('')}</div>`]);
  }
  out.push(['summary', `
    ${A(summaryCard(d), 0.1)}
    ${A(`<div class="row gap-s center wrap st-acts"><button class="btn btn-primary" data-act="wrShare">${icon('upload')} Share</button><button class="btn" data-act="wrSave">${icon('download')} Save image</button><button class="btn btn-ghost" data-act="wrReplay">${icon('repeat')} Replay</button></div>`, 0.4)}`]);
  return out;
}

function summaryCard(d) {
  return `<div class="sum-card">
    <div class="eyebrow">Quire · ${d.m ? esc(d.label) : `${esc(d.y)} in books`}</div>
    <div class="sum-covers">${d.books.slice(0, 6).map((b) => coverHTML(b)).join('')}</div>
    <div class="sum-grid">
      <div><b>${d.books.length}</b><small>books</small></div>
      <div><b>${fmtNum(d.pages)}</b><small>pages</small></div>
      <div><b>${fmtNum(d.minutes / 60)}</b><small>hours</small></div>
      <div><b>${d.avg ? d.avg.toFixed(1) : '—'}</b><small>avg rating</small></div>
    </div>
    ${d.top ? `<div class="sum-line"><span class="muted">Favourite</span><b>${esc(d.top.b.title)}</b></div>` : ''}
    ${d.genres[0] ? `<div class="sum-line"><span class="muted">Top genre</span><b>${esc(d.genres[0][0])}</b></div>` : ''}
  </div>`;
}

/* ---------- player ---------- */
function bars() { return document.querySelectorAll('.story-bars b'); }
function show(i) {
  const sl = document.querySelectorAll('.slide');
  if (!sl.length) return;
  P.i = Math.max(0, Math.min(sl.length - 1, i));
  sl.forEach((s, k) => s.classList.toggle('on', k === P.i));
  bars().forEach((b, k) => { b.style.width = k < P.i ? '100%' : '0%'; });
  P.before = 0; P.start = performance.now();
  const cur = sl[P.i];
  cur.querySelectorAll('[data-count]').forEach((el) => {
    const to = +el.dataset.count;
    if (reduced()) { el.textContent = fmtNum(to); return; }
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0 - 250) / 1200); el.textContent = fmtNum(to * (1 - (1 - Math.max(0, k)) ** 3)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  if (sl[P.i].dataset.kind === 'summary') confetti({ count: 120 });
}
function loop(t) {
  P.raf = requestAnimationFrame(loop);
  if (P.paused) return;
  const el = P.before + (t - P.start);
  const b = bars()[P.i];
  if (b) b.style.width = `${Math.min(100, (el / DUR) * 100)}%`;
  if (el >= DUR && P.i < P.n - 1) show(P.i + 1);
}
const pause = () => { if (!P.paused) { P.paused = true; P.before += performance.now() - P.start; } };
const resume = () => { if (P.paused) { P.paused = false; P.start = performance.now(); } };

export default {
  title: 'Recap',
  focus: true,
  render({ query }) {
    data = compute(query);
    const sl = data.books.length ? slides(data) : [['empty', `${A('<div class="eyebrow">Recap</div>', 0.1)}${A(`<h1 class="st-h">Nothing finished in ${esc(data.label)} yet</h1>`, 0.25)}${A('<p class="muted">Finish a book and come back — your story will be waiting.</p>', 0.5)}${A('<button class="btn btn-primary" data-act="wrClose">Back</button>', 0.7)}`]];
    P.n = sl.length;
    return `<div class="story" role="dialog" aria-label="${esc(data.label)} recap">
      <div class="story-frame" data-story>
        <div class="story-bars">${sl.map(() => '<i><b></b></i>').join('')}</div>
        <div class="story-top"><span class="story-brand">${icon('bookmark')} Quire</span><button class="icon-btn" data-act="wrClose" aria-label="Close">${icon('x')}</button></div>
        ${sl.map(([k, html], i) => `<section class="slide s-${k}" data-kind="${k}" data-i="${i}">${html}</section>`).join('')}
      </div>
    </div>`;
  },
  mount(root) {
    const frame = root.querySelector('[data-story]');
    if (!frame) return;
    show(0);
    cancelAnimationFrame(P.raf);
    P.paused = false;
    P.raf = requestAnimationFrame(loop);
    frame.addEventListener('pointerdown', (e) => { if (e.target.closest('button,a')) return; P.downAt = performance.now(); pause(); });
    frame.addEventListener('pointerup', (e) => {
      if (e.target.closest('button,a')) return;
      const quick = performance.now() - P.downAt < 260;
      resume();
      if (!quick) return;
      const r = frame.getBoundingClientRect();
      if (e.clientX - r.left < r.width / 3) show(P.i - 1); else if (P.i < P.n - 1) show(P.i + 1);
    });
    frame.addEventListener('pointercancel', resume);
    keyHandler = (e) => {
      if (e.key === 'ArrowRight') show(P.i + 1);
      else if (e.key === 'ArrowLeft') show(P.i - 1);
      else if (e.key === ' ') { e.preventDefault(); if (P.paused) resume(); else pause(); }
    };
    addEventListener('keydown', keyHandler);
  },
  unmount() { cancelAnimationFrame(P.raf); if (keyHandler) removeEventListener('keydown', keyHandler); keyHandler = null; },
};

/* ---------- shareable image ---------- */
function loadImg(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const img = new Image();
    let done = false;
    const fin = (v) => { if (!done) { done = true; res(v); } };
    img.crossOrigin = 'anonymous';
    img.onload = () => fin(img.naturalWidth > 12 ? img : null);
    img.onerror = () => fin(null);
    setTimeout(() => fin(null), 7000);
    img.src = src;
  });
}
function rr(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
function wrap(x, text, X, Y, maxW, lh, maxLines) {
  const words = String(text).split(' '); let line = '', lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (x.measureText(test).width > maxW && line) { x.fillText(line, X, Y); Y += lh; line = w; if (++lines >= maxLines - 1) break; } else line = test;
  }
  x.fillText(line, X, Y);
}
async function makeImage(d) {
  try { await Promise.all([document.fonts.load('400 140px "Instrument Serif"'), document.fonts.load('italic 400 140px "Instrument Serif"'), document.fonts.load('600 34px Geist')]); } catch (e) { /* fall back to system fonts */ }
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const x = c.getContext('2d');
  const col = (n, f) => cssVar(n) || f;
  const bg = col('--bg', '#000'), card = col('--card', '#111'), text = col('--text', '#fff'), muted = col('--muted', '#888'), accent = col('--accent', '#f0a45c'), border = col('--border', '#222');
  const serif = '"Instrument Serif", Georgia, serif', sans = 'Geist, "Segoe UI", sans-serif';
  x.fillStyle = bg; x.fillRect(0, 0, 1080, 1920);
  const g = x.createRadialGradient(540, 0, 50, 540, 0, 1100); g.addColorStop(0, `${accent}33`); g.addColorStop(1, `${accent}00`);
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1100);
  x.fillStyle = accent; x.font = `600 32px ${sans}`;
  x.fillText(`QUIRE  ·  ${d.m ? 'MY MONTH IN BOOKS' : 'MY YEAR IN BOOKS'}`, 90, 150);
  x.fillStyle = text; x.font = `400 150px ${serif}`;
  x.fillText(d.m ? d.monthName : d.y, 90, 310);
  x.fillStyle = accent; x.font = `italic 400 150px ${serif}`;
  x.fillText('in books', 90, 450);
  // covers
  const covers = d.books.slice(0, 8);
  const imgs = await Promise.all(covers.map((b) => loadImg(b.cover).then((im) => im || (b.coverAlt ? loadImg(b.coverAlt) : null))));
  const cw = 207, ch = 300, gap = 20, top = 510;
  covers.forEach((b, i) => {
    const X = 90 + (i % 4) * (cw + gap), Y = top + Math.floor(i / 4) * (ch + gap);
    x.save(); rr(x, X, Y, cw, ch, 10); x.clip();
    if (imgs[i]) {
      const im = imgs[i], s = Math.max(cw / im.naturalWidth, ch / im.naturalHeight);
      x.drawImage(im, X + (cw - im.naturalWidth * s) / 2, Y + (ch - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    } else {
      x.fillStyle = bookColor(b); x.fillRect(X, Y, cw, ch);
      x.fillStyle = '#fbf6ec'; x.font = `400 34px ${serif}`; wrap(x, b.title, X + 18, Y + 60, cw - 36, 38, 5);
    }
    x.restore();
  });
  // stats
  const sy = top + (covers.length > 4 ? 2 : 1) * (ch + gap) + 20;
  const stats = [[d.books.length, 'books'], [fmtNum(d.pages), 'pages'], [fmtNum(d.minutes / 60), 'hours'], [d.avg ? d.avg.toFixed(1) : '—', 'avg rating']];
  stats.forEach(([v, l], i) => {
    const X = 90 + (i % 2) * 465, Y = sy + Math.floor(i / 2) * 200;
    x.fillStyle = card; rr(x, X, Y, 435, 180, 28); x.fill();
    x.strokeStyle = border; x.lineWidth = 2; x.stroke();
    x.fillStyle = text; x.font = `400 96px ${serif}`; x.fillText(String(v), X + 34, Y + 104);
    x.fillStyle = muted; x.font = `500 30px ${sans}`; x.fillText(l, X + 36, Y + 150);
  });
  let ly = sy + 2 * 200 + 60;
  x.font = `500 34px ${sans}`;
  if (d.top) { x.fillStyle = muted; x.fillText('Favourite', 90, ly); x.fillStyle = text; x.font = `400 46px ${serif}`; wrap(x, d.top.b.title, 330, ly + 2, 660, 50, 2); ly += 90; x.font = `500 34px ${sans}`; }
  if (d.genres[0]) { x.fillStyle = muted; x.fillText('Top genre', 90, ly); x.fillStyle = text; x.font = `400 46px ${serif}`; x.fillText(d.genres[0][0], 330, ly + 2); }
  x.fillStyle = muted; x.font = `500 28px ${sans}`; x.fillText('made with Quire', 90, 1840);
  return c;
}
async function exportImage(share) {
  toast('Making your image…', 'image', 1500);
  let blob;
  try { const c = await makeImage(data); blob = await new Promise((r) => c.toBlob(r, 'image/png')); } catch (e) { toast('Could not create the image', 'alert'); return; }
  const name = `quire-${data.m || data.y}-recap.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'My reading recap' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast(share ? 'Sharing isn’t available here — image saved instead' : 'Image saved', 'download');
}

/** for checks: build the share image without downloading it */
export const recapImage = () => makeImage(data);

defineActions({
  wrClose() { if (history.length > 1) history.back(); else app.go('#/stats'); },
  wrReplay() { show(0); },
  wrSave() { exportImage(false); },
  wrShare() { exportImage(true); },
});
