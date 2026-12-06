// Account — log in, sign up, forgot password, and (signed in) your account: sync status, password, log out.
import { S } from '../store.js';
import { icon, esc, toast, confirmSheet, openSheet, plural, fmtDate } from '../ui.js';
import { app, defineActions } from '../core.js';
import { cloudState, signUp, signIn, signOut, sendReset, setNewPassword, syncNow } from '../sync.js';

const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="31" cy="27" r="16" fill="none" style="stroke:var(--text)" stroke-width="5.5"/><path d="M39 35h11v22l-5.5-4.6L39 57z" style="fill:var(--accent)"/></svg>';
const EMAIL = /^\S+@\S+\.\S+$/;
let sent = null; // { kind: 'confirm' | 'reset', email } after an email went out
let lastEmail = '';

const ago = (ts) => {
  if (!ts) return 'not yet';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return fmtDate(new Date(ts).toISOString().slice(0, 10));
};

const pwField = (label, auto, extra = '') => `<label class="field"><span class="field-top">${label}${extra}</span>
  <span class="pw-wrap"><input class="input" type="password" name="password" autocomplete="${auto}" minlength="8" required placeholder="At least 8 characters"><button class="pw-show" type="button" data-act="pwShow" aria-label="Show password">Show</button></span></label>`;
const emailField = () => `<label class="field">Email<input class="input" type="email" name="email" autocomplete="email" inputmode="email" required placeholder="you@example.com" value="${esc(lastEmail)}"></label>`;
const shell = (inner) => `<div class="page auth-page"><div class="auth-card rise">${inner}</div><a class="link-sm auth-skip" href="#/">Continue without an account</a></div>`;
const head = (title, sub) => `<span class="auth-mark">${MARK}</span><h1>${title}</h1><p class="muted">${sub}</p>`;

