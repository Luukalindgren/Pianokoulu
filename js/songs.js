// Kappalekirjasto: valmiit harjoituskappaleet ja omat tuodut MIDI-tiedostot.
import { parseNoteName } from './music.js';
import { parseMidi, midiToSong, finishSong } from './midifile.js';
import * as store from './storage.js';
import { CLASSICS, classicSub, classicMidi } from './classics.js';

// Merkintä: "C4" = yksi isku, "C4/2" = kaksi iskua, "C4+E4/2" = sointu, "r/1" = tauko. "|" on vain luettavuutta varten.
const BUILTIN = [
  {
    id: 'b-asteikko',
    title: 'C-duuriasteikko',
    sub: 'Harjoitus · molemmat kädet',
    bpm: 80, beats: 4,
    R: 'C4 D4 E4 F4 | G4 A4 B4 C5 | B4 A4 G4 F4 | E4 D4 C4/2',
    L: 'C3 D3 E3 F3 | G3 A3 B3 C4 | B3 A3 G3 F3 | E3 D3 C3/2',
  },
  {
    id: 'b-viisi',
    title: 'Viiden sormen harjoitus',
    sub: 'Harjoitus · C-asema',
    bpm: 90, beats: 4,
    R: 'C4 D4 E4 F4 | G4 F4 E4 D4 | C4 E4 G4 E4 | C4/4 | r/4 | r/4 | r/4 | r/4',
    L: 'r/4 | r/4 | r/4 | r/4 | C3 D3 E3 F3 | G3 F3 E3 D3 | C3 E3 G3 E3 | C3/4',
  },
  {
    id: 'b-tuiki',
    title: 'Tuiki tuiki tähtönen',
    sub: 'Kansansävelmä',
    bpm: 100, beats: 4,
    R: 'C4 C4 G4 G4 | A4 A4 G4/2 | F4 F4 E4 E4 | D4 D4 C4/2 | G4 G4 F4 F4 | E4 E4 D4/2 | G4 G4 F4 F4 | E4 E4 D4/2 | C4 C4 G4 G4 | A4 A4 G4/2 | F4 F4 E4 E4 | D4 D4 C4/2',
    L: 'C3/4 | F3/2 C3/2 | F3/2 C3/2 | G3/2 C3/2 | C3/2 F3/2 | C3/2 G3/2 | C3/2 F3/2 | C3/2 G3/2 | C3/4 | F3/2 C3/2 | F3/2 C3/2 | G3/2 C3/2',
  },
  {
    id: 'b-jaakko',
    title: 'Jaakko kulta',
    sub: 'Kansansävelmä',
    bpm: 110, beats: 4,
    R: 'C4 D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4/2 | E4 F4 G4/2 | G4/.5 A4/.5 G4/.5 F4/.5 E4 C4 | G4/.5 A4/.5 G4/.5 F4/.5 E4 C4 | C4 G3 C4/2 | C4 G3 C4/2',
    L: 'C3/4 | C3/4 | C3/4 | C3/4 | C3/2 G2/2 | C3/2 G2/2 | C3/4 | C3/4',
  },
  {
    id: 'b-oodi',
    title: 'Oodi ilolle',
    sub: 'L. van Beethoven',
    bpm: 100, beats: 4,
    R: 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4/1.5 D4/.5 D4/2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4/1.5 C4/.5 C4/2 | D4 D4 E4 C4 | D4 E4/.5 F4/.5 E4 C4 | D4 E4/.5 F4/.5 E4 D4 | C4 D4 G3/2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4/1.5 C4/.5 C4/2',
    L: 'C3/4 | G2/4 | C3/4 | G2/2 G2/2 | C3/4 | G2/4 | C3/4 | G2/2 C3/2 | G2/2 C3/2 | G2/2 C3/2 | G2/2 C3/2 | G2/4 | C3/4 | G2/4 | C3/4 | G2/2 C3/2',
  },
];

