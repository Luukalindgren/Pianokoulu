// Ruudun koskettimisto. Yksi yhteinen koskettimisto sivun alareunassa;
// kukin näkymä asettaa sille oman alueensa.
import { isWhite, octave, name } from './music.js';
import { emit, onInput } from './input.js';

export class Keyboard {
  constructor(wrap, inner, kbEl) {
    this.wrap = wrap;
    this.inner = inner;
    this.kb = kbEl;
    this.keys = {};
    this.lo = 60;
    this.hi = 72;
    this.showNames = false;
    this.timers = {};
    this.marks = new Set();
    this.pointers = new Map();
    this.ww = 40;
    this.onLayout = null;

    kbEl.addEventListener('pointerdown', (e) => {
      const k = e.target.closest('.key');
      if (!k) return;
      e.preventDefault();
      const m = +k.dataset.m;
      this.pointers.set(e.pointerId, m);
      emit({ type: 'on', note: m, vel: 90, source: 'screen' });
    });
    const up = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      emit({ type: 'off', note: this.pointers.get(e.pointerId), vel: 0, source: 'screen' });
      this.pointers.delete(e.pointerId);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    // Näytä painetut koskettimet (myös MIDI:ltä)
    onInput((ev) => {
      const k = this.keys[ev.note];
      if (!k) return;
      if (ev.type === 'on') k.classList.add('down');
      else k.classList.remove('down');
    });

    let lastW = 0, t;
    const relayout = () => { const w = wrap.clientWidth; if (w !== lastW) { lastW = w; this.build(); } };
    if (window.ResizeObserver) new ResizeObserver(() => { clearTimeout(t); t = setTimeout(relayout, 80); }).observe(wrap);
    else window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(relayout, 150); });
  }

  /** Aseta näkyvä alue; laajennetaan kokonaisiin oktaaveihin C:stä C:hen. */
  setRange(lo, hi, focus = 60) {
    lo = lo - (((lo % 12) + 12) % 12);
    hi = hi + (11 - (((hi % 12) + 12) % 12)) + 1;
    if (hi - lo < 24) hi = lo + 24;
    this.lo = lo;
    this.hi = hi;
    this.focus = focus;
    this.build();
  }

  build() {
    const { kb, lo, hi } = this;
    kb.innerHTML = '';
    this.keys = {};
    let whites = 0;
    for (let m = lo; m <= hi; m++) if (isWhite(m)) whites++;
    const avail = this.wrap.clientWidth - 20;
    const ww = Math.max(28, Math.min(54, Math.floor(avail / whites)));
    this.ww = ww;
    const width = whites * ww;
    this.inner.style.width = width + 'px';
    kb.style.width = width + 'px';
    let xi = 0;
    for (let m = lo; m <= hi; m++) {
      const d = document.createElement('div');
      d.dataset.m = m;
      d.dataset.pc = ((m % 12) + 12) % 12; // Pehmo-teema värittää valkoisten koskettimien täplät sävelittäin
      if (isWhite(m)) {
        d.className = 'key w';
        d.style.left = xi * ww + 'px';
        d.style.width = ww + 'px';
        const label = this.showNames ? name(m) + (m % 12 === 0 ? octave(m) : '') : (m % 12 === 0 ? 'C' + octave(m) : '');
        if (label) { const s = document.createElement('span'); s.textContent = label; d.appendChild(s); }
        d._x = xi * ww;
        d._w = ww;
        xi++;
      } else {
        d.className = 'key b';
        const bw = Math.round(ww * 0.6);
        d.style.left = xi * ww - bw / 2 + 'px';
        d.style.width = bw + 'px';
        d._x = xi * ww - bw / 2;
        d._w = bw;
      }
      if (this.marks.has(m)) d.classList.add('mark');
      this.keys[m] = d;
      kb.appendChild(d);
    }
    const f = this.keys[this.focus] || this.keys[lo];
    if (f && width > this.wrap.clientWidth) this.wrap.scrollLeft = f._x - this.wrap.clientWidth / 2 + ww / 2;
    if (this.onLayout) this.onLayout();
  }

  /** Koskettimen vaakasijainti ja leveys (putoavat nuotit -näkymää varten). */
  geom(m) {
    const k = this.keys[m];
    return k ? { x: k._x, w: k._w, white: isWhite(m) } : null;
  }

  flash(m, cls, ms = 500) {
    const k = this.keys[m];
    if (!k) return;
    clearTimeout(this.timers[m]);
    k.classList.remove('ok', 'bad');
    void k.offsetWidth;
    k.classList.add(cls);
    this.timers[m] = setTimeout(() => k.classList.remove('ok', 'bad'), ms);
  }

  setMarks(set) {
    for (const m of this.marks) if (!set.has(m) && this.keys[m]) this.keys[m].classList.remove('mark');
    for (const m of set) if (this.keys[m]) this.keys[m].classList.add('mark');
    this.marks = new Set(set);
  }

  setShowNames(on) { if (on !== this.showNames) { this.showNames = on; this.build(); } }
}
