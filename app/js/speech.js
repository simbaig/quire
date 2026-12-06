// Quire — read aloud. The browser's own voices read the book a paragraph at a time; the word being
// read is highlighted and the pages turn by themselves. Uses foliate's TTS helper for the text and marks.

/** The text of one paragraph and where each word starts in it. */
function parseSSML(ssml) {
  if (!ssml) return { text: '', marks: [] };
  const doc = new DOMParser().parseFromString(ssml, 'application/xml');
  const root = doc.documentElement;
  if (!root || doc.getElementsByTagName('parsererror').length) return { text: '', marks: [] };
  let text = '';
  const marks = [];
  (function walk(node) {
    for (const n of node.childNodes) {
      if (n.nodeType === 3 || n.nodeType === 4) text += n.nodeValue;
      else if (n.nodeType === 1) {
        if (n.localName === 'mark') marks.push({ name: n.getAttribute('name'), at: text.length });
        else if (n.localName === 'break') text += ' ';
        else walk(n);
      }
    }
  })(root);
  return { text, marks };
}

/** Long paragraphs are read in sentence-sized parts: some voices stop after about 15 seconds of speech. */
function parts(text, max = 230) {
  // sentences (every character belongs to exactly one, so the offsets stay right)
  const sentences = [];
  const re = /[^.!?…;]+(?:[.!?…;]+["'”’)\]]*)?|[.!?…;]+/g;
  let m;
  while ((m = re.exec(text))) sentences.push({ s: m[0], at: m.index });
  // a very long sentence is broken at a comma or a space
  const pieces = [];
  for (const { s, at } of sentences) {
    let off = 0;
    while (s.length - off > max) {
      const chunk = s.slice(off, off + max);
      let cut = chunk.lastIndexOf(', ');
      if (cut < max / 3) cut = chunk.lastIndexOf(' ');
      if (cut < 1) cut = max - 1;
      pieces.push({ s: s.slice(off, off + cut + 1), at: at + off });
      off += cut + 1;
    }
    pieces.push({ s: s.slice(off), at: at + off });
  }
  // short sentences are read together
  const out = [];
  let cur = null;
  for (const p of pieces) {
    if (cur && cur.text.length + p.s.length <= max) cur.text += p.s;
    else { if (cur) out.push(cur); cur = { text: p.s, at: p.at }; }
  }
  if (cur) out.push(cur);
  const real = out.filter((p) => p.text.trim());
  return real.length ? real : [{ text, at: 0 }];
}

export const speechSupported = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

export class Speaker {
  constructor({ view, lang = '', rate = 1, voice = '', isVisible = () => false, onState = () => {}, onError = () => {} }) {
    Object.assign(this, { view, lang, rate, voiceName: voice, isVisible, onState, onError });
    this.active = false;   // reading (or paused in the middle of reading)
    this.paused = false;
    this.navigating = false; // moving to the next chapter by itself
    this.block = null;
    this.utt = null;
    this.lastCancel = 0;
  }

  voices() { return speechSupported() ? speechSynthesis.getVoices() : []; }
  /** Your chosen voice, else a good one in the book's language (natural voices first). */
  pickVoice() {
    const all = this.voices();
    if (!all.length) return null;
    if (this.voiceName) { const v = all.find((x) => x.name === this.voiceName); if (v) return v; }
    const lang = String(this.lang || navigator.language || 'en').toLowerCase().split('-')[0];
    const same = all.filter((v) => String(v.lang).toLowerCase().replace('_', '-').startsWith(lang));
    const pool = same.length ? same : all;
    const prefer = (v) => (/natural|neural|premium|enhanced/i.test(v.name) ? 4 : 0) + (v.localService ? 1 : 0) + (v.default ? 2 : 0)
      + (String(v.lang).toLowerCase() === String(navigator.language || '').toLowerCase() ? 1 : 0);
    return [...pool].sort((a, b) => prefer(b) - prefer(a))[0];
  }

  async #init() { await this.view.initTTS('word', (r) => this.#highlight(r)); }

  /** Start reading from a spot (a range in the book), or from the top of the chapter. */
  async start(range) {
    if (!speechSupported()) { this.onError('not-supported'); return; }
    this.#cancel();
    this.active = true; this.paused = false; this.navigating = false;
    try { await this.#init(); } catch (e) { this.stop(); this.onError('no-text'); return; }
    let ssml = null;
    try { ssml = range ? this.view.tts.from(range) : this.view.tts.start(); } catch (e) { ssml = null; }
    if (!ssml) { try { ssml = this.view.tts.start(); } catch (e) { ssml = null; } }
    this.onState();
    this.#speakBlock(ssml);
  }

  #speakBlock(ssml) {
    if (!this.active || this.paused) return;
    if (!ssml) { this.#nextChapter(); return; }
    const { text, marks } = parseSSML(ssml);
    if (!text.trim()) { this.#speakBlock(this.view.tts.next()); return; }
    this.block = { marks, parts: parts(text), i: 0 };
    this.#speakPart();
  }

  #speakPart() {
    const blk = this.block;
    if (!blk || !this.active || this.paused) return;
    const part = blk.parts[blk.i];
    if (!part) { this.#speakBlock(this.view.tts.next()); return; }
    const u = new SpeechSynthesisUtterance(part.text);
    const v = this.pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else if (this.lang) u.lang = this.lang;
    u.rate = this.rate;
    u.onboundary = (e) => { if (this.utt === u && (!e.name || e.name === 'word')) this.#mark(part.at + e.charIndex); };
    u.onend = () => { if (this.utt !== u || !this.active || this.paused) return; blk.i++; this.#speakPart(); };
    u.onerror = (e) => {
      if (this.utt !== u || e.error === 'interrupted' || e.error === 'canceled') return;
      this.stop(); this.onError(e.error || 'error');
    };
    this.utt = u;
    this.#mark(part.at); // show where we are, even with voices that don't report each word
    const go = () => { if (this.utt !== u) return; try { if (speechSynthesis.paused) speechSynthesis.resume(); } catch (e) { /* ignore */ } speechSynthesis.speak(u); };
    // Chrome can drop an utterance queued right after cancel()
    if (Date.now() - this.lastCancel < 120) setTimeout(go, 120); else go();
  }

  #mark(at) {
    const marks = this.block ? this.block.marks : [];
    let name = null;
    for (const m of marks) { if (m.at <= at) name = m.name; else break; }
    if (name != null) { try { this.view.tts.setMark(name); } catch (e) { /* the page moved on */ } }
  }

  #highlight(range) {
    try {
      const doc = range.startContainer.ownerDocument, win = doc.defaultView;
      if (win && win.CSS && win.CSS.highlights && win.Highlight) win.CSS.highlights.set('quire-tts', new win.Highlight(range));
      this.hlDoc = doc;
      if (!this.isVisible(range)) this.view.renderer.scrollToAnchor(range, true);
    } catch (e) { /* nothing to show */ }
  }
  #clearHighlight() { try { this.hlDoc && this.hlDoc.defaultView.CSS.highlights.delete('quire-tts'); } catch (e) { /* gone */ } }

  /** End of a chapter: carry on into the next one. */
  async #nextChapter() {
    const r = this.view.renderer, before = this.view.tts && this.view.tts.doc;
    this.navigating = true;
    try {
      await r.nextSection();
      await new Promise((res) => setTimeout(res, 150));
      const doc = r.getContents && r.getContents()[0] && r.getContents()[0].doc;
      if (!this.active) return;
      if (!doc || doc === before) { this.stop(); this.onState('end'); return; }
      await this.#init();
      this.navigating = false;
      this.#speakBlock(this.view.tts.start());
    } catch (e) { this.stop(); } finally { this.navigating = false; }
  }

  #cancel() { this.utt = null; this.lastCancel = Date.now(); try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }

  pause() { if (!this.active || this.paused) return; this.paused = true; this.#cancel(); this.onState(); }
  resume() {
    if (!this.active) return this.start();
    this.paused = false; this.onState();
    let ssml = null;
    try { ssml = this.view.tts.resume(); } catch (e) { ssml = null; }
    this.#speakBlock(ssml);
  }
  toggle(range) { if (!this.active) return this.start(range); return this.paused ? this.resume() : this.pause(); }
  /** Previous or next paragraph. */
  skip(dir) {
    if (!this.active) return;
    this.#cancel(); this.paused = false;
    let ssml = null;
    try { ssml = dir < 0 ? this.view.tts.prev() : this.view.tts.next(); } catch (e) { ssml = null; }
    if (dir < 0 && !ssml) { try { ssml = this.view.tts.start(); } catch (e) { ssml = null; } }
    this.onState();
    this.#speakBlock(ssml);
  }
  /** You turned the page yourself: read from the top of the new page. */
  async restartAt(range) {
    if (!this.active || this.paused || this.navigating) return;
    this.#cancel();
    try { await this.#init(); } catch (e) { return; }
    let ssml = null;
    try { ssml = this.view.tts.from(range); } catch (e) { ssml = null; }
    if (!ssml) { try { ssml = this.view.tts.start(); } catch (e) { ssml = null; } }
    this.#speakBlock(ssml);
  }
  setRate(r) {
    this.rate = r;
    if (this.active && !this.paused) { this.#cancel(); let ssml = null; try { ssml = this.view.tts.resume(); } catch (e) { ssml = null; } this.#speakBlock(ssml); }
  }
  setVoice(name) {
    this.voiceName = name;
    if (this.active && !this.paused) { this.#cancel(); let ssml = null; try { ssml = this.view.tts.resume(); } catch (e) { ssml = null; } this.#speakBlock(ssml); }
  }
  stop() {
    const was = this.active;
    this.active = false; this.paused = false; this.block = null;
    this.#cancel();
    this.#clearHighlight();
    if (was) this.onState();
  }
}
