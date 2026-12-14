// Esisyke: tahdin mittainen laskenta ennen tempotilan alkua ja jokaista silmukan kierrosta.
// DOM-riippumaton, testattavissa Nodella.

/** Iskun pituus sekunteina hetkellä t tempokartan mukaan (tmap: [{ b, t, spb }]). */
export function spbAt(tmap, t, fallback = 0.5) {
  if (!tmap || !tmap.length) return fallback;
  let e = tmap[0];
  for (const x of tmap) { if (x.t <= t + 1e-9) e = x; else break; }
  return e.spb || fallback;
}

/** Tahdin iskumäärä tahtilajista ("3/4" → 3), oletus 4. */
export const beatsOf = (timeSig) => parseInt(timeSig, 10) || 4;

/** Esisykkeen pituus sekunteina (kappaleen aikaa). */
export const leadIn = (spb, beats) => spb * beats;

/**
 * Monesko esisykkeen isku on käynnissä hetkellä time (0-alkuinen), tai -1 jos ei esisykkeessä.
 * start = kohta, josta soitto alkaa; esisyke kestää ajan [start - spb*beats, start).
 */
export function countBeat(time, start, spb, beats) {
  const from = start - spb * beats;
  if (time < from - 1e-6 || time >= start - 1e-6) return -1;
  return Math.min(beats - 1, Math.max(0, Math.floor((time - from + 1e-6) / spb)));
}
