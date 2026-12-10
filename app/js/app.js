// Quire — boot, router, navigation and global interactions.
import { S, load, save, getBook, touch, touchSettings, backfillMinutes } from './store.js';
import { initSync, onSync, setNewPassword } from './sync.js';
import { importEbooks } from './ebook.js';
import { importClippings } from './clippings.js';
import { promptName, addToList } from './flows.js';
import { isEbookName, FORMAT_LIST } from './files.js';
import readerView from './views/reader.js';
import account from './views/account.js';
import nextView from './views/next.js';
import wrapped from './views/wrapped.js';
import { app, ACTIONS, defineActions } from './core.js';
import { $, icon, esc, countUps, initTooltips, starFillPx, reduced, closeAllSheets, burst, coverHTML, toast, openSheet, plural } from './ui.js';
import { initBackground, initTilt, refreshBackground } from './fx.js';
import home from './views/home.js';
import library from './views/library.js';
import book from './views/book.js';
import add from './views/add.js';
import planner from './views/planner.js';
import stats from './views/stats.js';
import settings from './views/settings.js';
import { handleQuick } from './quick.js';
import './review.js';

const ROUTES = [
  [/^$/, home, 'home'],
  [/^library$/, library, 'library'],
  [/^book\/([\w-]+)$/, book, 'library'],
  [/^add$/, add, 'add'],
  [/^planner(?:\/(\w+))?$/, planner, 'planner'],
  [/^stats$/, stats, 'stats'],
  [/^settings$/, settings, 'settings'],
  [/^(?:account|login|signup|forgot)$/, account, 'account'],
  [/^read\/([\w-]+)$/, readerView, ''],
  [/^next$/, nextView, 'planner'],
  [/^wrapped$/, wrapped, ''],
];
let current = null;

const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="31" cy="27" r="16" fill="none" style="stroke:var(--text)" stroke-width="5.5"/><path d="M39 35h11v22l-5.5-4.6L39 57z" style="fill:var(--accent)"/></svg>';
export const THEME_IDS = ['nothing', 'spotify', 'te', 'gumroad', 'win95'];
// earlier themes move to the closest brand theme
const OLD_THEMES = { amoled: 'nothing', midnight: 'nothing', espresso: 'nothing', academia: 'nothing', forest: 'spotify', sea: 'spotify', letterboxd: 'spotify', paper: 'te', sage: 'te', matcha: 'te', rose: 'te', kindle: 'te' };

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [p, qs = ''] = h.split('?');
  return { path: decodeURIComponent(p.replace(/\/$/, '')), query: Object.fromEntries(new URLSearchParams(qs)) };
}

/** mode: 'nav' = entrance animation + scroll to top, 'anim' = animate in place, 'static' = quiet re-render */
function render(mode = 'static') {
  const { path, query } = parse();
  let m = null, view = home, tab = 'home';
  for (const [re, v, t] of ROUTES) { const x = path.match(re); if (x) { m = x; view = v; tab = t; break; } }
  if (!m) m = [''];
  const ctx = { params: m.slice(1), query, path };
  // a view with something open (the book you're reading) takes a quiet refresh in place instead of starting over
  if (mode === 'static' && current && current.view === view && current.ctx.path === path && view.refresh && view.refresh(ctx) !== false) return;
  if (current && current.view.unmount) current.view.unmount();
  current = { view, ctx, tab };
  app.route = ctx;
  const main = $('#view'), y = scrollY;
  main.className = `view${mode === 'static' ? ' static' : ''}`;
  main.innerHTML = view.render(ctx);
  document.body.classList.toggle('focus', !!view.focus);
  document.title = `${view === home ? '' : `${view.title} · `}Quire`;
  if (view.mount) view.mount(main, ctx);
  countUps(main);
  setNav(tab);
  // from the app icon's long-press menu: ./#/?quick=progress | read | quote
  if (ctx.query.quick && view === home) { const k = ctx.query.quick; history.replaceState(null, '', '#/'); setTimeout(() => handleQuick(k), 350); }
  scrollTo({ top: mode === 'nav' ? 0 : y, behavior: 'instant' });
}
app.refresh = (anim) => render(anim ? 'anim' : 'static');
app.go = (h) => { if (location.hash === h || (h === '#/' && !location.hash)) render('static'); else location.hash = h; };

