// Quire — UI helpers: icons, covers, stars, rings, sheets, toasts, confetti, tooltips.
import { S, pdate } from './store.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || S.settings?.motion === false;
export const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const sum = (a, f = (x) => x) => a.reduce((t, x) => t + (+f(x) || 0), 0);

/* ---------------- icons ---------------- */
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  library: '<path d="M2 21h20"/><rect x="4" y="8" width="3.6" height="13" rx=".8"/><rect x="8.6" y="5" width="3.6" height="16" rx=".8"/><path d="m13.6 8.6 3.4-.9 3.5 12.6-3.4.9z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="17" rx="3"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
  chart: '<path d="M3 21h18"/><rect x="5" y="11" width="3" height="7" rx="1"/><rect x="10.5" y="6" width="3" height="12" rx="1"/><rect x="16" y="13" width="3" height="5" rx="1"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/>',
  play: '<path d="M7.5 4.6v14.8a1 1 0 0 0 1.5.85l11.6-7.4a1 1 0 0 0 0-1.7L9 3.75a1 1 0 0 0-1.5.85z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="4.5" width="4" height="15" rx="1.3" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1.3" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>',
  star: '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>',
  flame: '<path d="M12 22c4 0 7-2.7 7-6.6 0-3.1-2-5.6-3.6-7.4-.4 2-1.4 3.2-2.6 3.8.3-3.6-1.3-7-4.3-8.8.3 3.3-1.6 5.6-3.3 7.6C4 12.1 5 14 5 15.4 5 19.3 8 22 12 22z"/>',
  quote: '<path d="M9.5 6C6.5 7 4.5 9.6 4.5 13v5h6v-6H7.2c.2-1.8 1.3-3.2 3-3.9zM19.5 6c-3 1-5 3.6-5 7v5h6v-6h-3.3c.2-1.8 1.3-3.2 3-3.9z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13.5 8v8M17 8v8"/>',
  shuffle: '<path d="M3 7h3.5c2.5 0 4 1.5 5.5 5s3 5 5.5 5H21M18 14l3 3-3 3M3 17h3.5c1.4 0 2.5-.5 3.4-1.4M14.1 8.4C15 7.5 16.1 7 17.5 7H21M18 4l3 3-3 3"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  filter: '<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  mute: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  bookOpen: '<path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z"/><path d="M12 6v13.5"/>',
  jar: '<path d="M8 3h8M9 3v3c-2.5 1-4 3-4 6v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6c0-3-1.5-5-4-6V3"/><path d="M5 12h14"/>',
  bingo: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  bank: '<path d="M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2 10l10-6 10 6z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  journal: '<path d="M5 4h11a3 3 0 0 1 3 3v14H8a3 3 0 0 1-3-3z"/><path d="M9 8h6M9 12h6"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 7v7M9 11l3 3 3-3M10 18h4"/>',
  palette: '<path d="M12 21a9 9 0 1 1 9-9c0 2.5-2 3.5-4 3.5h-2a2 2 0 0 0-1.5 3.3c.6.8.2 2.2-1.5 2.2z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="14.5" cy="7" r="1"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  more: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  repeat: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.01"/>',
  folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pen: '<path d="M14 4l6 6L9 21H3v-6z"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  file: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2.5"/><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-7A2.5 2.5 0 0 0 4 5.5v9A2.5 2.5 0 0 0 6.5 17H8"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  skipBack: '<path d="M6 5v14"/><path d="M19 5.5v13a.8.8 0 0 1-1.2.7L8.5 12.7a.8.8 0 0 1 0-1.4l9.3-6.5a.8.8 0 0 1 1.2.7z" fill="currentColor" stroke="none"/>',
  skipFwd: '<path d="M18 5v14"/><path d="M5 5.5v13a.8.8 0 0 0 1.2.7l9.3-6.5a.8.8 0 0 0 0-1.4L6.2 4.8A.8.8 0 0 0 5 5.5z" fill="currentColor" stroke="none"/>',
};
export const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

