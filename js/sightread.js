// Prima vista -harjoitus: satunnaiset melodiat (rytmit, sävellajit, kaksi kättä) ja suorituksen arviointi.
// Ei DOM-riippuvuuksia, joten testattavissa Nodella.
import { naturals } from './music.js';
import { scalePcs } from './notation.js';

// Askeleen todennäköisyydet diatonisina askelina: enimmäkseen sekunteja, joskus hyppyjä.
const MOVES = [[1, 50], [2, 26], [0, 6], [3, 10], [4, 8]];

/** Satunnainen len nuotin melodia valkoisista koskettimista väliltä lo–hi. */
export function makeMelody(lo, hi, len = 8, rng = Math.random) {
  const nat = naturals(lo, hi);
  if (!nat.length) return [];
  const total = MOVES.reduce((a, m) => a + m[1], 0);
  let i = Math.floor(nat.length / 2 + (rng() - 0.5) * Math.min(nat.length, 5));
  i = Math.max(0, Math.min(nat.length - 1, i));
  const out = [nat[i]];
  let dir = rng() < 0.5 ? -1 : 1;
  while (out.length < len) {
    let r = rng() * total, step = 1;
    for (const [s, w] of MOVES) { r -= w; if (r <= 0) { step = s; break; } }
    if (step === 0 && out.length > 1 && out[out.length - 1] === out[out.length - 2]) step = 1; // ei kolmea samaa
    if (rng() < 0.3) dir = -dir;
    let j = i + dir * step;
    if (j < 0 || j >= nat.length) { dir = -dir; j = i + dir * step; }
    j = Math.max(0, Math.min(nat.length - 1, j));
    i = j;
    out.push(nat[i]);
  }
  return out;
}

/**
 * Arvioi suorituksen. target: melodian nuotit, played: soitetut nuotit, times: soittohetket (ms).
 * Palauttaa oikeiden määrän, keston ja pisimmän tauon (jos selvästi muita pidempi).
 */
export function summarize(target, played, times) {
  const marks = target.map((m, i) => played[i] === m);
  const ok = marks.filter(Boolean).length;
  const total = times.length > 1 ? (times[times.length - 1] - times[0]) / 1000 : 0;
  const gaps = [];
  for (let i = 1; i < times.length; i++) gaps.push((times[i] - times[i - 1]) / 1000);
  let pause = null;
  if (gaps.length >= 3) {
    const sorted = [...gaps].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const max = Math.max(...gaps);
    if (max > 1.5 && max > median * 2.5) pause = { before: gaps.indexOf(max) + 1, secs: max };
  }
  return { ok, len: target.length, marks, total, pause };
}

// ---------------------------------------------------------------------------
// Rikkaammat prima vista -harjoitukset: rytmit, tahtilajit, sävellajit ja kaksi kättä.
// Iskut (b) ovat neljäsosaiskuja harjoituksen alusta, kuten kappaleissa (js/notation.js).
/** Tahtilajit: tahdin pituus neljäsosina, palkitusryhmä ja metronomin isku neljäsosina. */
export const METERS = {
  '4/4': { num: 4, den: 4, bar: 4, group: 1 },
  '3/4': { num: 3, den: 4, bar: 3, group: 1 },
  '6/8': { num: 6, den: 8, bar: 3, group: 1.5 },
};