/* ---------------- navigation ---------------- */
const NAV = [['home', '#/', 'home', 'Home'], ['library', '#/library', 'library', 'Library'], ['add', '#/add', 'plus', 'Add'], ['planner', '#/planner', 'calendar', 'Planner'], ['stats', '#/stats', 'chart', 'Stats']];
function renderNav() {
  $('#nav').innerHTML = `<a class="nav-brand" href="#/"><span class="logo">${LOGO}</span><span>Quire</span></a><span class="nav-ind" aria-hidden="true"></span>${NAV.map(([k, h, ic, l]) => `<a href="${h}" data-tab="${k}" class="${k === 'add' ? 'nav-add' : ''}" ${k === 'add' ? 'data-act="quickMenu"' : ''} aria-label="${l}">${icon(ic)}<span>${k === 'add' ? l : l.split(' ')[0]}</span></a>`).join('')}<a href="#/account" data-tab="account" class="nav-desk nav-account">${icon('user')}<span>Account</span></a><a href="#/settings" data-tab="settings" class="nav-desk">${icon('settings')}<span>Settings</span></a>`;
}
function setNav(tab) {
  $('#nav').querySelectorAll('a[data-tab]').forEach((a) => { a.classList.toggle('on', a.dataset.tab === tab); a.toggleAttribute('aria-current', a.dataset.tab === tab); });
  moveInd();
}
function moveInd() {
  const nav = $('#nav'), ind = nav.querySelector('.nav-ind'), a = nav.querySelector('a.on:not(.nav-add)');
  if (!a || a.offsetParent === null) { ind.style.opacity = 0; return; }
  ind.style.opacity = 1;
  ind.style.transform = `translateX(${a.offsetLeft + a.offsetWidth / 2 - 14}px)`;
}

/* ---------------- theme & motion ---------------- */
app.applyTheme = () => {
  let t = S.settings.theme;
  if (OLD_THEMES[t]) { t = OLD_THEMES[t]; S.settings.theme = t; save(); }
  if (!THEME_IDS.includes(t)) t = 'nothing';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('folio-theme', t); } catch (e) { /* ignore */ }
  document.documentElement.classList.toggle('reduce-motion', reduced());
  requestAnimationFrame(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    refreshBackground();
  });
};

/* ---------------- global interactions ---------------- */
const bookOfEl = (el) => { const w = el.closest('[data-book]'); return w ? getBook(w.dataset.book) : null; };
function val(el) {
  const t = el.dataset.type;
  if (t === 'bool') return el.checked;
  if (t === 'num') return el.value === '' ? 0 : +el.value;
  if (t === 'list') return el.value.split(',').map((s) => s.trim()).filter(Boolean);
  return el.value.trim();
}
function savedHint(el) {
  const h = el.closest('.card') && el.closest('.card').querySelector('[data-saved]');
  if (!h) return;
  h.textContent = 'saved ✓'; h.classList.add('on');
  clearTimeout(h._t); h._t = setTimeout(() => h.classList.remove('on'), 1400);
}

// stars
const starVal = (el, x) => {
  const cs = getComputedStyle(el), sz = parseFloat(cs.getPropertyValue('--sz')), gap = parseFloat(cs.getPropertyValue('--gap'));
  const idx = Math.floor(x / (sz + gap)), within = (x - idx * (sz + gap)) / sz;
  return Math.max(0.5, Math.min(5, idx + (within <= 0.5 ? 0.5 : 1)));
};
const setStarFill = (el, v) => {
  const cs = getComputedStyle(el);
  el.querySelector('.s-fill').style.width = `${starFillPx(v, parseFloat(cs.getPropertyValue('--sz')), parseFloat(cs.getPropertyValue('--gap')))}px`;
};
function commitStars(el, v) {
  const b = bookOfEl(el); if (!b) return;
  b.rating = v; touch(b);
  el.dataset.value = v; el.setAttribute('aria-valuenow', v);
  setStarFill(el, v);
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  if (v === 5) burst(el, ['★']);
}

