// Quire — snap a quote from a paper book: photograph the page, tap the lines you want, save them as a quote.
// The text is read on this device with Tesseract.js (loaded the first time you use it); the photo is never uploaded or kept.
import { uid, today, touch, isAudio } from './store.js';
import { openSheet, icon, esc, toast } from './ui.js';
import { app } from './core.js';

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let libP = null;
function loadLib() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!libP) libP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = TESSERACT; s.async = true; s.crossOrigin = 'anonymous';
    s.onload = () => (window.Tesseract ? res(window.Tesseract) : rej(new Error('The text reader did not load')));
    s.onerror = () => { libP = null; rej(new Error('The text reader needs an internet connection the first time')); };
    document.head.appendChild(s);
  });
  return libP;
}

/** A phone photo is huge: shrink it, make it grey and a little more contrasty, which reads faster and better. */
async function prepare(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  const img = bmp || await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That photo could not be opened')); i.src = URL.createObjectURL(file); });
  const w0 = img.width, h0 = img.height, k = Math.min(1, 1800 / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.filter = 'grayscale(1) contrast(1.25)';
  x.drawImage(img, 0, 0, c.width, c.height);
  if (bmp) bmp.close();
  return c;
}

/** Lines joined back into running text: words split at the end of a line are put back together. */
export const joinLines = (lines) => lines.map((l) => l.trim()).filter(Boolean)
  .reduce((t, l) => (!t ? l : /[A-Za-z]-$/.test(t) && /^[a-z]/.test(l) ? t.slice(0, -1) + l : `${t} ${l}`), '')
  .replace(/\s+/g, ' ').trim();
const isPageNo = (s) => /^\s*\d{1,4}\s*$/.test(s);

/** Open the photo flow for a book. file: the photo, if one was already picked. */
export function snapQuote(b, file = null) {
  const audio = isAudio(b);
  openSheet({
    title: 'Snap a quote', cls: 'snap-sheet',
    body: `<p class="muted sm snap-for">${icon('bookOpen')} ${esc(b.title)}</p>
      <div data-k="pick" ${file ? 'hidden' : ''}>
        <label class="snap-pick">${icon('camera')}<b>Take a photo of the page</b><small class="muted">or choose one from your photos</small><input type="file" accept="image/*" capture="environment" data-k="file" hidden></label>
        <p class="muted xs mt-s">Hold the phone flat over the page, in good light. Quire reads the text on this phone; the photo isn't saved.</p>
      </div>
      <div data-k="work" hidden>
        <div class="snap-prog"><div class="pbar thin"><i data-k="bar" style="--p:0%"></i></div><span class="muted xs" data-k="msg">Getting ready…</span></div>
      </div>
      <div data-k="pickLines" hidden>
        <div class="row between"><span class="label">Tap the lines you want</span><span class="row gap-s"><button class="link-sm" data-k="all">All</button><button class="link-sm" data-k="none">None</button><label class="link-sm">Retake<input type="file" accept="image/*" capture="environment" data-k="file2" hidden></label></span></div>
        <div class="ocr-lines" data-k="lines"></div>
        <label class="field mt-s">Quote <span class="opt">fix any misread words</span><textarea class="input" rows="4" data-k="text" placeholder="Tap lines above, or type here"></textarea></label>
        <div class="row gap-s mt-s"><label class="field pg-field">${audio ? 'Minute' : 'Page'}<input class="input" type="number" inputmode="numeric" data-k="page" value="${esc(b.progress || '')}"></label><button class="btn btn-primary grow" data-k="save">${icon('check')} Save quote</button></div>
      </div>`,
    onMount(el, api) {
      const q = (k) => el.querySelector(`[data-k="${k}"]`);
      let lines = [], picked = new Set(), edited = false;
      const show = (k) => ['pick', 'work', 'pickLines'].forEach((x) => { q(x).hidden = x !== k; });
      const syncText = () => { if (!edited) q('text').value = joinLines(lines.filter((_, i) => picked.has(i))); };
      const paint = () => {
        q('lines').innerHTML = lines.map((l, i) => `<button class="ocr-line ${picked.has(i) ? 'on' : ''}" data-i="${i}">${esc(l)}</button>`).join('') || '<p class="muted sm">No text found in that photo. Try again closer, with more light.</p>';
      };
      q('lines').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-i]'); if (!btn) return;
        const i = +btn.dataset.i;
        picked.has(i) ? picked.delete(i) : picked.add(i);
        btn.classList.toggle('on', picked.has(i));
        edited = false; syncText();
      });
      q('all').onclick = () => { picked = new Set(lines.map((_, i) => i).filter((i) => !isPageNo(lines[i]))); edited = false; paint(); syncText(); };
      q('none').onclick = () => { picked.clear(); edited = false; paint(); syncText(); };
      q('text').addEventListener('input', () => { edited = true; });
      const run = async (f) => {
        if (!f) return;
        show('work');
        const bar = q('bar'), msg = q('msg');
        const step = (p, m) => { bar.style.setProperty('--p', `${Math.round(p * 100)}%`); if (m) msg.textContent = m; };
        try {
          step(0.05, 'Loading the text reader…');
          const T = await loadLib();
          const canvas = await prepare(f);
          step(0.15, 'Reading the page…');
          const worker = await T.createWorker('eng', 1, {
            logger: (m) => { if (m.status === 'recognizing text') step(0.2 + m.progress * 0.8, 'Reading the page…'); else if (m.status && /load/.test(m.status)) step(0.1 + (m.progress || 0) * 0.1, 'Loading the text reader…'); },
          });
          const { data } = await worker.recognize(canvas);
          await worker.terminate();
          lines = (data.lines || []).map((l) => l.text.replace(/\s+/g, ' ').trim()).filter((t) => t && /\w/.test(t));
          if (!lines.length && data.text) lines = data.text.split('\n').map((t) => t.trim()).filter(Boolean);
          picked = new Set(); edited = false;
          // a lone number at the top or bottom of the page is its page number
          const pn = [lines[0], lines[lines.length - 1]].find((t) => t && isPageNo(t));
          if (pn && !audio) q('page').value = pn.trim();
          paint(); syncText(); show('pickLines');
        } catch (err) {
          console.warn(err);
          show('pick');
          toast(esc(err.message || 'Could not read that photo'), 'alert', 4500);
        }
      };
      q('file').onchange = () => { const f = q('file').files[0]; q('file').value = ''; run(f); };
      q('file2').onchange = () => { const f = q('file2').files[0]; q('file2').value = ''; run(f); };
      q('save').onclick = () => {
        const text = q('text').value.trim();
        if (!text) { q('text').focus(); return; }
        b.notes = b.notes || [];
        b.notes.push({ id: uid(), type: 'quote', text, page: q('page').value.trim(), date: today(), photo: true });
        touch(b); api.close();
        toast('Quote saved to your journal', 'quote');
        app.refresh();
      };
      if (file) run(file);
    },
  });
}
