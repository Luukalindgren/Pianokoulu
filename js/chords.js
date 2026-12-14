// Intervalli- ja sointutehtävät nuotinlukuun. Ei DOM-riippuvuuksia, joten testattavissa Nodella.
// Kaikki tehtävät käyttävät vain valkoisia koskettimia (C-duurin sävelet).
import { naturals, dia, name, pc } from './music.js';

export const INTERVAL_NAMES = ['priimi', 'sekunti', 'terssi', 'kvartti', 'kvintti', 'seksti', 'septimi', 'oktaavi'];
/** Vastausvaihtoehdot nappeihin (priimi jätetään pois). */
export const INTERVAL_CHOICES = INTERVAL_NAMES.slice(1).map((s) => s[0].toUpperCase() + s.slice(1));
/** C-duurin perussoinnut. H-vähennetty jätetään pois aloittelijalle. */
export const TRIAD_CHOICES = ['C', 'Dm', 'Em', 'F', 'G', 'Am'];

/** Kahden valkoisen koskettimen välinen intervalli nimenä (diatoninen etäisyys). */
export function intervalName(a, b) {
  const d = Math.abs(dia(b) - dia(a));
  return INTERVAL_NAMES[d] ?? null;
}

/** Perusmuotoisen kolmisoinnun nimi alimmasta sävelestä: duuri "C", molli "Dm", vähennetty "H°". */
export function triadName(notes) {
  const [r, t, f] = [...notes].sort((a, b) => a - b);
  const third = pc(t - r), fifth = pc(f - r);
  if (third === 4 && fifth === 7) return name(r);
  if (third === 3 && fifth === 7) return name(r) + 'm';
  if (third === 3 && fifth === 6) return name(r) + '°';
  return null;
}

const pickOne = (arr, rng) => arr[Math.floor(rng() * arr.length)];

function intervalOptions(nat) {
  const out = [];
  for (let s = 1; s <= 7; s++) for (let i = 0; i + s < nat.length; i++) out.push([nat[i], nat[i + s]]);
  return out;
}

function triadOptions(nat) {
  const out = [];
  for (let i = 0; i + 4 < nat.length; i++) {
    const notes = [nat[i], nat[i + 2], nat[i + 4]];
    if (TRIAD_CHOICES.includes(triadName(notes))) out.push(notes);
  }
  return out;
}

/**
 * Uusi tehtävä. kind: 'int' (intervalli) tai 'tri' (kolmisointu).
 * pools: tason nuottialueet [[avain, alin, ylin], ...]. prev: edellinen tehtävä (ei toisteta).
 * Palauttaa { kind, clef, notes, answer } tai null, jos alueelle ei mahdu tehtävää.
 */
export function makeChordTask(kind, pools, prev = null, rng = Math.random) {
  const opts = [];
  for (const [clef, lo, hi] of pools) {
    const nat = naturals(lo, hi);
    for (const notes of kind === 'tri' ? triadOptions(nat) : intervalOptions(nat)) opts.push({ clef, notes });
  }
  if (!opts.length) return null;
  // Intervalleissa ensin koko, sitten paikka: muuten pienet intervallit tulisivat liian usein.
  let pool = opts;
  if (kind !== 'tri') {
    const sizes = [...new Set(opts.map((o) => dia(o.notes[1]) - dia(o.notes[0])))];
    const s = pickOne(sizes, rng);
    pool = opts.filter((o) => dia(o.notes[1]) - dia(o.notes[0]) === s);
  }
  const same = (o) => prev && o.clef === prev.clef && o.notes.join() === prev.notes.join();
  let choice = pickOne(pool, rng);
  for (let k = 0; k < 10 && same(choice); k++) choice = pickOne(opts, rng);
  const answer = kind === 'tri' ? triadName(choice.notes) : intervalName(choice.notes[0], choice.notes[1]);
  return { kind: kind === 'tri' ? 'tri' : 'int', clef: choice.clef, notes: choice.notes, answer };
}

/** Vertaa vastausnapin tekstiä oikeaan vastaukseen (kirjainkoolla ei väliä). */
export const isAnswer = (task, choice) => !!task && task.answer.toLowerCase() === String(choice).toLowerCase();

/** Montako tehtävän säveltä on löydetty ja onko kaikki soitettu. */
export function chordProgress(task, found) {
  const got = task.notes.filter((n) => found.has(n)).length;
  return { got, total: task.notes.length, done: got === task.notes.length };
}

// ---------------------------------------------------------------------------
// Sointumerkit (lead sheet): jäsennys, tunnistus ja arviointi tahdeittain
// ---------------------------------------------------------------------------

/** Sointumerkkien laadut: pääte -> välit pohjasävelestä. Tyhjä = duuri. */
export const SYMBOL_QUALITIES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6], aug: [0, 4, 8],
};
const QUALITY_ALIASES = { '°': 'dim', '+': 'aug', mi: 'm', min: 'm', M7: 'maj7', sus: 'sus4' };

/** Pohjasävelten nimet sointumerkeissä (pop-käytäntö: alennetut Des, Es, As, B). */
export const ROOT_NAMES = ['C', 'Des', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11, B: 10 };