document.addEventListener('click', (e) => {
  const st = e.target.closest('[data-stars]');
  if (st) { const r = st.getBoundingClientRect(); let v = starVal(st, e.clientX - r.left); if (v === +st.dataset.value) v = 0; commitStars(st, v); return; }
  const sp = e.target.closest('[data-spice] [data-v]');
  if (sp) {
    const b = bookOfEl(sp); if (!b) return;
    const v = +sp.dataset.v; b.spice = b.spice === v ? 0 : v; touch(b);
    sp.parentElement.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', +x.dataset.v <= b.spice));
    if (b.spice) sp.animate([{ transform: 'scale(1.5) rotate(-12deg)' }, { transform: 'none' }], { duration: 400, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    return;
  }
  const el = e.target.closest('[data-act]');
  if (el) {
    const fn = ACTIONS[el.dataset.act];
    if (fn) { if (el.tagName !== 'INPUT') e.preventDefault(); fn(el, e); }
    return;
  }
  const h = e.target.closest('[data-href]');
  if (h && !e.target.closest('a,button')) app.go(h.dataset.href);
});
document.addEventListener('keydown', (e) => {
  const st = e.target.closest && e.target.closest('[data-stars]');
  if (st && ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.5 : -0.5;
    commitStars(st, Math.max(0, Math.min(5, (+st.dataset.value || 0) + d)));
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-spice] [data-v]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('pointermove', (e) => {
  const st = e.target.closest && e.target.closest('[data-stars]');
  if (st && e.pointerType === 'mouse') { const r = st.getBoundingClientRect(); setStarFill(st, starVal(st, e.clientX - r.left)); }
}, { passive: true });
document.addEventListener('pointerout', (e) => {
  const st = e.target.closest && e.target.closest('[data-stars]');
  if (st && !st.contains(e.relatedTarget)) setStarFill(st, +st.dataset.value || 0);
});

/* "Other…" in a genre, format or source menu: name a new one, add it to the list and pick it */
const NEW_ITEM = { genres: ['New genre', 'Genre', 'e.g. Cozy fantasy'], formats: ['New format', 'Format', 'e.g. Comic, Large print'], sources: ['New source', 'Source', 'e.g. Book swap, Indie shop'] };
async function pickNewListItem(el) {
  const key = el.dataset.list, [title, label, placeholder] = NEW_ITEM[key] || ['New item', 'Name', ''];
  el.value = el.dataset.prev ?? (el.options[0] ? el.options[0].value : '');
  const name = await promptName({ title, label, placeholder, ok: 'Add' });
  if (!name) return;
  const v = addToList(key, name);
  if (![...el.options].some((o) => o.value === v)) el.add(new Option(v, v), el.options[el.options.length - 1]);
  el.value = v;
  el.dataset.prev = v;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
document.addEventListener('focusin', (e) => { const t = e.target; if (t.matches && t.matches('select[data-list]')) t.dataset.prev = t.value; });

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.matches && el.matches('select[data-list]')) {
    if (el.value === '__new') { pickNewListItem(el); return; }
    el.dataset.prev = el.value;
  }
  // any "Upload ebooks" / "Attach an ebook file" picker
  if (el.matches && el.matches('input[type="file"][data-ebook-input]')) {
    const files = [...el.files];
    el.value = '';
    if (files.length) { closeAllSheets(); addEbookFiles(files, el.dataset.attach ? { attachTo: getBook(el.dataset.attach) } : {}); }
    return;
  }
  // "Import Kindle highlights": the My Clippings.txt file from a Kindle
  if (el.matches && el.matches('input[type="file"][data-clippings]')) {
    const f = el.files[0];
    el.value = '';
    if (f) importClippings(f);
    return;
  }
  // "Add a folder" where a live folder link isn't possible (Firefox, phones): copy its ebooks to this device only
  if (el.matches && el.matches('input[type="file"][data-ebook-folder]')) {
    const files = [...el.files].filter((f) => isEbookName(f.name));
    el.value = '';
    if (!files.length) { toast(`No ${FORMAT_LIST} files in that folder`, 'alert', 4000); return; }
    addEbookFiles(files, { local: true });
    return;
  }
  if (el.dataset.field !== undefined) {
    const b = bookOfEl(el); if (!b) return;
    b[el.dataset.field] = val(el); touch(b);
    if (el.hasAttribute('data-refresh')) app.refresh(); else savedHint(el);
  } else if (el.dataset.setting !== undefined) {
    S.settings[el.dataset.setting] = val(el); touchSettings();
    if (el.dataset.setting === 'motion' || el.dataset.setting === 'particles') app.applyTheme();
    toast('Saved', 'check', 1200);
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.field !== undefined && el.hasAttribute('data-live')) { const b = bookOfEl(el); if (!b) return; b[el.dataset.field] = el.value; touch(b); savedHint(el); }
});

/* ---------------- install / service worker ---------------- */
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  app.installPrompt = e;
  if (current && (current.view === home || current.view === settings)) app.refresh();
});
addEventListener('appinstalled', () => {
  app.installPrompt = null;
  toast('Quire is installed', 'phone', 3000);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
});
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW registration failed', err)));
}

