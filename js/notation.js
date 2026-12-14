// Nuottikuvan logiikka ilman piirtoa: sävellaji, nuottien kirjoitusasu (ylennys/alennus),
// rytmin kvantisointi nuottiarvoiksi, tauot, tahdin sisäiset etumerkit ja palkitus.
// Iskut (b) ovat neljäsosaiskuja kappaleen alusta.
import { recognizeChord } from './chords.js';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]; // C D E F G A H
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E H (kirjainindeksit)
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // H(B) E A D G C F

/** Duurisävellajin sävelluokat etumerkkien määrän mukaan (sf: -7…7, + ylennyksiä, - alennuksia). */
export function scalePcs(sf) {
  const tonic = (((sf * 7) % 12) + 12) % 12;
  return MAJOR.map((x) => (tonic + x) % 12);
}

/** Kirjainkohtaiset etumerkit sävellajissa: taulukko kirjainindeksi -> -1/0/1. */
export function keyAccidentals(sf) {
  const acc = [0, 0, 0, 0, 0, 0, 0];
  if (sf > 0) for (let i = 0; i < sf; i++) acc[SHARP_ORDER[i]] = 1;
  if (sf < 0) for (let i = 0; i < -sf; i++) acc[FLAT_ORDER[i]] = -1;
  return acc;
}

/** Etumerkkien järjestys piirtoa varten: kirjainindeksit. */
export function keySignatureLetters(sf) {
  return sf > 0 ? SHARP_ORDER.slice(0, sf) : sf < 0 ? FLAT_ORDER.slice(0, -sf) : [];
}

/** Arvaa sävellaji nuoteista: duuriasteikko, johon nuotit (kestolla painotettuna) sopivat parhaiten. */
export function estimateKey(notes) {
  const w = new Array(12).fill(0);
  for (const n of notes) w[((n.m % 12) + 12) % 12] += Math.max(0.05, n.bd ?? n.d ?? 1);
  let best = 0, bestScore = -1;
  for (const sf of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
    const pcs = scalePcs(sf);
    let s = 0;
    for (const pc of pcs) s += w[pc];
    // pieni lisäpaino toonikalle ja dominantille ratkaisee tasatilanteita
    s += 0.1 * (w[pcs[0]] + w[pcs[4]]);
    if (s > bestScore + 1e-9) { bestScore = s; best = sf; }
  }
  return best;
}

/**
 * Kirjoitusasu: { letter 0–6, acc -1/0/1, dia (diatoninen askel, C4 = 28) }.
 * hint = haluttu nuottikirjain 0–6 (esim. harmonisen mollin Eis), käytetään jos se on puolisävelaskeleen päässä.
 */
export function spell(m, sf = 0, hint) {
  const pc = ((m % 12) + 12) % 12;
  const keyAcc = keyAccidentals(sf);
  let letter, acc;
  if (hint !== undefined) {
    const d = ((pc - LETTER_PC[hint] + 18) % 12) - 6; // -6…5
    if (d >= -1 && d <= 1) {
      const octave = Math.floor((m - d) / 12) - 1;
      return { letter: hint, acc: d, dia: octave * 7 + hint };
    }
  }
  // sävellajin oma sävel kirjoitetaan sävellajin mukaan
  const own = LETTER_PC.findIndex((p, i) => (((p + keyAcc[i]) % 12) + 12) % 12 === pc);
  if (own >= 0) { letter = own; acc = keyAcc[own]; }
  else {
    const nat = LETTER_PC.indexOf(pc);
    if (nat >= 0) { letter = nat; acc = 0; }
    else if (sf >= 0) { letter = LETTER_PC.indexOf(pc - 1); acc = 1; }
    else { letter = LETTER_PC.indexOf((pc + 1) % 12); acc = -1; }
  }
  const octave = Math.floor((m - acc) / 12) - 1;
  return { letter, acc, dia: octave * 7 + letter };
}

const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
const SHARP_NAMES = ['Cis', 'Dis', 'Eis', 'Fis', 'Gis', 'Ais', 'His'];
const FLAT_NAMES = ['Ces', 'Des', 'Es', 'Fes', 'Ges', 'As', 'B'];
/** Suomalainen nimi kirjoitusasun mukaan (esim. Es, B, Fis). */
export function finnishName({ letter, acc }) {
  return acc > 0 ? SHARP_NAMES[letter] : acc < 0 ? FLAT_NAMES[letter] : NAMES[letter];
}

