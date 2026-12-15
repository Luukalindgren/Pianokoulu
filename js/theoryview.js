// Teoriasivu: koko ruudun paneeli, jossa termit ja havainnekuvat (SVG-nuotit ja koskettimisto).
// Sisältö ja harjoitusten termit tulevat js/theory.js:stä. Avataan yläpalkin Teoria-napista,
// Oppimispolulta ja harjoitusnäkymän ?-napista, jolloin ylimpänä näkyvät harjoituksen termit.
import { SECTIONS, findItem, parseStaff, finnishName, beatsOf } from './theory.js';
import { G_CLEF, F_CLEF } from './clefs.js';
import * as Gl from './glyphs.js';
import { BOTTOM_DIA, isWhite, name } from './music.js';
import * as audio from './audio.js';

const NS = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, parent = null, text = null) {
  const e = tag.includes(':') ? document.createElementNS(NS, tag.split(':')[1]) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
const svgEl = (tag, attrs, parent) => el('svg:' + tag, attrs, parent);
const glyph = (g, x, y, parent, cls) => svgEl('path', { d: g.d, transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})`, ...(cls ? { class: cls } : {}) }, parent);

const ACC = { 1: Gl.accidentalSharp, '-1': Gl.accidentalFlat, 0: Gl.accidentalNatural };
const REST = { 1: Gl.restWhole, 2: Gl.restHalf, 4: Gl.restQuarter, 8: Gl.rest8th, 16: Gl.rest16th };
const STEM = 35;
// Sävellajin etumerkit G-avaimella: [kirjain 0 = C … 6 = H, oktaavi]; F-avaimella kaksi oktaavia alempana.
const SHARPS = [[3, 5], [0, 5], [4, 5], [1, 5], [5, 4], [2, 5], [6, 4]];
const FLATS = [[6, 4], [2, 5], [5, 4], [1, 5], [4, 4], [0, 5], [3, 4]];

/** Piirrä nuottikuva. Viivaväli = 10 yksikköä, viivasto y = 30…70. */
export function staffSvg(fig) {
  const clef = fig.clef || 'G';
  const bd = BOTTOM_DIA[clef];
  const yOf = (d) => 70 - (d - bd) * 5;
  const events = parseStaff(fig.staff);
  const noteEvents = events.filter((e) => e.type !== 'bar');
  let labels = fig.labels || null;
  if (!labels && fig.names) labels = noteEvents.map((e) => (e.type === 'note' ? e.notes.map(finnishName).join(' ') : ''));

  const svg = svgEl('svg', { class: 'thstaff', role: 'img' });
  const g = svgEl('g', {}, svg);
  let x = 4;
  glyph({ d: clef === 'G' ? G_CLEF : F_CLEF }, 4, clef === 'G' ? 60 : 40, g);
  x = 38;
  if (fig.sf) {
    const list = (fig.sf > 0 ? SHARPS : FLATS).slice(0, Math.abs(fig.sf));
    list.forEach(([letter, oct], i) => glyph(fig.sf > 0 ? Gl.accidentalSharp : Gl.accidentalFlat, x + i * 9, yOf((oct - (clef === 'F' ? 2 : 0)) * 7 + letter), g));
    x += list.length * 9 + 4;
  }
  if (fig.time) {
    const [top, bot] = fig.time.split('/');
    for (const [t, y] of [[top, 48], [bot, 68]]) svgEl('text', { x: x + 9, y, class: 'thtime' }, g).textContent = t;
    x += 22;
  }
  x += 8;

  // Asettelu: x-paikat ja varsien suunnat
  let li = 0;
  const groups = new Map();
  for (const e of events) {
    if (e.type === 'bar') { e.x = x + 2; x += 16; continue; }
    e.label = labels ? labels[li++] ?? '' : '';
    if (e.type === 'note' && e.notes.some((n) => n.acc !== null)) x += 12;
    e.x = x;
    const base = e.beam ? 22 : e.value === 1 ? 38 : 32;
    x += Math.max(base, e.label.length * 6.2 + 6);
    if (e.type === 'note') {
      const key = e.beam || Symbol('yksin');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
  }
  for (const list of groups.values()) {
    const dias = list.flatMap((e) => e.notes.map((n) => n.dia));
    const up = dias.reduce((a, b) => a + b, 0) / dias.length < bd + 4;
    for (const e of list) e.up = up;
  }
  const width = Math.max(x, 80);
  let minY = 30, maxY = 70;

  // Viivasto
  for (let i = 0; i < 5; i++) svgEl('line', { x1: 0, x2: width, y1: 30 + i * 10, y2: 30 + i * 10, class: 'thl' }, g);
  for (const e of events) if (e.type === 'bar') svgEl('line', { x1: e.x, x2: e.x, y1: 30, y2: 70, class: 'thl' }, g);

  const stems = new Map();
  for (const e of events) {
    if (e.type === 'rest') {
      glyph(REST[e.value], e.x, e.value === 1 ? 40 : 50, g);
      if (e.dot) svgEl('circle', { cx: e.x + 16, cy: 45, r: 1.6 }, g);
      continue;
    }
    if (e.type !== 'note') continue;
    const head = e.value === 1 ? Gl.noteheadWhole : e.value === 2 ? Gl.noteheadHalf : Gl.noteheadBlack;
    const hw = head.w;
    e.cx = e.x + hw / 2;
    const sorted = e.notes.slice().sort((a, b) => a.dia - b.dia);
    const lo = sorted[0].dia, hi = sorted[sorted.length - 1].dia;
    for (let s = bd - 2; s >= lo; s -= 2) svgEl('line', { x1: e.x - 4, x2: e.x + hw + 4, y1: yOf(s), y2: yOf(s), class: 'thl' }, g);
    for (let s = bd + 10; s <= hi; s += 2) svgEl('line', { x1: e.x - 4, x2: e.x + hw + 4, y1: yOf(s), y2: yOf(s), class: 'thl' }, g);
    let prev = null, shifted = false, accShift = 0;
    for (const n of e.up ? sorted : sorted.slice().reverse()) {
      let hx = e.x;
      if (prev && Math.abs(prev.dia - n.dia) === 1 && !shifted) { hx = e.up ? e.x + hw - 1 : e.x - hw + 1; shifted = true; } else shifted = false;
      prev = n;
      const y = yOf(n.dia);
      glyph(head, hx, y, g);
      if (n.acc !== null) {
        const a = ACC[n.acc];
        glyph(a, e.x - (a.w + 3) - accShift, y, g);
        accShift = accShift ? 0 : a.w + 2;
      }
      if (e.dot) svgEl('circle', { cx: e.x + hw + 5, cy: y - ((n.dia - bd) % 2 === 0 ? 5 : 0), r: 1.6 }, g);
      minY = Math.min(minY, y - 6);
      maxY = Math.max(maxY, y + 6);
    }
    if (e.value === 1) continue;
    const yLo = yOf(lo), yHi = yOf(hi);
    const st = { x: e.up ? e.x + hw - 0.6 : e.x + 0.6, from: e.up ? yLo : yHi, tip: e.up ? yHi - STEM : yLo + STEM, up: e.up, value: e.value };
    if (e.beam) {
      if (!stems.has(e.beam)) stems.set(e.beam, []);
      stems.get(e.beam).push(st);
      continue;
    }
    svgEl('line', { x1: st.x, x2: st.x, y1: st.from, y2: st.tip, class: 'thstem' }, g);
    if (e.value >= 8) glyph(e.value === 8 ? (e.up ? Gl.flag8thUp : Gl.flag8thDown) : (e.up ? Gl.flag16thUp : Gl.flag16thDown), st.x - 0.6, st.tip, g);
    minY = Math.min(minY, st.tip - 2);
    maxY = Math.max(maxY, st.tip + 2);
  }
  // Palkit
  for (const list of stems.values()) {
    const up = list[0].up;
    const tip = up ? Math.min(...list.map((s) => s.tip)) : Math.max(...list.map((s) => s.tip));
    for (const s of list) svgEl('line', { x1: s.x, x2: s.x, y1: s.from, y2: tip, class: 'thstem' }, g);
    const x0 = list[0].x - 0.6, x1 = list[list.length - 1].x + 0.6;
    const beams = list.every((s) => s.value >= 16) ? 2 : 1;
    for (let b = 0; b < beams; b++) {
      const y = up ? tip + b * 7.5 : tip - 4.5 - b * 7.5;
      svgEl('rect', { x: x0, y, width: x1 - x0, height: 4.5 }, g);
    }
    minY = Math.min(minY, tip - 2);
    maxY = Math.max(maxY, tip + 2);
  }
  // Nimet ja selitteet
  if (labels) {
    const ly = maxY + 13;
    for (const e of events) {
      if (!e.label) continue;
      svgEl('text', { x: e.cx ?? e.x + 6, y: ly, class: 'thlab' }, g).textContent = e.label;
    }
    maxY = ly + 4;
  }
  const top = minY - 4, h = maxY - top + 2;
  svg.setAttribute('viewBox', `0 ${top} ${width} ${h}`);
  svg.setAttribute('width', Math.round(width * 1.25));
  svg.setAttribute('height', Math.round(h * 1.25));
  svg.setAttribute('aria-label', 'Nuottiesimerkki' + (labels ? ': ' + labels.filter(Boolean).join(', ') : ''));
  svg._events = events;
  return svg;
}

/** Piirrä koskettimisto alueelta lo–hi (valkoisista valkoisiin); marks väritetään. */
export function keysSvg(fig) {
  const [lo, hi] = fig.keys;
  const marks = fig.marks || [];
  const WW = 16, WH = 62, BW = 10, BH = 38;
  const top = fig.markNames ? 14 : 2;
  const svg = svgEl('svg', { class: 'thkeys', role: 'img' });
  const whites = [];
  for (let m = lo; m <= hi; m++) if (isWhite(m)) whites.push(m);
  const xOf = new Map();
  whites.forEach((m, i) => xOf.set(m, i * WW));
  const label = (m, cx) => {
    const i = marks.indexOf(m);
    if (fig.markNames && i >= 0 && fig.markNames[i]) svgEl('text', { x: cx, y: top - 4, class: 'thlab' }, svg).textContent = fig.markNames[i];
  };
  for (const m of whites) {
    const x = xOf.get(m);
    svgEl('rect', { x: x + 0.5, y: top, width: WW - 1, height: WH, rx: 2.5, class: 'thw' + (marks.includes(m) ? ' on' : '') }, svg);
    if (fig.names) svgEl('text', { x: x + WW / 2, y: top + WH - 6, class: 'thkn' + (marks.includes(m) ? ' on' : '') }, svg).textContent = name(m);
    label(m, x + WW / 2);
  }
  for (let m = lo + 1; m < hi; m++) {
    if (isWhite(m)) continue;
    const x = xOf.get(m - 1) + WW - BW / 2;
    svgEl('rect', { x, y: top, width: BW, height: BH, rx: 2, class: 'thb' + (marks.includes(m) ? ' on' : '') }, svg);
    label(m, x + BW / 2);
  }
  const w = whites.length * WW, h = top + WH + 1;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', Math.round(w * 1.25));
  svg.setAttribute('height', Math.round(h * 1.25));
  svg.setAttribute('aria-label', 'Koskettimisto' + (fig.markNames ? ': ' + fig.markNames.filter(Boolean).join(', ') : ''));
  return svg;
}

/** Soita nuottikuvan tapahtumat (soinnut yhtä aikaa). */
function playEvents(events) {
  let t = 0;
  for (const e of events) {
    if (e.type === 'bar') continue;
    const dur = Math.min(beatsOf(e) * 0.45, 1.3);
    if (e.type === 'note') {
      const ms = e.notes.map((n) => n.midi);
      setTimeout(() => ms.forEach((m) => audio.play(m, dur * 0.92)), t * 1000);
    }
    t += dur;
  }
}

function figureBox(fig, parent) {
  const box = el('div', { class: 'thfig' }, parent);
  if (fig.staff) {
    const svg = staffSvg(fig);
    box.appendChild(svg);
    const b = el('button', { class: 'small thplay', type: 'button' }, box, '▶ Kuuntele');
    b.addEventListener('click', () => playEvents(svg._events));
  } else if (fig.keys) {
    box.appendChild(keysSvg(fig));
    if (fig.marks && fig.marks.length) {
      const b = el('button', { class: 'small thplay', type: 'button' }, box, '▶ Kuuntele');
      b.addEventListener('click', () => fig.marks.forEach((m, i) => setTimeout(() => audio.play(m, 0.5), i * 420)));
    }
  }
}

function termHead(it, parent, tag) {
  const h = el(tag, { class: 'thterm' }, parent);
  if (it.sym) el('span', { class: 'thsym', 'aria-hidden': 'true' }, h, it.sym);
  el('span', {}, h, it.term);
  return h;
}

/** Luo teoriapaneeli. */
export function createTheory() {
  const root = $('theory');
  const body = $('thBody');
  const ctxBox = el('div', { class: 'card panel thctx' });
  let built = false;
  let lastFocus = null;

  function build() {
    built = true;
    body.appendChild(ctxBox);
    const intro = el('div', { class: 'card panel thintro' }, body);
    el('p', { class: 'muted' }, intro, 'Tärkeimmät termit ja merkit lyhyesti. Kuvan alla olevasta napista kuulet esimerkin, ja sävelten nimet ovat suomalaisia: H on englannin B, ja B on englannin B♭.');
    const toc = el('div', { class: 'seg thtoc' }, intro);
    for (const s of SECTIONS) {
      const b = el('button', { type: 'button' }, toc, s.title);
      b.addEventListener('click', () => scrollTo('ths-' + s.id));
    }
    for (const s of SECTIONS) {
      const sec = el('section', { class: 'card panel thsec', id: 'ths-' + s.id }, body);
      el('h2', {}, sec, s.title);
      for (const it of s.items) {
        const art = el('article', { class: 'thitem', id: 'th-' + it.id }, sec);
        termHead(it, art, 'h3');
        el('p', { class: 'thshort' }, art, it.short);
        if (it.text) el('p', {}, art, it.text);
        if (it.list) { const ul = el('ul', { class: 'thlist' }, art); for (const li of it.list) el('li', {}, ul, li); }
        if (it.fig) { const figs = el('div', { class: 'thfigs' }, art); for (const f of it.fig) figureBox(f, figs); }
      }
    }
  }

  function scrollTo(id) {
    const t = $(id);
    if (!t) return;
    t.scrollIntoView({ block: 'start', behavior: 'smooth' });
    t.classList.remove('flash');
    void t.offsetWidth;
    t.classList.add('flash');
  }

  function renderContext(ctx) {
    ctxBox.innerHTML = '';
    ctxBox.style.display = ctx ? '' : 'none';
    if (!ctx) return;
    el('h2', {}, ctxBox, 'Tässä harjoituksessa: ' + ctx.title);
    const dl = el('div', { class: 'thctxlist' }, ctxBox);
    for (const id of ctx.ids) {
      const it = findItem(id);
      if (!it) continue;
      const row = el('div', { class: 'thctxrow' }, dl);
      termHead(it, row, 'b');
      el('p', {}, row, it.short);
      const more = el('button', { class: 'linkbtn', type: 'button' }, row, it.fig ? 'Kuva ja lisää ›' : 'Lisää ›');
      more.addEventListener('click', () => scrollTo('th-' + id));
    }
  }

  function open(ctx = null, itemId = null) {
    if (!built) build();
    renderContext(ctx);
    lastFocus = document.activeElement;
    root.hidden = false;
    document.body.classList.add('thopen');
    body.scrollTop = 0;
    if (itemId) requestAnimationFrame(() => scrollTo('th-' + itemId));
    $('thClose').focus({ preventScroll: true });
  }

  function close() {
    if (root.hidden) return;
    root.hidden = true;
    document.body.classList.remove('thopen');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  $('thClose').addEventListener('click', close);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !root.hidden) { ev.stopPropagation(); close(); } }, true);

  return { open, close, get isOpen() { return !root.hidden; } };
}
