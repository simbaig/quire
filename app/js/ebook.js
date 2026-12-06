// Quire — ebooks: open any supported file with foliate-js, read its details, add it to the library.
import { S, addBook, findDuplicate, touch, normKey } from './store.js';
import { searchBooks } from './api.js';
import { putFile, formatOf, isEbookName, keepFiles, listFolder } from './files.js';

const FOLIATE = new URL('../vendor/foliate-js/view.js', import.meta.url).href;
let foliate = null;
/** Load the reader engine (registers <foliate-view>). */
export const loadFoliate = () => (foliate ||= import(FOLIATE));

export const isText = (file) => /\.txt$/i.test(file.name || '') || file.type === 'text/plain';

/* ---------------- plain text as a book ---------------- */
const escHTML = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const HEADING = /^(chapter|part|book|prologue|epilogue|preface|introduction|letter|act|canto|section)\b[\s\S]{0,70}$|^[IVXLC]+\.?$|^[0-9]{1,3}\.?$/i;

async function decodeText(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if ((text.match(/�/g) || []).length > 20) text = new TextDecoder('windows-1252').decode(buf);
  return text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

/** A foliate "book" made from a .txt file: paragraphs split into sections at chapter headings. */
export async function makeTextBook(file) {
  const text = await decodeText(file);
  const blank = (text.match(/\n\s*\n/g) || []).length;
  const raw = blank > 10 ? text.split(/\n\s*\n+/) : text.split('\n');
  const paras = raw.map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  // a short first line is usually the title, and a "by …" line near the top the author
  const top = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6);
  let title = file.name.replace(/\.txt$/i, '').replace(/[-_]+/g, ' ').trim() || 'Untitled';
  if (top[0] && top[0].length < 90 && !HEADING.test(top[0])) title = top[0];
  const byLine = top.slice(0, 5).find((l) => /^by\s+\S/i.test(l) && l.length < 80);
  const author = byLine ? byLine.replace(/^by\s+/i, '').trim() : '';
  const chunks = [];
  let cur = { label: title, paras: [], size: 0 };
  for (const p of paras) {
    const isHead = p.length < 80 && HEADING.test(p);
    if ((isHead && cur.paras.length > 3) || cur.size > 80000) { chunks.push(cur); cur = { label: isHead ? p : `${title} (cont.)`, paras: [], size: 0 }; }
    else if (isHead && !chunks.length && !cur.named) { cur.label = p; cur.named = true; } // the first chapter heading after a short title page
    cur.paras.push({ p, isHead });
    cur.size += p.length;
  }
  if (cur.paras.length) chunks.push(cur);
  const urls = new Map();
  const html = (c) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escHTML(c.label)}</title></head><body>${c.paras.map(({ p, isHead }) => (isHead ? `<h2>${escHTML(p)}</h2>` : `<p>${escHTML(p)}</p>`)).join('\n')}</body></html>`;
  const sections = chunks.map((c, i) => ({
    id: i, linear: 'yes', size: c.size,
    load: () => { if (!urls.has(i)) urls.set(i, URL.createObjectURL(new Blob([html(c)], { type: 'text/html' }))); return urls.get(i); },
    unload: () => { if (urls.has(i)) { URL.revokeObjectURL(urls.get(i)); urls.delete(i); } },
    createDocument: () => new DOMParser().parseFromString(html(c), 'text/html'),
  }));
  const toc = chunks.length > 1 ? chunks.map((c, i) => ({ label: c.label, href: `#s${i}` })) : [];
  return {
    sections, toc, dir: 'ltr',
    metadata: { title, author, language: 'en' },
    resolveHref: (href) => ({ index: Math.max(0, parseInt(String(href).replace(/\D/g, ''), 10) || 0), anchor: (doc) => doc.body }),
    splitTOCHref: (href) => [Math.max(0, parseInt(String(href).replace(/\D/g, ''), 10) || 0), null],
    getTOCFragment: (doc) => doc.body,
    isExternal: (href) => /^\w+:/.test(href),
    getCover: () => null,
  };
}

/** Open a file as a foliate book object (any supported format). */
export async function makeAnyBook(file) {
  if (isText(file)) return makeTextBook(file);
  const { makeBook } = await loadFoliate();
  return makeBook(file);
}

/* ---------------- details ---------------- */
const langPick = (x) => (!x ? '' : typeof x === 'string' ? x : x.name ? langPick(x.name) : Object.values(x)[0] || '');
const names = (x) => (Array.isArray(x) ? x.map(langPick).filter(Boolean).join(', ') : langPick(x));
const stripHTML = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const fromFileName = (n) => n.replace(/\.(fb2\.zip|[a-z0-9]+)$/i, '').replace(/\s+-\s+/g, ' – ').replace(/[_]+|(?<=\w)-(?=\w)/g, ' ').trim();

