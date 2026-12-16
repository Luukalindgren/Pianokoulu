// Kappalekirjasto: valmiit harjoituskappaleet ja omat tuodut MIDI- ja MusicXML-tiedostot.
import { parseNoteName } from './music.js';
import { parseMidi, midiToSong, finishSong } from './midifile.js';
import { readMusicXml, musicXmlToSong } from './musicxml.js';
import * as store from './storage.js';
import * as db from './db.js';
import { CLASSICS, classicSub, classicMidi } from './classics.js';
import { techniqueSong } from './technique.js';
import { accompSong } from './accomp.js';
import { readMeta, applyMetaHands, metaTitle, keys as backingKeys } from './backing.js';

// Sormitukset (FR, FL) ovat numeroita nuottien järjestyksessä (1 = peukalo … 5 = pikkusormi).
// Merkintä: "C4" = yksi isku, "C4/2" = kaksi iskua, "C4+E4/2" = sointu, "r/1" = tauko. "|" on vain luettavuutta varten.
const BUILTIN = [
  {
    id: 'b-asteikko',
    title: 'C-duuriasteikko',
    sub: 'Harjoitus · molemmat kädet',
    bpm: 80, beats: 4,
    R: 'C4 D4 E4 F4 | G4 A4 B4 C5 | B4 A4 G4 F4 | E4 D4 C4/2',
    L: 'C3 D3 E3 F3 | G3 A3 B3 C4 | B3 A3 G3 F3 | E3 D3 C3/2',
    FR: '1 2 3 1 2 3 4 5 4 3 2 1 3 2 1',
    FL: '5 4 3 2 1 3 2 1 2 3 1 2 3 4 5',
  },
  {
    id: 'b-viisi',
    title: 'Viiden sormen harjoitus',
    sub: 'Harjoitus · C-asema',
    bpm: 90, beats: 4,
    R: 'C4 D4 E4 F4 | G4 F4 E4 D4 | C4 E4 G4 E4 | C4/4 | r/4 | r/4 | r/4 | r/4',
    L: 'r/4 | r/4 | r/4 | r/4 | C3 D3 E3 F3 | G3 F3 E3 D3 | C3 E3 G3 E3 | C3/4',
    FR: '1 2 3 4 5 4 3 2 1 3 5 3 1',
    FL: '5 4 3 2 1 2 3 4 5 3 1 3 5',
  },
  {
    id: 'b-tuiki',
    title: 'Tuiki tuiki tähtönen',
    sub: 'Kansansävelmä',
    bpm: 100, beats: 4,
    R: 'C4 C4 G4 G4 | A4 A4 G4/2 | F4 F4 E4 E4 | D4 D4 C4/2 | G4 G4 F4 F4 | E4 E4 D4/2 | G4 G4 F4 F4 | E4 E4 D4/2 | C4 C4 G4 G4 | A4 A4 G4/2 | F4 F4 E4 E4 | D4 D4 C4/2',
    L: 'C3/4 | F3/2 C3/2 | F3/2 C3/2 | G3/2 C3/2 | C3/2 F3/2 | C3/2 G3/2 | C3/2 F3/2 | C3/2 G3/2 | C3/4 | F3/2 C3/2 | F3/2 C3/2 | G3/2 C3/2',
    FR: '1 1 4 4 5 5 4 3 3 2 2 1 1 1 4 4 3 3 2 2 1 4 4 3 3 2 2 1 1 1 4 4 5 5 4 3 3 2 2 1 1 1',
    FL: '5 2 5 2 5 1 5 5 2 5 1 5 2 5 1 5 2 5 2 5 1 5',
  },
  {
    id: 'b-jaakko',
    title: 'Jaakko kulta',
    sub: 'Kansansävelmä',
    bpm: 110, beats: 4,
    R: 'C4 D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4/2 | E4 F4 G4/2 | G4/.5 A4/.5 G4/.5 F4/.5 E4 C4 | G4/.5 A4/.5 G4/.5 F4/.5 E4 C4 | C4 G3 C4/2 | C4 G3 C4/2',
    L: 'C3/4 | C3/4 | C3/4 | C3/4 | C3/2 G2/2 | C3/2 G2/2 | C3/4 | C3/4',
    FR: '1 2 3 1 1 2 3 1 3 4 5 3 4 5 4 5 4 3 2 1 4 5 4 3 2 1 2 1 2 2 1 2',
    FL: '1 1 1 1 1 5 1 5 1 1',
  },
  {
    id: 'b-oodi',
    title: 'Oodi ilolle',
    sub: 'L. van Beethoven',
    bpm: 100, beats: 4,
    R: 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4/1.5 D4/.5 D4/2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4/1.5 C4/.5 C4/2 | D4 D4 E4 C4 | D4 E4/.5 F4/.5 E4 C4 | D4 E4/.5 F4/.5 E4 D4 | C4 D4 G3/2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4/1.5 C4/.5 C4/2',
    L: 'C3/4 | G2/4 | C3/4 | G2/2 G2/2 | C3/4 | G2/4 | C3/4 | G2/2 C3/2 | G2/2 C3/2 | G2/2 C3/2 | G2/2 C3/2 | G2/4 | C3/4 | G2/4 | C3/4 | G2/2 C3/2',
    FR: '3 3 4 5 5 4 3 2 1 1 2 3 3 2 2 3 3 4 5 5 4 3 2 1 1 2 3 2 1 1 2 2 3 1 2 3 4 3 1 2 3 4 3 2 1 2 1 3 3 4 5 5 4 3 2 1 1 2 3 2 1 1',
    FL: '1 5 1 5 5 1 5 1 5 1 5 1 5 1 5 1 5 1 5 1 5 1',
  },
];

