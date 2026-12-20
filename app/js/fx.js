// Quire — optional starry night-sky background + pointer tilt on covers.
import { reduced, cssVar } from './ui.js';
import { S } from './store.js';

let restartBg = () => {};
export function refreshBackground() { restartBg(); }

/* A quiet night sky behind the app: small stars at three depths drift very slowly to one side and
   breathe in and out, the far ones dimmer and slower. With reduced motion they're drawn once and stay still. */
export function initBackground() {
  const c = document.getElementById('bg-canvas');
  const ctx = c.getContext('2d');
  let w = 0, h = 0, stars = [], raf = 0, last = 0, glow = null, rgb = '255,255,255';
  const DRIFT_X = 3.2, DRIFT_Y = -1.1; // px a second for the nearest stars

  function makeGlow() {
    const s = document.createElement('canvas'); s.width = s.height = 32;
    const x = s.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, `rgba(${rgb},.9)`); g.addColorStop(0.18, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    glow = s;
  }
  function star() {
    const z = [0.35, 0.6, 1][Math.random() < 0.55 ? 0 : Math.random() < 0.7 ? 1 : 2]; // most stars are far away
    return {
      x: Math.random() * w, y: Math.random() * h, z,
      r: (Math.random() * 0.55 + 0.35) * (0.6 + z * 0.7),
      a: (Math.random() * 0.45 + 0.35) * (0.45 + z * 0.55),
      ph: Math.random() * Math.PI * 2, sp: Math.random() * 0.9 + 0.25, // twinkle phase and speed (radians a second)
      big: Math.random() < 0.045,
    };
  }
  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.max(70, Math.min(260, (w * h) / 5200)));
    stars = Array.from({ length: n }, star);
  }
  function draw(t, dt) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgb(${rgb})`;
    const sec = t / 1000;
    for (const s of stars) {
      s.x += DRIFT_X * s.z * dt; s.y += DRIFT_Y * s.z * dt;
      if (s.x > w + 4) s.x -= w + 8; else if (s.x < -4) s.x += w + 8;
      if (s.y < -4) s.y += h + 8; else if (s.y > h + 4) s.y -= h + 8;
      const tw = 0.55 + 0.45 * Math.sin(sec * s.sp + s.ph);
      ctx.globalAlpha = s.a * tw;
      if (s.big) { const g = 9 + s.r * 6; ctx.drawImage(glow, s.x - g / 2, s.y - g / 2, g, g); }
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return; // ~30 frames a second is plenty for something this slow
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    draw(t, dt);
  }
  function start() {
    cancelAnimationFrame(raf); last = 0;
    rgb = cssVar('--particle') || '255,255,255';
    makeGlow(); resize();
    if (!S.settings.particles || document.hidden) { ctx.clearRect(0, 0, w, h); return; }
    if (reduced()) { draw(0, 0); return; } // a still sky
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
