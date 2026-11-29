// Quire — optional floating dust particles + pointer tilt on covers.
import { reduced, cssVar } from './ui.js';
import { S } from './store.js';

let restartBg = () => {};
export function refreshBackground() { restartBg(); }

export function initBackground() {
  const c = document.getElementById('bg-canvas');
  const ctx = c.getContext('2d');
  let w = 0, h = 0, parts = [], raf = 0, last = 0, sprite = null;

  function makeSprite() {
    const rgb = cssVar('--particle') || '255,220,160';
    const s = document.createElement('canvas'); s.width = s.height = 32;
    const x = s.getContext('2d');
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.25, `rgba(${rgb},.55)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    sprite = s;
  }
  const spawn = (any) => ({ x: Math.random() * w, y: any ? Math.random() * h : h + 12, r: Math.random() * 5 + 3, vy: -(Math.random() * 0.22 + 0.05), vx: (Math.random() - 0.5) * 0.12, a: Math.random() * 0.5 + 0.18, tw: Math.random() * 6.28, ts: Math.random() * 0.02 + 0.006 });
  function resize() {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    c.width = w * dpr; c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(56, (w * h) / 24000));
    parts = Array.from({ length: n }, () => spawn(true));
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return; // ~30fps is plenty
    last = t;
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.tw += p.ts; p.x += p.vx + Math.sin(p.tw) * 0.15; p.y += p.vy;
      if (p.y < -12 || p.x < -12 || p.x > w + 12) Object.assign(p, spawn(false));
      ctx.globalAlpha = p.a * (0.55 + 0.45 * Math.sin(p.tw * 2));
      ctx.drawImage(sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.globalAlpha = 1;
  }
  function start() {
    cancelAnimationFrame(raf);
    makeSprite(); resize();
    if (!S.settings.particles || reduced() || document.hidden) { ctx.clearRect(0, 0, w, h); return; }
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