// Rytmisolut: [rytmitaso, pituus, kestot (negatiivinen = tauko), paino].
// Tasolla 1 neljäsosat ja pidemmät, 2 kahdeksasosat ja tauot, 3 pisteelliset, 4 synkoopit ja kuudestoistaosat.
const SIMPLE_CELLS = [
  [0, 1, [1], 6],
  [1, 2, [2], 3],
  [1, 3, [3], 1],
  [1, 4, [4], 1],
  [2, 1, [0.5, 0.5], 4],
  [2, 1, [-1], 1],
  [3, 2, [1.5, 0.5], 2],
  [3, 1, [-0.5, 0.5], 1],
  [4, 2, [0.5, 1, 0.5], 1],
  [4, 1, [0.25, 0.25, 0.25, 0.25], 1],
  [4, 1, [0.5, 0.25, 0.25], 1],
  [4, 1, [0.75, 0.25], 1],
];
const COMPOUND_CELLS = [
  [0, 1.5, [1.5], 6],
  [1, 1.5, [1, 0.5], 4],
  [1, 3, [3], 1],
  [2, 1.5, [0.5, 0.5, 0.5], 3],
  [2, 1.5, [-1.5], 1],
  [3, 1.5, [0.5, 1], 2],
  [3, 1.5, [0.75, 0.25, 0.5], 1],
  [4, 1.5, [0.5, 0.25, 0.25, 0.5], 1],
  [4, 1.5, [0.25, 0.25, 0.5, 0.5], 1],
];

function weighted(list, w, rng) {
  let r = rng() * list.reduce((a, x) => a + w(x), 0);
  for (const x of list) { r -= w(x); if (r <= 0) return x; }
  return list[list.length - 1];
}

/** Saako solun aloittaa tästä tahdin kohdasta (pitkät arvot vain vahvoilta iskuilta). */
function cellFits(cell, pos, meter) {
  const len = cell[1];
  if (pos + len > meter.bar + 1e-9) return false;
  if (meter.group !== 1) return Math.abs(pos % 1.5) < 1e-9;
  if (len === 4 || len === 3) return pos === 0;
  if (len === 2 && meter.bar === 4) return pos === 0 || pos === 2;
  return true;
}

/**
 * Rytmi: tapahtumat { b, d, rest } bars tahdille. Viimeinen tahti päättyy pitkään nuottiin,
 * eikä harjoitus ala tauolla.
 */
export function makeRhythm(bars, meterKey, level, rng = Math.random) {
  const meter = METERS[meterKey] || METERS['4/4'];
  const cells = (meter.group === 1 ? SIMPLE_CELLS : COMPOUND_CELLS).filter((c) => c[0] <= level);
  const out = [];
  for (let bar = 0; bar < bars; bar++) {
    const B0 = bar * meter.bar;
    const last = bar === bars - 1;
    // viimeisessä tahdissa loppunuotti täyttää tahdin jälkimmäisen puolikkaan (6/8: toisen iskun)
    const end = last ? (meter.bar === 4 ? 2 : meter.group === 1 ? 1 : 1.5) : meter.bar;
    let pos = 0;
    while (pos < end - 1e-9) {
      const fit = cells.filter((c) => cellFits(c, pos, { ...meter, bar: end }) && !(bar === 0 && pos === 0 && c[2][0] < 0));
      const cell = fit.length ? weighted(fit, (c) => c[3], rng) : [0, meter.group, [meter.group], 1];
      let b = B0 + pos;
      for (const d of cell[2]) { out.push({ b, d: Math.abs(d), rest: d < 0 }); b += Math.abs(d); }
      pos += cell[1];
    }
    if (last) out.push({ b: B0 + end, d: meter.bar - end, rest: false });
  }
  return out;
}

/** Sävellajin sävelet väliltä lo–hi. */
export function scaleNotes(lo, hi, sf) {
  const pcs = scalePcs(sf);
  const out = [];
  for (let m = lo; m <= hi; m++) if (pcs.includes(((m % 12) + 12) % 12)) out.push(m);
  return out;
}

/** Sävellajin toonika (sävelluokka). */
export const tonicPc = (sf) => scalePcs(sf)[0];

