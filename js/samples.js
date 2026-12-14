// Pianonäytteiden valinta (DOM-riippumaton, testattavissa Nodella).
// Näytteet: Salamander Grand Piano (Alexander Holm, CC BY 3.0), pienen terssin välein A0–C8.
// Muut sävelet saadaan soittamalla lähin näyte hieman nopeammin tai hitaammin.

const NAMES = { 0: 'C', 3: 'Ds', 6: 'Fs', 9: 'A' };

/** Näytteiden MIDI-numerot: A0 (21), C1 (24), Dis1 (27) … C8 (108). */
export const SAMPLE_NOTES = [];
for (let m = 21; m <= 108; m += 3) SAMPLE_NOTES.push(m);

/** Näytetiedoston nimi, esim. 60 → "C4.mp3", 63 → "Ds4.mp3". */
export function sampleFile(m) {
  const n = NAMES[((m % 12) + 12) % 12];
  if (n === undefined) throw new Error('Ei näytettä: ' + m);
  return n + (Math.floor(m / 12) - 1) + '.mp3';
}

/** Lähin näyte ja toistonopeus, jolla siitä saadaan sävel m. */
export function nearestSample(m) {
  let best = SAMPLE_NOTES[0];
  for (const s of SAMPLE_NOTES) if (Math.abs(s - m) < Math.abs(best - m)) best = s;
  return { midi: best, file: sampleFile(best), rate: Math.pow(2, (m - best) / 12) };
}

/** Lataa näytteet keskeltä ulospäin, jotta tavallisimmat sävelet ovat valmiina ensin. */
export function loadOrder(center = 60) {
  return [...SAMPLE_NOTES].sort((a, b) => Math.abs(a - center) - Math.abs(b - center) || a - b);
}

/** Äänenvoimakkuus ja sävyn tummuus nuotin voimakkuudesta (velocity 1–127). */
export function velocityShape(vel) {
  const v = Math.max(1, Math.min(127, vel)) / 127;
  return { gain: 0.08 + 0.72 * Math.pow(v, 1.6), cutoff: 1800 + 14000 * v * v };
}
