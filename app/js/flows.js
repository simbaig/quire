// Quire — shared sheets/flows used by several screens.
import { S, touchSettings, estimateMinutes, addBook, logProgress, setStatus, total, isAudio, today, findDuplicate, finishedWith, thisYear, daysBetween, save, statusLabel, touch, planFor, addDays, challengeProgress, ruleMatches } from './store.js';
import { openSheet, coverHTML, icon, esc, stars, spice, toast, confetti, fmtMin, fileToDataURL, plural, fmtDate } from './ui.js';
import { app } from './core.js';
import { extractColor, guessGenres, findCovers } from './api.js';

export const STATUS_ICON = { reading: 'bookOpen', tbr: 'bookmark', finished: 'check', wishlist: 'tag', paused: 'pause', dnf: 'x' };
/** small coloured status label: dot + text */
export const statusTag = (s) => `<span class="mtbr-st"><i class="dot st-${s}"></i>${statusLabel(s)}</span>`;

export async function colorize(b) {
  if (!b.cover) return;
  const c = (await extractColor(b.cover)) || (b.coverAlt ? await extractColor(b.coverAlt) : null);
  if (c) { b.color = c; save(); }
}

/* ---------- progress ---------- */
export function openProgress(b) {
  const tot = total(b), audio = isAudio(b);
  const steps = audio ? [15, 30, 60] : [10, 25, 50];
  openSheet({
    title: 'Update progress', cls: 'progress-sheet',
    body: `
    <div class="ps-book">${coverHTML(b, 'xs')}<div><div class="ps-title">${esc(b.title)}</div><div class="muted sm">${tot ? (audio ? `${fmtMin(b.progress)} of ${fmtMin(tot)}` : `Page ${b.progress || 0} of ${tot}`) : 'No length yet'}</div></div></div>
    ${tot ? '' : `<label class="field">Total ${audio ? 'length (minutes)' : 'pages'}<input class="input" type="number" inputmode="numeric" data-k="total" placeholder="${audio ? 'e.g. 600' : 'e.g. 320'}"></label>`}
    <div class="ps-big"><button class="icon-btn" data-k="minus" aria-label="Minus one">−</button><input class="ps-val" type="number" inputmode="numeric" value="${b.progress || 0}" data-k="val" aria-label="Current ${audio ? 'minute' : 'page'}"><button class="icon-btn" data-k="plus" aria-label="Plus one">+</button></div>
    <div class="ps-unit muted">${audio ? 'minutes listened' : 'current page'}</div>
    ${tot ? `<input type="range" class="range" min="0" max="${tot}" value="${b.progress || 0}" data-k="range" aria-label="Progress">` : ''}
    <div class="chips center mt-s">${steps.map((s) => `<button class="chip" data-add="${s}">+${audio ? fmtMin(s) : s}</button>`).join('')}${tot ? `<button class="chip on" data-k="end">${icon('check')} Finished it</button>` : ''}</div>
    ${audio ? '' : '<label class="field mt">Minutes spent reading <span class="opt">leave empty and Quire estimates it from your pace</span><input class="input" type="number" inputmode="numeric" data-k="min" placeholder="e.g. 25"></label>'}
    <button class="btn btn-primary wide mt" data-k="save">${icon('check')} Save progress</button>`,
    onMount(el, api) {
      const q = (k) => el.querySelector(`[data-k="${k}"]`);
      const val = q('val'), range = q('range');
      const maxv = () => +(q('total') && q('total').value) || tot || Infinity;
      // show the estimate in the minutes box as the page changes
      const est = () => { const m = q('min'); if (!m) return; const d = Math.round(+val.value || 0) - (+b.progress || 0); m.placeholder = d > 0 ? `about ${estimateMinutes(d)} min (estimated)` : 'e.g. 25'; };
      const set = (v) => { v = Math.max(0, Math.min(maxv(), Math.round(+v || 0))); val.value = v; if (range) range.value = v; est(); };
      if (range) range.oninput = () => { val.value = range.value; est(); };
      val.oninput = () => { if (range) range.value = val.value; est(); };
      q('minus').onclick = () => set(+val.value - 1);
      q('plus').onclick = () => set(+val.value + 1);
      el.querySelectorAll('[data-add]').forEach((c) => { c.onclick = () => set(+val.value + +c.dataset.add); });
      if (q('end')) q('end').onclick = () => set(maxv());
      q('save').onclick = () => {
        if (q('total') && +q('total').value > 0) b.pages = +q('total').value;
        const r = logProgress(b, val.value, { minutes: +(q('min') && q('min').value) || 0 });
        api.close();
        if (r.done) celebrateFinish(b);
        else { toast(r.delta > 0 ? `+${audio ? fmtMin(r.delta) : plural(r.delta, 'page')} logged` : 'Progress saved', 'bookmark'); app.refresh(); }
      };
    },
  });
}

