// Quire — optional starry night-sky background + pointer tilt on covers.
import { reduced, cssVar } from './ui.js';
import { S } from './store.js';

let restartBg = () => {};
export function refreshBackground() { restartBg(); }

/* A night sky behind the app, in the spirit of Firefox's "Dark space" theme: a dense field of tiny,
   crisp stars on black, mostly white with a few warm orange and icy blue ones. Every star wanders
   slowly in its own direction, shimmers from moment to moment and fades out and back in over a few
   seconds. With reduced motion the sky is drawn once and stays still. */
const TINTS = [
  [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255],
  [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255],
  [236, 240, 255], [236, 240, 255], [255, 246, 236], [255, 246, 236], [255, 150, 82], [246, 128, 64],
  [190, 232, 255],
];
export function initBackground() {
  const c = document.getElementById('bg-canvas');
  const ctx = c.getContext('2d');
  let w = 0, h = 0, stars = [], raf = 0, last = 0, ink = null, sprites = [];

  // a soft glow with a bright core, one per tint, for the bigger stars
  function makeSprites() {
    sprites = TINTS.map(([r, g, b]) => {
      const col = ink || `${r},${g},${b}`;
      const s = document.createElement('canvas'); s.width = s.height = 24;
      const x = s.getContext('2d'), gr = x.createRadialGradient(12, 12, 0, 12, 12, 12);
      gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(0.18, `rgba(${col},.85)`); gr.addColorStop(0.42, `rgba(${col},.14)`); gr.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 24, 24);
      return s;
    });
  }
  function star(fresh) {
    const big = Math.random() < 0.07, ang = Math.random() * Math.PI * 2, sp = Math.random() * 5 + 1; // px a second
    return {
      x: Math.random() * w, y: Math.random() * h,
      vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      s: big ? Math.random() * 1.1 + 1.5 : Math.random() * 0.7 + 0.6, big,
      t: (Math.random() * TINTS.length) | 0,
      a: big ? Math.random() * 0.3 + 0.7 : Math.random() * 0.55 + 0.3,
      life: Math.random() * 7 + 5, age: fresh ? 0 : Math.random() * 12, // seconds; fades in, holds, fades out
      sh: 1,
    };
  }
  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.max(180, Math.min(1100, (w * h) / 1000)));
    stars = Array.from({ length: n }, () => star(false));
  }
  function draw(dt) {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < stars.length; i++) {
      let p = stars[i];
      p.age += dt;
      if (p.age > p.life) { p = stars[i] = star(true); }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < -3) p.x += w + 6; else if (p.x > w + 3) p.x -= w + 6;
      if (p.y < -3) p.y += h + 6; else if (p.y > h + 3) p.y -= h + 6;
      const k = p.age / p.life, env = k < 0.25 ? k / 0.25 : k > 0.75 ? (1 - k) / 0.25 : 1; // fade in / out
      if (dt) p.sh += ((0.55 + Math.random() * 0.45) - p.sh) * 0.5; // shimmer
      const al = p.a * env * p.sh;
      if (al < 0.02) continue;
      ctx.globalAlpha = al;
      if (p.big) { const g = p.s * 4.2; ctx.drawImage(sprites[p.t], p.x - g / 2, p.y - g / 2, g, g); }
      else { const [r, g, b] = TINTS[p.t]; ctx.fillStyle = ink ? `rgb(${ink})` : `rgb(${r},${g},${b})`; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    }
    ctx.globalAlpha = 1;
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 40) return; // ~25 frames a second: enough for slow wandering and the shimmer
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    draw(dt);
  }
  function start() {
    cancelAnimationFrame(raf); last = 0;
    // light themes draw the stars in their own ink instead of white
    const custom = (cssVar('--particle') || '').replace(/\s/g, '');
    ink = custom && custom !== '255,255,255' && custom !== '242,242,242' ? custom : null;
    document.documentElement.classList.toggle('starry', !!S.settings.particles);
    makeSprites(); resize();
    if (!S.settings.particles || document.hidden) { ctx.clearRect(0, 0, w, h); return; }
    if (reduced()) { draw(0); return; } // a still sky
    raf = requestAnimationFrame(frame);
  }
  restartBg = start;
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(start, 200); });
  document.addEventListener('visibilitychange', start);
  start();
}

export function initTilt() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let cur = null;
  const reset = (el) => { el.classList.remove('tilting'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest ? e.target.closest('.tilt') : null;
    if (cur && cur !== el) reset(cur);
    cur = el;
    if (!el || reduced()) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.classList.add('tilting');
    el.style.setProperty('--ry', `${((px - 0.5) * 18).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - py) * 14).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (cur) reset(cur); cur = null; });
}