/** Sävelalue kädelle: five = viisi säveltä toonikasta, octave = oktaavi, wide = laaja, ledger = apuviivoja. */
export function handRange(kind, hand, sf) {
  const pc = tonicPc(sf);
  const base = hand === 'L' ? 48 : 60;
  // oikea käsi keski-C:n ympärille, vasen niin, ettei viisisävelalue nouse F-avaimen yläpuolelle
  const t = base + (pc > (hand === 'L' ? 4 : 7) ? pc - 12 : pc);
  if (kind === 'five') return [t, t + 7];
  if (kind === 'octave') return [t, t + 12];
  if (hand === 'L') return kind === 'ledger' ? [36, 64] : [40, 60];
  return kind === 'ledger' ? [55, 86] : [57, 79];
}

// Askeleet asteikon asteina ja niiden painot.
const STEPS = [[1, 50], [2, 22], [0, 8], [3, 10], [4, 6], [5, 4]];

// Sointukulut asteina (0 = I, 3 = IV, 4 = V, 5 = vi, 1 = ii).
const CHORDS = [0, 3, 4, 5, 1, 0, 3, 4];

function progression(bars, rng) {
  const out = [];
  for (let i = 0; i < bars; i++) {
    if (i === 0 || i === bars - 1) out.push(0);
    else if (i === bars - 2) out.push(4);
    else out.push(CHORDS[Math.floor(rng() * CHORDS.length)]);
  }
  return out;
}

/** Soinnun sävelet (asteet) annetusta asteikosta: pohja, terssi, kvintti. */
const chordDegrees = (deg) => [deg % 7, (deg + 2) % 7, (deg + 4) % 7];

/**
 * Melodia rytmiin: liikkuu enimmäkseen askelin, tahdin alussa soinnun sävel, lopussa toonika.
 * opts: { lo, hi, sf, maxLeap, chrom }. Palauttaa MIDI-numerot nuottitapahtumille.
 */
function melodyFor(rhythm, chords, meter, opts, rng) {
  const notes = scaleNotes(opts.lo, opts.hi, opts.sf);
  if (!notes.length) return [];
  const pcs = scalePcs(opts.sf);
  const degOf = (m) => pcs.indexOf(((m % 12) + 12) % 12);
  const maxLeap = Math.max(1, opts.maxLeap || 2);
  const steps = STEPS.filter((s) => s[0] <= maxLeap);
  const onsets = rhythm.filter((e) => !e.rest);
  // aloitus: toonika, terssi tai kvintti lähellä alueen keskikohtaa
  const mid = (notes.length - 1) / 2;
  const starts = notes.map((m, i) => i).filter((i) => [0, 2, 4].includes(degOf(notes[i])));
  let i = starts.length ? starts.reduce((a, j) => (Math.abs(j - mid) + rng() * 2 < Math.abs(a - mid) ? j : a), starts[0]) : Math.round(mid);
  let dir = rng() < 0.5 ? -1 : 1;
  const out = [];
  onsets.forEach((e, k) => {
    if (k > 0) {
      let step = weighted(steps, (s) => s[1], rng)[0];
      if (step === 0 && k > 1 && out[k - 1] === out[k - 2]) step = 1; // ei kolmea samaa
      if (rng() < 0.3) dir = -dir;
      let j = i + dir * step;
      if (j < 0 || j >= notes.length) { dir = -dir; j = i + dir * step; }
      j = Math.max(0, Math.min(notes.length - 1, j));
      // tahdin alussa lähin soinnun sävel, jos se on hypyn rajoissa
      if (Math.abs(e.b % meter.bar) < 1e-9 && k < onsets.length - 1) {
        const ct = chordDegrees(chords[Math.floor(e.b / meter.bar + 1e-9)]);
        let best = -1;
        for (let x = 0; x < notes.length; x++) {
          if (!ct.includes(degOf(notes[x])) || Math.abs(x - i) > maxLeap) continue;
          if (best < 0 || Math.abs(x - j) < Math.abs(best - j)) best = x;
        }
        if (best >= 0) j = best;
      }
      // loppua kohti melodia ohjataan toonikalle niin, ettei hyppy kasva liian suureksi
      const tonics = notes.map((m, x) => x).filter((x) => degOf(notes[x]) === 0);
      if (tonics.length) {
        const t = tonics.reduce((a, x) => (Math.abs(x - i) < Math.abs(a - i) ? x : a), tonics[0]);
        const R = maxLeap * (onsets.length - 1 - k);
        j = Math.max(t - R, Math.min(t + R, j));
      }
      i = j;
    }
    out.push(notes[i]);
  });
  // kromaattiset lähestymissävelet: kokoaskeleen edellä oleva sävel puoliaskeleen päähän seuraavasta
  if (opts.chrom) {
    for (let k = 1; k < out.length - 1; k++) {
      const d = out[k + 1] - out[k];
      if (Math.abs(d) !== 2 || rng() >= opts.chrom) continue;
      const m = out[k + 1] - Math.sign(d);
      if (pcs.includes(((m % 12) + 12) % 12) || m < opts.lo - 1 || m > opts.hi + 1) continue;
      if (out[k - 1] === m) continue;
      out[k] = m;
    }
  }
  return out;
}