function seq(str, beatSec, part, out, fingers) {
  let beat = 0;
  const fs = fingers ? fingers.split(/\s+/).map(Number) : [];
  let fi = 0;
  for (const tok of str.split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const [pitches, len] = tok.split('/');
    const beats = len ? parseFloat(len) : 1;
    if (pitches !== 'r') {
      for (const p of pitches.split('+')) out.push({ m: parseNoteName(p), t: beat * beatSec, d: beats * beatSec * 0.95, v: 80, part, b: beat, bd: beats, finger: fs[fi++] || 0 });
    }
    beat += beats;
  }
  return beat;
}

function buildBuiltin(b) {
  const beatSec = 60 / b.bpm;
  const notes = [];
  const n1 = seq(b.R, beatSec, 0, notes, b.FR);
  const n2 = b.L ? seq(b.L, beatSec, 1, notes, b.FL) : 0;
  notes.sort((x, y) => x.t - y.t || x.m - y.m);
  const total = Math.max(n1, n2);
  const bars = [];
  const barsB = [];
  for (let k = 0; k <= total; k += b.beats) { bars.push(k * beatSec); barsB.push(k); }
  const parts = [{ name: 'Oikea käsi', hand: 'R', count: 0 }];
  if (b.L) parts.push({ name: 'Vasen käsi', hand: 'L', count: 0 });
  notes.forEach((n) => parts[n.part].count++);
  return finishSong({ title: b.title, notes, parts, bars, barsB, tmap: [{ b: 0, t: 0, spb: beatSec }], sf: b.sf ?? 0, bpm: b.bpm, timeSig: b.beats + '/4' });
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
  const own = store.load('songs', []).map((s) => ({ id: s.id, title: s.title, sub: s.kind === 'xml' ? 'Oma MusicXML-tiedosto' : 'Oma MIDI-tiedosto', own: true }));
  const builtin = BUILTIN.map((b) => ({ id: b.id, title: b.title, sub: b.sub, own: false }));
  const classics = CLASSICS.map((c) => ({ id: 'k-' + c.id, title: c.title, sub: classicSub(c), own: false, classic: true }));
  return [...own, ...builtin, ...classics];
}

/**
 * Tuotujen kappaleiden tiedot ovat localStoragessa (nimi, päiväys, kädet) ja itse
 * MIDI-tiedostot IndexedDB:ssä, koska localStoragen raja (noin 5 Mt) täyttyy nopeasti.
 * Vanhat, localStorageen base64:nä tallennetut tiedostot siirretään IndexedDB:hen.
 */
export async function migrate() {
  const list = store.load('songs', []);
  let changed = false;
  for (const rec of list) {
    if (!rec.data) continue;
    try {
      await db.put(rec.id, fromB64(rec.data));
      if (await db.get(rec.id)) { delete rec.data; changed = true; }
    } catch (e) { /* jätetään localStorageen */ }
  }
  if (changed) store.save('songs', list);
}