/* ---------------- formatting ---------------- */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthShort = (i) => MONTHS[i];
export function fmtDate(s, withYear = true) {
  if (!s) return '';
  const d = pdate(s);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${withYear ? `, ${d.getFullYear()}` : ''}`;
}
export function fmtMin(m) {
  m = Math.round(m || 0);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}
export const fmtNum = (n, dec = 0) => (+n || 0).toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec });
export const money = (n) => `${S.settings.currency || '$'}${(+n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
}
export const plural = (n, w, p = w + 's') => `${n} ${n === 1 ? w : p}`;

/* ---------------- colour ---------------- */
const SWATCH = ['#9c4a2f', '#2f5d6b', '#b8862e', '#4f6f46', '#7a3b3b', '#34506e', '#8a6a3a', '#5b6b4a', '#a0583c', '#3e4a5c', '#6e4a3a', '#2f6152'];
export function hashColor(str) { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return SWATCH[h % SWATCH.length]; }
export const bookColor = (b) => b.color || hashColor(b.title + b.author);
export function hexToRgb(hex) { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function lum(hex) { const [r, g, b] = hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
export function hue(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 400 + (1 - mx) * 10; // greys sort to the end
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
export function strHash(s) { let h = 0; for (const c of String(s)) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h; }

/* ---------------- covers ---------------- */
export function coverHTML(b, cls = '') {
  const gen = `<div class="gen-cover"><span class="gc-t">${esc(b.title || 'Untitled')}</span><span class="gc-o"></span><span class="gc-a">${esc((b.author || '').split(',')[0])}</span></div>`;
  const img = b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy" decoding="async" data-fallback ${b.coverAlt ? `data-alt="${esc(b.coverAlt)}"` : ''} referrerpolicy="no-referrer">` : '';
  return `<div class="cover ${cls}" style="--c:${bookColor(b)}">${gen}${img}<i class="shine"></i></div>`;
}
/** The sharpest version of a cover we can ask for: Google Books scales up to the width we ask (fife); Open Library's -L is its largest. */
export function hdCover(u = '') {
  if (/^https?:\/\/books\.google\.[a-z.]+\/books\/content\?/.test(u)) return `${u.replace(/&fife=[^&]*/, '').replace(/&edge=curl/, '')}&fife=w1600`;
  if (/covers\.openlibrary\.org\/.*-[SM]\.jpg/.test(u)) return u.replace(/-[SM]\.jpg/, '-L.jpg');
  return u;
}
// Swap broken / blank images for the generated cover underneath.
const coverFail = (t) => { if (t.dataset.alt) { const a = t.dataset.alt; delete t.dataset.alt; t.src = a; } else t.remove(); };
addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.hasAttribute('data-fallback')) coverFail(t); }, true);
addEventListener('load', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.hasAttribute('data-fallback') && t.naturalWidth < 12) coverFail(t); }, true);

/* ---------------- stars, spice, rings, bars ---------------- */
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.85 5.9 6.45.92-4.67 4.52 1.1 6.42L12 17.3l-5.73 3.06 1.1-6.42L2.7 9.42l6.45-.92z"/></svg>';
export const starFillPx = (r, size, gap) => Math.floor(r) * (size + gap) + (r % 1) * size;
export function stars(r = 0, { size = 20, gap = 3, edit = false } = {}) {
  r = +r || 0;
  const attrs = edit ? `data-stars role="slider" tabindex="0" aria-label="Rating" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${r}" data-value="${r}"` : `aria-label="${r} out of 5 stars"`;
  return `<div class="stars ${edit ? 'edit' : ''}" style="--sz:${size}px;--gap:${gap}px" ${attrs}><div class="s-base">${STAR.repeat(5)}</div><div class="s-fill" style="width:${starFillPx(r, size, gap)}px">${STAR.repeat(5)}</div></div>`;
}
export function spice(v = 0, edit = false) {
  return `<div class="spice ${edit ? 'edit' : ''}" ${edit ? 'data-spice' : ''} aria-label="Spice ${v} of 5">${[1, 2, 3, 4, 5].map((i) => `<span class="${i <= v ? 'on' : ''}" ${edit ? `data-v="${i}" role="button" tabindex="0"` : ''}>🌶️</span>`).join('')}</div>`;
}
export function ring(p, { size = 64, stroke = 6, cls = '', inner = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - clamp(p || 0, 0, 1));
  return `<div class="ring ${cls}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}"><circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle class="ring-bar" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" style="--c:${c.toFixed(2)}"/></svg><div class="ring-inner">${inner}</div></div>`;
}
export const pbar = (p, cls = '') => `<div class="pbar ${cls}"><i style="--p:${clamp(p, 0, 100)}%"></i></div>`;

export const emptyState = (ic, title, text, cta = '') => `<div class="empty rise"><div class="empty-ic">${icon(ic)}</div><h3>${title}</h3><p>${text}</p>${cta}</div>`;

