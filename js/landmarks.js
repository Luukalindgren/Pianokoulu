// Maamerkkinuotit: tutut kiintopisteet viivastolla, joista muut nuotit luetaan välimatkana.
// Askel = diatoninen askel (viivalta viereiseen väliin). Ei DOMia.
import { dia } from './music.js';

/** Järjestys on myös tasapelin ratkaisija: tutuimmat ensin. */
export const LANDMARKS = [
  { step: dia(60), short: 'C4', label: 'keski-C', clefs: ['G', 'F'] },
  { step: dia(67), short: 'G4', label: 'G-avaimen G', clefs: ['G'] },
  { step: dia(53), short: 'F3', label: 'F-avaimen F', clefs: ['F'] },
  { step: dia(72), short: 'C5', label: 'ylä-C', clefs: ['G'] },
  { step: dia(48), short: 'C3', label: 'ala-C', clefs: ['F'] },
  { step: dia(77), short: 'F5', label: 'G-avaimen ylin viiva', clefs: ['G'] },
  { step: dia(43), short: 'G2', label: 'F-avaimen alin viiva', clefs: ['F'] },
  { step: dia(84), short: 'C6', label: 'korkea C', clefs: ['G'] },
  { step: dia(36), short: 'C2', label: 'matala C', clefs: ['F'] },
];

/** Lähin maamerkki samalla avaimella: { landmark, diff } (diff > 0 = nuotti on ylempänä). */
export function nearestLandmark(clef, step) {
  let best = null;
  for (const lm of LANDMARKS) {
    if (!lm.clefs.includes(clef)) continue;
    const diff = step - lm.step;
    if (!best || Math.abs(diff) < Math.abs(best.diff)) best = { landmark: lm, diff };
  }
  return best;
}

/** Vihjeteksti, esim. "Maamerkki G4 (G-avaimen G): 2 askelta ylöspäin." */
export function landmarkHint(clef, step) {
  const r = nearestLandmark(clef, step);
  if (!r) return '';
  const { landmark: lm, diff } = r;
  const head = `Maamerkki ${lm.short} (${lm.label})`;
  if (!diff) return `${head}: tämä on se.`;
  const n = Math.abs(diff);
  return `${head}: ${n} askel${n > 1 ? 'ta' : ''} ${diff > 0 ? 'ylöspäin' : 'alaspäin'}.`;
}

export const HINT_MODES = { off: 'Ei vihjettä', landmark: 'Maamerkki', auto: 'Maamerkki, jos vastaus viipyy', name: 'Nuotin nimi' };
/** Viive, jonka jälkeen automaattinen maamerkkivihje tulee näkyviin. */
export const AUTO_HINT_MS = 4000;

/** Näytetäänkö maamerkki: tila, kulunut aika ja onko jo vastattu väärin. */
export const showLandmark = (mode, elapsedMs, missed) =>
  mode === 'landmark' || (mode === 'auto' && (missed || elapsedMs >= AUTO_HINT_MS));