/** Sävellajin nimi, esim. "G-duuri". */
export function keyName(sf) {
  const pc = scalePcs(sf)[0];
  return finnishName(spell(60 + pc, sf)) + '-duuri';
}

// Nuottiarvot neljäsosaiskuina: [kesto, arvo, pisteitä]
export const VALUES = [[4, 1, 0], [3, 2, 1], [2, 2, 0], [1.5, 4, 1], [1, 4, 0], [0.75, 8, 1], [0.5, 8, 0], [0.25, 16, 0]];
const REST_VALUES = [[4, 1], [2, 2], [1, 4], [0.5, 8], [0.25, 16]];
export const quantize = (b) => Math.round(b * 4) / 4;

/** Suurin nuottiarvo, joka mahtuu kestoon. */
export function pickValue(d) {
  for (const v of VALUES) if (v[0] <= d + 1e-6) return { len: v[0], value: v[1], dots: v[2] };
  return { len: 0.25, value: 16, dots: 0 };
}

/** Täytä aukko tauoilla. Tauot eivät ylitä iskun rajaa, ellei ne ala iskulta. */
export function restsFor(start, len) {
  const out = [];
  let b = start;
  let left = len;
  while (left > 1e-6) {
    let pick = REST_VALUES[REST_VALUES.length - 1];
    for (const r of REST_VALUES) {
      if (r[0] > left + 1e-6) continue;
      const frac = b - Math.floor(b + 1e-9);
      if (r[0] >= 1 && frac > 1e-6) continue; // iskun keskeltä vain lyhyitä taukoja
      if (r[0] < 1 && frac + r[0] > 1 + 1e-6) continue;
      pick = r;
      break;
    }
    out.push({ b, len: pick[0], value: pick[1] });
    b += pick[0];
    left -= pick[0];
  }
  return out;
}

/**
 * Asettele yhden viivaston nuotit tahdeittain.
 * notes: [{ m, b, bd, ref }], barsB: tahtien alut iskuina (viimeinen = loppu),
 * opts: { sf, bottomDia (alimman viivan diatoninen askel), beatGroup (palkituksen ryhmä iskuina) }.
 * Palauttaa tapahtumat: { type: 'chord' | 'rest', b, len, value, dots, notes, stemUp, beam, wholeBar }.
 */
export function layoutStaff(notes, barsB, opts = {}) {
  const sf = opts.sf || 0;
  const bottomDia = opts.bottomDia ?? 30;
  const middle = bottomDia + 4;
  const group = opts.beatGroup || 1;
  const keyAcc = keyAccidentals(sf);
  const sorted = notes.slice().sort((a, b) => a.b - b.b || a.m - b.m);
  const events = [];
  let ni = 0;
  let beamId = 0;
  for (let bi = 0; bi + 1 < barsB.length; bi++) {
    const B0 = barsB[bi], B1 = barsB[bi + 1];
    // kerää tahdin nuotit soinnuiksi alkuhetken mukaan
    const chords = new Map();
    while (ni < sorted.length && quantize(sorted[ni].b) < B1 - 1e-6) {
      const n = sorted[ni++];
      const o = Math.max(B0, quantize(n.b));
      if (!chords.has(o)) chords.set(o, []);
      chords.get(o).push(n);
    }
    const onsets = [...chords.keys()].sort((a, b) => a - b);
    if (!onsets.length) {
      events.push({ type: 'rest', b: B0, len: B1 - B0, value: 1, dots: 0, wholeBar: true, bar: bi });
      continue;
    }
    const cur = new Map(); // diatoninen askel -> voimassa oleva etumerkki tässä tahdissa
    let pos = B0;
    const barEvents = [];
    onsets.forEach((o, k) => {
      if (o > pos + 1e-6) for (const r of restsFor(pos, o - pos)) barEvents.push({ type: 'rest', ...r, dots: 0, bar: bi });
      const next = k + 1 < onsets.length ? onsets[k + 1] : B1;
      const ns = chords.get(o);
      const want = Math.max(0.25, Math.max(...ns.map((n) => quantize(n.bd))));
      const v = pickValue(Math.min(want, next - o));
      const cn = ns.map((n) => {
        const sp = spell(n.m, sf, n.letter);
        const current = cur.has(sp.dia) ? cur.get(sp.dia) : keyAcc[sp.letter];
        const showAcc = sp.acc !== current;
        cur.set(sp.dia, sp.acc);
        return { m: n.m, dia: sp.dia, acc: sp.acc, showAcc, name: finnishName(sp), ref: n.ref };
      });
      // samalla askeleella oleva toinen nuotti (esim. F ja Fis) ei tarvitse toista merkkiä
      const avg = cn.reduce((a, n) => a + n.dia, 0) / cn.length;
      barEvents.push({ type: 'chord', b: o, len: v.len, value: v.value, dots: v.dots, notes: cn, stemUp: avg < middle, bar: bi });
      pos = o + v.len;
    });
    if (B1 > pos + 1e-6) for (const r of restsFor(pos, B1 - pos)) barEvents.push({ type: 'rest', ...r, dots: 0, bar: bi });

    // palkitus: peräkkäiset kahdeksasosat ja lyhyemmät saman iskuryhmän sisällä
    let run = [];
    const flush = () => {
      if (run.length >= 2) {
        beamId++;
        const avg = run.reduce((a, e) => a + e.notes.reduce((s, n) => s + n.dia, 0) / e.notes.length, 0) / run.length;
        for (const e of run) { e.beam = beamId; e.stemUp = avg < middle; }
      }
      run = [];
    };
    for (const e of barEvents) {
      const g = Math.floor((e.b - B0 + 1e-6) / group);
      if (e.type === 'chord' && e.value >= 8 && (!run.length || run[0]._g === g)) { e._g = g; run.push(e); }
      else {
        flush();
        if (e.type === 'chord' && e.value >= 8) { e._g = g; run.push(e); }
      }
    }
    flush();
    for (const e of barEvents) delete e._g;
    events.push(...barEvents);
  }
  return events;
}