/* ---------------- accounts: choose a new password after a reset link ---------------- */
function askNewPassword() {
  openSheet({
    title: 'Choose a new password', cls: 'small',
    body: `<form data-newpw><label class="field">New password<input class="input" type="password" name="pw" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label><p class="auth-msg" data-msg role="status"></p><div class="row end mt-s"><button class="btn btn-primary" type="submit">Save password</button></div></form>`,
    onMount(el, api) {
      const form = el.querySelector('[data-newpw]');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = form.querySelector('[data-msg]');
        if (form.pw.value.length < 8) { msg.textContent = 'Use at least 8 characters.'; msg.className = 'auth-msg err'; return; }
        try { await setNewPassword(form.pw.value); api.close(); toast('Password changed. You are signed in.', 'check', 4000); }
        catch (err) { msg.textContent = err.message; msg.className = 'auth-msg err'; }
      });
    },
  });
}

/* ---------------- drop ebook files anywhere to add them ---------------- */
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; dragDepth++; document.body.classList.add('dropping'); });
addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.body.classList.remove('dropping'); });
addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); dragDepth = 0; document.body.classList.remove('dropping');
  const files = [...e.dataTransfer.files].filter((f) => isEbookName(f.name));
  if (!files.length) { toast(`Drop ${FORMAT_LIST} files to add them`, 'alert', 4000); return; }
  await addEbookFiles(files);
});
/** Shared by the drop target, the Add page and the Library. */
export async function addEbookFiles(files, opts = {}) {
  toast(files.length > 1 ? `Adding ${plural(files.length, 'ebook')}…` : 'Adding the ebook…', 'upload', 2000);
  const r = await importEbooks(files, opts);
  const n = r.added.length + r.attached.length;
  if (r.failed.length) toast(esc(`${r.failed[0].name} ${r.failed[0].why}${r.failed.length > 1 ? ` (and ${r.failed.length - 1} more)` : ''}`), 'alert', 6000);
  if (n === 1) { toast(r.added.length ? 'Ebook added' : `File added to ${esc(r.attached[0].title)}`, 'check'); app.go(`#/book/${(r.added[0] || r.attached[0]).id}`); }
  else if (n > 1) { toast(`Added ${plural(n, 'ebook')}`, 'check'); app.go('#/library'); }
  else app.refresh();
  return r;
}
app.addEbookFiles = addEbookFiles;

/* ---------------- boot ---------------- */
(async function boot() {
  await load();
  // once per device: page updates logged with no minutes get estimated ones, so time read counts
  try { if (!localStorage.getItem('quire-minutes-v1')) { backfillMinutes(); localStorage.setItem('quire-minutes-v1', '1'); } } catch (e) { /* storage blocked */ }
  app.applyTheme();
  renderNav();
  initBackground();
  initTilt();
  initTooltips();
  addEventListener('hashchange', () => { closeAllSheets(); render('nav'); });
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(moveInd, 120); });
  render('nav');
  document.body.classList.add('ready');
  // background sync: re-render when another device's changes arrive (but never while typing)
  let lastErr = '';
  onSync((st, changed, event) => {
    if (event === 'recovery') askNewPassword();
    else if (event === 'confirmed') toast('Email confirmed. Sign in with your email and password.', 'check', 6000);
    else if (event && event.startsWith('link-error:')) toast(esc(event.slice(11)), 'alert', 7000);
    // keep any sync indicator on screen up to date
    document.querySelectorAll('.sync-chip').forEach((el) => {
      el.classList.toggle('busy', !!st.busy);
      el.classList.toggle('err', !st.busy && !!st.error);
      el.classList.toggle('ok', !st.busy && !st.error);
      const tip = st.busy ? 'Syncing…' : st.error ? `Sync problem: ${st.error}` : 'Synced';
      el.dataset.tip = tip; el.setAttribute('aria-label', tip);
    });
    if (st.error && !st.busy && st.error !== lastErr) { lastErr = st.error; toast(`Sync: ${st.error}`, 'alert', 5000); }
    if (!st.error) lastErr = '';
    if (changed) {
      const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      app.applyTheme();
      if (!typing && !document.querySelector('.sheet-wrap')) app.refresh();
    } else if (current && (current.view === settings || current.view === account) && !document.querySelector('.sheet-wrap')
      && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) app.refresh();
    // signing in or out elsewhere (another tab, an expired session) moves the account pages along
    if (event === 'signed-out' && current && current.view === account) app.go('#/login');
  });
  initSync();
  const sp = document.getElementById('splash');
  if (sp) { sp.classList.add('gone'); setTimeout(() => sp.remove(), 900); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveInd);
})();
