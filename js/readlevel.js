// Prima vista -tasot: vaikeusasteikko generoiduille harjoituksille (ei DOM:ia).
// Taso määrää kädet, sävelalueen, sävellajit, tahtilajit, rytmit, hypyt, kromatiikan ja säestyksen.

/**
 * 18 tasoa helpoimmasta vaikeimpaan.
 * hands: R / L / B (molemmat), range: five / octave / wide / ledger, keys: etumerkkimäärät (sf),
 * meters: tahtilajit, rhythm: 1–4, leap: suurin hyppy asteina, chrom: kromatiikka, lh: säestys, bpm: tempo.
 */
export const READ_LEVELS = [
  { hands: 'R', range: 'five', keys: [0], meters: ['4/4'], rhythm: 1, leap: 1, bpm: 60 },
  { hands: 'R', range: 'five', keys: [0], meters: ['4/4', '3/4'], rhythm: 1, leap: 2, bpm: 60 },
  { hands: 'L', range: 'five', keys: [0], meters: ['4/4', '3/4'], rhythm: 1, leap: 1, bpm: 60 },
  { hands: 'R', range: 'octave', keys: [0], meters: ['4/4', '3/4'], rhythm: 2, leap: 2, bpm: 60 },
  { hands: 'B', range: 'five', keys: [0], meters: ['4/4', '3/4'], rhythm: 1, leap: 2, lh: 'bass', bpm: 60 },
  { hands: 'R', range: 'octave', keys: [0, 1, -1], meters: ['4/4', '3/4'], rhythm: 2, leap: 3, bpm: 66 },
  { hands: 'L', range: 'octave', keys: [0, 1, -1], meters: ['4/4', '3/4'], rhythm: 2, leap: 2, bpm: 66 },
  { hands: 'B', range: 'octave', keys: [0, 1, -1], meters: ['4/4', '3/4'], rhythm: 2, leap: 2, lh: 'bass', bpm: 66 },
  { hands: 'R', range: 'octave', keys: [0, 1, -1, 2], meters: ['4/4', '3/4', '6/8'], rhythm: 3, leap: 3, bpm: 66 },
  { hands: 'B', range: 'octave', keys: [0, 1, -1], meters: ['4/4', '3/4'], rhythm: 2, leap: 3, lh: 'fifth', bpm: 72 },
  { hands: 'R', range: 'wide', keys: [0, 1, -1, 2, -2], meters: ['4/4', '3/4', '6/8'], rhythm: 3, leap: 4, chrom: 0.15, bpm: 72 },
  { hands: 'B', range: 'octave', keys: [0, 1, -1, 2, -2], meters: ['4/4', '3/4', '6/8'], rhythm: 3, leap: 3, lh: 'fifth', bpm: 72 },
  { hands: 'L', range: 'wide', keys: [0, 1, -1, 2, -2], meters: ['4/4', '3/4', '6/8'], rhythm: 3, leap: 3, chrom: 0.15, bpm: 72 },
  { hands: 'B', range: 'octave', keys: [0, 1, -1, 2, -2], meters: ['4/4', '3/4', '6/8'], rhythm: 3, leap: 3, lh: 'broken', bpm: 76 },
  { hands: 'R', range: 'ledger', keys: [1, -1, 2, -2, 3, -3], meters: ['4/4', '3/4', '6/8'], rhythm: 4, leap: 5, chrom: 0.2, bpm: 76 },
  { hands: 'B', range: 'wide', keys: [1, -1, 2, -2, 3, -3], meters: ['4/4', '3/4', '6/8'], rhythm: 3, leap: 4, chrom: 0.15, lh: 'broken', bpm: 80 },
  { hands: 'B', range: 'wide', keys: [2, -2, 3, -3], meters: ['4/4', '3/4', '6/8'], rhythm: 4, leap: 4, chrom: 0.2, lh: 'broken', bpm: 80 },
  { hands: 'B', range: 'ledger', keys: [2, -2, 3, -3, 4, -4], meters: ['4/4', '3/4', '6/8'], rhythm: 4, leap: 5, chrom: 0.25, lh: 'broken', bpm: 84 },
];

export const MAX_LEVEL = READ_LEVELS.length;

const HANDS = { R: 'oikea käsi', L: 'vasen käsi', B: 'molemmat kädet' };
const RHYTHM = { 1: 'neljäsosat ja pidemmät', 2: 'kahdeksasosat ja tauot', 3: 'pisteelliset rytmit', 4: 'synkoopit ja kuudestoistaosat' };