/* ---------- finish celebration ---------- */
export function celebrateFinish(b) {
  setStatus(b, 'finished');
  const n = finishedWith(thisYear()).length, goal = +S.settings.goalBooks || 0;
  const days = b.start && b.finish ? Math.max(1, daysBetween(b.start, b.finish) + 1) : 0;
  confetti();
  if (goal && n === goal) setTimeout(() => { confetti({ count: 220 }); toast(`You reached your ${goal}-book goal for ${thisYear()}!`, 'crown', 4200); }, 900);
  const doneNow = S.challenges.filter((c) => String(c.year) === thisYear() && ruleMatches(c.rule, b) && challengeProgress(c).count === +c.target);
  doneNow.forEach((c, i) => setTimeout(() => { confetti({ count: 160 }); toast(`Challenge complete: ${esc(c.name)}`, 'target', 4200); }, 1400 + i * 1600));
  openSheet({
    cls: 'celebrate',
    body: `<div class="cel" data-book="${b.id}">
      <div class="cel-rays" aria-hidden="true"></div>
      <div class="cel-cover">${coverHTML(b)}</div>
      <div class="eyebrow">The end</div>
      <h2>You finished <em>${esc(b.title)}</em></h2>
      <p class="muted">${days ? `Read in ${plural(days, 'day')} · ` : ''}Book ${n}${goal ? ` of ${goal}` : ''} this year</p>
      <div class="cel-rate"><div class="label">How was it?</div>${stars(b.rating, { size: 34, gap: 6, edit: true })}<div class="mt-s">${spice(b.spice, true)}</div></div>
      <div class="row gap center mt"><button class="btn" data-close>Later</button><a class="btn btn-primary" href="#/book/${b.id}" data-close>${icon('pen')} Write a review</a></div>
    </div>`,
    onClose: () => app.refresh(),
  });
}

/* ---------- add from a search result ---------- */
export function addFromResult(r, preset = 'tbr') {
  const dup = findDuplicate(r.title, r.author);
  let status = ['reading', 'tbr', 'finished', 'wishlist'].includes(preset) ? preset : 'tbr';
  openSheet({
    title: 'Add to your library',
    body: `
    <div class="add-preview">${coverHTML({ ...r, coverAlt: r.alt || '', color: '' }, 'md')}<div><h3 class="serif">${esc(r.title)}</h3><div class="muted">${esc(r.author || 'Unknown author')}</div><div class="muted sm">${[r.year, r.pages ? `${r.pages} pages` : ''].filter(Boolean).join(' · ')}</div></div></div>
    ${dup ? `<div class="note-warn">${icon('alert')}<span>Already in your library — <a href="#/book/${dup.id}" data-close>open it</a></span></div>` : ''}
    <div class="label mt">Put it on</div>
    <div class="status-grid">${['reading', 'tbr', 'finished', 'wishlist'].map((s) => `<button class="st-card st-${s} ${s === status ? 'on' : ''}" data-st="${s}">${icon(STATUS_ICON[s])}${statusLabel(s)}</button>`).join('')}</div>
    <div class="form-grid mt">
      <label class="field">Format<select class="input" data-k="format" data-list="formats">${S.settings.formats.map((f) => `<option>${esc(f)}</option>`).join('')}<option value="__new">Other…</option></select></label>
      <label class="field"><span data-k="plabel">Pages</span><input class="input" type="number" inputmode="numeric" data-k="pages" value="${r.pages || ''}"></label>
      <label class="field" data-k="finwrap" ${status === 'finished' ? '' : 'hidden'}>Finished on<input class="input" type="date" data-k="finish" value="${today()}"></label>
      <label class="field" data-k="pricewrap" ${status === 'wishlist' ? '' : 'hidden'}>Price<input class="input" type="number" step="0.01" inputmode="decimal" data-k="price" placeholder="0.00"></label>
    </div>
    <button class="btn btn-primary wide mt" data-k="add">${icon('plus')} Add book</button>`,
    onMount(el, api) {
      const q = (k) => el.querySelector(`[data-k="${k}"]`);
      el.querySelectorAll('[data-st]').forEach((btn) => {
        btn.onclick = () => {
          status = btn.dataset.st;
          el.querySelectorAll('[data-st]').forEach((x) => x.classList.toggle('on', x === btn));
          q('finwrap').hidden = status !== 'finished';
          q('pricewrap').hidden = status !== 'wishlist';
        };
      });
      q('format').onchange = () => {
        const audio = q('format').value === 'Audiobook';
        q('plabel').textContent = audio ? 'Length (minutes)' : 'Pages';
        q('pages').value = audio ? '' : r.pages || '';
      };
      q('add').onclick = () => {
        const fin = status === 'finished' ? q('finish').value || today() : '';
        const b = addBook({
          title: r.title, author: r.author, cover: r.cover || '', coverAlt: r.alt || '', pages: +q('pages').value || 0, format: q('format').value, status,
          year: r.year || '', isbn: r.isbn || '', description: r.description || '', price: status === 'wishlist' ? q('price').value : '',
          genres: guessGenres([...(r.cats || []), r.title, r.description || ''], S.settings.genres),
          ...(status === 'finished' ? { finish: fin, start: fin } : {}),
        });
        api.close();
        colorize(b);
        toast(`Added to ${statusLabel(status)}`, 'check');
        app.go(`#/book/${b.id}`);
      };
    },
  });
}

