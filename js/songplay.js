// Kappaleharjoittelun säännöt ilman DOMia: nuottien valmistelu, Odota- ja Tempo-tilan
// eteneminen, osumat, ohitukset ja tarkkuus. Näkymä (practice.js) hoitaa piirron, äänet ja syötteen.
//
// Tila P on tavallinen olio (practice.js:n S):
//   mode: 'wait' | 'tempo' | 'listen', tempo: nopeuskerroin, time: kappaleaika (s)
//   notes: [{ t, d, m, v, hand, staff, active, st }]  st: 0 soittamatta, 1 osuttu, 2 ohi
//   steps: [{ t, notes }]  Odota-tilan askeleet (yhtä aikaa alkavat nuotit)
//   stepIdx: nykyinen askel, judge: ensimmäinen arvioimaton nuotti (Tempo-tila)
//   stats: { hit, miss, wrong }

/** Nuottiin soittava käsi kappaleen stemmojen asetuksista: 'R', 'L' tai null (ei mukana). */
export function handOf(song, n) {
  const h = song.parts[n.part]?.hand || 'R';
  if (h === 'X') return null;
  if (h === 'S') return n.m >= 60 ? 'R' : 'L';
  return h;
}

/**
 * Soitettavat nuotit ja Odota-tilan askeleet. hands: 'R', 'L' tai 'B'.
 * Nuotit pysyvät aikajärjestyksessä; ei-aktiiviset ovat säestystä.
 */
export function prepareNotes(song, hands, mode) {
  const want = hands === 'B' ? ['R', 'L'] : [hands];
  const notes = [];
  let maxD = 0.5;
  for (const n of song.notes) {
    const hand = handOf(song, n);
    if (!hand) continue;
    let staff = hand === 'R' ? 'G' : 'F';
    if (hand === 'R' && n.m < 53) staff = 'F';
    if (hand === 'L' && n.m > 67) staff = 'G';
    notes.push({ ...n, hand, staff, active: mode !== 'listen' && want.includes(hand), st: 0 });
    maxD = Math.max(maxD, n.d);
  }
  return { notes, steps: makeSteps(notes), maxD };
}

/** Yhtä aikaa (45 ms sisällä) alkavat aktiiviset nuotit yhdeksi askeleeksi. */
export function makeSteps(notes) {
  const steps = [];
  let cur = null;
  for (const n of notes) {
    if (!n.active) continue;
    if (cur && n.t - cur.t < 0.045) cur.notes.push(n);
    else { cur = { t: n.t, notes: [n] }; steps.push(cur); }
  }
  return steps;
}

/** Ensimmäinen nuotti, jonka alku on >= t. */
export function lowerBound(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (notes[mid].t < t) lo = mid + 1; else hi = mid; }
  return lo;
}

/**
 * Kappaleen aloituskohta (s). Jos ensimmäinen nuotti alkaa vasta yli LONG_SILENCE sekunnin
 * päästä (esim. tuotu MIDI, jossa piano tulee mukaan kesken kappaleen), aloitetaan sen
 * nuotin tahdin alusta, ettei alussa tarvitse odottaa hiljaisuutta. Muuten 0.
 */
export const LONG_SILENCE = 4;
export function songStart(notes, bars = []) {
  const first = notes.length ? notes[0].t : 0;
  if (first <= LONG_SILENCE) return 0;
  let a = 0;
  for (const b of bars) { if (b <= first + 0.001) a = b; else break; }
  return a;
}

/** Tempo-tilan osumaikkuna (s) molempiin suuntiin. */
export const hitWindow = (tempo) => Math.max(0.12, 0.22 * tempo);

/** Odota-tila: aika ei etene soittamattoman askeleen ohi. */
export function clampTime(P, nt, end) {
  if (P.mode !== 'wait') return nt;
  const step = P.steps[P.stepIdx];
  return step && step.t < end && nt > step.t ? step.t : nt;
}

/** Nollaa tulokset ja osoittimet välille [a, b). */
export function resetRange(P, a, b) {
  for (const n of P.notes) if (n.t >= a - 0.001 && n.t < b) n.st = 0;
  P.judge = lowerBound(P.notes, a - 0.001);
  P.stepIdx = P.steps.findIndex((s) => s.t >= a - 0.001);
  if (P.stepIdx < 0) P.stepIdx = P.steps.length;
  P.stats = { hit: 0, miss: 0, wrong: 0 };
}

