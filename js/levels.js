// Nuotinlukutreenin tasot ilman DOMia: valmiit tasot, oma taso ja tason nuottien
// valinta oikealla kirjoitusasulla (ylennys, alennus, sävellajin etumerkit).
import { BOTTOM_DIA, isWhite } from './music.js';
import { keySignatureLetters } from './notation.js';

const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]; // C D E F G A H
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
const SHARP_NAMES = ['Cis', 'Dis', 'Eis', 'Fis', 'Gis', 'Ais', 'His'];
const FLAT_NAMES = ['Ces', 'Des', 'Es', 'Fes', 'Ges', 'As', 'B'];

/**
 * Tason kentät: title, sub, pools [[avain, alin, ylin]], grand (iso nuottiviivasto),
 * acc ('none' | 'sharp' | 'flat' | 'both') = mustat koskettimet satunnaisin etumerkein,
 * keys = sävellajit etumerkkien määränä (+ ylennyksiä, - alennuksia), ledger = apuviivoja enintään.
 */
export const PRESETS = [
  { title: '1. G-avain: viisi ensimmäistä', sub: 'C4–G4, keski-C:stä ylöspäin', pools: [['G', 60, 67]] },
  { title: '2. G-avain: koko viivasto', sub: 'C4–G5', pools: [['G', 60, 79]] },
  { title: '3. G-avain: apuviivat', sub: 'A3–C6', pools: [['G', 57, 84]] },
  { title: '4. F-avain: viisi ensimmäistä', sub: 'C3–G3', pools: [['F', 48, 55]] },
  { title: '5. F-avain: viivasto ja apuviivat', sub: 'E2–C4', pools: [['F', 40, 60]] },
  { title: '6. Molemmat avaimet', sub: 'E2–C6 isolla nuottiviivastolla', pools: [['G', 57, 84], ['F', 40, 64]], grand: true },
  { title: '7. G-avain: ylennykset', sub: 'C4–G5, Cis, Dis, Fis, Gis, Ais', pools: [['G', 60, 79]], acc: 'sharp' },
  { title: '8. G-avain: alennukset', sub: 'C4–G5, Des, Es, Ges, As, B', pools: [['G', 60, 79]], acc: 'flat' },
  { title: '9. F-avain: ylennykset ja alennukset', sub: 'E2–C4', pools: [['F', 40, 60]], acc: 'both' },
  { title: '10. Sävellajit: 1–2 etumerkkiä', sub: 'G-, D-, F- ja B-duuri G-avaimella', pools: [['G', 60, 79]], keys: [1, 2, -1, -2] },
  { title: '11. Sävellajit: 3–4 etumerkkiä', sub: 'A-, E-, Es- ja As-duuri molemmilla avaimilla', pools: [['G', 57, 84], ['F', 40, 64]], grand: true, keys: [3, 4, -3, -4] },
  { title: '12. Kaikki koskettimet', sub: 'E2–C6, ylennykset ja alennukset molemmilla avaimilla', pools: [['G', 57, 84], ['F', 40, 64]], grand: true, acc: 'both' },
];

export const ACC_LABELS = { none: 'Ei etumerkkejä', sharp: 'Ylennykset', flat: 'Alennukset', both: 'Ylennykset ja alennukset' };
export const CLEF_LABELS = { G: 'G-avain', F: 'F-avain', GF: 'Molemmat avaimet' };
const MAJOR_KEYS = ['Ces', 'Ges', 'Des', 'As', 'Es', 'B', 'F', 'C', 'G', 'D', 'A', 'E', 'H', 'Fis', 'Cis'];
export const keyName = (sf) => MAJOR_KEYS[sf + 7] + '-duuri' + (sf ? ` (${Math.abs(sf)} ${sf > 0 ? '♯' : '♭'})` : '');

export const DEFAULT_CUSTOM = { clef: 'G', lo: 57, hi: 84, ledger: 2, acc: 'none', sf: 0 };

/** Diatonisen askeleen kirjain (0 = C … 6 = H) ja oktaavi. C4 = 28. */
export const letterOf = (step) => ((step % 7) + 7) % 7;
export const octaveOf = (step) => Math.floor(step / 7);
/** Kirjoitetun nuotin MIDI-numero: askel + muunnos (-1 alennus, +1 ylennys). */
export const midiOf = (step, alter = 0) => (octaveOf(step) + 1) * 12 + LETTER_PC[letterOf(step)] + alter;
/** Suomalainen nimi kirjoitusasun mukaan: Fis, Es, B, H… */
export function spelledName(step, alter = 0) {
  const l = letterOf(step);
  return alter > 0 ? SHARP_NAMES[l] : alter < 0 ? FLAT_NAMES[l] : LETTERS[l];
}
/** Sävellajin etumerkin vaikutus kirjaimeen: +1, -1 tai 0. */
export const keyAlter = (sf, letter) => (keySignatureLetters(sf).includes(letter) ? Math.sign(sf) : 0);