/* ---------- manual add ---------- */
export function manualAdd(preset = 'tbr', prefill = {}) {
  let cover = '';
  openSheet({
    title: 'Add a book by hand',
    body: `
    <div class="manual">
      <label class="cover-drop" data-k="drop"><input type="file" accept="image/*" data-k="file" hidden><span>${icon('image')}<br>Add cover</span></label>
      <div class="col gap-s grow">
        <label class="field">Title<input class="input" data-k="title" value="${esc(prefill.title || '')}" placeholder="The book's title"></label>
        <label class="field">Author<input class="input" data-k="author" placeholder="Who wrote it"></label>
      </div>
    </div>
    <div class="form-grid mt">
      <label class="field">Format<select class="input" data-k="format" data-list="formats">${S.settings.formats.map((f) => `<option>${esc(f)}</option>`).join('')}<option value="__new">Other…</option></select></label>
      <label class="field">Pages / minutes<input class="input" type="number" inputmode="numeric" data-k="pages"></label>
      <label class="field">Shelf<select class="input" data-k="status">${['reading', 'tbr', 'finished', 'wishlist', 'paused', 'dnf'].map((s) => `<option value="${s}" ${s === preset ? 'selected' : ''}>${statusLabel(s)}</option>`).join('')}</select></label>
      <label class="field">Genre<select class="input" data-k="genre" data-list="genres"><option value="">—</option>${S.settings.genres.map((g) => `<option>${esc(g)}</option>`).join('')}<option value="__new">Other…</option></select></label>
    </div>
    <button class="btn btn-primary wide mt" data-k="add">${icon('plus')} Add book</button>`,
    onMount(el, api) {
      const q = (k) => el.querySelector(`[data-k="${k}"]`);
      q('file').onchange = async () => {
        const f = q('file').files[0]; if (!f) return;
        cover = await fileToDataURL(f);
        q('drop').style.backgroundImage = `url(${cover})`; q('drop').classList.add('has');
      };
      q('add').onclick = () => {
        const title = q('title').value.trim();
        if (!title) { q('title').focus(); q('title').classList.add('shake'); setTimeout(() => q('title').classList.remove('shake'), 500); return; }
        const b = addBook({ title, author: q('author').value.trim(), cover, pages: +q('pages').value || 0, format: q('format').value, status: q('status').value, genres: q('genre').value ? [q('genre').value] : [] });
        api.close();
        colorize(b);
        toast('Book added', 'check');
        app.go(`#/book/${b.id}`);
      };
      setTimeout(() => q('title').focus(), 350);
    },
  });
}

/* ---------- pick a book from the library ---------- */
export function pickBook({ title = 'Choose a book', filter = () => true, onPick, empty = 'No matching books yet.' }) {
  const list = S.books.filter(filter);
  const row = (b) => `<button class="pick-row" data-id="${b.id}">${coverHTML(b, 'xs')}<span class="grow"><b>${esc(b.title)}</b><small class="muted">${esc(b.author)} · ${statusLabel(b.status)}</small></span>${icon('next')}</button>`;
  openSheet({
    title,
    body: list.length ? `<input class="input" type="search" placeholder="Search…" data-k="q"><div class="pick-list mt-s">${list.map(row).join('')}</div>` : `<p class="muted">${empty}</p>`,
    onMount(el, api) {
      const qi = el.querySelector('[data-k="q"]');
      if (qi) qi.oninput = () => { const s = qi.value.toLowerCase(); el.querySelectorAll('.pick-row').forEach((r) => { const b = S.books.find((x) => x.id === r.dataset.id); r.hidden = !(`${b.title} ${b.author}`.toLowerCase().includes(s)); }); };
      el.querySelectorAll('.pick-row').forEach((r) => { r.onclick = () => { api.close(); onPick(S.books.find((x) => x.id === r.dataset.id)); }; });
    },
  });
}

