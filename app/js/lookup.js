// Quire — look something up while reading: a dictionary for words, Wikipedia for people, places and
// everything else. Words you save go to your vocabulary, where flashcards help them stick.
import { uid, today, touch } from './store.js';
import { icon, esc, openSheet, toast } from './ui.js';

const DICT = (w) => `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`;
const WIKI = (lang, t) => `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t.replace(/ /g, '_'))}`;
const WIKI_SEARCH = (lang, q) => `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&origin=*&srsearch=${encodeURIComponent(q)}`;
const cache = new Map();

function getJSON(url) {
  if (cache.has(url)) return cache.get(url);
  const p = fetch(url, { headers: { Accept: 'application/json' } }).then((r) => {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}

/** One word: letters, apostrophes and hyphens. */
export const isWord = (s) => /^\p{L}[\p{L}'’-]{0,39}$/u.test(s);
/** A selection without the punctuation at either end. */
export const cleanTerm = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').slice(0, 120);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The sentence with the word marked. */
export const markWord = (text, word) => String(text || '').split(new RegExp(`(${reEsc(word)})`, 'gi')).map((p, i) => (i % 2 ? `<mark>${esc(p)}</mark>` : esc(p))).join('');

/** Plain forms to try when the word as written isn't in the dictionary (plurals, past tenses). */
function baseForms(w) {
  const f = [];
  if (/['’]s$/.test(w)) f.push(w.slice(0, -2));
  if (/ies$/.test(w)) f.push(w.replace(/ies$/, 'y'));
  else if (/(ch|sh|x|ss)es$/.test(w)) f.push(w.slice(0, -2));
  else if (/s$/.test(w) && !/ss$/.test(w)) f.push(w.slice(0, -1));
  if (/ied$/.test(w)) f.push(w.replace(/ied$/, 'y'));
  else if (/ed$/.test(w)) f.push(w.slice(0, -1), w.slice(0, -2));
  if (/ing$/.test(w)) f.push(`${w.slice(0, -3)}e`, w.slice(0, -3));
  return [...new Set(f)].filter((x) => x.length > 1 && x !== w).slice(0, 3);
}

/** A word's pronunciation and meanings (English). null when the dictionary doesn't know it. */
export async function define(word) {
  const w = word.toLowerCase().replace(/’/g, "'");
  let data = await getJSON(DICT(w));
  if (!data) for (const base of baseForms(w)) { data = await getJSON(DICT(base)); if (data) break; }
  if (!Array.isArray(data) || !data.length) return null;
  const e = data[0];
  const phon = e.phonetic || (e.phonetics || []).map((p) => p.text).find(Boolean) || '';
  const audio = data.flatMap((x) => x.phonetics || []).map((p) => p.audio).find(Boolean) || '';
  const seen = new Set();
  const meanings = [];
  for (const m of data.flatMap((x) => x.meanings || [])) {
    if (seen.has(m.partOfSpeech) || meanings.length >= 4) continue;
    seen.add(m.partOfSpeech);
    meanings.push({ pos: m.partOfSpeech || '', defs: (m.definitions || []).slice(0, 3).map((d) => ({ def: d.definition || '', ex: d.example || '' })) });
  }
  return { word: e.word || w, phon, audio, meanings };
}

/** A short Wikipedia summary, searching when the exact title doesn't exist. */
export async function wiki(term, lang = 'en') {
  const L = /^[a-z]{2,3}$/.test(lang) ? lang : 'en';
  let s = await getJSON(WIKI(L, term));
  if (!s || !s.title) {
    const q = await getJSON(WIKI_SEARCH(L, term));
    const hit = q && q.query && q.query.search && q.query.search[0];
    if (!hit) return null;
    s = await getJSON(WIKI(L, hit.title));
    if (!s) return null;
  }
  return {
    title: s.title || term,
    desc: s.description || '',
    extract: s.type === 'disambiguation' ? `“${term}” can mean several things. Open Wikipedia to pick the one you mean.` : (s.extract || ''),
    thumb: (s.thumbnail && s.thumbnail.source) || '',
    url: (s.content_urls && s.content_urls.desktop && s.content_urls.desktop.page) || '',
  };
}

/** Keep a word with the book it came from. Returns false when it's already saved. */
export function saveWord(book, d, { context = '', page = '' } = {}) {
  if (!book || !d) return false;
  book.words = Array.isArray(book.words) ? book.words : [];
  const key = d.word.toLowerCase();
  if (book.words.some((w) => String(w.word).toLowerCase() === key)) return false;
  const m = d.meanings[0] || { pos: '', defs: [] };
  book.words.push({ id: uid(), word: d.word, phon: d.phon || '', pos: m.pos || '', def: (m.defs[0] && m.defs[0].def) || '', ctx: String(context || '').slice(0, 300), page: String(page || ''), date: today(), box: 0, due: today() });
  touch(book);
  return true;
}

export function sayWord(word, lang = 'en') {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = lang;
    speechSynthesis.speak(u);
  } catch (e) { /* no voices */ }
}

/** The look-up sheet. context = the sentence the word was in; book/page = where it came from. */
export function openLookup(text, { lang = 'en', context = '', book = null, page = '' } = {}) {
  const term = cleanTerm(text);
  if (!term) return;
  const L = String(lang || 'en').toLowerCase().split(/[-_]/)[0] || 'en';
  const word = isWord(term);
  let tab = word && L === 'en' ? 'dict' : 'wiki', seq = 0, found = null;
  const offline = () => `<p class="muted">${navigator.onLine === false ? "You're offline. Looking things up needs the internet." : "Couldn't reach it just now. Try again in a moment."}</p>`;

  async function dictHTML() {
    if (L !== 'en') return `<p class="muted">The dictionary is English only.</p><a class="btn sm" href="https://${L}.wiktionary.org/wiki/${encodeURIComponent(term)}" target="_blank" rel="noopener">Look it up on Wiktionary ↗</a>`;
    if (!word) return '<p class="muted">The dictionary looks up single words. Wikipedia is better for names and phrases.</p><button class="btn sm" data-k="towiki">Try Wikipedia</button>';
    const d = await define(term);
    if (!d) return `<p class="muted">No definition found for “${esc(term)}”.</p><button class="btn sm" data-k="towiki">Try Wikipedia</button>`;
    found = d;
    const saved = book && (book.words || []).some((w) => String(w.word).toLowerCase() === d.word.toLowerCase());
    return `<div class="lk-head"><b class="lk-word">${esc(d.word)}</b>${d.phon ? `<span class="lk-phon">${esc(d.phon)}</span>` : ''}<button class="icon-btn sm" data-k="say" aria-label="Hear it" data-tip="Hear it">${icon('sound')}</button></div>
      ${context ? `<p class="lk-ctx">“${markWord(context, term)}”</p>` : ''}
      ${d.meanings.map((m) => `<div class="lk-m"><div class="eyebrow">${esc(m.pos)}</div><ol>${m.defs.map((x) => `<li>${esc(x.def)}${x.ex ? `<div class="lk-ex">“${esc(x.ex)}”</div>` : ''}</li>`).join('')}</ol></div>`).join('')}
      <div class="row gap-s wrap mt">${book ? `<button class="btn sm ${saved ? '' : 'btn-primary'}" data-k="save" ${saved ? 'disabled' : ''}>${icon(saved ? 'check' : 'star')} ${saved ? 'In your vocabulary' : 'Save to vocabulary'}</button>` : ''}<a class="btn sm btn-ghost" href="https://en.wiktionary.org/wiki/${encodeURIComponent(d.word)}" target="_blank" rel="noopener">Wiktionary ↗</a></div>`;
  }
  async function wikiHTML() {
    const w = await wiki(term, L);
    if (!w) return `<p class="muted">Nothing on Wikipedia for “${esc(term)}”.</p>`;
    return `<div class="lk-wiki">${w.thumb ? `<img src="${esc(w.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<div><b class="lk-word">${esc(w.title)}</b>${w.desc ? `<div class="muted sm">${esc(w.desc)}</div>` : ''}</div></div>
      <p class="lk-extract">${esc(w.extract)}</p>
      ${w.url && /^https:\/\//.test(w.url) ? `<a class="btn sm btn-ghost" href="${esc(w.url)}" target="_blank" rel="noopener">Read on Wikipedia ↗</a>` : ''}`;
  }

  openSheet({
    title: esc(term.length > 42 ? `${term.slice(0, 42)}…` : term), cls: 'lookup',
    body: `<div class="seg sm lk-tabs" data-k="tabs"><button data-t="dict">${icon('bookOpen')} Dictionary</button><button data-t="wiki">${icon('globe')} Wikipedia</button></div><div class="lk-body" data-k="body"></div>`,
    onMount(el) {
      const body = el.querySelector('[data-k="body"]');
      const show = async (t) => {
        tab = t;
        const my = ++seq;
        el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x.dataset.t === t));
        body.innerHTML = '<div class="lk-load"><div class="spinner"></div></div>';
        let html;
        try { html = t === 'dict' ? await dictHTML() : await wikiHTML(); } catch (e) { html = offline(); }
        if (my === seq) body.innerHTML = html;
      };
      el.querySelector('[data-k="tabs"]').addEventListener('click', (e) => { const x = e.target.closest('[data-t]'); if (x && x.dataset.t !== tab) show(x.dataset.t); });
      body.addEventListener('click', (e) => {
        const k = e.target.closest('[data-k]');
        if (!k) return;
        if (k.dataset.k === 'towiki') show('wiki');
        else if (k.dataset.k === 'say' && found) {
          if (found.audio) new Audio(found.audio).play().catch(() => sayWord(found.word));
          else sayWord(found.word);
        } else if (k.dataset.k === 'save' && found) {
          saveWord(book, found, { context, page });
          k.disabled = true; k.classList.remove('btn-primary'); k.innerHTML = `${icon('check')} In your vocabulary`;
          toast('Saved to your vocabulary', 'star', 1800);
        }
      });
      show(tab);
    },
  });
}
