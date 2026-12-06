// Quire — ebook files kept on this device (IndexedDB), separate from the journal data.
const DB = 'quire-files', OS = 'files', META = 'meta';
let dbp = null;
function idb() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(OS)) d.createObjectStore(OS);
      if (!d.objectStoreNames.contains(META)) d.createObjectStore(META); // the linked ebooks folder
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(mode, fn, store = OS) {
  return idb().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const q = fn(t.objectStore(store));
    t.oncomplete = () => res(q && 'result' in q ? q.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('Storage is full or blocked.'));
  }));
}

/** Keep an ebook file for a book. Stored as { blob, name, type, size, saved }. */
export const putFile = (id, blob, name = blob.name || 'book') =>
  tx('readwrite', (s) => s.put({ blob, name, type: blob.type || '', size: blob.size, saved: Date.now() }, id));
export const getFile = (id) => tx('readonly', (s) => s.get(id)).then((x) => x || null);
export const deleteFile = (id) => tx('readwrite', (s) => s.delete(id));
export const fileIds = () => tx('readonly', (s) => s.getAllKeys()).then((x) => x || []);
/** Turn a stored entry back into a File the reader can open. */
export const asFile = (rec) => new File([rec.blob], rec.name, { type: rec.type });

/* ---------------- a folder of ebooks on this computer ----------------
   Chrome and Edge can keep a link to a folder and read books from it live, so nothing is copied or uploaded.
   Other browsers (Firefox, phones) can only copy the files in, to this device. */
export const canLinkFolder = () => typeof window.showDirectoryPicker === 'function';
export async function pickFolder() {
  const dir = await window.showDirectoryPicker({ id: 'quire-ebooks', mode: 'read' });
  await tx('readwrite', (s) => s.put(dir, 'folder'), META);
  return dir;
}
export const getFolder = () => tx('readonly', (s) => s.get('folder'), META).then((x) => x || null).catch(() => null);
export const unlinkFolder = () => tx('readwrite', (s) => s.delete('folder'), META);
/** Read permission for the folder; ask only when called from a tap or click. */
export async function folderAccess(dir, ask = false) {
  const opts = { mode: 'read' };
  try {
    if ((await dir.queryPermission(opts)) === 'granted') return true;
    return ask ? (await dir.requestPermission(opts)) === 'granted' : false;
  } catch (e) { return false; }
}
/** Every ebook file in the folder (and folders inside it, a few levels deep). */
export async function listFolder(dir, base = '', depth = 0, out = []) {
  for await (const [name, h] of dir.entries()) {
    if (name.startsWith('.') || out.length >= 3000) continue;
    const path = base ? `${base}/${name}` : name;
    if (h.kind === 'directory') { if (depth < 4) await listFolder(h, path, depth + 1, out); }
    else if (isEbookName(name)) out.push({ path, handle: h });
  }
  return out;
}
/** Open a book's file from the folder by its path inside it. */
export async function folderFile(dir, path) {
  const parts = String(path).split('/');
  let d = dir;
  for (const part of parts.slice(0, -1)) d = await d.getDirectoryHandle(part);
  return (await d.getFileHandle(parts[parts.length - 1])).getFile();
}

/** Ask the browser not to clear stored books when space runs low. */
export async function keepFiles() {
  try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* not supported */ }
}

/* ---------------- formats ---------------- */
export const FORMATS = [
  ['epub', 'EPUB'], ['pdf', 'PDF'], ['mobi', 'MOBI'], ['azw3', 'AZW3'], ['azw', 'AZW'], ['kf8', 'KF8'], ['prc', 'PRC'],
  ['fb2', 'FB2'], ['fbz', 'FB2'], ['cbz', 'CBZ'], ['txt', 'TXT'],
];
export const ACCEPT = '.epub,.pdf,.mobi,.azw3,.azw,.kf8,.prc,.fb2,.fbz,.zip,.cbz,.txt,application/epub+zip,application/pdf,text/plain';
export const FORMAT_LIST = 'EPUB, PDF, MOBI, AZW3, FB2, CBZ and TXT';
export function formatOf(name = '') {
  const n = name.toLowerCase();
  if (n.endsWith('.fb2.zip')) return 'FB2';
  const ext = n.split('.').pop();
  const hit = FORMATS.find(([e]) => e === ext);
  return hit ? hit[1] : ext.toUpperCase();
}
export const isEbookName = (name = '') => /\.(epub|pdf|mobi|azw3?|kf8|prc|fb2|fbz|cbz|txt)$|\.fb2\.zip$/i.test(name);
export const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
