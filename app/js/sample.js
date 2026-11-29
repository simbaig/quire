// A sample library of public-domain classics so the app can be explored before adding real books.
import { S, addBook, today, pad, addDays, daysBetween, ym, uid, save, ensureBingo, isAudio, total, tomb } from './store.js';
import { colorize } from './flows.js';

export async function loadSample(onCovers) {
  const T = today(), y = +T.slice(0, 4), m = +T.slice(5, 7);
  const D = (mm, dd) => { const mo = Math.min(mm, m); const dmax = mo === m ? Math.min(dd, +T.slice(8, 10)) : dd; return `${y}-${pad(mo)}-${pad(dmax)}`; };
  const P = y - 1;
  const items = [
    { title: 'Pride and Prejudice', author: 'Jane Austen', pages: 432, status: 'finished', start: D(1, 3), finish: D(1, 19), rating: 5, spice: 1, genres: ['Classics', 'Romance'], moods: ['funny', 'romantic', 'lighthearted'], pace: 'medium', favorite: true, source: 'Bought', price: 9.99, purchased: D(1, 2), review: 'Witty, warm and sharper than I remembered. Elizabeth is forever.', notes: [{ type: 'quote', text: 'I declare after all there is no enjoyment like reading!', page: '56' }] },
    { title: 'Frankenstein', author: 'Mary Shelley', pages: 280, status: 'finished', start: D(2, 1), finish: D(2, 14), rating: 4, genres: ['Classics', 'Horror'], moods: ['dark', 'reflective', 'tense'], pace: 'medium', notes: [{ type: 'quote', text: 'Beware; for I am fearless, and therefore powerful.', page: '187' }] },
    { title: 'Jane Eyre', author: 'Charlotte Brontë', pages: 532, status: 'finished', start: D(3, 2), finish: D(3, 28), rating: 4.5, genres: ['Classics', 'Romance'], moods: ['emotional', 'reflective', 'mysterious'], pace: 'slow', favorite: true, notes: [{ type: 'quote', text: 'I am no bird; and no net ensnares me.', page: '284' }] },
    { title: 'A Study in Scarlet', author: 'Arthur Conan Doyle', pages: 188, format: 'eBook', status: 'finished', start: D(4, 5), finish: D(4, 9), rating: 3.5, genres: ['Mystery', 'Classics'], series: 'Sherlock Holmes', seriesNo: '1', seriesTotal: '4', moods: ['mysterious', 'adventurous'], pace: 'fast' },
    { title: 'The Sign of the Four', author: 'Arthur Conan Doyle', pages: 160, format: 'eBook', status: 'finished', start: D(5, 1), finish: D(5, 6), rating: 4, genres: ['Mystery', 'Classics'], series: 'Sherlock Holmes', seriesNo: '2', seriesTotal: '4', moods: ['mysterious', 'adventurous'], pace: 'fast' },
    { title: 'The Secret Garden', author: 'Frances Hodgson Burnett', pages: 480, format: 'Audiobook', status: 'finished', start: D(6, 2), finish: D(6, 20), rating: 4.5, genres: ['Classics'], moods: ['hopeful', 'cozy', 'relaxing'], pace: 'slow' },
    { title: 'The Picture of Dorian Gray', author: 'Oscar Wilde', pages: 254, status: 'finished', start: D(7, 4), finish: D(7, 15), rating: 4.5, genres: ['Classics', 'Horror'], moods: ['dark', 'reflective'], pace: 'medium', notes: [{ type: 'thought', text: 'Lord Henry is the worst and I cannot look away.', page: '40' }] },
    { title: 'The Great Gatsby', author: 'F. Scott Fitzgerald', pages: 180, status: 'finished', start: D(8, 10), finish: D(8, 13), rating: 4, genres: ['Classics', 'Literary'], moods: ['reflective', 'sad'], pace: 'fast', notes: [{ type: 'quote', text: 'So we beat on, boats against the current, borne back ceaselessly into the past.', page: '180' }] },
    { title: 'The Hound of the Baskervilles', author: 'Arthur Conan Doyle', pages: 256, status: 'finished', start: D(9, 6), finish: D(9, 12), rating: 4.5, genres: ['Mystery', 'Classics'], series: 'Sherlock Holmes', seriesNo: '3', seriesTotal: '4', moods: ['mysterious', 'tense', 'dark'], pace: 'fast', source: 'Library', returned: true },
    { title: "Alice's Adventures in Wonderland", author: 'Lewis Carroll', pages: 200, status: 'finished', start: D(10, 1), finish: D(10, 4), rating: 3.5, genres: ['Fantasy', 'Classics'], moods: ['funny', 'adventurous', 'lighthearted'], pace: 'fast' },
    { title: 'Dracula', author: 'Bram Stoker', pages: 418, format: 'Hardcover', status: 'reading', start: D(11, 8), progress: 0, genres: ['Horror', 'Classics'], moods: ['dark', 'tense'], plannedMonth: ym(T), price: 14.99, purchased: D(11, 5), source: 'Bought', characters: [{ name: 'Jonathan Harker', note: 'solicitor, keeps a journal' }, { name: 'Mina Murray', note: 'the smartest person here' }] },
    { title: 'Persuasion', author: 'Jane Austen', pages: 249, format: 'eBook', status: 'reading', start: addDays(T, -6), progress: 0, genres: ['Classics', 'Romance'], moods: ['romantic', 'reflective'] },
    { title: 'Anna Karenina', author: 'Leo Tolstoy', pages: 864, status: 'paused', start: D(9, 20), progress: 310, genres: ['Classics', 'Literary'] },
    { title: 'Wuthering Heights', author: 'Emily Brontë', pages: 416, status: 'dnf', start: D(10, 10), progress: 120, dnfReason: 'Too bleak for this season — maybe next winter.', genres: ['Classics', 'Romance'] },
    { title: 'Little Women', author: 'Louisa May Alcott', pages: 759, status: 'tbr', genres: ['Classics'], source: 'Gift', owned: true },
    { title: 'The Count of Monte Cristo', author: 'Alexandre Dumas', pages: 1276, status: 'tbr', genres: ['Classics', 'Historical'], plannedMonth: ym(T), owned: true, price: 11.5, purchased: D(11, 14), source: 'Bought' },
    { title: 'Sense and Sensibility', author: 'Jane Austen', pages: 409, status: 'tbr', genres: ['Classics', 'Romance'], source: 'Library', dueDate: addDays(T, 4) },
    { title: 'The Valley of Fear', author: 'Arthur Conan Doyle', pages: 224, status: 'tbr', series: 'Sherlock Holmes', seriesNo: '4', seriesTotal: '4', genres: ['Mystery', 'Classics'], recommendedBy: 'Book club' },
    { title: 'Emma', author: 'Jane Austen', pages: 474, status: 'wishlist', price: 12.99, priority: 1, genres: ['Classics', 'Romance'] },
    { title: 'Middlemarch', author: 'George Eliot', pages: 880, status: 'wishlist', price: 15.5, priority: 2, genres: ['Classics', 'Literary'] },
    { title: 'The Wind in the Willows', author: 'Kenneth Grahame', pages: 240, status: 'wishlist', price: 8.99, priority: 3, genres: ['Classics', 'Fantasy'] },
    { title: 'Northanger Abbey', author: 'Jane Austen', pages: 251, status: 'finished', start: `${P}-10-02`, finish: `${P}-10-12`, rating: 4, genres: ['Classics', 'Romance'], moods: ['funny', 'lighthearted'], pace: 'fast' },
    { title: 'Great Expectations', author: 'Charles Dickens', pages: 505, status: 'finished', start: `${P}-11-01`, finish: `${P}-12-03`, rating: 4, genres: ['Classics', 'Literary'], moods: ['emotional', 'reflective'], pace: 'slow' },
  ];

  const added = [];
  for (const it of items.reverse()) {
    const target = it.status === 'reading' ? 0 : it.progress;
    const b = addBook({ ...it, progress: target || 0, sample: true, added: it.start || addDays(T, -Math.floor(Math.random() * 60)), notes: (it.notes || []).map((n) => ({ id: uid(), date: it.finish || T, ...n })) });
    added.push(b);
  }

  // reading sessions between start and finish (or today)
  const rnd = (a, z) => a + Math.random() * (z - a);
  for (const b of added) {
    if (!b.start || !['finished', 'reading', 'paused', 'dnf'].includes(b.status)) continue;
    const end = b.status === 'finished' ? b.finish : b.status === 'reading' ? T : addDays(b.start, 12);
    const span = Math.max(1, daysBetween(b.start, end) + 1);
    const goalUnits = b.status === 'reading' ? Math.round(total(b) * (b.title === 'Dracula' ? 0.56 : 0.35)) : b.status === 'finished' ? total(b) : +b.progress || 0;
    const days = [];
    for (let i = 0; i < span; i++) if (i === 0 || i === span - 1 || Math.random() < 0.7 || b.status === 'reading') days.push(addDays(b.start, i));
    let done = 0;
    days.forEach((d, i) => {
      const left = goalUnits - done;
      const units = i === days.length - 1 ? left : Math.max(1, Math.round((left / (days.length - i)) * rnd(0.6, 1.4)));
      if (units <= 0) return;
      const audio = isAudio(b);
      const mins = audio ? units : Math.round((units / rnd(32, 48)) * 60);
      S.sessions.push({ id: uid(), bookId: b.id, date: d, minutes: mins, pages: audio ? 0 : units, from: done, to: done + units, mood: Math.random() < 0.25 ? ['😍', '🤯', '🥹', '😱', '🔥'][(Math.random() * 5) | 0] : '', note: '', t: Date.now() - Math.random() * 1e6, audio, sample: true });
      done += units;
    });
    if (b.status === 'reading') b.progress = done;
  }

  // a few bingo squares
  const bg = ensureBingo(String(y));
  const fin = added.filter((b) => b.status === 'finished' && b.finish.startsWith(String(y)));
  [0, 6, 18, 24, 3].forEach((cell, i) => { if (fin[i]) bg.cells[cell] = fin[i].id; });
  save();

  // fetch real cover images in the background
  (async () => {
    await Promise.all(added.map(async (b) => {
      try {
        const r = await fetch(`https://openlibrary.org/search.json?title=${encodeURIComponent(b.title)}&author=${encodeURIComponent(b.author)}&limit=1&fields=cover_i`);
        const j = await r.json();
        const id = j.docs && j.docs[0] && j.docs[0].cover_i;
        if (id) { b.cover = `https://covers.openlibrary.org/b/id/${id}-L.jpg`; await colorize(b); }
      } catch (e) { /* offline: generated covers stay */ }
    }));
    save();
    onCovers && onCovers();
  })();
  return added.length;
}

export function removeSample() {
  const ids = new Set(S.books.filter((b) => b.sample).map((b) => b.id));
  for (const id of ids) tomb(id);
  for (const s of S.sessions) if (s.sample || ids.has(s.bookId)) tomb(s.id);
  S.books = S.books.filter((b) => !b.sample);
  S.sessions = S.sessions.filter((s) => !s.sample && !ids.has(s.bookId));
  for (const y of Object.keys(S.bingo)) for (const k of Object.keys(S.bingo[y].cells)) if (ids.has(S.bingo[y].cells[k])) { delete S.bingo[y].cells[k]; S.bingo[y].updated = Date.now(); }
  for (const sh of S.shelves) if (sh.books.some((id) => ids.has(id))) { sh.books = sh.books.filter((id) => !ids.has(id)); sh.updated = Date.now(); }
  save();
  return ids.size;
}
