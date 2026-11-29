// Quire — ambient reading sounds, synthesised live with Web Audio (no files to download).

export const SOUNDS = [
  { id: 'rain', label: 'Rain', emoji: '🌧️' },
  { id: 'fire', label: 'Fireplace', emoji: '🔥' },
  { id: 'cafe', label: 'Café', emoji: '☕' },
  { id: 'waves', label: 'Waves', emoji: '🌊' },
  { id: 'night', label: 'Night', emoji: '🌙' },
];

let ctx = null, master = null, bus = null, current = null, volume = 0.6;
let nodes = [], timers = [];
const buffers = {};

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

function noise(type) {
  if (buffers[type]) return buffers[type];
  const len = ctx.sampleRate * 5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w * 0.5;
      else if (type === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
  }
  return (buffers[type] = buf);
}

const track = (n) => { nodes.push(n); return n; };
function src(type) { const s = track(ctx.createBufferSource()); s.buffer = noise(type); s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 4); return s; }
function filt(type, freq, q = 0.7) { const f = track(ctx.createBiquadFilter()); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; }
function gain(v) { const g = track(ctx.createGain()); g.gain.value = v; return g; }
function lfo(freq, depth, target) { const o = track(ctx.createOscillator()); o.frequency.value = freq; const g = gain(depth); o.connect(g); g.connect(target); o.start(); return o; }
const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
function every(fn, min, max) {
  let alive = true;
  const tick = () => { if (!alive) return; fn(); timers.push(setTimeout(tick, min + Math.random() * (max - min))); };
  timers.push(setTimeout(tick, min));
  timers.push({ stop: () => { alive = false; } });
}
function blip({ type = 'white', hp = 1500, bp = 3000, q = 1, peak = 0.3, attack = 0.002, decay = 0.03 }) {
  if (!bus) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noise(type);
  const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp;
  const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = bp; b.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  s.connect(h); h.connect(b); b.connect(g); g.connect(bus);
  s.start(t, Math.random() * 4); s.stop(t + attack + decay + 0.05);
}
function tone(freq, peak, dur) {
  if (!bus) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}

const BUILD = {
  rain() {
    chain(src('pink'), filt('highpass', 450), filt('lowpass', 6500), gain(0.9), bus);
    const patter = chain(src('white'), filt('bandpass', 2600, 0.6), gain(0.12), bus);
    lfo(0.13, 0.05, patter.gain);
    every(() => blip({ hp: 2500, bp: 3500 + Math.random() * 3000, q: 2, peak: 0.04 + Math.random() * 0.08, decay: 0.02 + Math.random() * 0.03 }), 25, 120);
  },
  fire() {
    chain(src('brown'), filt('lowpass', 380), gain(1.1), bus);
    const hiss = chain(src('pink'), filt('bandpass', 1100, 0.5), gain(0.05), bus);
    lfo(0.4, 0.03, hiss.gain);
    every(() => blip({ hp: 900, bp: 1200 + Math.random() * 3500, q: 1.4, peak: 0.12 + Math.random() * 0.45, decay: 0.004 + Math.random() * 0.02 }), 40, 380);
  },
  cafe() {
    chain(src('brown'), filt('lowpass', 800), gain(0.7), bus);
    const murmur = chain(src('pink'), filt('bandpass', 900, 0.8), gain(0.22), bus);
    lfo(0.21, 0.08, murmur.gain);
    every(() => { tone(2200 + Math.random() * 1800, 0.025, 0.9); }, 2500, 8000);
  },
  waves() {
    const f = filt('lowpass', 700);
    const g = gain(0.5);
    chain(src('brown'), f, g, bus);
    lfo(0.085, 0.42, g.gain);
    lfo(0.085, 520, f.frequency);
    chain(src('pink'), filt('highpass', 2500), gain(0.03), bus);
  },
  night() {
    chain(src('pink'), filt('lowpass', 420), gain(0.35), bus);
    const cricket = (freq, period) => every(() => { for (let i = 0; i < 3; i++) setTimeout(() => tone(freq, 0.012, 0.045), i * 55); }, period * 0.8, period * 1.3);
    cricket(4300, 900); cricket(4750, 1300);
  },
};

export function play(id) {
  if (!ensure()) return false;
  stop(true);
  current = id;
  bus = ctx.createGain();
  bus.gain.setValueAtTime(0, ctx.currentTime);
  bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
  bus.connect(master);
  BUILD[id]();
  return true;
}
export function stop(quick = false) {
  if (!ctx || !bus) { current = null; return; }
  const oldBus = bus, oldNodes = nodes, oldTimers = timers;
  nodes = []; timers = []; bus = null; current = null;
  for (const t of oldTimers) { if (t && t.stop) t.stop(); else clearTimeout(t); }
  const t = ctx.currentTime;
  oldBus.gain.cancelScheduledValues(t);
  oldBus.gain.setValueAtTime(oldBus.gain.value, t);
  oldBus.gain.linearRampToValueAtTime(0, t + (quick ? 0.25 : 0.7));
  setTimeout(() => { for (const n of oldNodes) { try { n.stop && n.stop(); } catch (e) { /* already stopped */ } try { n.disconnect(); } catch (e) { /* noop */ } } oldBus.disconnect(); }, quick ? 350 : 800);
}
export function setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.1); }
export const getVolume = () => volume;
export const playing = () => current;

/** A soft two-note chime (used when a session goal is reached). */
export function chime() {
  if (!ensure()) return;
  const t = ctx.currentTime;
  [[880, 0], [1318.5, 0.18]].forEach(([f, dt]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.18, t + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 1.6);
    o.connect(g); g.connect(master); o.start(t + dt); o.stop(t + dt + 1.7);
  });
}
