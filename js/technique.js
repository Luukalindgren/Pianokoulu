// Tekniikkatreeni: asteikot, murtosoinnut (arpeggiot) ja kadenssit kaikissa sävellajeissa
// vakiosormituksineen. Harjoitukset ovat tavallisia kappale-olioita (b/bd/barsB/tmap/sf),
// joten ne avautuvat kappalenäkymään. Ei DOM-riippuvuuksia, joten testattavissa Nodella.
import { finishSong } from './midifile.js';

/** Sävellajien nimet sävelluokittain (suomalaiset nimet). */
export const MAJOR_NAMES = ['C', 'Des', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
export const MINOR_NAMES = ['c', 'cis', 'd', 'es', 'e', 'f', 'fis', 'g', 'gis', 'a', 'b', 'h'];

/** Tonikan nuottikirjain (0 = C … 6 = H) sävelluokittain sävellajin nimen mukaan. */
const MAJOR_LETTER = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
const MINOR_LETTER = [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6];

/** Etumerkit (sf) nuottikuvaa varten: + ylennyksiä, - alennuksia. Molli = rinnakkaisduurin etumerkit. */
const MAJOR_SF = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
const MINOR_SF = [-3, 4, -1, -6, 1, -4, 3, -2, 5, 0, -5, 2];

const SCALE_STEPS = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 11] }; // molli = harmoninen
const TRIAD = { maj: [0, 4, 7], min: [0, 3, 7] };

// Asteikkojen vakiosormitukset yhdelle oktaaville ylöspäin (8 säveltä), [oikea, vasen].
const C_LIKE = ['12312345', '54321321'];
const SCALE_FINGERS = {
  maj: [C_LIKE, ['23123412', '32143213'], C_LIKE, ['31234123', '32143213'], C_LIKE, ['12341234', '54321321'],
    ['23412312', '43213214'], C_LIKE, ['34123123', '32143213'], C_LIKE, ['41231234', '32143213'], ['12312345', '43214321']],
  min: [C_LIKE, ['34123123', '32143213'], C_LIKE, ['31234123', '21432132'], C_LIKE, ['12341234', '54321321'],
    ['34123123', '43213214'], C_LIKE, ['34123123', '32143213'], C_LIKE, ['41231234', '21321432'], ['12312345', '43214321']],
};

// Murtosointujen (perusmuoto) sormitukset kahdelle oktaaville ylöspäin (7 säveltä), [oikea, vasen].
// Lähde: tavalliset sormitustaulukot (esim. faculty.evansville.edu/gu2/Scales.htm).
const A1 = ['1231235', '5421421'];
const A2 = ['1231235', '5321321'];
const A4 = ['4124124', '2142142'];
const ARP_FINGERS = {
  maj: [A1, A4, A2, A4, A2, A1, A1, A1, A4, A2, ['4124124', '3213213'], A2],
  min: [A1, A4, A1, A1, A1, A1, A4, A1, A4, A1, ['2312312', '3213213'], A1],
};

export const TYPES = { scale: 'Asteikko', arp: 'Murtosointu', cad: 'Kadenssi' };
export const HANDS = { R: 'oikea käsi', L: 'vasen käsi', RL: 'molemmat kädet' };
export const BASE_BPM = { scale: 72, arp: 72, cad: 60 };

/**
 * Sormitukset n oktaavin nousulle. f = yhden oktaavin sormitus ylimpine säveline
 * (asteikko 8 numeroa, murtosointu 4). per = säveliä oktaavissa.
 * Oikea käsi aloittaa jokaisen oktaavin samalla sormella; vasen siirtyy välisävelessä samaan sormeen,
 * jolla yhden oktaavin asteikko päättyy (peukalon yli).
 */
function ascentFingers(f, per, n, hand) {
  const d = [...f].map(Number);
  const top = d[d.length - 1];
  const first = d.slice(0, per);
  const mid = hand === 'R' ? first : [top, ...first.slice(1)];
  const out = [...first];
  for (let k = 1; k < n; k++) out.push(...mid);
  out.push(top);
  return out;
}