export async function loadSong(id) {
  const song = await loadRaw(id);
  song.notes.forEach((n, i) => { n.i = i; n.finger = n.finger || 0; });
  const own = store.load('fingers', {})[id];
  if (own) for (const i in own) if (song.notes[i]) song.notes[i].finger = own[i];
  return song;
}

/** Tallenna oma sormitus nuotille (0 poistaa). Indeksi viittaa kappaleen nuottilistaan. */
export function saveFinger(id, index, finger) {
  const all = store.load('fingers', {});
  const own = all[id] || (all[id] = {});
  own[index] = finger;
  store.save('fingers', all);
}

async function loadRaw(id) {
  if (id.startsWith('t:') || id.startsWith('c:')) { // tekniikkaharjoitus tai säestyskuvio
    const s = id.startsWith('t:') ? techniqueSong(id) : accompSong(id);
    if (!s) throw new Error('Tuntematon harjoitus.');
    s.id = id;
    return s;
  }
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
  const buf = rec.data ? fromB64(rec.data) : await db.get(id);
  if (!buf) throw new Error('Kappaleen tiedosto puuttuu tästä selaimesta.');
  const song = await parseFile(buf, rec.title);
  song.id = id;
  song.title = rec.title; // MusicXML:n oma otsikko ei ohita käyttäjän antamaa nimeä
  if (rec.hands) song.parts.forEach((p, i) => { if (rec.hands[i]) p.hand = rec.hands[i]; });
  return song;
}

/** Jäsennä tuotu tiedosto kappaleeksi: MusicXML (myös pakattu .mxl) tai MIDI. Heittää virheen jos tiedosto on rikki. */
export async function parseFile(buf, title) {
  const xml = await readMusicXml(buf);
  const song = xml !== null ? musicXmlToSong(xml, title) : midiToSong(parseMidi(buf), title);
  song.kind = xml !== null ? 'xml' : 'midi';
  if (xml === null) {
    // PIANOKOULU:1-metatieto: ohjausraidat käsiin (tallennettu käsivalinta ohittaa), nimi ja tausta
    const meta = readMeta(buf);
    if (meta) { song.meta = meta; applyMetaHands(song, meta); }
  }
  return song;
}

/** Tuo MIDI- tai MusicXML-tiedosto kirjastoon. Palauttaa uuden kappaleen id:n. */
export async function importFile(file) {
  const buf = await file.arrayBuffer();
  const fileTitle = file.name.replace(/\.(mid|midi|kar|musicxml|mxl|xml)$/i, '');
  const song = await parseFile(buf, fileTitle);
  const title = metaTitle(song.meta) || song.title || fileTitle;
  if (!song.notes.length) throw new Error('Tiedostossa ei ole soitettavia nuotteja.');
  const id = 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  try { await db.put(id, buf); }
  catch (e) { throw new Error('Tallennustila on täynnä. Poista jokin vanha kappale.'); }
  const list = store.load('songs', []);
  const rec = { id, title, added: store.today() };
  if (song.kind === 'xml') rec.kind = 'xml';
  list.unshift(rec);
  if (!store.save('songs', list)) { await db.del(id); throw new Error('Kappalelistan tallennus epäonnistui.'); }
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

export async function deleteSong(id) {
  store.save('songs', store.load('songs', []).filter((x) => x.id !== id));
  try { await db.del(id); } catch (e) { /* ei haittaa */ }
  const k = backingKeys(id);
  for (const key of [k.settings, k.mp3, k.band]) { try { await db.del(key); } catch (e) { /* ei haittaa */ } }
}

/** Varmuuskopiota varten: omat MIDI- ja MusicXML-tiedostot base64:nä. */
export async function exportFiles() {
  const out = {};
  for (const rec of store.load('songs', [])) {
    const buf = rec.data ? fromB64(rec.data) : await db.get(rec.id);
    if (buf) out[rec.id] = toB64(buf);
  }
  return out;
}

export async function importBackupFiles(files) {
  for (const id in files) await db.put(id, fromB64(files[id]));
}

export function renameSong(id, title) {
  const list = store.load('songs', []);
  const rec = list.find((x) => x.id === id);
  if (rec) { rec.title = title; store.save('songs', list); }
}
