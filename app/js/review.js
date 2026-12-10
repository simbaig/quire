// Quire — daily highlight review: a few of your saved quotes and highlights come back each day, as cards you swipe.
// Each quote remembers when it should come back (n.rv = { box, due }), so it travels and syncs with its book.
import { S, today, addDays, touch, touchSettings } from './store.js';
import { openSheet, icon, esc, toast, confetti, strHash } from './ui.js';
import { app, defineActions } from './core.js';
import { hlColor } from './highlights.js';

const PER_DAY = 5;
// days until a quote comes back, by how many times you've seen it (more if you ask to see it less)
const GAP = [3, 7, 21, 45, 90, 180, 365];

const pool = () => S.books.flatMap((b) => (b.notes || []).filter((n) => n.type === 'quote' && n.text).map((n) => ({ n, b })));
/** Today's cards: quotes that are due, the ones seen before first, then new ones in a daily mix. Empty once today's are done. */
export function todaysHighlights() {
  if (S.settings.hlDay === today()) return [];
  const t = today();
  const due = pool().filter(({ n }) => !n.rv || n.rv.due <= t);
  const seen = due.filter(({ n }) => n.rv).sort((a, c) => a.n.rv.due.localeCompare(c.n.rv.due));
  const fresh = due.filter(({ n }) => !n.rv).sort((a, c) => strHash(a.n.id + t) - strHash(c.n.id + t));
  return [...seen, ...fresh].slice(0, PER_DAY);
}
export const highlightCount = () => pool().length;

export function reviewHighlights() {
  const deck = todaysHighlights();
  if (!deck.length) { toast(pool().length ? 'You’ve seen today’s highlights. More tomorrow.' : 'Save quotes or highlights and they come back here', 'quote', 3200); return; }
  let i = 0, onKey = null;
  openSheet({
    title: 'Today’s highlights', cls: 'flash hl-review',
    body: '<div class="fc-prog"><i data-k="bar"></i></div><div class="hr-stage" data-k="stage"></div>',
    onMount(el, api) {
      const stage = el.querySelector('[data-k="stage"]'), bar = el.querySelector('[data-k="bar"]');
      const finish = () => {
        S.settings.hlDay = today(); touchSettings();
        stage.innerHTML = `<div class="fc-done"><div class="fc-score">${deck.length}<small> today</small></div><p class="muted">That’s today’s highlights. A few more come back tomorrow.</p><button class="btn btn-primary" data-close>Done</button></div>`;
        if (deck.length >= 3) confetti({ count: 60 });
      };
      const card = () => {
        bar.style.width = `${(i / deck.length) * 100}%`;
        if (i >= deck.length) { finish(); return; }
        const { n, b } = deck[i];
        stage.innerHTML = `<article class="hr-card" style="--hl:${hlColor(n)}" data-k="card">
            <span class="fc-n">${i + 1} / ${deck.length}</span>
            <blockquote class="hr-q">${esc(n.text)}</blockquote>
            ${n.note ? `<p class="hr-note">${esc(n.note)}</p>` : ''}
            <a class="hr-src" href="#/book/${b.id}" data-close>${esc(b.title)}${n.page ? `, p. ${esc(n.page)}` : ''}</a>
          </article>
          <div class="hr-acts">
            <button class="btn" data-k="less" data-tip="Show it less often">Less often <kbd>↓</kbd></button>
            <button class="icon-btn hr-fav ${n.fav ? 'on' : ''}" data-k="fav" aria-label="${n.fav ? 'Unfavourite' : 'Favourite'}" aria-pressed="${!!n.fav}">${icon('heart')}</button>
            <button class="btn btn-primary" data-k="next">Next <kbd>→</kbd></button>
          </div>
          <p class="muted xs center-text show-touch">Swipe the card for the next one</p>`;
        swipe(stage.querySelector('[data-k="card"]'));
      };
      const next = (less) => {
        if (i >= deck.length) return;
        const { n, b } = deck[i];
        const box = Math.min(GAP.length - 1, ((n.rv && n.rv.box) || 0) + (less ? 3 : 1));
        n.rv = { box, due: addDays(today(), GAP[box]) };
        touch(b);
        const c = stage.querySelector('[data-k="card"]');
        if (c && !c.classList.contains('gone')) { c.classList.add('gone'); setTimeout(() => { i++; card(); }, 180); } else { i++; card(); }
      };
      const fav = () => {
        if (i >= deck.length) return;
        const { n, b } = deck[i];
        n.fav = !n.fav; touch(b);
        const f = stage.querySelector('[data-k="fav"]');
        f.classList.toggle('on', n.fav); f.setAttribute('aria-pressed', String(n.fav));
        if (n.fav && navigator.vibrate) navigator.vibrate(10);
      };
      // drag the card sideways past a third of its width for the next one
      const swipe = (c) => {
        if (!c) return;
        let x0 = null, y0 = 0, dx = 0;
        c.addEventListener('pointerdown', (e) => { if (e.target.closest('a')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; c.style.transition = 'none'; });
        c.addEventListener('pointermove', (e) => {
          if (x0 == null) return;
          dx = e.clientX - x0;
          if (Math.abs(dx) < Math.abs(e.clientY - y0)) return;
          c.style.transform = `translateX(${dx}px) rotate(${dx / 24}deg)`;
        });
        const end = () => {
          if (x0 == null) return;
          x0 = null; c.style.transition = '';
          if (Math.abs(dx) > c.offsetWidth / 3) { c.style.transform = `translateX(${dx > 0 ? 120 : -120}%) rotate(${dx > 0 ? 12 : -12}deg)`; c.classList.add('gone'); setTimeout(() => next(false), 160); }
          else c.style.transform = '';
        };
        c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
      };
      stage.addEventListener('click', (e) => {
        const k = e.target.closest('[data-k]'); if (!k) return;
        if (k.dataset.k === 'next') next(false); else if (k.dataset.k === 'less') next(true); else if (k.dataset.k === 'fav') fav();
      });
      onKey = (e) => {
        if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (i >= deck.length) api.close(); else next(false); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); next(true); }
        else if (e.key === 'f' || e.key === 'F') fav();
      };
      document.addEventListener('keydown', onKey);
      card();
    },
    onClose() { if (onKey) document.removeEventListener('keydown', onKey); app.refresh(); },
  });
}

defineActions({ hlReview() { reviewHighlights(); } });
