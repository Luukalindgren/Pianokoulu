// Helpotetut sovitukset: kappaleesta yksinkertaisempi versio (melodia, bassosävelet, karkeampi rytmi).
// DOM-riippumaton, testattavissa Nodella. Tulos on tavallinen kappale-olio.
import { beatToSec } from './notation.js';

/** Versiot: 0 = alkuperäinen. grid = rytmin tarkkuus iskuina. */
export const VERSIONS = [
  { name: 'Alkuperäinen' },
  { name: 'Melodia + basso', melody: true, bass: 'beat', grid: 0.5 },
  { name: 'Kevyt basso', melody: true, bass: 'bar', grid: 1 },
  { name: 'Vain melodia', melody: true, bass: null, grid: 1 },
];

/** Nuotin käsi kappaleen osien mukaan: 'R' | 'L' | null (ei soiteta). */
export function handOf(song, n) {
  const h = song.parts?.[n.part]?.hand || 'R';
  if (h === 'X') return null;
  if (h === 'S') return n.m >= 60 ? 'R' : 'L';
  return h;
}

const snap = (x, g) => Math.round(x / g + 1e-9) * g;

/**
 * Ryhmittele nuotit (kvantisoidun) alkuiskun mukaan ja valitse kustakin yksi: pick(a, b) → voittaja.
 * floor = true: ryhmä on koko iskun mittainen jakso (esim. Alberti-basson neljä nuottia → kaksi).
 */
function voice(notes, grid, pick, floor = false) {
  const by = new Map();
  for (const n of notes) {
    const b = floor ? Math.floor(n.b / grid + 0.02) * grid : snap(n.b, grid);
    const cur = by.get(b);
    by.set(b, cur ? pick(cur, n) : n);
  }
  const out = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([b, n]) => ({ n, b, bd: Math.max(grid, snap(n.bd, grid)) }));
  // yksiääninen: nuotti päättyy viimeistään seuraavan alkuun
  for (let i = 0; i < out.length - 1; i++) out[i].bd = Math.min(out[i].bd, out[i + 1].b - out[i].b);
  return out;
}

/** Tahti, johon isku b kuuluu (barsB = tahtien alkuiskut). */
function barIndex(barsB, b) {
  let i = 0;
  while (i + 1 < barsB.length && barsB[i + 1] <= b + 1e-9) i++;
  return i;
}

/** Bassosävel tahdin alkuun: tahdin alimman nuotin sävel, kestää tahdin loppuun. */
function barBass(notes, barsB, endB) {
  const by = new Map();
  for (const n of notes) {
    const i = barIndex(barsB, n.b);
    const cur = by.get(i);
    if (!cur || n.m < cur.m) by.set(i, n);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([i, n]) => {
    const b = barsB[i] ?? snap(n.b, 1);
    const next = barsB[i + 1] ?? endB;
    return { n, b, bd: Math.max(1, next - b) };
  });
}

/**
 * Helpotettu versio kappaleesta. level 0 palauttaa alkuperäisen.
 * Uusi kappale saa id:n `${id}~${level}`, joten tilastot ja sormitukset pidetään versioittain.
 */
export function simplify(song, level) {
  const v = VERSIONS[level];
  if (!level || !v) return song;
  const right = [], left = [];
  for (const n of song.notes) {
    const h = handOf(song, n);
    if (h === 'R') right.push(n); else if (h === 'L') left.push(n);
  }
  const endB = Math.max(...song.notes.map((n) => n.b + n.bd), 0);
  const picked = [];
  if (v.melody) for (const x of voice(right, v.grid, (a, b) => (b.m > a.m ? b : a))) picked.push({ ...x, hand: 'R' });
  // basso: iskun alimman nuotin sävel (pitkä murtosointu yksinkertaistuu iskun mittaisiksi nuoteiksi)
  if (v.bass === 'beat') for (const x of voice(left, 1, (a, b) => (b.m < a.m ? b : a), true)) picked.push({ ...x, hand: 'L' });
  if (v.bass === 'bar') for (const x of barBass(left, song.barsB || [0], endB)) picked.push({ ...x, hand: 'L' });

  // Kädet kahdeksi osaksi, jotta käsivalinta toimii riippumatta alkuperäisistä osista
  const parts = [
    { name: 'Melodia', hand: 'R', count: 0, avg: 0 },
    { name: 'Basso', hand: 'L', count: 0, avg: 0 },
  ];
  const notes = picked
    .map(({ n, b, bd, hand }) => {
      const t = beatToSec(song.tmap, b);
      return { m: n.m, v: n.v, finger: n.finger || 0, part: hand === 'R' ? 0 : 1, b, bd, t, d: Math.max(0.05, beatToSec(song.tmap, b + bd) - t - 0.02) };
    })
    .sort((a, b) => a.t - b.t || a.m - b.m);
  notes.forEach((n, i) => {
    n.i = i;
    const p = parts[n.part];
    p.avg = (p.avg * p.count + n.m) / (p.count + 1);
    p.count++;
  });
  for (const p of parts) if (!p.count) p.hand = 'X'; // tyhjä osa pois soitosta
  return { ...song, id: `${song.id}~${level}`, baseId: song.id, version: level, notes, parts };
}