/* ---------- change cover ---------- */
export function changeCover(b) {
  openSheet({
    title: 'Change cover', cls: 'cover-pick',
    body: `
    <div class="label">Other editions</div>
    <div class="cp-grid" data-k="grid" aria-busy="true">${'<span class="cp-skel"></span>'.repeat(8)}</div>
    <p class="muted xs mt-s" data-k="note">Looking up covers on Google Books and Open Library…</p>
    <div class="label mt">Or use your own</div>
    <label class="btn wide">${icon('upload')} Upload an image<input type="file" accept="image/*" hidden data-k="file"></label>
    <div class="row gap mt-s"><input class="input" data-k="url" placeholder="…or paste an image link"><button class="btn" data-k="use">Use</button></div>
    <a class="btn btn-ghost wide mt-s" target="_blank" rel="noopener" href="https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${b.title} ${(b.author || '').split(',')[0]} book cover`)}">${icon('search')} Search Google Images</a>
    ${b.cover ? `<button class="btn btn-ghost wide mt-s" data-k="rm">${icon('trash')} Remove cover</button>` : ''}`,
    onMount(el, api) {
      const q = (k) => el.querySelector(`[data-k="${k}"]`);
      const apply = async (src) => { b.cover = src; b.coverAlt = ''; b.coverHD = ''; b.color = ''; touch(b); api.close(); app.refresh(); await colorize(b); app.refresh(); toast('Cover updated', 'image'); };
      // covers of other editions, tap one to use it
      findCovers(b).then(({ covers, googleOff }) => {
        const grid = q('grid'), note = q('note');
        if (!grid) return;
        grid.removeAttribute('aria-busy');
        const cur = [b.cover, b.coverHD].filter(Boolean);
        grid.innerHTML = covers.length ? covers.map((c, i) => `<button class="cp-item ${cur.includes(c.src) ? 'on' : ''}" data-i="${i}" aria-label="Use this cover${c.label ? `: ${esc(c.label)}` : ''}" title="${esc([c.from, c.label].filter(Boolean).join(' · '))}">
          <img src="${esc(c.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()" onload="if(this.naturalWidth<12)this.parentNode.remove()">${c.from === 'Google Books' ? '<i class="cp-hd">HD</i>' : ''}</button>`).join('') : '';
        note.textContent = covers.length
          ? `Tap one to use it. HD covers come from Google Books and stay sharp in the banner.${googleOff ? ' Google Books is busy right now, so only Open Library covers are shown.' : ''}`
          : googleOff ? 'No covers found. Google Books is busy right now; try again later, or upload your own below.' : 'No other covers found for this book. Upload your own below.';
        grid.onclick = (e) => { const it = e.target.closest('.cp-item'); if (it) apply(covers[+it.dataset.i].src); };
      }).catch(() => { const n = q('note'), g = q('grid'); if (g) g.innerHTML = ''; if (n) n.textContent = "Couldn't look up covers (offline?). Upload your own below."; });
      q('file').onchange = async () => { const f = q('file').files[0]; if (f) apply(await fileToDataURL(f)); };
      q('use').onclick = () => { const u = q('url').value.trim(); if (/^https?:\/\//.test(u)) apply(u); };
      if (q('rm')) q('rm').onclick = () => { b.cover = ''; b.coverAlt = ''; b.coverHD = ''; b.color = ''; touch(b); api.close(); app.refresh(); };
    },
  });
}

/* ---------- ask for a short name (shelves, challenges) ---------- */
/** Add a name to one of the pick lists (genres, formats, sources); returns the stored spelling. */
export function addToList(key, name) {
  const list = S.settings[key];
  const hit = list.find((x) => x.toLowerCase() === name.trim().toLowerCase());
  if (hit) return hit;
  list.push(name.trim());
  touchSettings();
  return name.trim();
}

export function promptName({ title, label = 'Name', value = '', ok = 'Save', placeholder = '' }) {
  return new Promise((res) => {
    let answered = false;
    openSheet({
      title, cls: 'small',
      body: `<label class="field">${esc(label)}<input class="input" data-k="v" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="40"></label>
        <div class="row gap end mt"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-k="ok">${esc(ok)}</button></div>`,
      onMount(el, api) {
        const inp = el.querySelector('[data-k="v"]');
        const go = () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } answered = true; res(v); api.close(); };
        el.querySelector('[data-k="ok"]').onclick = go;
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        setTimeout(() => inp.focus(), 320);
      },
      onClose: () => { if (!answered) res(null); },
    });
  });
}

/* ---------- finish-by plan ---------- */
export function openPlan(b) {
  const audio = isAudio(b), unit = audio ? 'min' : 'pages';
  const left = Math.max(0, total(b) - (+b.progress || 0));
  const eom = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0); })();
  const eomStr = `${eom.getFullYear()}-${String(eom.getMonth() + 1).padStart(2, '0')}-${String(eom.getDate()).padStart(2, '0')}`;
  const quick = [[addDays(today(), 6), 'In a week'], [addDays(today(), 13), 'In 2 weeks'], [eomStr, 'End of month'], [addDays(today(), 29), 'In 30 days']];
  openSheet({
    title: 'Finish by', cls: 'small',
    body: `<p class="muted sm">${esc(b.title)} · ${audio ? fmtMin(left) : `${left} pages`} left</p>
      ${total(b) ? '' : '<p class="note-warn">Add the page count on the book page first so Quire can work out a daily target.</p>'}
      <div class="chips">${quick.map(([d, l]) => `<button class="chip" data-d="${d}">${l}</button>`).join('')}</div>
      <label class="field mt">Finish date<input class="input" type="date" data-k="date" min="${today()}" value="${esc(b.target || '')}"></label>
      <div class="plan-preview" data-k="prev"></div>
      <div class="row gap end mt">${b.target ? '<button class="btn btn-ghost danger-t" data-k="rm">Remove</button>' : ''}<span class="grow"></span><button class="btn btn-primary" data-k="ok">Save plan</button></div>`,
    onMount(el, api) {
      const inp = el.querySelector('[data-k="date"]'), prev = el.querySelector('[data-k="prev"]');
      const upd = () => {
        if (!inp.value || !total(b)) { prev.innerHTML = ''; return; }
        const days = daysBetween(today(), inp.value) + 1;
        if (days < 1) { prev.innerHTML = '<span class="danger-t">Pick a date from today on.</span>'; return; }
        const doneToday = S.sessions.filter((s) => s.bookId === b.id && s.date === today()).reduce((n, s) => n + (audio ? +s.minutes || 0 : +s.pages || 0), 0);
        const per = Math.max(1, Math.ceil((left + doneToday) / days));
        prev.innerHTML = `<b>${per} ${unit}</b> a day for ${plural(days, 'day')}${audio ? '' : ` · about ${fmtMin((per / 40) * 60)} of reading`}${doneToday ? ` <span class="muted">(today's ${doneToday} already count)</span>` : ''}`;
      };
      el.querySelectorAll('[data-d]').forEach((c) => { c.onclick = () => { inp.value = c.dataset.d; upd(); }; });
      inp.oninput = upd; upd();
      el.querySelector('[data-k="ok"]').onclick = () => {
        if (!inp.value) { inp.focus(); return; }
        b.target = inp.value; touch(b); api.close();
        const p = planFor(b);
        toast(p ? `Plan set: ${p.perDay} ${unit} a day until ${fmtDate(b.target, false)}` : 'Plan saved', 'calendar', 3200);
        app.refresh();
      };
      const rm = el.querySelector('[data-k="rm"]');
      if (rm) rm.onclick = () => { b.target = ''; touch(b); api.close(); toast('Plan removed', 'calendar'); app.refresh(); };
    },
  });
}

/** Compact "today" line for a book with a plan. */
export function planLine(b) {
  const p = planFor(b);
  if (!p) return '';
  const unit = isAudio(b) ? 'min' : 'p';
  if (p.overdue) return `<div class="plan-line late">${icon('calendar')}<span>Planned to finish ${fmtDate(b.target, false)} — <a href="#/book/${b.id}" data-act="planEdit" data-id="${b.id}">pick a new date</a></span></div>`;
  const pctToday = Math.min(100, Math.round((p.doneToday / p.perDay) * 100));
  return `<div class="plan-line ${p.onTrack ? 'ok' : ''}">
    <div class="plan-top">${icon(p.onTrack ? 'check' : 'calendar')}<span>${p.onTrack ? `Today's ${p.perDay}${unit} done` : `Today: ${p.doneToday} / ${p.perDay}${unit}`}</span><small class="muted">by ${fmtDate(b.target, false)}</small></div>
    <div class="pbar thin"><i style="--p:${pctToday}%"></i></div>
  </div>`;
}
