// Korvakuulotreenin logiikka (ei DOM:ia): tasot, kysymysten arvonta ja vastausten tarkistus.
import { isWhite, name, octave, pc, naturals } from './music.js';

export const INTERVAL_NAMES = [
  'priimi', 'pieni sekunti', 'suuri sekunti', 'pieni terssi', 'suuri terssi', 'kvartti',
  'tritonus', 'kvintti', 'pieni seksti', 'suuri seksti', 'pieni septimi', 'suuri septimi', 'oktaavi',
];

export const intervalName = (semis) => INTERVAL_NAMES[Math.abs(semis)] ?? `${Math.abs(semis)} puolisävelaskelta`;

/**
 * Tasot. kind 'note': soitetaan yksi nuotti alueelta lo–hi (white = vain valkoiset).
 * kind 'interval': soitetaan kaksi nuottia peräkkäin; ensimmäinen näytetään koskettimistolla,
 * ja soittaja soittaa toisen. intervals = sallitut välit puolisävelaskelina.
 * kind 'chord': soitetaan sointu; pohjasävel näytetään, soittaja tunnistaa laadun (napit)
 * tai soittaa soinnun sävelet missä oktaavissa tahansa. qualities = CHORD_QUALITIES-avaimet.
 * kind 'melody': soitetaan min–max nuotin melodia C-duurista; soittaja soittaa sen perässä.
 */
export const EAR_LEVELS = [
  { title: '1. Nuotti: C–G', sub: 'Viisi valkoista, C4–G4', kind: 'note', lo: 60, hi: 67, white: true },
  { title: '2. Nuotti: oktaavi', sub: 'Valkoiset, C4–C5', kind: 'note', lo: 60, hi: 72, white: true },
  { title: '3. Nuotti: kaikki koskettimet', sub: 'Myös mustat, C4–H4', kind: 'note', lo: 60, hi: 71, white: false },
  { title: '4. Intervallit: helpot', sub: 'Suuri sekunti, suuri terssi, kvintti, oktaavi', kind: 'interval', intervals: [2, 4, 7, 12] },
  { title: '5. Intervallit: lisää', sub: 'Myös terssit, kvartti ja seksti', kind: 'interval', intervals: [2, 3, 4, 5, 7, 9, 12] },
  { title: '6. Intervallit: kaikki', sub: 'Pieni sekunti – oktaavi, ylös ja alas', kind: 'interval', intervals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], down: true },
  { title: '7. Soinnut: duuri ja molli', sub: 'Tunnista soinnun laatu tai soita se', kind: 'chord', qualities: ['duuri', 'molli'] },
  { title: '8. Soinnut: kaikki laadut', sub: 'Myös vähennetty, ylinouseva ja dominanttiseptimi', kind: 'chord', qualities: ['duuri', 'molli', 'vähennetty', 'ylinouseva', 'dominanttiseptimi'] },
  { title: '9. Melodiasanelu', sub: 'Kuuntele 3–6 nuotin melodia ja soita perässä', kind: 'melody', min: 3, max: 6, lo: 60, hi: 72 },
];

/** Soinnun laadut: välit pohjasävelestä puolisävelaskelina. */
export const CHORD_QUALITIES = {
  duuri: [0, 4, 7],
  molli: [0, 3, 7],
  vähennetty: [0, 3, 6],
  ylinouseva: [0, 4, 8],
  dominanttiseptimi: [0, 4, 7, 10],
};

/** Laadun lyhyt merkintä pohjasävelen perään (C, Cm, C°, C+, C7). */
export const QUALITY_SUFFIX = { duuri: '', molli: 'm', vähennetty: '°', ylinouseva: '+', dominanttiseptimi: '7' };

const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length) % arr.length];

/**
 * Arvo kysymys. Palauttaa { kind, notes: [midi...], target: midi, semis?, quality? }.
 * notes = soitettavat nuotit, target = nuotti jonka soittajan pitää soittaa
 * (soinnussa pohjasävel, melodiassa viimeinen nuotti).
 * prev = edellinen kysymys, jotta sama ei toistu heti.
 */
export function makeQuestion(level, rnd = Math.random, prev = null) {
  for (let tries = 0; tries < 20; tries++) {
    const q = makeOnce(level, rnd);
    if (!prev || q.notes.join() !== prev.notes.join()) return q;
  }
  return makeOnce(level, rnd);
}