/* ---------------- count-up ---------------- */
export function countUps(root) {
  const still = reduced() || root.classList.contains('static');
  root.querySelectorAll('[data-count]').forEach((el) => {
    const to = parseFloat(el.dataset.count) || 0, dec = +(el.dataset.dec || 0);
    if (still) { el.textContent = fmtNum(to, dec); return; }
    const t0 = performance.now(), dur = 1100;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; el.textContent = fmtNum(to * e, dec); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

/* ---------------- sheets ---------------- */
const stack = [];
export function openSheet({ title = '', body = '', cls = '', onMount, onClose } = {}) {
  const root = $('#sheet-root');
  // opened from the keyboard: the keyboard goes back to that button afterwards
  const opener = document.activeElement;
  const back = opener && opener !== document.body && opener.matches && opener.matches(':focus-visible') ? opener : null;
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop" data-close></div><section class="sheet ${cls}" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(title.replace(/<[^>]+>/g, ''))}"><div class="sheet-grab"><span></span></div>${title ? `<header class="sheet-head"><h3>${title}</h3><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>` : ''}<div class="sheet-body">${body}</div></section>`;
  root.appendChild(wrap);
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  let closed = false;
  const api = { el: wrap.querySelector('.sheet'), wrap, close };
  function close() {
    if (closed) return; closed = true;
    wrap.classList.remove('open'); wrap.classList.add('closing');
    const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
    if (!stack.length) document.body.classList.remove('sheet-open');
    setTimeout(() => wrap.remove(), 380);
    onClose && onClose();
    if (back && back.isConnected && !stack.length) back.focus({ preventScroll: true });
  }
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  // drag the grab handle down to dismiss
  const grab = wrap.querySelector('.sheet-grab'), sheet = api.el;
  let y0 = null, dy = 0;
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; });
  grab.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 90) close(); };
  grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
  // Tab and Shift+Tab stay inside the sheet
  wrap.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...api.el.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1], at = document.activeElement;
    if (e.shiftKey && (at === first || at === api.el)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  });
  stack.push(api);
  onMount && onMount(api.el, api);
  // the sheet takes the keyboard, so Esc closes it wherever you were (even inside an ebook's page)
  if (!wrap.contains(document.activeElement)) api.el.focus({ preventScroll: true });
  return api;
}
export const closeTopSheet = () => { const s = stack[stack.length - 1]; if (s) { s.close(); return true; } return false; };
export const closeAllSheets = () => { while (stack.length) stack[stack.length - 1].close(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTopSheet(); });

export function confirmSheet({ title, text, ok = 'Confirm', danger = false }) {
  return new Promise((res) => {
    let answered = false;
    openSheet({
      title, cls: 'small',
      body: `<p class="muted">${text}</p><div class="row gap end mt"><button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" data-ok>${ok}</button></div>`,
      onMount: (el, api) => { el.querySelector('[data-ok]').onclick = () => { answered = true; res(true); api.close(); }; },
      onClose: () => { if (!answered) res(false); },
    });
  });
}

/* ---------------- toast ---------------- */
export function toast(msg, ic = 'check', ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `${icon(ic)}<span>${msg}</span>`;
  $('#toast-root').appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, ms);
}

/* ---------------- tooltip ---------------- */
export function initTooltips() {
  const tip = $('#tooltip');
  let cur = null;
  const show = (el, x, y) => { tip.innerHTML = el.dataset.tip; tip.classList.add('on'); place(x, y); };
  const place = (x, y) => {
    const r = tip.getBoundingClientRect();
    tip.style.left = `${clamp(x - r.width / 2, 8, innerWidth - r.width - 8)}px`;
    tip.style.top = `${y - r.height - 14 < 8 ? y + 18 : y - r.height - 14}px`;
  };
  document.addEventListener('pointerover', (e) => { const el = e.target.closest?.('[data-tip]'); if (el) { cur = el; show(el, e.clientX, e.clientY); } });
  document.addEventListener('pointermove', (e) => { if (cur) place(e.clientX, e.clientY); }, { passive: true });
  document.addEventListener('pointerout', (e) => { if (cur && !cur.contains(e.relatedTarget)) { cur = null; tip.classList.remove('on'); } });
  addEventListener('scroll', () => { cur = null; tip.classList.remove('on'); }, { passive: true });
}

/* ---------------- confetti ---------------- */
let confRaf = 0;
export function confetti({ count = 150, from = null } = {}) {
  if (reduced()) return;
  const c = $('#confetti'), ctx = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ['--accent', '--star', '--ok', '--blue', '--rose'].map(cssVar);
  const ox = from ? from.x : innerWidth / 2, oy = from ? from.y : innerHeight * 0.62;
  const parts = Array.from({ length: count }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = 9 + Math.random() * 11;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 5 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35, c: cols[(Math.random() * cols.length) | 0], k: Math.random(), wob: Math.random() * 6 };
  });
  cancelAnimationFrame(confRaf);
  const t0 = performance.now();
  const frame = (t) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.985; p.vy *= 0.992; p.x += p.vx + Math.sin(p.wob += 0.1) * 0.6; p.y += p.vy; p.rot += p.vr;
      if (p.y > innerHeight + 30) continue;
      alive++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      if (p.k < 0.22) { star(ctx, p.s * 0.9); } else if (p.k < 0.45) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.4, 0, 7); ctx.fill(); } else { ctx.scale(1, Math.cos(p.rot * 2)); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
      ctx.restore();
    }
    if (alive && t - t0 < 6000) confRaf = requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  confRaf = requestAnimationFrame(frame);
}
function star(ctx, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }

/* little burst of hearts/sparkles from an element */
export function burst(el, chars = ['♥']) {
  if (reduced() || !el) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('span');
    s.className = 'burst';
    s.textContent = chars[i % chars.length];
    s.style.left = `${cx}px`; s.style.top = `${cy}px`;
    document.body.appendChild(s);
    const a = (i / 10) * Math.PI * 2, d = 34 + Math.random() * 26;
    s.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1)`, opacity: 0 }], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => s.remove();
  }
}

/* resize an uploaded image into a small JPEG data URL */
export function fileToDataURL(file, max = 1000) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = rej; img.src = r.result;
    };
    r.onerror = rej; r.readAsDataURL(file);
  });
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
