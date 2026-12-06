// Quire — bring in your Kindle highlights. Every Kindle keeps them in documents/My Clippings.txt:
// plug the Kindle into a computer, copy that file and choose it here.
import { S, addBook, touch, uid, today, pad } from './store.js';
import { esc, openSheet, toast, plural, icon, coverHTML } from './ui.js';
import { app } from './core.js';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** "Added on Monday, March 3, 2025 9:41:12 PM" (US) or "Added on Monday, 3 March 2025 21:41:12" (UK). */
function parseDate(meta) {
  let m = meta.match(/added on \w+,?\s+([a-z]+)\s+(\d{1,2}),?\s+(\d{4})/i);
  if (m && MONTHS.includes(m[1].toLowerCase())) return `${m[3]}-${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}-${pad(+m[2])}`;
  m = meta.match(/added on \w+,?\s+(\d{1,2})\s+([a-z]+)\s+(\d{4})/i);
  if (m && MONTHS.includes(m[2].toLowerCase())) return `${m[3]}-${pad(MONTHS.indexOf(m[2].toLowerCase()) + 1)}-${pad(+m[1])}`;
  return '';
}

/** Every highlight and note in the file: { title, author, kind, page, loc, date, text }. Bookmarks are skipped. */
export function parseClippings(txt) {
  const out = [];
  for (const raw of String(txt).replace(/﻿/g, '').replace(/\r/g, '').split(/^==========\s*$/m)) {
    const lines = raw.split('\n');
    while (lines.length && !lines[0].trim()) lines.shift();
    if (lines.length < 2) continue;
    const head = lines[0].trim(), meta = lines[1].trim();
    if (!/^-\s/.test(meta)) continue;
    const text = lines.slice(2).join('\n').trim();
    if (!text) continue;
    const kind = /bookmark|lesezeichen|marcador|signet|segnalibro/i.test(meta) ? 'bookmark' : /\bnote\b|\bnotiz\b|\bnota\b/i.test(meta) ? 'note' : 'highlight';
    if (kind === 'bookmark') continue;
    // "Title (Author)": the author is the last part in brackets
    const m = head.match(/^(.*)\(([^()]*)\)\s*$/);
    const hasAuthor = !!(m && m[1].trim());
    out.push({
      title: (hasAuthor ? m[1] : head).trim(),
      author: hasAuthor ? m[2].trim() : '',
      kind,
      page: (meta.match(/\bpage\s+([\dIVXLCivxlc]+)/i) || [])[1] || '',
      loc: +((meta.match(/\blocation\s+(\d+)/i) || [])[1] || 0),
      date: parseDate(meta),
      text,
    });
  }
  return out;
}