function makeOnce(level, rnd) {
  if (level.kind === 'note') {
    const pool = [];
    for (let m = level.lo; m <= level.hi; m++) if (!level.white || isWhite(m)) pool.push(m);
    const m = pick(pool, rnd);
    return { kind: 'note', notes: [m], target: m };
  }
  if (level.kind === 'chord') {
    const quality = pick(level.qualities, rnd);
    const root = 48 + Math.floor(rnd() * 13) % 13; // C3–C4, sointu mahtuu C3–C5 väliin
    return { kind: 'chord', notes: CHORD_QUALITIES[quality].map((s) => root + s), target: root, quality };
  }
  if (level.kind === 'melody') {
    const scale = naturals(level.lo, level.hi);
    const len = level.min + Math.floor(rnd() * (level.max - level.min + 1)) % (level.max - level.min + 1);
    let i = Math.floor(rnd() * scale.length) % scale.length;
    const notes = [scale[i]];
    const steps = [-3, -2, -1, -1, 1, 1, 2, 3]; // enimmäkseen askelia, joskus hyppy
    while (notes.length < len) {
      const j = i + pick(steps, rnd);
      if (j < 0 || j >= scale.length) continue;
      i = j;
      notes.push(scale[i]);
    }
    return { kind: 'melody', notes, target: notes[notes.length - 1] };
  }
  const semis = pick(level.intervals, rnd);
  const dir = level.down && rnd() < 0.5 ? -1 : 1;
  // Alkunuotti niin, että molemmat mahtuvat alueelle C3–C6
  const lo = dir > 0 ? 48 : 48 + semis;
  const hi = dir > 0 ? 72 : 72 + semis;
  const start = lo + Math.floor(rnd() * (hi - lo + 1)) % (hi - lo + 1);
  return { kind: 'interval', notes: [start, start + dir * semis], target: start + dir * semis, semis: dir * semis };
}

/** Onko soitettu nuotti oikea? anyOctave: nuottiluokka riittää (vain yksittäisille nuoteille). */
export function isCorrect(q, played, anyOctave) {
  if (played === q.target) return true;
  return anyOctave && q.notes.length === 1 && pc(played - q.target) === 0;
}

/** Soinnun sävelluokat. */
export const chordPcs = (q) => new Set(q.notes.map(pc));

/** Onko laatunappi oikea vastaus sointukysymykseen? */
export const isChordAnswer = (q, quality) => q.kind === 'chord' && q.quality === quality;

/**
 * Sointu soittamalla: found = jo soitetut soinnun sävelluokat (Set, päivitetään).
 * Palauttaa 'wrong' (sävel ei kuulu sointuun), 'more' (oikea, puuttuu vielä) tai 'done'.
 * Oktaavilla ja järjestyksellä ei ole väliä, joten murtosointukin kelpaa.
 */
export function chordStep(q, found, played) {
  const pcs = chordPcs(q);
  if (!pcs.has(pc(played))) return 'wrong';
  found.add(pc(played));
  for (const p of pcs) if (!found.has(p)) return 'more';
  return 'done';
}

/**
 * Melodiasanelu: pos = monesko nuotti on vuorossa. anyOctave: sävelluokka riittää.
 * Palauttaa 'wrong', 'more' (oikein, melodia jatkuu) tai 'done'.
 */
export function melodyStep(q, pos, played, anyOctave) {
  const want = q.notes[pos];
  const ok = played === want || (anyOctave && pc(played - want) === 0);
  if (!ok) return 'wrong';
  return pos + 1 >= q.notes.length ? 'done' : 'more';
}

/** Soinnun nimi, esim. "Cm (molli)". */
export const chordLabel = (q) => `${name(q.target)}${QUALITY_SUFFIX[q.quality]} (${q.quality})`;

/** Ihmisluettava kuvaus vastauksesta. */
export function describe(q) {
  if (q.kind === 'chord') return chordLabel(q);
  if (q.kind === 'melody') return q.notes.map(name).join(' ');
  const n = name(q.target) + octave(q.target);
  if (q.notes.length === 1) return n;
  return `${intervalName(q.semis)} ${q.semis > 0 ? 'ylös' : 'alas'} (${name(q.notes[0])} → ${name(q.target)})`;
}

/** Tilastoavain: nuotille nimi, intervallille välin koko, soinnulle laatu, melodialle pituus. */
export function statKey(q) {
  if (q.kind === 'chord') return q.quality;
  if (q.kind === 'melody') return `melodia, ${q.notes.length} nuottia`;
  return q.notes.length === 1 ? name(q.target) : intervalName(q.semis);
}