function seq(str, beatSec, part, out) {
  let beat = 0;
  for (const tok of str.split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const [pitches, len] = tok.split('/');
    const beats = len ? parseFloat(len) : 1;
    if (pitches !== 'r') {
      for (const p of pitches.split('+')) out.push({ m: parseNoteName(p), t: beat * beatSec, d: beats * beatSec * 0.95, v: 80, part });
    }
    beat += beats;
  }
  return beat;
}

function buildBuiltin(b) {
  const beatSec = 60 / b.bpm;
  const notes = [];
  const n1 = seq(b.R, beatSec, 0, notes);
  const n2 = b.L ? seq(b.L, beatSec, 1, notes) : 0;
  notes.sort((x, y) => x.t - y.t || x.m - y.m);
  const total = Math.max(n1, n2);
  const bars = [];
  for (let k = 0; k <= total; k += b.beats) bars.push(k * beatSec);
  const parts = [{ name: 'Oikea käsi', hand: 'R', count: 0 }];
  if (b.L) parts.push({ name: 'Vasen käsi', hand: 'L', count: 0 });
  notes.forEach((n) => parts[n.part].count++);
  return finishSong({ title: b.title, notes, parts, bars, bpm: b.bpm, timeSig: b.beats + '/4' });
}

// ---------- Kirjasto ----------
function toB64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

export function listSongs() {
  const own = store.load('songs', []).map((s) => ({ id: s.id, title: s.title, sub: 'Oma MIDI-tiedosto', own: true }));
  const builtin = BUILTIN.map((b) => ({ id: b.id, title: b.title, sub: b.sub, own: false }));
  const classics = CLASSICS.map((c) => ({ id: 'k-' + c.id, title: c.title, sub: classicSub(c), own: false, classic: true }));
  return [...own, ...builtin, ...classics];
}

export function loadSong(id) {
  const b = BUILTIN.find((x) => x.id === id);
  if (b) { const s = buildBuiltin(b); s.id = id; return s; }
  const classic = classicMidi(id);
  if (classic) {
    const c = CLASSICS.find((x) => 'k-' + x.id === id);
    const s = midiToSong(parseMidi(classic), c.title);
    s.id = id;
    const hands = store.load('classicHands', {})[id];
    if (hands) s.parts.forEach((p, i) => { if (hands[i]) p.hand = hands[i]; });
    return s;
  }
  const rec = store.load('songs', []).find((x) => x.id === id);
  if (!rec) throw new Error('Kappaletta ei löytynyt.');
  const song = midiToSong(parseMidi(fromB64(rec.data)), rec.title);
  song.id = id;
  if (rec.hands) song.parts.forEach((p, i) => { if (rec.hands[i]) p.hand = rec.hands[i]; });
  return song;
}

/** Tuo MIDI-tiedosto kirjastoon. Palauttaa uuden kappaleen id:n. */
export async function importFile(file) {
  const buf = await file.arrayBuffer();
  const title = file.name.replace(/\.(mid|midi|kar)$/i, '');
  const song = midiToSong(parseMidi(buf), title); // heittää virheen jos tiedosto on rikki
  if (!song.notes.length) throw new Error('Tiedostossa ei ole soitettavia nuotteja.');
  const id = 'm-' + Date.now().toString(36);
  const list = store.load('songs', []);
  list.unshift({ id, title, data: toB64(buf), added: store.today() });
  if (!store.save('songs', list)) throw new Error('Tallennustila on täynnä. Poista jokin vanha kappale.');
  return id;
}

export function saveHands(id, parts) {
  if (id.startsWith('k-')) {
    const all = store.load('classicHands', {});
    all[id] = parts.map((p) => p.hand);
    store.save('classicHands', all);
    return;
  }
  const list = store.load('songs', []);
  const rec = list.find((x) => x.id === id);
  if (!rec) return;
  rec.hands = parts.map((p) => p.hand);
  store.save('songs', list);
}

export function deleteSong(id) {
  store.save('songs', store.load('songs', []).filter((x) => x.id !== id));
}

export function renameSong(id, title) {
  const list = store.load('songs', []);
  const rec = list.find((x) => x.id === id);
  if (rec) { rec.title = title; store.save('songs', list); }
}
