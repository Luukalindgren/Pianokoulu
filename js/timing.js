// Ajoituspalaute kappaleiden tempotilassa: kuinka tarkasti nuotit osuivat ajallisesti.
// DOM-riippumaton, testattavissa Nodella. Poikkeamat millisekunteina reaaliajassa
// (negatiivinen = etuajassa, positiivinen = myöhässä).

/** Raja, jonka sisällä nuotti on "ajoissa" (ms). */
export const TOLERANCE = 60;

/** Poikkeama kappaleen ajasta millisekunneiksi tempo huomioiden. */
export const offsetMs = (playedT, noteT, tempo = 1) => Math.round(((playedT - noteT) / (tempo || 1)) * 1000);

/** 'ok' | 'early' | 'late' */
export function classify(ms, tol = TOLERANCE) {
  if (ms < -tol) return 'early';
  if (ms > tol) return 'late';
  return 'ok';
}

export function newStats() { return { n: 0, sum: 0, abs: 0, ok: 0, early: 0, late: 0, short: 0, held: 0, bars: {} }; }

/** Kirjaa yhden osuman poikkeama tahtiin `bar`. Palauttaa luokan. */
export function record(stats, bar, ms, tol = TOLERANCE) {
  const c = classify(ms, tol);
  stats.n++;
  stats.sum += ms;
  stats.abs += Math.abs(ms);
  stats[c]++;
  const b = stats.bars[bar] || (stats.bars[bar] = { n: 0, sum: 0, abs: 0 });
  b.n++; b.sum += ms; b.abs += Math.abs(ms);
  return c;
}

/**
 * Kirjaa nuotin päästö: pidetty aika verrattuna nuotin pituuteen (molemmat kappaleen sekunteina).
 * Lyhyitä nuotteja (< 0.3 s) ei arvioida. Palauttaa true, jos päästettiin liian aikaisin.
 */
export function recordRelease(stats, heldSec, durSec) {
  if (durSec < 0.3) return false;
  stats.held++;
  const short = heldSec < durSec * 0.5;
  if (short) stats.short++;
  return short;
}

export const mean = (stats) => (stats.n ? Math.round(stats.sum / stats.n) : 0);

/** Tahtien keskipoikkeamat: [{ bar, mean, abs, n }] tahtijärjestyksessä. */
export function barMeans(stats) {
  return Object.keys(stats.bars).map(Number).sort((a, b) => a - b).map((bar) => {
    const b = stats.bars[bar];
    return { bar, mean: Math.round(b.sum / b.n), abs: Math.round(b.abs / b.n), n: b.n };
  });
}

/** Onko tahdin ajoitus niin heikko, että se kannattaa laskea vaikeaksi kohdaksi. */
export const isTimingError = (ms, tol = TOLERANCE) => Math.abs(ms) > tol * 2.5;

/** Lyhyt suomenkielinen yhteenveto, tai '' jos osumia on liian vähän. */
export function summary(stats, tol = TOLERANCE) {
  if (stats.n < 4) return '';
  const m = mean(stats);
  const pct = Math.round((stats.ok / stats.n) * 100);
  let s = `Ajoitus: ${pct} % nuoteista ajoissa (±${tol} ms)`;
  if (Math.abs(m) >= 15) s += `, soitat keskimäärin ${Math.abs(m)} ms ${m < 0 ? 'etuajassa' : 'myöhässä'}`;
  s += '.';
  const worst = barMeans(stats).filter((b) => b.n >= 2).sort((a, b) => b.abs - a.abs)[0];
  if (worst && worst.abs > tol) s += ` Epätasaisin tahti ${worst.bar + 1}.`;
  if (stats.held >= 4 && stats.short / stats.held >= 0.25) s += ` Päästit ${stats.short} pitkää nuottia liian aikaisin.`;
  return s;
}