/** Apuviivojen määrä viivaston ulkopuolella (0 viivastolla). */
export function ledgerLines(clef, step) {
  const d = step - BOTTOM_DIA[clef];
  if (d < -1) return Math.floor(-d / 2);
  if (d > 9) return Math.floor((d - 8) / 2);
  return 0;
}

/** Sävellajin etumerkkien askeleet viivastolla (järjestyksessä). */
const SHARP_OCT = { 3: 5, 0: 5, 4: 5, 1: 5, 5: 4, 2: 5, 6: 4 };
const FLAT_OCT = { 6: 4, 2: 5, 5: 4, 1: 5, 4: 4, 0: 5, 3: 4 };
export function keySigSteps(sf, clef) {
  return keySignatureLetters(sf).map((l) => ((sf > 0 ? SHARP_OCT : FLAT_OCT)[l] - (clef === 'F' ? 2 : 0)) * 7 + l);
}

/** Oma taso asetuksista: { clef: 'G'|'F'|'GF', lo, hi, ledger, acc, sf }. */
export function customLevel(cfg) {
  const c = { ...DEFAULT_CUSTOM, ...cfg };
  const lo = Math.min(c.lo, c.hi), hi = Math.max(c.lo, c.hi);
  let pools;
  if (c.clef === 'GF') pools = [['G', Math.max(lo, 57), hi], ['F', lo, Math.min(hi, 64)]].filter((p) => p[1] <= p[2]);
  else pools = [[c.clef, lo, hi]];
  const parts = [CLEF_LABELS[c.clef], `apuviivoja ≤ ${c.ledger}`];
  if (c.acc !== 'none') parts.push(ACC_LABELS[c.acc].toLowerCase());
  if (c.sf) parts.push(keyName(c.sf));
  return {
    title: 'Oma taso', sub: parts.join(', '), custom: true, pools,
    grand: c.clef === 'GF', acc: c.acc, keys: [c.sf], ledger: c.ledger,
  };
}

/**
 * Tason kaikki nuotit kirjoitusasuineen:
 * { clef, midi, step, alter, sf, name, acc } – acc on nuotin eteen piirrettävä etumerkki
 * (1 ylennys, -1 alennus, 0 palautus) tai null, jos sävellaji jo kertoo sen.
 */
export function levelNotes(level) {
  const out = [];
  const seen = new Set();
  const accs = { none: [], sharp: [1], flat: [-1], both: [1, -1] }[level.acc || 'none'];
  for (const [clef, lo, hi] of level.pools) {
    for (const sf of level.keys || [0]) {
      for (let step = Math.floor((lo - 12) / 12) * 7; step <= Math.ceil(hi / 12) * 7; step++) {
        const ka = keyAlter(sf, letterOf(step));
        const alters = [ka];
        for (const a of accs) if (a !== ka && !isWhite(midiOf(step, a))) alters.push(a);
        for (const alter of alters) {
          const midi = midiOf(step, alter);
          if (midi < lo || midi > hi) continue;
          if (level.ledger !== undefined && ledgerLines(clef, step) > level.ledger) continue;
          const k = `${clef}|${sf}|${step}|${alter}`;
          if (seen.has(k)) continue;
          seen.add(k);
          out.push({ clef, midi, step, alter, sf, name: spelledName(step, alter), acc: alter === ka ? null : alter });
        }
      }
    }
  }
  return out;
}

/** Tilastoavain: valkoiset kuten ennen ("G60"), muuten kirjoitusasu mukaan ("G61Cis"). */
export const statKey = (n) => n.clef + n.midi + (n.alter ? n.name : '');

/** Nimeä-tilan vastausvaihtoehdot: luonnolliset ensin, sitten ylennetyt ja alennetut. */
export function answerNames(notes) {
  const set = new Set(notes.map((n) => n.name));
  const order = [...LETTERS, ...SHARP_NAMES, ...FLAT_NAMES];
  const res = order.filter((n) => set.has(n));
  // Luonnolliset nimet aina mukaan, ettei vastausta voi päätellä nappien määrästä.
  return [...LETTERS, ...res.filter((n) => !LETTERS.includes(n))];
}

/** Nuotin nimi oktaaveineen kirjoitusasun mukaan, esim. "Fis4". */
export const spelledFull = (n) => n.name + octaveOf(n.step);