/** Vasemman käden säestys: bass = pohjasävel, fifth = pohja ja kvintti, broken = murtosointu. */
function accompaniment(kind, chords, meter, sf) {
  const pcs = scalePcs(sf);
  const out = [];
  const rootOf = (deg) => {
    let m = 36 + pcs[deg % 7];
    while (m < 43) m += 12;
    return m;
  };
  chords.forEach((deg, bar) => {
    const B0 = bar * meter.bar;
    const r = rootOf(deg), f = r + 7, o = r + 12;
    const last = bar === chords.length - 1;
    if (kind === 'bass' || (last && kind !== 'fifth')) out.push({ b: B0, d: meter.bar, m: [r] });
    else if (kind === 'fifth' || last) out.push({ b: B0, d: meter.bar, m: [r, f] });
    else {
      const pat = meter.group !== 1 ? [[0, 0.5, r], [0.5, 0.5, f], [1, 0.5, o], [1.5, 0.5, r], [2, 0.5, f], [2.5, 0.5, o]]
        : meter.bar === 3 ? [[0, 1, r], [1, 1, f], [2, 1, o]]
          : [[0, 1, r], [1, 1, f], [2, 1, o], [3, 1, f]];
      for (const [b, d, m] of pat) out.push({ b: B0 + b, d, m: [m] });
    }
  });
  return out;
}

/**
 * Luo prima vista -harjoitus.
 * opts: { bars, meter ('4/4' | '3/4' | '6/8'), sf, hands ('R' | 'L' | 'B'), range ('five' | 'octave' | 'wide' | 'ledger'),
 *         rhythm (0–4), maxLeap (asteikon asteina), chrom (kromatiikan todennäköisyys), lh ('bass' | 'fifth' | 'broken') }.
 * Palauttaa { notes: [{ m, b, bd, hand, staff, i }], barsB, meter, num, den, beatGroup, sf, staves }.
 */
export function makeExercise(opts = {}, rng = Math.random) {
  const meterKey = METERS[opts.meter] ? opts.meter : '4/4';
  const meter = METERS[meterKey];
  const bars = Math.max(1, opts.bars || 4);
  const sf = opts.sf || 0;
  const hands = opts.hands || 'R';
  const melodyHand = hands === 'L' ? 'L' : 'R';
  const [lo, hi] = handRange(opts.range || 'five', melodyHand, sf);
  const rhythm = makeRhythm(bars, meterKey, opts.rhythm ?? 1, rng);
  const chords = progression(bars, rng);
  const mel = melodyFor(rhythm, chords, meter, { lo, hi, sf, maxLeap: opts.maxLeap ?? 2, chrom: opts.chrom || 0 }, rng);
  const notes = [];
  const staff = melodyHand === 'L' ? 'F' : 'G';
  let k = 0;
  for (const e of rhythm) if (!e.rest) notes.push({ m: mel[k++], b: e.b, bd: e.d, hand: melodyHand, staff });
  if (hands === 'B') {
    for (const a of accompaniment(opts.lh || 'bass', chords, meter, sf)) {
      for (const m of a.m) notes.push({ m, b: a.b, bd: a.d, hand: 'L', staff: 'F' });
    }
  }
  notes.sort((a, b) => a.b - b.b || a.m - b.m);
  notes.forEach((n, i) => { n.i = i; });
  const barsB = [];
  for (let i = 0; i <= bars; i++) barsB.push(i * meter.bar);
  const staves = hands === 'B' ? ['G', 'F'] : [staff];
  return { notes, barsB, meter: meterKey, num: meter.num, den: meter.den, beatGroup: meter.group, sf, staves };
}

