// Rytmi-, korvakuulo- ja sointutreenin säännöt ilman DOMia (trainers.js hoitaa piirron, äänet ja syötteen).
// Varsinaiset arvioinnit ovat rhythm.js-, ear.js- ja chords.js-moduuleissa; tässä niiden väliin jäävä tila.

// ---------- Rytmi ----------

/** Napautuksen ero (ms) lähimpään odotettuun iskuun; positiivinen = myöhässä. */
export function nearestOffset(expected, t) {
  let best = Infinity;
  for (const e of expected) if (Math.abs(t - e) < Math.abs(best)) best = t - e;
  return best;
}

/** Ohjeteksti johdonmukaisesta ajoitusvirheestä tai null. sum: rhythm.js summarize(). */
export function rhythmAdvice(sum) {
  if (!sum.hits || Math.abs(sum.mean) <= 25 || Math.abs(sum.mean) <= sum.meanAbs * 0.7) return null;
  return sum.mean > 0
    ? 'Olit johdonmukaisesti jäljessä: kuuntele naksausta ja yritä osua sen kanssa yhtä aikaa.'
    : 'Kiirehdit: anna lyönnin tulla, älä ennakoi.';
}

/** Rytmikuvion ennätys: uusi taulu jos tulos parani, muuten null. */
export function rhythmBest(best, pattern, sum, bpm) {
  const prev = best[pattern];
  if (!sum.hits || (prev && sum.score <= prev.score)) return null;
  return { ...best, [pattern]: { score: sum.score, bpm } };
}

// ---------- Korvakuulo ----------

/** Kirjaa vastauksen tilastoon: avain -> { ok, n }. */
export function earRecord(stats, k, ok) {
  const s = stats[k] || { ok: 0, n: 0 };
  s.n++;
  if (ok) s.ok++;
  stats[k] = s;
  return stats;
}

/** Heikoimmat kohteet (vähintään minN vastausta): [[avain, osuus, n]] heikoin ensin. */
export function earWeakest(stats, count = 4, minN = 3) {
  return Object.entries(stats)
    .filter(([, s]) => s.n >= minN)
    .map(([k, s]) => [k, s.ok / s.n, s.n])
    .sort((a, b) => a[1] - b[1])
    .slice(0, count);
}

/**
 * Kysymyksen tila e = { missed, ok, bad, streak }. Ensimmäinen virhe kirjataan,
 * ratkaisu lasketaan oikeaksi vain jos virheitä ei ollut. Palauttaa true, jos tilasto pitää kirjata.
 */
export function earSolve(e) {
  if (e.missed) return false;
  e.ok++;
  e.streak++;
  return true;
}
export function earMiss(e) {
  if (e.missed) return false;
  e.missed = true;
  e.bad++;
  e.streak = 0;
  return true;
}

// ---------- Sointumerkit ----------

/** Montako tahtia on päättynyt hetkellä rel (ms alusta); 150 ms armonaika myöhästelyille. */
export function barsDone(rel, barMs, total) {
  return Math.max(0, Math.min(total, Math.floor((rel - 150) / barMs)));
}

/** Esilaskun numero 1–4 (rel < 0). */
export function countInBeat(rel, barMs) {
  return Math.min(4, Math.floor((rel + barMs) / (barMs / 4)) + 1);
}
