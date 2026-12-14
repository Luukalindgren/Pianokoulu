// Sointukierrot ja säestyskuviot: valmiit kierrot ja kuvioiden muuttaminen kappale-olioiksi
// (b/bd/barsB/tmap/sf), jotta putoavat nuotit ja nuottikuva toimivat. Ei DOM-riippuvuuksia.
import { finishSong } from './midifile.js';
import { parseChordSymbol, transposeSymbol, ROOT_NAMES, SYMBOL_QUALITIES } from './chords.js';

/** Valmiit kierrot C-duurissa (yksi sointu per tahti); siirretään valittuun sävellajiin. */
export const PROGRESSIONS = [
  { id: 'pop', title: 'I–V–vi–IV (pop)', chords: ['C', 'G', 'Am', 'F'] },
  { id: '50s', title: 'I–vi–IV–V (50-luku)', chords: ['C', 'Am', 'F', 'G'] },
  { id: 'vi', title: 'vi–IV–I–V', chords: ['Am', 'F', 'C', 'G'] },
  { id: 'kadenssi', title: 'I–IV–V7–I (kadenssi)', chords: ['C', 'F', 'G7', 'C'] },
  { id: 'jazz', title: 'ii–V–I (jazz)', chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'] },
  { id: 'kaanon', title: 'Kaanon (Pachelbel)', chords: ['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G'] },
  { id: 'blues', title: '12 tahdin blues', chords: ['C7', 'C7', 'C7', 'C7', 'F7', 'F7', 'C7', 'C7', 'G7', 'F7', 'C7', 'G7'] },
];

/** Sävellajit (duuri) siirtoa varten: nimi ja siirto C:stä. */
export const KEYS = ROOT_NAMES.map((n, i) => ({ name: n, shift: i }));

export const PATTERNS = {
  block: 'Kokonuottisointu',
  half: 'Puolinuottisoinnut',
  broken: 'Murtosointu',
  alberti: 'Alberti-basso',
};
export const HANDS = { L: 'vasen käsi', R: 'oikea käsi', RL: 'molemmat kädet' };
export const DEFAULT_BPM = 80;

const MAJOR_SF = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
/**
 * Etumerkit kierron ensimmäisestä soinnusta: se tulkitaan sävellajin tonikaksi
 * (mollisointu = mollisävellaji, jolloin etumerkit rinnakkaisduurista). Bluesin C7 = C-duuri.
 */
export function guessSf(chords) {
  const c = parseChordSymbol(chords[0]);
  if (!c) return 0;
  const minor = c.quality.startsWith('m') && !c.quality.startsWith('maj');
  return MAJOR_SF[(c.root + (minor ? 3 : 0)) % 12];
}

/** Kierto valittuun sävellajiin. */
export const transposeAll = (chords, shift) => chords.map((c) => transposeSymbol(c, shift));

/** Sormitukset soinnulle (alhaalta ylös). */
const blockFingers = (n, hand) => (hand === 'R' ? (n >= 4 ? [1, 2, 3, 5] : [1, 3, 5]) : (n >= 4 ? [5, 3, 2, 1] : [5, 3, 1]));

/**
 * Yhden tahdin kuvio: [{ m: [midi], b: iskun alku tahdissa, bd, f: [sormet] }].
 * notes = soinnun sävelet alhaalta ylös.
 */
export function barPattern(pattern, notes, hand) {
  const fb = blockFingers(notes.length, hand);
  const [r, t, f5] = [notes[0], notes[1], notes[2]];
  const top = notes[notes.length - 1];
  const fr = fb[0], ft = fb[1], ff = fb[2], ftop = fb[fb.length - 1];
  switch (pattern) {
    case 'half':
      return [{ m: notes, b: 0, bd: 2, f: fb }, { m: notes, b: 2, bd: 2, f: fb }];
    case 'broken': // perussävel, terssi, kvintti, terssi (tai septimi)
      return [r, t, f5, notes.length >= 4 ? top : t].map((m, i) => ({ m: [m], b: i, bd: 1, f: [[fr, ft, ff, notes.length >= 4 ? ftop : ft][i]] }));
    case 'alberti': { // alin–ylin–keski–ylin kahdeksasosina
      const seq = [[r, fr], [f5, ff], [t, ft], [f5, ff]];
      return [...seq, ...seq].map(([m, fi], i) => ({ m: [m], b: i * 0.5, bd: 0.5, f: [fi] }));
    }
    default:
      return [{ m: notes, b: 0, bd: 4, f: fb }];
  }
}

/** Tunniste: "c:kuvio:kädet:bpm:sointu-sointu-…", esim. "c:alberti:L:80:C-G-Am-F". */
export function accompId({ pattern, hands, bpm = DEFAULT_BPM, chords }) {
  return `c:${pattern}:${hands}:${bpm}:${chords.join('-')}`;
}

export function parseAccompId(id) {
  const m = /^c:(block|half|broken|alberti):(L|R|RL):(\d{2,3}):(.+)$/.exec(id);
  if (!m) return null;
  const chords = m[4].split('-');
  if (!chords.length || chords.some((c) => !parseChordSymbol(c))) return null;
  return { pattern: m[1], hands: m[2], bpm: Math.max(30, Math.min(200, +m[3])), chords };
}

export function accompTitle(a) {
  const chords = a.chords.length > 8 ? a.chords.slice(0, 8).join(' – ') + ' …' : a.chords.join(' – ');
  return `${chords} · ${PATTERNS[a.pattern]} · ${HANDS[a.hands]}`;
}

/**
 * Rakenna säestyskuvio kappale-olioksi. Kädet: L = kuvio vasemmalla, R = kuvio oikealla,
 * RL = oikea käsi kuvio ja vasen käsi bassosävel kokonuottina.
 */
export function accompSong(idOrSpec) {
  const a = typeof idOrSpec === 'string' ? parseAccompId(idOrSpec) : idOrSpec;
  if (!a) return null;
  const spb = 60 / a.bpm;
  const notes = [];
  const parts = [];
  const add = (part, m, b, bd, finger) => notes.push({ m, t: b * spb, d: bd * spb * 0.95, v: 75, part, b, bd, finger });
  const patternHand = a.hands === 'L' ? 'L' : 'R';
  parts.push({ name: patternHand === 'R' ? 'Oikea käsi' : 'Vasen käsi', hand: patternHand, count: 0 });
  if (a.hands === 'RL') parts.push({ name: 'Vasen käsi', hand: 'L', count: 0 });
  a.chords.forEach((sym, bar) => {
    const c = parseChordSymbol(sym);
    const lo = patternHand === 'R' ? 60 : 48;
    const root = lo + ((c.root - lo) % 12 + 12) % 12;
    let chordNotes = SYMBOL_QUALITIES[c.quality].map((x) => root + x);
    // Kauttaviivasoinnussa yhdellä kädellä basso alimmaksi: sointu käännetään (C/E = E G C)
    if (c.bass !== c.root && a.hands !== 'RL') {
      const bassNote = root + (((c.bass - c.root) % 12) + 12) % 12;
      chordNotes = chordNotes.map((m) => (m < bassNote ? m + 12 : m)).filter((m) => m !== bassNote);
      chordNotes = [bassNote, ...chordNotes.sort((x, y) => x - y)].slice(0, 4); // korkeintaan neljä säveltä
    }
    for (const ev of barPattern(a.pattern, chordNotes, patternHand)) {
      ev.m.forEach((m, j) => add(0, m, bar * 4 + ev.b, ev.bd, ev.f[j] || 0));
    }
    if (a.hands === 'RL') {
      const bass = 36 + ((c.bass - 36) % 12 + 12) % 12; // C2–H2
      add(1, bass, bar * 4, 4, 5);
    }
  });
  notes.sort((x, y) => x.t - y.t || x.m - y.m);
  notes.forEach((n) => parts[n.part].count++);
  const total = a.chords.length * 4;
  const barsB = [];
  const bars = [];
  for (let k = 0; k <= total; k += 4) { barsB.push(k); bars.push(k * spb); }
  return finishSong({
    title: accompTitle(a),
    notes,
    parts,
    bars,
    barsB,
    tmap: [{ b: 0, t: 0, spb }],
    sf: guessSf(a.chords),
    bpm: a.bpm,
    timeSig: '4/4',
    chords: a.chords.map((sym, bar) => ({ b: bar * 4, symbol: parseChordSymbol(sym).symbol })),
  });
}