const key = (t) => String(t || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').split(/[:—–]/)[0].replace(/[^\p{L}\p{N}]+/gu, '');
const flipName = (a) => { const m = String(a || '').match(/^([^,;]+),\s*([^,;]+)$/); return m ? `${m[2].trim()} ${m[1].trim()}` : String(a || ''); };

/** Clippings grouped by book, duplicates dropped, each matched to a book in your library if there is one. */
export function groupClippings(clips) {
  const g = new Map();
  for (const c of clips) {
    const k = key(c.title) || c.title;
    if (!g.has(k)) g.set(k, { k, title: c.title, author: c.author, items: [] });
    g.get(k).items.push(c);
  }
  for (const x of g.values()) {
    // a Kindle adds a new clipping each time a highlight is changed: keep the longest version
    const kept = [];
    for (const c of [...x.items].sort((a, b) => b.text.length - a.text.length)) if (!kept.some((k) => k.kind === c.kind && k.text.includes(c.text))) kept.push(c);
    x.items = kept.sort((a, b) => a.loc - b.loc || String(a.date).localeCompare(String(b.date)));
    const dates = x.items.map((c) => c.date).filter(Boolean).sort();
    x.first = dates[0] || ''; x.last = dates[dates.length - 1] || '';
    x.match = S.books.find((b) => key(b.title) === x.k)
      || S.books.find((b) => { const bk = key(b.title); return bk.length >= 8 && x.k.length >= 8 && (bk.startsWith(x.k) || x.k.startsWith(bk)); }) || null;
  }
  return [...g.values()];
}

/** Put the clippings into each book's quote journal. Returns how many were added, to how many books. */
export function applyClippings(groups, { addNew = true, status = 'finished' } = {}) {
  let added = 0, books = 0, created = 0;
  for (const g of groups) {
    let b = g.match;
    if (!b) {
      if (!addNew) continue;
      const data = { title: g.title, author: flipName(g.author), status, format: 'eBook' };
      if (status === 'finished') { data.finish = g.last || ''; data.start = g.first || g.last || ''; } else if (status === 'reading') data.start = g.first || today();
      b = addBook(data);
      created++;
    }
    b.notes = Array.isArray(b.notes) ? b.notes : [];
    const have = new Set(b.notes.map((n) => String(n.text || '').trim()));
    let n = 0;
    for (const c of g.items) {
      if (have.has(c.text)) continue;
      b.notes.push({ id: uid(), type: c.kind === 'note' ? 'thought' : 'quote', text: c.text, page: c.page, date: c.date || today(), kindle: true });
      have.add(c.text);
      n++;
    }
    if (n) { touch(b); added += n; books++; }
  }
  return { added, books, created };
}

/** Read the file, show what's in it, and import on OK. */
export async function importClippings(file) {
  let txt = '';
  try { txt = await file.text(); } catch (e) { toast("Couldn't read that file", 'alert'); return; }
  const clips = parseClippings(txt);
  if (!clips.length) { toast('No highlights found. Choose the “My Clippings.txt” file from your Kindle’s documents folder.', 'alert', 6000); return; }
  const groups = groupClippings(clips);
  const kept = groups.flatMap((g) => g.items); // edited highlights counted once
  const nH = kept.filter((c) => c.kind === 'highlight').length, nN = kept.length - nH;
  const fresh = groups.filter((g) => !g.match);
  openSheet({
    title: 'Kindle highlights',
    body: `<p class="muted sm">Found <b>${plural(nH, 'highlight')}</b>${nN ? ` and <b>${plural(nN, 'note')}</b>` : ''} from <b>${plural(groups.length, 'book')}</b>. They go into each book's quote journal. Any you already have are skipped.</p>
      <div class="kc-list">${groups.map((g) => `<div class="kc-row"><span class="kc-ic">${g.match ? coverHTML(g.match, 'xxs') : icon('plus')}</span><span class="grow"><b>${esc(g.match ? g.match.title : g.title)}</b><small class="muted d-block">${plural(g.items.length, 'clipping')} · ${g.match ? 'in your library' : 'not in your library yet'}</small></span></div>`).join('')}</div>
      ${fresh.length ? `<label class="field check mt"><input type="checkbox" data-k="addnew" checked> Add the ${plural(fresh.length, 'book')} not in your library</label>
        <label class="field mt-s">Add them as<select class="input" data-k="status"><option value="finished">Finished</option><option value="reading">Reading</option><option value="tbr">Up next</option></select></label>` : ''}
      <div class="row gap end mt"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-k="go">${icon('upload')} Import</button></div>`,
    onMount(el, api) {
      el.querySelector('[data-k="go"]').onclick = () => {
        const box = el.querySelector('[data-k="addnew"]'), st = el.querySelector('[data-k="status"]');
        const r = applyClippings(groups, { addNew: box ? box.checked : false, status: st ? st.value : 'finished' });
        api.close();
        toast(r.added ? `Imported ${plural(r.added, 'clipping')} into ${plural(r.books, 'book')}` : 'Nothing new to import. You have them all.', r.added ? 'quote' : 'check', 4200);
        if (r.added) app.go('#/planner/journal'); else app.refresh();
      };
    },
  });
}
