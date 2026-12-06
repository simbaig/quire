// Quire — vocabulary: the words you looked up while reading, with flashcards so they stick.
// Words live with the book they came from (b.words), so they sync and travel with it.
import { S, today, addDays, touch, getBook } from '../store.js';
import { icon, esc, plural, openSheet, toast, confetti, emptyState } from '../ui.js';
import { app, defineActions } from '../core.js';
import { markWord, sayWord } from '../lookup.js';

// days until a word comes back, by how many times in a row you knew it (Leitner boxes)
const GAP = [1, 1, 3, 7, 14, 30];

export const allWords = () => S.books.flatMap((b) => (b.words || []).map((w) => ({ w, b })));
export const dueWords = () => allWords().filter(({ w }) => !w.due || w.due <= today());

let filter = '';
const dots = (n) => `<span class="vw-box" title="Knew it ${n || 0} of 5 times in a row">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= (n || 0) ? 'on' : ''}"></i>`).join('')}</span>`;

export function vocabPage(back) {
  const items = allWords().sort((a, c) => String(c.w.date || '').localeCompare(String(a.w.date || '')));
  if (filter && !items.some(({ b }) => b.id === filter)) filter = '';
  const books = [...new Map(items.map(({ b }) => [b.id, b])).values()];
  const shown = filter ? items.filter(({ b }) => b.id === filter) : items;
  const due = dueWords().length, known = items.filter(({ w }) => (w.box || 0) >= 4).length;
  return `<div class="page vocab">
    ${back('Vocabulary', 'Words from your books')}
    ${items.length ? `
    <section class="vocab-top card rise" style="--i:1">
      <div class="vt-stats"><span><b data-count="${items.length}">0</b><small>${items.length === 1 ? 'word' : 'words'}</small></span><span><b data-count="${due}">0</b><small>to review</small></span><span><b data-count="${known}">0</b><small>known well</small></span></div>
      <button class="btn ${due ? 'btn-primary' : ''}" data-act="vReview" ${due ? '' : 'data-all="1"'}>${icon('repeat')} ${due ? `Review ${plural(due, 'word')}` : 'Practise anyway'}</button>
    </section>
    ${books.length > 1 ? `<div class="chips scroll mt rise" style="--i:2"><button class="chip ${!filter ? 'on' : ''}" data-act="vFilter" data-id="">All books</button>${books.map((b) => `<button class="chip ${filter === b.id ? 'on' : ''}" data-act="vFilter" data-id="${b.id}">${esc(b.title)}</button>`).join('')}</div>` : ''}
    <div class="vocab-list mt">${shown.map(({ w, b }, i) => `<article class="vw card rise" style="--i:${3 + Math.min(i, 12)}">
      <div class="vw-h"><b class="vw-word">${esc(w.word)}</b>${w.phon ? `<span class="vw-phon">${esc(w.phon)}</span>` : ''}<button class="icon-btn sm" data-act="vSay" data-w="${esc(w.word)}" aria-label="Hear ${esc(w.word)}">${icon('sound')}</button><span class="grow"></span>${dots(w.box)}<button class="icon-btn sm" data-act="vDel" data-b="${b.id}" data-id="${w.id}" aria-label="Remove ${esc(w.word)}">${icon('x')}</button></div>
      ${w.pos ? `<div class="eyebrow">${esc(w.pos)}</div>` : ''}
      ${w.def ? `<p class="vw-def">${esc(w.def)}</p>` : ''}
      ${w.ctx ? `<p class="vw-ctx">“${markWord(w.ctx, w.word)}”</p>` : ''}
      <a class="vw-src" href="#/book/${b.id}">${esc(b.title)}${w.page ? `, p. ${esc(w.page)}` : ''}</a>
    </article>`).join('')}</div>` : emptyState('bookOpen', 'No words yet', 'Reading an ebook in Quire? Select a word, tap <b>Look up</b>, then <b>Save to vocabulary</b>. Your words collect here, with flashcards to help them stick.', '')}
  </div>`;
}

/** Flashcards: the word (and the sentence it was in), then its meaning. "Knew it" spaces it out; "Again" brings it back tomorrow. */
function review(all) {
  const deck = (all ? allWords() : dueWords()).sort(() => Math.random() - 0.5).slice(0, 20);
  if (!deck.length) { toast('Nothing to review yet', 'check'); return; }
  let i = 0, knew = 0, flipped = false, onKey = null;
  openSheet({
    title: 'Flashcards', cls: 'flash',
    body: '<div class="fc-prog"><i data-k="bar"></i></div><div class="fc-stage" data-k="stage"></div>',
    onMount(el, api) {
      const stage = el.querySelector('[data-k="stage"]'), bar = el.querySelector('[data-k="bar"]');
      const card = () => {
        bar.style.width = `${(i / deck.length) * 100}%`;
        if (i >= deck.length) {
          stage.innerHTML = `<div class="fc-done"><div class="fc-score">${knew}<small>/${deck.length}</small></div><p class="muted">${knew === deck.length ? 'Every single one. Brilliant.' : knew ? 'Nice work. The ones you missed come back tomorrow.' : "They'll come back tomorrow. You'll get them."}</p><button class="btn btn-primary" data-close>Done</button></div>`;
          if (knew === deck.length) confetti({ count: 90 });
          return;
        }
        flipped = false;
        const { w, b } = deck[i];
        stage.innerHTML = `<button class="fc-card" data-k="flip" aria-label="Show the meaning">
            <span class="fc-n">${i + 1} / ${deck.length}</span>
            <b class="fc-word">${esc(w.word)}</b>
            ${w.ctx ? `<span class="fc-ctx">“${markWord(w.ctx, w.word)}”</span>` : ''}
            <span class="fc-back" hidden>${w.phon ? `<span class="vw-phon">${esc(w.phon)}</span>` : ''}${w.pos ? `<span class="eyebrow">${esc(w.pos)}</span>` : ''}<span class="fc-def">${esc(w.def || 'No meaning was saved for this word.')}</span></span>
            <small class="fc-src">${esc(b.title)}</small>
          </button>
          <div class="fc-actions" data-k="acts"><button class="btn btn-primary" data-k="flip">Show meaning <kbd>Space</kbd></button></div>`;
      };
      const flip = () => {
        if (flipped || i >= deck.length) return;
        flipped = true;
        stage.querySelector('.fc-card').classList.add('flipped');
        stage.querySelector('.fc-back').hidden = false;
        stage.querySelector('[data-k="acts"]').innerHTML = '<button class="btn" data-k="again">Again <kbd>1</kbd></button><button class="btn btn-primary" data-k="good">Knew it <kbd>2</kbd></button>';
      };
      const grade = (ok) => {
        if (!flipped || i >= deck.length) return;
        const { w, b } = deck[i];
        w.box = ok ? Math.min(5, (w.box || 0) + 1) : 0;
        w.due = addDays(today(), GAP[w.box] || 1);
        w.seen = (w.seen || 0) + 1;
        touch(b);
        if (ok) knew++;
        i++;
        card();
      };
      stage.addEventListener('click', (e) => {
        const k = e.target.closest('[data-k]');
        if (!k) return;
        if (k.dataset.k === 'flip') flip(); else if (k.dataset.k === 'again') grade(false); else if (k.dataset.k === 'good') grade(true);
      });
      onKey = (e) => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (i >= deck.length) api.close(); else flip(); }
        else if (e.key === '1') grade(false);
        else if (e.key === '2') grade(true);
      };
      document.addEventListener('keydown', onKey);
      card();
    },
    onClose() { if (onKey) document.removeEventListener('keydown', onKey); app.refresh(); },
  });
}

defineActions({
  vReview(el) { review(!!el.dataset.all); },
  vFilter(el) { filter = el.dataset.id || ''; app.refresh(); },
  vSay(el) { sayWord(el.dataset.w); },
  vDel(el) {
    const b = getBook(el.dataset.b);
    const w = b && (b.words || []).find((x) => x.id === el.dataset.id);
    if (!w) return;
    b.words = b.words.filter((x) => x !== w);
    touch(b);
    toast(`Removed “${esc(w.word)}”`, 'x', 1600);
    app.refresh();
  },
});