/** Shrink a cover image to a small JPEG data URL (keeps synced data light). */
export async function coverThumb(blob, w = 300) {
  if (!blob) return '';
  try {
    const bmp = await createImageBitmap(blob);
    const h = Math.round(w * 1.5);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    const s = Math.max(w / bmp.width, h / bmp.height);
    x.drawImage(bmp, (w - bmp.width * s) / 2, (h - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
    return c.toDataURL('image/jpeg', 0.74);
  } catch (e) { return ''; }
}

/** Title, author, cover and more from inside the file. */
export async function readDetails(file) {
  const book = await makeAnyBook(file);
  const m = book.metadata || {};
  const fixed = book.rendition?.layout === 'pre-paginated';
  let cover = '';
  try { cover = await coverThumb(await book.getCover?.()); } catch (e) { cover = ''; }
  const out = {
    title: langPick(m.title) || fromFileName(file.name),
    author: names(m.author),
    description: stripHTML(langPick(m.description)).slice(0, 2000),
    year: String(m.published || '').match(/\d{4}/)?.[0] || '',
    cover,
    pages: fixed ? book.sections.length : 0,
    fixed,
  };
  try { book.destroy?.(); } catch (e) { /* nothing to free */ }
  return out;
}

/* ---------------- import ---------------- */
export const hooks = { afterAdd: null };

/** Ebooks have no printed page count: look the book up so progress reads in real pages. */
async function lookupPages(b) {
  try {
    const res = await searchBooks(`${b.title} ${(b.author || '').split(',')[0]}`);
    const key = normKey(b.title, b.author);
    const hit = res.find((r) => r.pages > 0 && normKey(r.title, r.author) === key) || (b.author ? null : res.find((r) => r.pages > 0));
    if (hit && (!b.pages || b.pagesEstimated)) { b.pages = hit.pages; b.pagesEstimated = false; touch(b); }
  } catch (e) { /* offline: the reader estimates instead */ }
}

/**
 * Add ebook files to the library. Each file becomes a book, or is attached to the book given
 * (or to a matching title already in the library).
 * folderName: the files come from a linked folder (each with .quirePath): read live from there, never copied or uploaded.
 * local: copy the files into this device only, never uploaded.
 */
export async function importEbooks(files, { attachTo = null, onStep, folderName = '', local = false } = {}) {
  const res = { added: [], attached: [], failed: [] };
  await keepFiles();
  for (const file of [...files]) {
    onStep && onStep(file.name);
    if (!isEbookName(file.name) && !isText(file)) { res.failed.push({ name: file.name, why: 'not an ebook file' }); continue; }
    let d;
    try { d = await readDetails(file); }
    catch (e) { console.warn(e); res.failed.push({ name: file.name, why: 'could not be opened (it may be damaged or DRM-protected)' }); continue; }
    const fmt = formatOf(file.name);
    const match = attachTo || findDuplicate(d.title, d.author);
    let b;
    if (match) {
      b = match;
      if (!b.cover && d.cover) b.cover = d.cover;
      if (d.pages && !b.pages) b.pages = d.pages;
      res.attached.push(b);
    } else {
      b = addBook({ title: d.title, author: d.author, cover: d.cover, description: d.description, year: d.year, pages: d.pages, format: 'eBook', status: 'tbr', owned: true });
      res.added.push(b);
      if (!d.fixed && !d.pages) lookupPages(b);
    }
    b.ebook = { name: file.name, size: file.size, fmt, fixed: d.fixed, added: Date.now(), cloud: false, cfi: '', fraction: 0,
      ...(folderName ? { source: 'folder', folder: folderName, path: file.quirePath || file.name, local: true } : local ? { local: true } : {}) };
    if (!folderName) {
      try { await putFile(b.id, file); }
      catch (e) { res.failed.push({ name: file.name, why: 'there is not enough storage space on this device' }); delete b.ebook; touch(b); continue; }
    }
    touch(b);
    if (hooks.afterAdd) hooks.afterAdd(b, file);
  }
  return res;
}

/** Add the ebooks in a linked folder that aren't in the library yet (read live from the folder, never uploaded). */
export async function scanFolder(dir, onStep) {
  const found = await listFolder(dir);
  const linked = new Set(S.books.filter((b) => b.ebook && b.ebook.source === 'folder').map((b) => b.ebook.path));
  const fresh = found.filter((x) => !linked.has(x.path));
  const files = [];
  for (const x of fresh) { const file = await x.handle.getFile(); file.quirePath = x.path; files.push(file); }
  const r = await importEbooks(files, { folderName: dir.name, onStep });
  return { ...r, total: found.length, known: found.length - fresh.length };
}
