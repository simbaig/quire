// Reading session — focus timer with candle, ambient sounds and a session journal.
import { S, getBook, total, isAudio, logProgress, REACTIONS } from '../store.js';
import { icon, esc, coverHTML, openSheet, toast, fmtMin, emptyState, confirmSheet } from '../ui.js';
import { app, defineActions } from '../core.js';
import { timer, fmtClock } from '../timer-state.js';
import * as ambient from '../ambient.js';
import { celebrateFinish } from '../flows.js';

const TARGETS = [15, 30, 45, 60, 0];
const R = 118, C = 2 * Math.PI * R;
let tick = 0, wake = null;

async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    if (!on && wake) { await wake.release(); wake = null; }
  } catch (e) { /* not allowed */ }
}

function update(root) {
  const t = timer.get(); if (!t) return;
  const ms = timer.elapsed();
  const d = root.querySelector('[data-clock]'); if (d) d.textContent = fmtClock(ms);
  const tgt = t.target * 60000;
  const bar = root.querySelector('.t-ring .bar');
  if (bar) bar.style.strokeDashoffset = tgt ? C * (1 - Math.min(1, ms / tgt)) : C * (1 - ((ms / 60000) % 1));
  const sub = root.querySelector('[data-tsub]');
  if (sub) sub.textContent = tgt ? (ms >= tgt ? 'goal reached · keep going' : `${fmtMin(Math.ceil((tgt - ms) / 60000))} to go`) : 'open session';
  if (tgt && ms >= tgt && !t.goalHit) { timer.markGoal(); ambient.chime(); toast(`${t.target} minutes done`, 'clock'); }
}

export default {
  title: 'Reading session',
  focus: true,
  render({ params: [id] }) {
    const b = getBook(id);
    if (!b) return `<div class="page">${emptyState('alert', 'Book not found', '', '<a class="btn" href="#/">Home</a>')}</div>`;
    const cur = timer.get();
    if (cur && cur.bookId !== id && timer.elapsed() > 5000) {
      const other = getBook(cur.bookId);
      if (other) return `<div class="page timer-page"><div class="t-wrap">${emptyState('timer', 'A session is already running', `You're mid-session with <b>${esc(other.title)}</b>.`, `<div class="row gap center wrap"><a class="btn btn-primary" href="#/timer/${other.id}">Go to it</a><button class="btn" data-act="tDiscardOther" data-id="${id}">Discard it and start this one</button></div>`)}</div></div>`;
    }
    const t = timer.ensure(id, +b.progress || 0);
    const audio = isAudio(b), tot = total(b);
    const snd = ambient.playing();
    return `<div class="page timer-page ${t.running ? 'running' : ''}" data-book="${b.id}">
      <header class="t-top rise">
        <button class="icon-btn glassy" data-act="tClose" aria-label="Close">${icon('back')}</button>
        <div class="eyebrow">Reading session</div>
        <button class="icon-btn glassy" data-act="tDiscard" aria-label="Discard session" data-tip="Discard">${icon('trash')}</button>
      </header>
      <div class="t-wrap">
        <a class="t-book rise" style="--i:1" href="#/book/${b.id}">${coverHTML(b, 'xs')}<span><b>${esc(b.title)}</b><small class="muted">${tot ? (audio ? `${fmtMin(b.progress)} of ${fmtMin(tot)}` : `page ${b.progress || 0} of ${tot}`) : esc(b.author)}</small></span></a>
        <div class="t-ring rise" style="--i:2">
          <svg viewBox="0 0 260 260"><circle cx="130" cy="130" r="${R}" class="track"/><circle cx="130" cy="130" r="${R}" class="bar" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"/></svg>
          <div class="t-center"><div class="t-clock" data-clock>${fmtClock(timer.elapsed())}</div><div class="t-sub muted" data-tsub></div></div>
        </div>
        <div class="seg sm rise" style="--i:3" aria-label="Session goal">${TARGETS.map((m) => `<button class="${t.target === m ? 'on' : ''}" data-act="tTarget" data-v="${m}">${m ? `${m}m` : '∞'}</button>`).join('')}</div>
        <div class="t-controls rise" style="--i:4">
          <button class="t-main" data-act="tToggle" aria-label="${t.running ? 'Pause' : 'Start'}">${icon(t.running ? 'pause' : 'play')}</button>
          <button class="btn" data-act="tFinish">${icon('check')} Finish session</button>
        </div>
        <div class="candle big ${t.running ? '' : 'out'} rise" style="--i:5" aria-hidden="true"><i class="glow"></i><i class="flame"></i><i class="wick"></i><i class="wax"></i></div>
        <div class="t-sounds rise" style="--i:6">
          <div class="label">Ambience</div>
          <div class="chips center">${ambient.SOUNDS.map((s) => `<button class="chip ${snd === s.id ? 'on' : ''}" data-act="tSound" data-v="${s.id}">${s.emoji} ${s.label}</button>`).join('')}<button class="chip ${snd ? '' : 'on'}" data-act="tSound" data-v="">${icon('mute')} Off</button></div>
          <label class="vol">${icon('sound')}<input type="range" class="range" min="0" max="1" step="0.05" value="${ambient.getVolume()}" data-vol aria-label="Volume"></label>
        </div>
      </div>
    </div>`;
  },
  mount(root) {
    clearInterval(tick);
    const t = timer.get();
    if (!t || !root.querySelector('[data-clock]')) return;
    update(root);
    tick = setInterval(() => update(root), 500);
    keepAwake(t.running);
    const v = root.querySelector('[data-vol]');
    if (v) v.addEventListener('input', () => ambient.setVolume(+v.value));
  },
  unmount() { clearInterval(tick); keepAwake(false); },
};

