// Rytmitreenin logiikka (ei DOM:ia): rytmikuviot, odotetut iskut ja napautusten vertailu.
// Ajat millisekunteina. Kuvio on yksi 4/4-tahti, iskut annetaan lyönteinä (0 = tahdin alku).

export const BEATS_PER_BAR = 4;

export const PATTERNS = [
  { title: 'Neljäsosat', beats: [0, 1, 2, 3] },
  { title: 'Puolinuotit', beats: [0, 2] },
  { title: 'Kahdeksasosat', beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
  { title: 'Neljäsosat ja kahdeksasosat', beats: [0, 1, 1.5, 2, 3, 3.5] },
  { title: 'Tauko kolmannella', beats: [0, 1, 3] },
  { title: 'Pisteellinen neljäsosa', beats: [0, 1.5, 2, 3] },
  { title: 'Synkooppi', beats: [0, 0.5, 1.5, 2.5, 3] },
  { title: 'Kuudestoistaosat', beats: [0, 0.25, 0.5, 0.75, 1, 2, 3] },
];

/** Laskusanat kuvion iskuille: "1", "ja", "e" (kuudestoistaosat) jne. */
export function countLabel(beat) {
  const whole = Math.floor(beat + 1e-9);
  const frac = Math.round((beat - whole) * 4) / 4;
  if (frac === 0) return String(whole + 1);
  if (frac === 0.5) return 'ja';
  return frac === 0.25 ? 'e' : 'a';
}

/** Lyönnin pituus millisekunteina. */
export const beatMs = (bpm) => 60000 / bpm;

/** Odotetut iskuajat, kun ensimmäinen tahti alkaa hetkellä start. */
export function expectedTimes(beats, bpm, bars, start = 0) {
  const b = beatMs(bpm);
  const out = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const x of beats) out.push(start + (bar * BEATS_PER_BAR + x) * b);
  }
  return out;
}

/** Sallittu poikkeama: puolet lähimmästä iskuvälistä, enintään 300 ms. */
export function hitWindow(beats, bpm) {
  let gap = BEATS_PER_BAR;
  const s = [...beats].sort((a, b) => a - b);
  for (let i = 0; i < s.length; i++) {
    const next = i + 1 < s.length ? s[i + 1] : s[0] + BEATS_PER_BAR;
    gap = Math.min(gap, next - s[i]);
  }
  return Math.min(300, (gap * beatMs(bpm)) / 2);
}

/**
 * Yhdistä napautukset odotettuihin iskuihin. Kukin napautus menee lähimpään vapaaseen
 * iskuun, jos se on ikkunan sisällä; muuten se on ylimääräinen.
 * Palauttaa { hits: [{ index, offset }], missed: [index], extra: [aika] }.
 * offset < 0 = edellä, > 0 = jäljessä.
 */
export function matchTaps(expected, taps, windowMs) {
  const taken = new Array(expected.length).fill(false);
  const hits = [];
  const extra = [];
  for (const t of [...taps].sort((a, b) => a - b)) {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < expected.length; i++) {
      if (taken[i]) continue;
      const d = Math.abs(t - expected[i]);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0 && bestD <= windowMs) {
      taken[best] = true;
      hits.push({ index: best, offset: t - expected[best] });
    } else extra.push(t);
  }
  hits.sort((a, b) => a.index - b.index);
  const missed = [];
  taken.forEach((v, i) => { if (!v) missed.push(i); });
  return { hits, missed, extra };
}

/** Yhteenveto: keskimääräinen poikkeama, keskimääräinen etäisyys ja pisteet 0–100. */
export function summarize(result, total) {
  const n = result.hits.length;
  const mean = n ? result.hits.reduce((a, h) => a + h.offset, 0) / n : 0;
  const meanAbs = n ? result.hits.reduce((a, h) => a + Math.abs(h.offset), 0) / n : 0;
  // Osuma 0 ms = 1 piste, 100 ms tai enemmän = 0,2 pistettä; ohitukset ja ylimääräiset vähentävät.
  let pts = 0;
  for (const h of result.hits) pts += Math.max(0.2, 1 - Math.abs(h.offset) / 125);
  const score = total ? Math.max(0, Math.round((100 * (pts - 0.5 * result.extra.length)) / total)) : 0;
  return { mean, meanAbs, hits: n, missed: result.missed.length, extra: result.extra.length, score: Math.min(100, score) };
}

/** "12 ms edellä", "30 ms jäljessä" tai "täsmälleen ajallaan". */
export function describeOffset(ms) {
  const r = Math.round(ms);
  if (Math.abs(r) < 1) return 'täsmälleen ajallaan';
  return `${Math.abs(r)} ms ${r < 0 ? 'edellä' : 'jäljessä'}`;
}

/** Arvio osuman tarkkuudesta värikoodausta varten. */
export function grade(ms) {
  const a = Math.abs(ms);
  if (a <= 30) return 'hyvä';
  if (a <= 70) return 'lähellä';
  return 'heikko';
}