/** Iskut sekunneiksi tempokartan avulla. tmap: [{ b, t, spb }] nousevassa järjestyksessä. */
export function beatToSec(tmap, b) {
  let e = tmap[0];
  for (const x of tmap) { if (x.b <= b + 1e-9) e = x; else break; }
  return e.t + (b - e.b) * e.spb;
}

// ---------- Sointumerkit (lead sheet) ----------

/**
 * Tunnista sointumerkit nuoteista tahdeittain: tahdissa alkavien nuottien sävelluokista.
 * Jos koko tahti ei ole tunnistettava sointu, kokeillaan tahdin puolikkaita erikseen.
 * notes: [{ m, b }], barsB: tahtien alut iskuina. Palauttaa [{ b, symbol }].
 */
export function detectChords(notes, barsB) {
  const out = [];
  const sorted = notes.slice().sort((a, b) => a.b - b.b);
  const span = (b0, b1) => sorted.filter((n) => n.b >= b0 - 1e-6 && n.b < b1 - 1e-6).map((n) => n.m);
  for (let bi = 0; bi + 1 < barsB.length; bi++) {
    const B0 = barsB[bi], B1 = barsB[bi + 1];
    const whole = recognizeChord(span(B0, B1));
    if (whole) { out.push({ b: B0, symbol: whole }); continue; }
    if (B1 - B0 < 2 - 1e-6) continue;
    const mid = B0 + (B1 - B0) / 2;
    for (const [a, b] of [[B0, mid], [mid, B1]]) {
      const s = recognizeChord(span(a, b));
      if (s) out.push({ b: a, symbol: s });
    }
  }
  return out;
}

/**
 * Kappaleen sointumerkit näytettäviksi: kappaleen omat (song.chords) tai, jos niitä ei ole,
 * nuoteista tunnistetut. Peräkkäiset samat soinnut näytetään vain kerran.
 */
export function chordLabels(song, { detect = true } = {}) {
  let list = Array.isArray(song.chords) && song.chords.length ? song.chords : null;
  if (!list && detect && song.barsB && song.notes) list = detectChords(song.notes, song.barsB);
  if (!list) return [];
  const out = [];
  for (const c of list.slice().sort((a, b) => a.b - b.b)) {
    if (!c.symbol) continue;
    const prev = out[out.length - 1];
    if (prev && prev.symbol === c.symbol) continue;
    if (prev && Math.abs(prev.b - c.b) < 1e-6) { prev.symbol = c.symbol; continue; }
    out.push({ b: c.b, symbol: c.symbol });
  }
  return out;
}

/**
 * Valitse mahtuvat tekstit vasemmalta oikealle: [{ x, w }] (x nousevassa järjestyksessä).
 * Teksti jätetään pois, jos se alkaisi ennen edellisen loppua + väliä. Palauttaa indeksit.
 */
export function fitLabels(items, gap = 4) {
  const keep = [];
  let end = -Infinity;
  items.forEach((it, i) => {
    if (it.x < end + gap) return;
    keep.push(i);
    end = it.x + it.w;
  });
  return keep;
}
