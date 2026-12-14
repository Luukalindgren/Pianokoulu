// Prima vista -harjoitus: satunnaiset lyhyet melodiat ja suorituksen arviointi.
// Ei DOM-riippuvuuksia, joten testattavissa Nodella.
import { naturals } from './music.js';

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
