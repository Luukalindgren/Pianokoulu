// Toistettava satunnaislukugeneraattori (mulberry32) ja nuotinlukutasojen alueet testeihin.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Samat kuin js/drill.js:n LEVELS[].pools (drill.js vaatii DOMin, joten sitä ei tuoda tähän).
export const LEVEL_POOLS = [
  [['G', 60, 67]],
  [['G', 60, 79]],
  [['G', 57, 84]],
  [['F', 48, 55]],
  [['F', 40, 60]],
  [['G', 57, 84], ['F', 40, 64]],
];