function loginHTML() {
  return shell(`${head('Welcome back', 'Log in to keep your library and ebooks on every device.')}
    <form class="auth-form" data-auth="login" novalidate>
      ${emailField()}
      ${pwField('Password', 'current-password', '<a class="field-link" href="#/forgot">Forgot password?</a>')}
      <p class="auth-msg" data-auth-msg role="status"></p>
      <button class="btn btn-primary wide" type="submit">Log in</button>
    </form>
    <p class="auth-switch">New to Quire? <a href="#/signup">Create an account</a></p>`);
}
function signupHTML() {
  return shell(`${head('Create your account', 'Free. Your books, progress and ebooks sync between your phone and computer.')}
    <form class="auth-form" data-auth="signup" novalidate>
      ${emailField()}
      ${pwField('Password', 'new-password')}
      <p class="auth-msg" data-auth-msg role="status"></p>
      <button class="btn btn-primary wide" type="submit">Create account</button>
    </form>
    <p class="auth-switch">Already have an account? <a href="#/login">Log in</a></p>
    ${S.books.length ? `<p class="muted xs center-text">The ${plural(S.books.length, 'book')} on this device will be added to your new account.</p>` : ''}`);
}
function forgotHTML() {
  return shell(`${head('Reset your password', 'Type the email for your account and we’ll send you a link to choose a new password.')}
    <form class="auth-form" data-auth="forgot" novalidate>
      ${emailField()}
      <p class="auth-msg" data-auth-msg role="status"></p>
      <button class="btn btn-primary wide" type="submit">Send reset link</button>
    </form>
    <p class="auth-switch"><a href="#/login">${icon('back')} Back to log in</a></p>`);
}
function sentHTML() {
  const confirm = sent.kind === 'confirm';
  return shell(`<span class="auth-mark sent">${icon('check')}</span><h1>Check your email</h1>
    <p class="muted">${confirm
    ? `We sent a link to <b>${esc(sent.email)}</b>. Open it to confirm your account, then log in.`
    : `If there's an account for <b>${esc(sent.email)}</b>, a reset link is on its way. Open it on this device to choose a new password.`}</p>
    <p class="muted xs">Nothing after a few minutes? Check your spam folder.</p>
    <div class="auth-form"><a class="btn btn-primary wide" href="#/login" data-act="authSentDone">Back to log in</a></div>`);
}
function offHTML() {
  return shell(`${head('Accounts aren’t set up yet', 'This copy of Quire keeps your library on this device. See supabase/README.md in the project to turn on sign-up.')}`);
}

function accountHTML() {
  const st = cloudState();
  const ebooks = S.books.filter((b) => b.ebook);
  const inCloud = ebooks.filter((b) => b.ebook.cloud).length;
  const initial = (st.email || '?').trim()[0].toUpperCase();
  return `<div class="page account-page">
    <header class="page-head rise"><div><div class="eyebrow">Signed in</div><h1>Account</h1></div></header>
    <section class="card acct-card rise" style="--i:1">
      <span class="acct-avatar" aria-hidden="true">${esc(initial)}</span>
      <div class="grow"><b class="acct-email">${esc(st.email)}</b><div class="muted sm">${st.error ? `<span class="danger-t">${esc(st.error)}</span>` : st.busy ? 'Syncing…' : `Last synced ${ago(st.last)}`}</div></div>
      <span class="sync-pill ${st.error ? 'err' : 'ok'}">${st.error ? 'Problem' : 'Synced'}</span>
    </section>
    <section class="card rise" style="--i:2">
      <div class="card-h"><h3>${icon('repeat')} Sync</h3></div>
      <div class="acct-stats">
        <div><b>${S.books.length}</b><small>${S.books.length === 1 ? 'book' : 'books'}</small></div>
        <div><b>${S.sessions.length}</b><small>reading ${S.sessions.length === 1 ? 'session' : 'sessions'}</small></div>
        <div><b>${inCloud}/${ebooks.length}</b><small>ebooks saved to your account</small></div>
      </div>
      <p class="muted sm mt-s">Changes upload a second after you make them. Quire checks for changes from your other devices when you open it and every 30 seconds while it's open. Ebooks download the first time you open them on another device.</p>
      <label class="field check mt-s"><input type="checkbox" data-setting="uploadEbooks" data-type="bool" ${S.settings.uploadEbooks === false ? '' : 'checked'}> Save uploaded ebooks to my account <span class="opt">off: they stay on the device you add them on</span></label>
      <div class="row gap-s wrap mt-s"><button class="btn btn-primary" data-act="syncNow">${icon('repeat')} Sync now</button></div>
    </section>
    <section class="card rise" style="--i:3">
      <div class="card-h"><h3>${icon('user')} Sign-in</h3></div>
      <div class="row gap-s wrap"><button class="btn" data-act="authPassword">${icon('edit')} Change password</button><button class="btn btn-ghost danger-t" data-act="authOut">Log out</button></div>
      <p class="muted xs mt-s">Logging out keeps your books on this device and in your account.</p>
    </section>
  </div>`;
}

export default {
  title: 'Account',
  render(ctx) {
    const st = cloudState();
    const mode = ctx.path === 'account' ? 'account' : ctx.path;
    if (!st.configured) return offHTML();
    if (st.signedIn) return accountHTML();
    if (sent) return sentHTML();
    if (mode === 'signup') return signupHTML();
    if (mode === 'forgot') return forgotHTML();
    return loginHTML();
  },
  mount(root) {
    const form = root.querySelector('[data-auth]');
    if (!form) return;
    const msg = form.querySelector('[data-auth-msg]');
    const say = (t, ok) => { msg.textContent = t; msg.className = `auth-msg ${ok ? 'ok' : 'err'}`; };
    if (!form.email.value) form.email.focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const kind = form.dataset.auth;
      const email = form.email.value.trim();
      lastEmail = email;
      if (!EMAIL.test(email)) { say('Type the email address for your account.'); form.email.focus(); return; }
      const password = form.password ? form.password.value : '';
      if (form.password && password.length < 8) { say('Passwords are at least 8 characters.'); form.password.focus(); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      say(kind === 'signup' ? 'Creating your account…' : kind === 'forgot' ? 'Sending…' : 'Logging in…', true);
      try {
        if (kind === 'login') { await signIn(email, password); toast('Logged in: syncing your library', 'check', 3200); app.go('#/account'); }
        else if (kind === 'signup') {
          const { needsConfirm } = await signUp(email, password);
          if (needsConfirm) { sent = { kind: 'confirm', email }; app.refresh(); }
          else { toast('Account created', 'check', 3200); app.go('#/account'); }
        } else { await sendReset(email); sent = { kind: 'reset', email }; app.refresh(); }
      } catch (err) { say(err.message); }
      finally { btn.disabled = false; }
    });
  },
};

defineActions({
  pwShow(el) {
    const inp = el.parentElement.querySelector('input');
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    el.textContent = show ? 'Hide' : 'Show';
    el.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  },
  authSentDone() { sent = null; app.go('#/login'); },
  async syncNow() {
    try { const changed = await syncNow(); toast(changed ? 'Synced, with changes from your other devices' : 'Everything is up to date', 'check'); }
    catch (e) { toast(esc(e.message), 'alert', 5000); }
    app.refresh();
  },
  async authOut() {
    if (!(await confirmSheet({ title: 'Log out on this device?', text: 'Your books stay on this device and in your account. Log in again any time to keep syncing.', ok: 'Log out' }))) return;
    await signOut(); sent = null; toast('Logged out', 'check'); app.go('#/login');
  },
  authPassword() {
    openSheet({
      title: 'Change password', cls: 'small',
      body: `<form class="auth-form" data-newpw novalidate>${pwField('New password', 'new-password')}<p class="auth-msg" data-msg role="status"></p><button class="btn btn-primary wide" type="submit">Save password</button></form>`,
      onMount(el, api) {
        const f = el.querySelector('[data-newpw]'), m = f.querySelector('[data-msg]');
        f.password.focus();
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (f.password.value.length < 8) { m.textContent = 'Use at least 8 characters.'; m.className = 'auth-msg err'; return; }
          try { await setNewPassword(f.password.value); api.close(); toast('Password changed', 'check'); }
          catch (err) { m.textContent = err.message; m.className = 'auth-msg err'; }
        });
      },
    });
  },
});
