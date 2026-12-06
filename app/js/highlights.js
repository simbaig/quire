// Quire — highlights and notes from the reader: their colours, the note sheet, and Markdown export.
// Highlights live in the book's quote journal (b.notes, type 'quote'), so they show up everywhere quotes do.
import { esc, openSheet, toast, download, icon, plural } from './ui.js';
import { touch } from './store.js';

export const HL = { yellow: '#f6c945', green: '#6fcf7c', blue: '#5aa9ff', pink: '#ff6f9c' };
export const hlColor = (n) => HL[(n && n.color) || 'yellow'] || HL.yellow;
export const clip = (s, n) => { s = String(s || ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/** Add, change or remove the note on a highlight. */
export function editNote(b, n, onDone) {
  openSheet({
    title: n.note ? 'Edit note' : 'Add a note', cls: 'small',
    body: `<blockquote class="hl-quote" style="--hl:${hlColor(n)}">${esc(clip(n.text, 420))}</blockquote>
      <textarea class="input" rows="4" data-k="note" placeholder="What does this make you think?">${esc(n.note || '')}</textarea>
      <div class="row gap end mt"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-k="ok">Save note</button></div>`,
    onMount(el, api) {
      const ta = el.querySelector('[data-k="note"]'), ok = el.querySelector('[data-k="ok"]');
      setTimeout(() => ta.focus(), 320);
      ok.onclick = () => { n.note = ta.value.trim(); touch(b); api.close(); toast(n.note ? 'Note saved' : 'Note removed', 'edit', 1600); if (onDone) onDone(n); };
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ok.click(); });
    },
  });
}

/** Notes in reading order: by page, then by date. */
export const sortNotes = (list) => [...list].sort((a, b) => (parseInt(a.page, 10) || 1e9) - (parseInt(b.page, 10) || 1e9) || String(a.date || '').localeCompare(String(b.date || '')));

/** A book's highlights, quotes, thoughts, review and words as Markdown. */
export function notesMarkdown(b) {
  const L = [`# ${b.title}`];
  if (b.author) L.push(`*${b.author}*`);
  L.push('');
  const notes = sortNotes(b.notes || []);
  const quotes = notes.filter((n) => n.type === 'quote'), thoughts = notes.filter((n) => n.type !== 'quote');
  if (quotes.length) {
    L.push('## Highlights & quotes', '');
    for (const n of quotes) {
      for (const line of String(n.text).split(/\n+/)) L.push(`> ${line}`);
      const meta = [n.page ? `p. ${n.page}` : '', n.chapter || ''].filter(Boolean).join(' · ');
      if (meta) L.push(`> — ${meta}`);
      if (n.note) L.push('', `**Note:** ${n.note}`);
      L.push('');
    }
  }
  if (thoughts.length) { L.push('## Thoughts', ''); for (const n of thoughts) L.push(`- ${n.text}${n.page ? ` *(p. ${n.page})*` : ''}`); L.push(''); }
  if (b.review) L.push('## My review', '', b.review, '');
  const words = b.words || [];
  if (words.length) { L.push('## Words', ''); for (const w of words) L.push(`- **${w.word}**${w.def ? ` — ${w.def}` : ''}`); L.push(''); }
  return L.join('\n');
}

export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* try the old way */ }
  const ta = document.createElement('textarea');
  ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  if (!ok) toast("Couldn't copy here", 'alert');
  return ok;
}
const slug = (s) => String(s || 'book').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'book';

export function exportNotes(b) {
  const md = notesMarkdown(b);
  const n = (b.notes || []).length + (b.words || []).length + (b.review ? 1 : 0);
  openSheet({
    title: 'Export notes', cls: 'small',
    body: `<p class="muted sm">${plural(n, 'entry', 'entries')} from <b>${esc(b.title)}</b> as Markdown. It pastes cleanly into Notion, Obsidian, Google Docs and most notes apps.</p>
      <pre class="md-preview">${esc(md.length > 1600 ? `${md.slice(0, 1600)}\n…` : md)}</pre>
      <div class="row gap end mt"><button class="btn" data-k="dl">${icon('download')} Download .md</button><button class="btn btn-primary" data-k="copy">${icon('copy')} Copy</button></div>`,
    onMount(el, api) {
      el.querySelector('[data-k="copy"]').onclick = async () => { if (await copyText(md)) { toast('Copied as Markdown', 'check'); api.close(); } };
      el.querySelector('[data-k="dl"]').onclick = () => { download(`${slug(b.title)}-notes.md`, md, 'text/markdown'); toast('Downloaded', 'download'); api.close(); };
    },
  });
}