/** Ylös ja takaisin alas: ylös-lista peilattuna (ylin sävel kerran). */
const upDown = (up) => [...up, ...up.slice(0, -1).reverse()];

/** Asteikon tai murtosoinnun sävelet ylöspäin n oktaavia alkaen sävelestä start. */
function ascent(start, steps, n) {
  const out = [];
  for (let k = 0; k < n; k++) for (const s of steps) out.push(start + 12 * k + s);
  out.push(start + 12 * n);
  return out;
}

/** Oikean käden aloitussävel: tonika väliltä G3–Fis4, jotta kaksikin oktaavia mahtuu viivastolle. */
const rightStart = (key) => (key >= 7 ? 48 + key : 60 + key);

/** Harjoituksen tunniste: "t:tyyppi:laji:sävelluokka:kädet:oktaavit", esim. "t:scale:maj:0:RL:2". */
export function exerciseId({ type, mode, key, hands, octaves }) {
  return `t:${type}:${mode}:${key}:${hands}:${type === 'cad' ? 1 : octaves}`;
}

export function parseExerciseId(id) {
  const m = /^t:(scale|arp|cad):(maj|min):(\d+):(R|L|RL):([12])$/.exec(id);
  if (!m || +m[3] > 11) return null;
  return { type: m[1], mode: m[2], key: +m[3], hands: m[4], octaves: +m[5] };
}

export const keyLabel = (mode, key) => (mode === 'maj' ? MAJOR_NAMES[key] + '-duuri' : MINOR_NAMES[key] + '-molli');

export function exerciseTitle(ex) {
  const oct = ex.type === 'cad' ? '' : ` · ${ex.octaves} okt.`;
  const what = { scale: 'asteikko', arp: 'murtosointu', cad: 'kadenssi I–IV–V–I' }[ex.type];
  return `${keyLabel(ex.mode, ex.key)} ${what}${oct} · ${HANDS[ex.hands]}`;
}

/** Yhden käden juoksutus: sävelet + sormitukset kahdeksasosina. */
function runFor(ex, hand) {
  const shift = hand === 'L' ? -12 : 0;
  const start = rightStart(ex.key) + shift;
  const hi = hand === 'R' ? 0 : 1;
  if (ex.type === 'scale') {
    const f = SCALE_FINGERS[ex.mode][ex.key][hi];
    return { notes: upDown(ascent(start, SCALE_STEPS[ex.mode], ex.octaves)), fingers: upDown(ascentFingers(f, 7, ex.octaves, hand)) };
  }
  const f = ARP_FINGERS[ex.mode][ex.key][hi];
  const one = f.slice(0, 3) + f[6]; // yhden oktaavin sormitus: kolme ensimmäistä + ylin
  return { notes: upDown(ascent(start, TRIAD[ex.mode], ex.octaves)), fingers: upDown(ascentFingers(one, 3, ex.octaves, hand)) };
}

/** Kadenssi I–IV–V–I: oikea käsi soinnut lähimmässä äänenkuljetuksessa, vasen basso. Puolinuotit. */
function cadence(ex) {
  const t = rightStart(ex.key);
  const third = ex.mode === 'maj' ? 4 : 3;
  const sixth = ex.mode === 'maj' ? 9 : 8;
  const right = [
    { m: [t, t + third, t + 7], f: [1, 3, 5], deg: [0, 2, 4] }, // I
    { m: [t, t + 5, t + sixth], f: [1, 2, 5], deg: [0, 3, 5] }, // IV (kvarttisekstisointu)
    { m: [t - 1, t + 2, t + 7], f: [1, 2, 5], deg: [6, 1, 4] }, // V (sekstisointu, johtosävel alimpana)
    { m: [t, t + third, t + 7], f: [1, 3, 5], deg: [0, 2, 4] }, // I
  ];
  const left = [{ m: [t - 12], f: [5], deg: [0] }, { m: [t - 7], f: [2], deg: [3] }, { m: [t - 5], f: [1], deg: [4] }, { m: [t - 12], f: [5], deg: [0] }];
  return { right, left };
}