/** Tason lyhyt kuvaus valikkoon. */
export function levelLabel(level) {
  const L = READ_LEVELS[clampLevel(level) - 1];
  const keys = L.keys.length === 1 && L.keys[0] === 0 ? 'C-duuri' : `${Math.max(...L.keys.map(Math.abs))} etumerkkiä`;
  return `Taso ${clampLevel(level)}: ${HANDS[L.hands]}, ${RHYTHM[L.rhythm]}, ${keys}`;
}

export const clampLevel = (n) => Math.max(1, Math.min(MAX_LEVEL, Math.round(Number(n)) || 1));

/**
 * Harjoituksen asetukset tasolle. over = käyttäjän valinnat ({ meter, sf, hands }), jotka korvaavat tason arvot.
 * Palauttaa makeExercise-asetukset ja tempon.
 */
export function levelOptions(level, rng = Math.random, over = {}) {
  const L = READ_LEVELS[clampLevel(level) - 1];
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const meter = over.meter || pick(L.meters);
  const hands = over.hands || L.hands;
  let lh = L.lh || 'bass';
  if (hands === 'B' && !L.lh) lh = 'bass';
  // 6/8:ssa metronomi lyö pisteellisiä neljäsosia, joten lukema on pienempi
  const bpm = meter === '6/8' ? Math.round(L.bpm * 0.6) : L.bpm;
  return {
    bars: 4,
    meter,
    sf: over.sf ?? pick(L.keys),
    hands,
    range: L.range,
    rhythm: L.rhythm,
    maxLeap: L.leap,
    chrom: L.chrom || 0,
    lh,
    bpm,
  };
}

// ---------- Prima vista -testi ja lukutaso ----------
// Testi on TEST_LEN lyhyttä harjoitusta. Taso nousee tai laskee jokaisen tuloksen mukaan, joten
// testi hakeutuu omalle tasolle. Lukutaso on 100–1000: taso 1 ilman osumia = 100, taso 18 täydellisesti = 1000.

export const TEST_LEN = 8;

/** Yhden harjoituksen lukutasopisteet tasosta ja tuloksesta (0–100). */
export function rating(level, score) {
  const s = Math.max(0, Math.min(100, Number(score) || 0)) / 100;
  return Math.round(100 + 50 * (clampLevel(level) - 1) + 50 * s);
}

/** Seuraavan harjoituksen taso: hyvä tulos nostaa, heikko laskee. */
export function nextLevel(level, score) {
  const d = score >= 95 ? 2 : score >= 85 ? 1 : score < 55 ? -1 : 0;
  return clampLevel(level + d);
}

/** Aloita testi. history: aiemmat testit [{ d, rating, level }]; aloitetaan tasoa alempaa kuin viimeksi päästiin. */
export function startTest(history = []) {
  const last = history[history.length - 1];
  return { level: last ? clampLevel(last.level - 1) : 1, results: [] };
}

/** Kirjaa harjoituksen tulos testiin ja siirry seuraavalle tasolle. Palauttaa kirjatun tuloksen. */
export function recordResult(test, score) {
  const r = { level: test.level, score, rating: rating(test.level, score) };
  test.results.push(r);
  test.level = nextLevel(test.level, score);
  return r;
}

export const testDone = (test) => test.results.length >= TEST_LEN;

/** Testin lukutaso: kahden ensimmäisen (lämmittely) jälkeisten tulosten keskiarvo. */
export function testRating(results) {
  if (!results.length) return 0;
  const use = results.length > 3 ? results.slice(2) : results;
  return Math.round(use.reduce((a, r) => a + r.rating, 0) / use.length);
}

/** Lisää valmis testi historiaan (enintään 100 viimeisintä). */
export function addToHistory(history, test, date) {
  const entry = { d: date, rating: testRating(test.results), level: test.level };
  return [...history, entry].slice(-100);
}

/**
 * Kuvaajan pisteet: x vasemmalta oikealle testien järjestyksessä, y lukutason mukaan.
 * Asteikko pyöristetään sataan ja on vähintään 200 korkea.
 */
export function chartPoints(history, w, h, pad = 24) {
  if (!history.length) return { pts: [], lo: 100, hi: 300 };
  const vals = history.map((x) => x.rating);
  let lo = Math.max(100, Math.floor(Math.min(...vals) / 100) * 100);
  let hi = Math.min(1000, Math.ceil(Math.max(...vals) / 100) * 100);
  if (hi - lo < 200) { hi = Math.min(1000, lo + 200); lo = Math.max(100, hi - 200); }
  const n = history.length;
  const pts = history.map((x, i) => ({
    x: n === 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (n - 1),
    y: pad + ((hi - x.rating) * (h - 2 * pad)) / (hi - lo),
    v: x.rating,
    d: x.d,
  }));
  return { pts, lo, hi };
}