defineActions({
  tClose() { if (history.length > 1) history.back(); else app.go('#/'); },
  tToggle() {
    const t = timer.get(); if (!t) return;
    if (t.running) timer.pause(); else timer.play();
    app.refresh();
  },
  tTarget(el) { timer.setTarget(+el.dataset.v); app.refresh(); },
  tSound(el) {
    const v = el.dataset.v;
    if (!v) ambient.stop(); else if (!ambient.play(v)) toast('Sound is not supported here', 'mute');
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
  },
  async tDiscard() {
    if (timer.elapsed() > 30000 && !(await confirmSheet({ title: 'Discard this session?', text: 'The time you\'ve read won\'t be saved.', ok: 'Discard', danger: true }))) return;
    timer.clear(); ambient.stop(); app.go('#/');
  },
  tDiscardOther(el) { timer.clear(); app.go(`#/timer/${el.dataset.id}`); app.refresh(); },
  tFinish(el) {
    const b = getBook(el.closest('[data-book]').dataset.book);
    timer.pause();
    const mins = Math.round(timer.elapsed() / 60000);
    const tot = total(b), audio = isAudio(b), startP = +b.progress || 0;
    let mood = '';
    openSheet({
      title: mins ? `${fmtMin(mins)} of reading` : 'Log your reading',
      body: `
      ${audio ? '' : `<label class="field">Which page did you reach?<input class="input big-in" type="number" inputmode="numeric" data-k="page" value="${startP}" min="0" ${tot ? `max="${tot}"` : ''}></label>
      <div class="chips mt-s">${[5, 10, 20, 30, 50].map((n) => `<button class="chip" data-add="${n}">+${n}</button>`).join('')}</div>`}
      <div class="label mt">How did it feel?</div>
      <div class="reactions">${REACTIONS.map((r) => `<button class="react" data-r="${r}">${r}</button>`).join('')}</div>
      <label class="field mt">A thought to remember <span class="opt">optional</span><textarea class="input" rows="2" data-k="note" placeholder="What just happened?!"></textarea></label>
      <button class="btn btn-primary wide mt" data-k="save">${icon('check')} Save session</button>`,
      onMount(sh, api) {
        const q = (k) => sh.querySelector(`[data-k="${k}"]`);
        sh.querySelectorAll('[data-add]').forEach((c) => { c.onclick = () => { q('page').value = Math.min(tot || Infinity, startP + +c.dataset.add); }; });
        sh.querySelectorAll('.react').forEach((r) => { r.onclick = () => { mood = mood === r.dataset.r ? '' : r.dataset.r; sh.querySelectorAll('.react').forEach((x) => x.classList.toggle('on', x.dataset.r === mood)); }; });
        q('save').onclick = () => {
          const val = audio ? startP + mins : +q('page').value || startP;
          const res = logProgress(b, val, { minutes: mins, mood, note: q('note').value.trim() });
          timer.clear(); ambient.stop();
          api.close();
          if (res.done) { app.go(`#/book/${b.id}`); setTimeout(() => celebrateFinish(b), 400); }
          else { toast(`Session saved — ${fmtMin(mins)}${res.delta > 0 && !audio ? `, ${res.delta} pages` : ''}`, 'check'); app.go(`#/book/${b.id}`); }
        };
      },
    });
  },
});
