// Dynamiikka: MIDI-lyöntivoimakkuudet (1–127) dynamiikkamerkinnöiksi ja soiton vertailu niihin.

const LEVELS = [['pp', 0], ['p', 40], ['mp', 56], ['mf', 72], ['f', 88], ['ff', 104]];
export const TOLERANCE = 14;

/** Voimakkuus merkinnäksi (pp … ff). */
export function velToDyn(v) {
  let mark = 'pp';
  for (const [m, min] of LEVELS) if (v >= min) mark = m;
  return mark;
}

const levelIndex = (mark) => LEVELS.findIndex((l) => l[0] === mark);

/**
 * Dynamiikkamerkinnät tahdeittain: tahdin nuottien mediaanivoimakkuus, merkintä vain kun taso vaihtuu.
 * notes: [{ v, bar }]. Jos koko kappale on yhdellä tasolla, palautetaan tyhjä lista:
 * silloin tiedoston voimakkuudet eivät kerro mitään (esim. kaikki 80).
 */
export function markings(notes) {
  const byBar = new Map();
  for (const n of notes) {
    if (!byBar.has(n.bar)) byBar.set(n.bar, []);
    byBar.get(n.bar).push(n.v);
  }
  const bars = [...byBar.keys()].sort((a, b) => a - b);
  const out = [];
  let prev = null;
  for (const b of bars) {
    const vs = byBar.get(b).sort((x, y) => x - y);
    const mark = velToDyn(vs[Math.floor(vs.length / 2)]);
    if (mark !== prev) { out.push({ bar: b, mark }); prev = mark; }
  }
  const distinct = new Set(out.map((x) => x.mark));
  return distinct.size > 1 ? out : [];
}

/** Vertaa soitettua voimakkuutta tavoitteeseen: -1 liian hiljaa, 0 sopiva, 1 liian kovaa. */
export function compare(target, played, tol = TOLERANCE) {
  if (played > target + tol) return 1;
  if (played < target - tol) return -1;
  return 0;
}

/** Kerää vertailut ja tee yhteenveto. */
export function newStats() { return { n: 0, ok: 0, loud: 0, soft: 0, diff: 0 }; }

export function record(stats, target, played) {
  const c = compare(target, played);
  stats.n++;
  stats.diff += played - target;
  if (c === 0) stats.ok++;
  else if (c > 0) stats.loud++;
  else stats.soft++;
  return c;
}

export function summary(stats) {
  if (!stats.n) return '';
  const pct = Math.round((stats.ok / stats.n) * 100);
  const avg = stats.diff / stats.n;
  let tail = '';
  if (avg > TOLERANCE / 2) tail = ' Soitit keskimäärin liian kovaa.';
  else if (avg < -TOLERANCE / 2) tail = ' Soitit keskimäärin liian hiljaa.';
  return `Dynamiikka: ${pct} % nuoteista oikealla voimakkuudella.${tail}`;
}

export { levelIndex };
