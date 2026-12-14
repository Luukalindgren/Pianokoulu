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
