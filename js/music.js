// Nuottien perusapurit. MIDI-numero: keski-C (C4) = 60.

export const NAT = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
// Suomalaiset nimet: A# / Bb = B, B (engl.) = H
export const CHROM = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];
const WHITE = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };

export const pc = (m) => ((m % 12) + 12) % 12;
export const isWhite = (m) => pc(m) in WHITE;
export const octave = (m) => Math.floor(m / 12) - 1;
/** Diatoninen askel (vain valkoisille koskettimille). C4 = 28. */
export const dia = (m) => octave(m) * 7 + WHITE[pc(m)];
/** Mustat koskettimet piirretään alemman valkoisen kohdalle ylennysmerkillä. */
export const diaOf = (m) => dia(isWhite(m) ? m : m - 1);
export const name = (m) => CHROM[pc(m)];
export const fullName = (m) => (m === 60 ? 'keski-C (C4)' : name(m) + octave(m));
export const naturals = (lo, hi) => { const r = []; for (let m = lo; m <= hi; m++) if (isWhite(m)) r.push(m); return r; };
export const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** Viivaston alimman viivan nuotti: G-avain E4, F-avain G2. */
export const BOTTOM_DIA = { G: dia(64), F: dia(43) };

export const fmtS = (x) => x.toFixed(1).replace('.', ',') + ' s';

export function parseNoteName(s) {
  // "C4", "F#3", "Bb2"
  const mm = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(s);
  if (!mm) throw new Error('Tuntematon nuotti: ' + s);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[mm[1].toUpperCase()];
  const acc = mm[2] === '#' ? 1 : mm[2] === 'b' ? -1 : 0;
  return (parseInt(mm[3], 10) + 1) * 12 + base + acc;
}
