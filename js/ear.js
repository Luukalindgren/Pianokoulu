// Korvakuulotreenin logiikka (ei DOM:ia): tasot, kysymysten arvonta ja vastausten tarkistus.
import { isWhite, name, octave } from './music.js';

export const INTERVAL_NAMES = [
  'priimi', 'pieni sekunti', 'suuri sekunti', 'pieni terssi', 'suuri terssi', 'kvartti',
  'tritonus', 'kvintti', 'pieni seksti', 'suuri seksti', 'pieni septimi', 'suuri septimi', 'oktaavi',
];

export const intervalName = (semis) => INTERVAL_NAMES[Math.abs(semis)] ?? `${Math.abs(semis)} puolisävelaskelta`;

/**
 * Tasot. kind 'note': soitetaan yksi nuotti alueelta lo–hi (white = vain valkoiset).
 * kind 'interval': soitetaan kaksi nuottia peräkkäin; ensimmäinen näytetään koskettimistolla,
 * ja soittaja soittaa toisen. intervals = sallitut välit puolisävelaskelina.
 */
export const EAR_LEVELS = [
  { title: '1. Nuotti: C–G', sub: 'Viisi valkoista, C4–G4', kind: 'note', lo: 60, hi: 67, white: true },
  { title: '2. Nuotti: oktaavi', sub: 'Valkoiset, C4–C5', kind: 'note', lo: 60, hi: 72, white: true },
  { title: '3. Nuotti: kaikki koskettimet', sub: 'Myös mustat, C4–H4', kind: 'note', lo: 60, hi: 71, white: false },
  { title: '4. Intervallit: helpot', sub: 'Suuri sekunti, suuri terssi, kvintti, oktaavi', kind: 'interval', intervals: [2, 4, 7, 12] },
  { title: '5. Intervallit: lisää', sub: 'Myös terssit, kvartti ja seksti', kind: 'interval', intervals: [2, 3, 4, 5, 7, 9, 12] },
  { title: '6. Intervallit: kaikki', sub: 'Pieni sekunti – oktaavi, ylös ja alas', kind: 'interval', intervals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], down: true },
];

const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length) % arr.length];

/**
 * Arvo kysymys. Palauttaa { notes: [midi...], target: midi, semis? }.
 * notes = soitettavat nuotit, target = nuotti jonka soittajan pitää soittaa.
 * prev = edellinen kysymys, jotta sama ei toistu heti.
 */
export function makeQuestion(level, rnd = Math.random, prev = null) {
  for (let tries = 0; tries < 20; tries++) {
    const q = makeOnce(level, rnd);
    if (!prev || q.target !== prev.target || (q.notes[0] !== prev.notes[0])) return q;
  }
  return makeOnce(level, rnd);
}

function makeOnce(level, rnd) {
  if (level.kind === 'note') {
    const pool = [];
    for (let m = level.lo; m <= level.hi; m++) if (!level.white || isWhite(m)) pool.push(m);
    const m = pick(pool, rnd);
    return { notes: [m], target: m };
  }
  const semis = pick(level.intervals, rnd);
  const dir = level.down && rnd() < 0.5 ? -1 : 1;
  // Alkunuotti niin, että molemmat mahtuvat alueelle C3–C6
  const lo = dir > 0 ? 48 : 48 + semis;
  const hi = dir > 0 ? 72 : 72 + semis;
  const start = lo + Math.floor(rnd() * (hi - lo + 1)) % (hi - lo + 1);
  return { notes: [start, start + dir * semis], target: start + dir * semis, semis: dir * semis };
}

/** Onko soitettu nuotti oikea? anyOctave: nuottiluokka riittää (vain yksittäisille nuoteille). */
export function isCorrect(q, played, anyOctave) {
  if (played === q.target) return true;
  return anyOctave && q.notes.length === 1 && ((played - q.target) % 12 + 12) % 12 === 0;
}

/** Ihmisluettava kuvaus vastauksesta. */
export function describe(q) {
  const n = name(q.target) + octave(q.target);
  if (q.notes.length === 1) return n;
  return `${intervalName(q.semis)} ${q.semis > 0 ? 'ylös' : 'alas'} (${name(q.notes[0])} → ${name(q.target)})`;
}

/** Tilastoavain: nuotille nimi, intervallille välin koko. */
export const statKey = (q) => (q.notes.length === 1 ? name(q.target) : intervalName(q.semis));