/**
 * Odota-tila: painallus m.
 * Palauttaa { kind: 'hit', notes } (askel etenee kun kaikki soitettu), { kind: 'wrong', t }
 * tai { kind: 'none' } (askeleen nuotti, joka on jo soitettu, tai kappale lopussa).
 */
export function pressWait(P, m) {
  const step = P.steps[P.stepIdx];
  if (!step) return { kind: 'none' };
  const hits = step.notes.filter((n) => n.m === m && n.st === 0);
  if (hits.length) {
    for (const n of hits) n.st = 1;
    P.stats.hit += hits.length;
    if (step.notes.every((n) => n.st === 1)) P.stepIdx++;
    return { kind: 'hit', notes: hits };
  }
  if (step.notes.some((n) => n.m === m)) return { kind: 'none' };
  P.stats.wrong++;
  return { kind: 'wrong', t: step.t };
}

/** Tempo-tila: painallus m hetkellä P.time. Palauttaa { kind: 'hit', note } tai { kind: 'wrong', t }. */
export function pressTempo(P, m) {
  const w = hitWindow(P.tempo);
  for (let i = Math.max(0, P.judge - 20); i < P.notes.length && P.notes[i].t <= P.time + w; i++) {
    const n = P.notes[i];
    if (n.active && n.st === 0 && n.m === m && Math.abs(n.t - P.time) <= w) {
      n.st = 1;
      P.stats.hit++;
      return { kind: 'hit', note: n };
    }
  }
  P.stats.wrong++;
  return { kind: 'wrong', t: P.time };
}

/** Tempo-tila: osumaikkunan ohittaneet soittamattomat nuotit merkitään ohi. Palauttaa ne. */
export function sweepMisses(P, end) {
  const out = [];
  if (P.mode !== 'tempo') return out;
  const w = hitWindow(P.tempo);
  while (P.judge < P.notes.length && P.notes[P.judge].t < P.time - w) {
    const n = P.notes[P.judge++];
    if (n.active && n.st === 0 && n.t < end) { n.st = 2; P.stats.miss++; out.push(n); }
  }
  return out;
}

/** Onko kierros (kappale tai silmukka) lopussa. */
export function roundDone(P, end) {
  const stepsDone = P.mode !== 'wait' || !P.steps[P.stepIdx] || P.steps[P.stepIdx].t >= end;
  return P.time >= end + 0.3 && stepsDone;
}

/** Tarkkuus prosentteina. Tempo-tilassa ohitukset lasketaan, väärät painallukset puolikkaina. */
export function accuracy(stats, mode) {
  const { hit, miss, wrong } = stats;
  const total = mode === 'tempo' ? hit + miss + wrong * 0.5 : hit + wrong;
  return total ? Math.round((hit / total) * 100) : 0;
}

/** Automaattinen tempon nosto: hyvä kierros (>= 90 %) nostaa 5 %-yksikköä, enintään 150 %. Palauttaa uuden prosentin tai null. */
export function autoTempo(acc, tempo, mode) {
  if (mode !== 'tempo' || acc < 90 || tempo >= 1.5) return null;
  return Math.min(150, Math.round(tempo * 100) + 5);
}

/**
 * Kelaus edistymispalkista: osuus x (0–1) välillä [a, b) -> sen tahdin alku, johon x osuu.
 * Tahdin alkuun hyppääminen on musiikillisesti luontevampaa kuin keskelle tahtia.
 */
export function seekTarget(bars, x, a, b) {
  const t = a + Math.max(0, Math.min(1, x)) * (b - a);
  let s = a;
  for (const bt of bars) {
    if (bt > t + 1e-6 || bt >= b - 1e-6) break;
    if (bt >= a - 1e-6) s = bt;
  }
  return s;
}

/**
 * Siirry kohtaan t (silmukan loppu b). Kohdasta t eteenpäin nuotit nollataan ja osoittimet
 * siirretään, jolloin Odota-tila odottaa ensimmäistä askelta t:n jälkeen ja Tempo-tila
 * ei merkitse ohitettuja nuotteja virheiksi. lead: aika ennen t:tä, josta kello lähtee.
 */
export function seek(P, t, b, lead = 0) {
  resetRange(P, t, b);
  P.time = t - lead;
}