/** Neljäsosan kesto sekunteina, kun metronomi lyö bpm kertaa minuutissa (6/8: pisteellinen neljäsosa). */
export const quarterSec = (ex, bpm) => 60 / bpm / ex.beatGroup;

/** Ajoitusikkuna sekunteina: puolet neljäsosasta, 0,15–0,35 s. */
export const timingWindow = (ex, bpm) => Math.min(0.35, Math.max(0.15, 0.5 * quarterSec(ex, bpm)));

/**
 * Yhdistä yksi soitettu sävel harjoitukseen. state = { taken: Set } (päivittyy).
 * t = soittohetki sekunteina harjoituksen alusta. Palauttaa { i, err } tai null (väärä/ylimääräinen).
 */
export function matchNote(ex, state, m, t, bpm) {
  const q = quarterSec(ex, bpm), win = timingWindow(ex, bpm);
  let best = -1, bestD = Infinity;
  for (const n of ex.notes) {
    if (n.m !== m || state.taken.has(n.i)) continue;
    const d = Math.abs(t - n.b * q);
    if (d <= win && d < bestD) { bestD = d; best = n.i; }
  }
  if (best < 0) return null;
  state.taken.add(best);
  return { i: best, err: t - ex.notes[best].b * q };
}

/** Ajoitusvirhe, jonka alle osuma on täysin ajallaan (s). */
export const ON_TIME = 0.08;

/** Nuotin arvio: 'ok' ajallaan, 'early'/'late' oikea sävel mutta ajoitus heittää. */
export function noteGrade(err) {
  if (Math.abs(err) <= ON_TIME) return 'ok';
  return err < 0 ? 'early' : 'late';
}

/**
 * Arvioi suoritus. played: [{ m, t }] (t sekunteina harjoituksen alusta).
 * Palauttaa { marks: [{ st, err }] nuoteittain, hits, total, extra, meanErr (ms), score 0–100 }.
 */
export function scoreExercise(ex, played, bpm) {
  const state = { taken: new Set() };
  const marks = ex.notes.map(() => ({ st: 'miss', err: null }));
  let extra = 0;
  for (const p of [...played].sort((a, b) => a.t - b.t)) {
    const r = matchNote(ex, state, p.m, p.t, bpm);
    if (!r) { extra++; continue; }
    marks[r.i] = { st: noteGrade(r.err), err: r.err };
  }
  const win = timingWindow(ex, bpm);
  let pts = 0, hits = 0, errSum = 0;
  for (const mk of marks) {
    if (mk.err === null) continue;
    hits++;
    const a = Math.abs(mk.err);
    errSum += a;
    pts += 1 - 0.5 * Math.min(1, Math.max(0, (a - ON_TIME) / (win - ON_TIME)));
  }
  const total = ex.notes.length;
  const score = total ? Math.round(Math.max(0, Math.min(1, (pts - 0.5 * extra) / total)) * 100) : 0;
  return { marks, hits, total, extra, meanErr: hits ? Math.round((errSum / hits) * 1000) : 0, score };
}