function parseRoot(s) {
  // Suomalainen (Cis, Es, As, B, H) tai englantilainen (C#, Eb, Bb) merkintä
  // "s" on alennus vain sanoissa Es ja As (muuten esim. Dsus4 alkaisi "Ds")
  const m = /^(?:([EA])s(?!us)|([A-H])(is|es|#|b)?)/.exec(s);
  if (!m) return null;
  if (m[1]) return { pc: LETTER[m[1]] - 1, len: 2 };
  let pc0 = LETTER[m[2]];
  if (m[2] === 'B' && m[3] === 'b') pc0 = 10; // Bb = B
  else if (m[3] === 'is' || m[3] === '#') pc0 += 1;
  else if (m[3] === 'es' || m[3] === 'b') pc0 -= 1;
  return { pc: pc(pc0), len: m[0].length };
}

/**
 * Jäsennä sointumerkki, esim. "Am", "G7", "Fmaj7", "Dsus4", "C/E", "Bb", "Fis°".
 * Palauttaa { root, quality, bass, pcs: [sävelluokat, pohjasävel ensin], symbol } tai null.
 */
export function parseChordSymbol(sym) {
  const s = String(sym).trim();
  const [main, slash] = s.split('/');
  const r = parseRoot(main);
  if (!r) return null;
  let q = main.slice(r.len);
  q = QUALITY_ALIASES[q] ?? q;
  if (!(q in SYMBOL_QUALITIES)) return null;
  const pcs = SYMBOL_QUALITIES[q].map((x) => pc(r.pc + x));
  let bass = r.pc;
  if (slash !== undefined) {
    const b = parseRoot(slash);
    if (!b || b.len !== slash.length) return null;
    bass = b.pc;
    if (!pcs.includes(bass)) pcs.push(bass);
  }
  return { root: r.pc, quality: q, bass, pcs, symbol: chordSymbol(r.pc, q, bass) };
}

/** Sointumerkki pohjasävelestä, laadusta ja bassosävelestä. */
export function chordSymbol(root, quality, bass = root) {
  return ROOT_NAMES[pc(root)] + quality + (pc(bass) !== pc(root) ? '/' + ROOT_NAMES[pc(bass)] : '');
}

/** Siirrä sointumerkkiä puolisävelaskelin. */
export function transposeSymbol(sym, semis) {
  const c = parseChordSymbol(sym);
  if (!c) return null;
  return chordSymbol(c.root + semis, c.quality, c.bass + semis);
}

/** Jäsennä sointukierto tekstistä ("C G Am F" tai "C | G | Am | F"). Palauttaa { chords, bad }. */
export function parseProgression(text) {
  const chords = [];
  const bad = [];
  for (const tok of String(text).split(/[\s|,]+/)) {
    if (!tok) continue;
    const c = parseChordSymbol(tok);
    if (c) chords.push(c.symbol); else bad.push(tok);
  }
  return { chords, bad };
}

/**
 * Tunnista sointu soitetuista nuoteista oktaavista riippumatta.
 * Palauttaa sointumerkin (alin sävel bassona, jos se ei ole pohjasävel) tai null.
 */
export function recognizeChord(notes) {
  if (!notes.length) return null;
  const set = new Set(notes.map(pc));
  const low = pc(Math.min(...notes));
  // Ensin alimmasta sävelestä, sitten muista (käännökset)
  const roots = [low, ...[...set].filter((p) => p !== low)];
  for (const root of roots) {
    for (const [q, iv] of Object.entries(SYMBOL_QUALITIES)) {
      if (iv.length !== set.size) continue;
      if (iv.every((x) => set.has(pc(root + x)))) return chordSymbol(root, q, low);
    }
  }
  return null;
}

/** Vastaavatko soitetut sävelet sointumerkkiä (kaikki soinnun sävelluokat, ei vieraita)? */
export function matchesSymbol(sym, notes) {
  const c = parseChordSymbol(sym);
  if (!c || !notes.length) return false;
  const set = new Set(notes.map(pc));
  return c.pcs.every((p) => set.has(p)) && [...set].every((p) => c.pcs.includes(p));
}

/**
 * Arvioi soitto tahdeittain. chords = sointumerkit (yksi per tahti), events = [{ t, m }] (ms),
 * start = ensimmäisen tahdin alku (ms), barMs = tahdin pituus. early = kuinka paljon ennen tahdin
 * alkua soitettu nuotti lasketaan jo seuraavaan tahtiin (ms).
 * Palauttaa tahdeittain { symbol, played: [midi], missing: [sävelluokat], extra: [sävelluokat], ok }.
 */
export function judgeBars(chords, events, start, barMs, early = 150) {
  const bars = chords.map(() => []);
  for (const e of events) {
    const i = Math.floor((e.t - start + early) / barMs);
    if (i >= 0 && i < bars.length) bars[i].push(e.m);
  }
  return chords.map((sym, i) => {
    const c = parseChordSymbol(sym);
    const set = new Set(bars[i].map(pc));
    const missing = c.pcs.filter((p) => !set.has(p));
    const extra = [...set].filter((p) => !c.pcs.includes(p));
    return { symbol: sym, played: bars[i], missing, extra, ok: !missing.length && !extra.length };
  });
}