/** Rakenna harjoitus kappale-olioksi. Palauttaa null, jos tunniste on virheellinen. */
export function techniqueSong(id) {
  const ex = typeof id === 'string' ? parseExerciseId(id) : id;
  if (!ex) return null;
  const bpm = BASE_BPM[ex.type];
  const spb = 60 / bpm;
  const notes = [];
  const parts = [];
  const hands = ex.hands === 'RL' ? ['R', 'L'] : [ex.hands];
  let total = 0;
  const tonicLetter = (ex.mode === 'maj' ? MAJOR_LETTER : MINOR_LETTER)[ex.key];
  hands.forEach((hand, part) => {
    parts.push({ name: hand === 'R' ? 'Oikea käsi' : 'Vasen käsi', hand, count: 0 });
    if (ex.type === 'cad') {
      const c = cadence(ex)[hand === 'R' ? 'right' : 'left'];
      c.forEach((ch, i) => ch.m.forEach((m, j) => notes.push({ ...note(m, i * 2, 2, part, ch.f[j]), letter: (tonicLetter + ch.deg[j]) % 7 })));
      total = Math.max(total, c.length * 2);
      return;
    }
    const run = runFor(ex, hand);
    const per = ex.type === 'scale' ? 7 : 3;
    const degLetter = ex.type === 'scale' ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 4];
    run.notes.forEach((m, i) => {
      // Asteikon aste määrää kirjaimen (esim. fis-mollin johtosävel Eis, ei F)
      const k = i <= per * ex.octaves ? i : 2 * per * ex.octaves - i;
      const letter = (tonicLetter + degLetter[k % per]) % 7;
      const last = i === run.notes.length - 1;
      const b = i * 0.5;
      // Viimeinen sävel kestää tahdin loppuun
      const bd = last ? Math.max(0.5, Math.ceil((b + 0.5) / 4) * 4 - b) : 0.5;
      notes.push({ ...note(m, b, bd, part, run.fingers[i]), letter });
      if (last) total = Math.max(total, b + bd);
    });
  });
  function note(m, b, bd, part, finger) {
    return { m, t: b * spb, d: bd * spb * 0.95, v: 80, part, b, bd, finger };
  }
  notes.sort((x, y) => x.t - y.t || x.m - y.m);
  notes.forEach((n) => parts[n.part].count++);
  const barsB = [];
  const bars = [];
  for (let k = 0; k <= total; k += 4) { barsB.push(k); bars.push(k * spb); }
  return finishSong({
    title: exerciseTitle(ex),
    keyLabel: keyLabel(ex.mode, ex.key), // kappalenäkymän otsikkoon (sf kertoo vain etumerkit)
    notes,
    parts,
    bars,
    barsB,
    tmap: [{ b: 0, t: 0, spb }],
    sf: (ex.mode === 'maj' ? MAJOR_SF : MINOR_SF)[ex.key],
    bpm,
    timeSig: '4/4',
  });
}

/**
 * Paras tempo sävellajeittain kappalenäkymän ennätyksistä (songBest[id + ':tempo']).
 * Palauttaa { [sävelluokka]: { bpm, acc } } annetulle tyypille, lajille, käsille ja oktaaveille.
 */
export function bestTempos(best, { type, mode, hands, octaves }) {
  const out = {};
  for (let key = 0; key < 12; key++) {
    const id = exerciseId({ type, mode, key, hands, octaves });
    const r = best[id + ':tempo'];
    if (r) out[key] = { bpm: Math.round(BASE_BPM[type] * r.tempo), acc: r.acc };
  }
  return out;
}
