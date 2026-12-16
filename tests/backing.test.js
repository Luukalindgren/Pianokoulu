import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as bk from '../js/backing.js';
import { parseMidi, midiToSong } from '../js/midifile.js';
import { parseFile } from '../js/songs.js';
import { prepareNotes } from '../js/songplay.js';
import { track, midiFile, tempo, trackName, on, off, close } from './helpers.js';

const PPQ = 480;
const text = (tick, s) => [tick, 0xff, 0x01, ...vlq(s.length), ...[...s].map((c) => c.charCodeAt(0))];
const program = (tick, ch, p) => [tick, 0xc0 | ch, p];
const volume = (tick, ch, v) => [tick, 0xb0 | ch, 7, v];
function vlq(n) {
  const out = [n & 0x7f];
  n >>= 7;
  while (n) { out.unshift((n & 0x7f) | 0x80); n >>= 7; }
  return out;
}
const META = { artist: 'Bändi', title: 'Laulu', youtubeId: 'dQw4w9WgXcQ', offsetMs: 1250, durationMs: 200000, rightTrack: 1, leftTrack: 2, sync: 'tempo-map' };

/** Kaksikätinen ohjaus-MIDI: johtoraita (metatieto), oikea käsi, vasen käsi, lisäksi kitararaita. */
function guideMidi(meta = META) {
  return midiFile(1, PPQ, [
    track([text(0, bk.META_PREFIX + JSON.stringify(meta)), tempo(0, 120)]),
    track([trackName(0, 'RH'), on(0, 0, 60), off(480, 0, 60), on(480, 0, 64), off(960, 0, 64)]),
    track([trackName(0, 'LH'), on(0, 1, 48), off(960, 1, 48)]),
    track([trackName(0, 'Guitar'), on(0, 2, 67), off(960, 2, 67)]),
  ]);
}

test('metatieto: luetaan johtoraidan tekstitapahtumasta hetkellä 0', () => {
  const meta = bk.readMeta(guideMidi());
  assert.deepEqual(meta, META);
  assert.equal(bk.metaTitle(meta), 'Bändi – Laulu');
});

test('metatieto: puuttuu, väärä etuliite, myöhempi tick tai rikki JSON → null', () => {
  const plain = midiFile(1, PPQ, [track([tempo(0, 120), on(0, 0, 60), off(480, 0, 60)])]);
  assert.equal(bk.readMeta(plain), null);
  const other = midiFile(1, PPQ, [track([text(0, 'Tekijä: joku'), on(0, 0, 60), off(480, 0, 60)])]);
  assert.equal(bk.readMeta(other), null);
  const late = midiFile(1, PPQ, [track([on(0, 0, 60), off(480, 0, 60), text(480, bk.META_PREFIX + '{"title":"x"}')])]);
  assert.equal(bk.readMeta(late), null);
  const broken = midiFile(1, PPQ, [track([text(0, bk.META_PREFIX + '{rikki'), on(0, 0, 60), off(480, 0, 60)])]);
  assert.equal(bk.readMeta(broken), null);
  // raidalla 1 oleva teksti ei kelpaa
  const track1 = midiFile(1, PPQ, [track([tempo(0, 120)]), track([text(0, bk.META_PREFIX + '{"title":"x"}'), on(0, 0, 60), off(480, 0, 60)])]);
  assert.equal(bk.readMeta(track1), null);
});

test('metatieto: väärän tyyppiset kentät jätetään pois, YouTube-osoitteesta tunniste', () => {
  assert.deepEqual(bk.normalizeMeta({ title: 5, offsetMs: 'x', rightTrack: -1, leftTrack: 1.5, youtubeId: 'https://youtu.be/dQw4w9WgXcQ?t=3' }), { youtubeId: 'dQw4w9WgXcQ' });
  assert.equal(bk.normalizeMeta([1]), null);
});

test('metatieto: ohjausraidat käsiin, muut raidat pois näkyvistä ja pisteistä', async () => {
  const song = await parseFile(guideMidi(), 'x');
  assert.deepEqual(song.parts.map((p) => [p.name, p.track, p.hand]), [['RH', 1, 'R'], ['LH', 2, 'L'], ['Guitar', 3, 'X']]);
  assert.equal(song.meta.youtubeId, 'dQw4w9WgXcQ');
  // vain valitun käden nuotit ovat aktiivisia, kitara ei ole mukana lainkaan
  const r = prepareNotes(song, 'R', 'tempo');
  assert.deepEqual(r.notes.map((n) => [n.m, n.active]), [[48, false], [60, true], [64, true]]);
  const l = prepareNotes(song, 'L', 'wait');
  assert.deepEqual(l.steps.map((s) => s.notes.map((n) => n.m)), [[48]]);
  const b = prepareNotes(song, 'B', 'tempo');
  assert.equal(b.notes.filter((n) => n.active).length, 3);
});

test('metatieto: sama raita molemmille käsille jaetaan keski-C:stä; tuntematon raita ei muuta mitään', () => {
  const s1 = midiToSong(parseMidi(guideMidi()), 'x');
  assert.ok(bk.applyMetaHands(s1, { rightTrack: 1, leftTrack: 1 }));
  assert.equal(s1.parts[0].hand, 'S');
  const s2 = midiToSong(parseMidi(guideMidi()), 'x');
  const before = s2.parts.map((p) => p.hand);
  assert.equal(bk.applyMetaHands(s2, { rightTrack: 9 }), false);
  assert.deepEqual(s2.parts.map((p) => p.hand), before);
});

test('ilman metatietoa tuonti toimii kuten ennen', async () => {
  const buf = midiFile(1, PPQ, [track([tempo(0, 120), on(0, 0, 72), off(480, 0, 72)]), track([on(0, 1, 40), off(480, 1, 40)])]);
  const song = await parseFile(buf, 'Vanha');
  assert.equal(song.meta, undefined);
  assert.deepEqual(song.parts.map((p) => p.hand), ['R', 'L']);
});

/** Bändi-MIDI: rummut, basso soitinvaihdolla, piano ja tempomuutos. */
function bandMidi() {
  return midiFile(1, PPQ, [
    track([tempo(0, 120), tempo(1920, 60)]),
    track([trackName(0, 'Drums'), on(0, 9, 36, 100), off(120, 9, 36), on(480, 9, 38), off(600, 9, 38), on(1920, 9, 42), off(2000, 9, 42)]),
    track([trackName(0, 'Bass'), program(0, 1, 33), volume(0, 1, 64), on(0, 1, 40, 127), off(480, 1, 40), program(960, 1, 38), on(960, 1, 43), off(1440, 1, 43), on(1920, 1, 45), off(2400, 1, 45)]),
    track([trackName(0, 'Piano'), program(0, 2, 0), on(0, 2, 60), off(480, 2, 60)]),
    track([trackName(0, 'Tyhjä')]),
  ]);
}

test('bändi-MIDI: rummut, soitinvaihdot, kanavan voimakkuus ja tempokartta säilyvät', () => {
  const band = bk.parseBandMidi(bandMidi());
  assert.deepEqual(band.tracks.map((t) => t.index), [1, 2, 3]); // tyhjä raita pois
  const [drums, bass, piano] = band.tracks;
  assert.equal(drums.drums, true);
  assert.equal(drums.label, 'Drums (Rummut)');
  assert.deepEqual(drums.notes.map((n) => [n.m, n.ch, n.drum]), [[36, 9, true], [38, 9, true], [42, 9, true]]);
  // 120 bpm kahden tahdin ajan (1920 tickiä = 2 s), sitten 60 bpm
  assert.ok(close(drums.notes[1].t, 0.5));
  assert.ok(close(drums.notes[2].t, 2));
  assert.deepEqual(bass.programs, [33, 38]);
  assert.deepEqual(bass.notes.map((n) => n.prog), [33, 38, 38]);
  assert.ok(close(bass.notes[0].v, 64 / 127));
  assert.ok(close(bass.notes[2].t, 2));
  assert.ok(close(bass.notes[2].d, 1)); // 480 tickiä 60 bpm:llä
  assert.equal(bass.label, 'Bass (Basso)');
  assert.equal(piano.label, 'Piano');
  assert.ok(close(band.duration, 3));
  // kaikki nuotit aikajärjestyksessä raitatiedon kanssa
  assert.equal(band.events.length, 7);
  assert.ok(band.events.every((e, i) => i === 0 || band.events[i - 1].t <= e.t));
  assert.equal(band.events.find((e) => e.m === 60).track, 3);
});

test('bändi-MIDI: soitinvaihto samalla tickillä ennen nuottia pätee; pianoraita mykistetään oletuksena', () => {
  const band = bk.parseBandMidi(bandMidi());
  assert.deepEqual(bk.defaultMutes(band.tracks), { 3: true });
  assert.throws(() => bk.parseBandMidi(new Uint8Array(20).buffer), /MIDI/);
});

test('ohjaus-MIDIn jäsennin ohittaa yhä rummut', () => {
  const song = midiToSong(parseMidi(bandMidi()), 'b');
  assert.ok(song.notes.every((n) => n.m !== 36 && n.m !== 42));
});

test('lähteen valinta: tallennettu, sitten MP3, sitten bändi', () => {
  assert.equal(bk.pickSource(null, { mp3: true, band: true }), 'mp3');
  assert.equal(bk.pickSource(null, { band: true }), 'band');
  assert.equal(bk.pickSource(null, { youtube: true }), 'none');
  assert.equal(bk.pickSource('band', { mp3: true, band: true }), 'band');
  assert.equal(bk.pickSource('youtube', { mp3: true, youtube: true }), 'youtube');
  assert.equal(bk.pickSource('mp3', { band: true }), 'band'); // MP3 poistettu
  assert.equal(bk.pickSource('none', { mp3: true }), 'none');
});

test('aikamuunnos: sourceTime = midiTime + offsetMs / 1000', () => {
  assert.ok(close(bk.toSource(10, 1250), 11.25));
  assert.ok(close(bk.toMidi(11.25, 1250), 10));
  assert.ok(close(bk.toSource(0, -500), -0.5));
  for (const off of [-3000, 0, 42, 1250]) for (const t of [0, 1.5, 93.2]) assert.ok(close(bk.toMidi(bk.toSource(t, off), off), t));
  assert.equal(bk.clampOffset('12.6'), 13);
  assert.equal(bk.clampOffset(1e9), bk.MAX_OFFSET_MS);
});

test('siirto: tallennettu ohittaa metatiedon; sync-olio antaa lähdekohtaiset siirrot', () => {
  const s = bk.defaultSettings();
  assert.equal(bk.offsetFor(s, META, 'mp3'), 1250);
  assert.equal(bk.offsetFor(s, META, 'youtube'), 1250);
  assert.equal(bk.offsetFor(s, META, 'band'), 0);
  s.offsets.mp3 = -40;
  assert.equal(bk.offsetFor(s, META, 'mp3'), -40);
  const m2 = { offsetMs: 100, sync: { youtube: 2300, band: { offsetMs: 15 } } };
  assert.equal(bk.offsetFor(bk.defaultSettings(), m2, 'youtube'), 2300);
  assert.equal(bk.offsetFor(bk.defaultSettings(), m2, 'band'), 15);
  assert.equal(bk.offsetFor(bk.defaultSettings(), m2, 'mp3'), 100);
  assert.equal(bk.offsetFor(bk.defaultSettings(), null, 'mp3'), 0);
});

test('shouldRun: tausta soi vain kun harjoitus käy, ei Odota-pysähdyksessä eikä lähteen ulkopuolella', () => {
  const base = { playing: true, held: false, srcT: 5, duration: 100, midiT: 4, end: 50 };
  assert.equal(bk.shouldRun(base), true);
  assert.equal(bk.shouldRun({ ...base, playing: false }), false);
  assert.equal(bk.shouldRun({ ...base, held: true }), false);
  assert.equal(bk.shouldRun({ ...base, srcT: -0.2 }), false); // esisyke ennen lähteen alkua
  assert.equal(bk.shouldRun({ ...base, srcT: 100 }), false); // lähde loppui
  assert.equal(bk.shouldRun({ ...base, duration: 0 }), true); // kesto ei vielä tiedossa
  assert.equal(bk.shouldRun({ ...base, midiT: 50.5 }), false); // silmukan loppu
});

test('silmukka ja haku: lähteen aloituskohta seuraa MIDI-aikaa siirron kanssa', () => {
  // A–B-silmukan alku tahdissa 5 (8 s), siirto 1250 ms → lähde alkaa 9,25 s:sta
  const start = bk.toSource(8, 1250);
  assert.ok(close(start, 9.25));
  // haun jälkeen lähteen ajasta laskettu MIDI-aika on taas silmukan alku
  assert.ok(close(bk.toMidi(start, 1250), 8));
  assert.equal(bk.needsSeek(9.0, 9.25), false);
  assert.equal(bk.needsSeek(8.9, 9.25), true);
});

test('nopeus: YouTube pyöristetään lähimpään tuettuun', () => {
  assert.equal(bk.snapRate(0.7), 0.75);
  assert.equal(bk.snapRate(0.6), 0.5);
  assert.equal(bk.snapRate(1), 1);
  assert.equal(bk.snapRate(0.87, [0.5, 0.8, 0.9, 1]), 0.9);
  assert.equal(bk.snapRate(1.5), 1.5);
});

test('pehmennetty kello: etenee lukemien välillä nopeudella, ei karkaa eikä hypi taaksepäin', () => {
  const st = {};
  assert.equal(bk.smoothTime(st, 10, 0, 1), 10);
  assert.ok(close(bk.smoothTime(st, 10, 200, 1), 10.2));
  assert.ok(close(bk.smoothTime(st, 10, 2000, 1), 10.5)); // enintään 0,5 s yli lukeman
  const s2 = {};
  bk.smoothTime(s2, 10, 0, 0.5);
  assert.ok(close(bk.smoothTime(s2, 10, 400, 0.5), 10.2)); // hidastettu
  // uusi lukema hieman arvion takana: pidetään arvio (ei nykäystä taaksepäin)
  const s3 = {};
  bk.smoothTime(s3, 10, 0, 1);
  assert.ok(close(bk.smoothTime(s3, 10.25, 300, 1), 10.3));
  // haku taaksepäin: uusi lukema otetaan sellaisenaan
  assert.ok(close(bk.smoothTime(s3, 2, 400, 1), 2));
});

test('YouTube-tunniste osoitteista', () => {
  for (const u of ['dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', 'https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://m.youtube.com/shorts/dQw4w9WgXcQ'])
    assert.equal(bk.parseYouTubeId(u), 'dQw4w9WgXcQ', u);
  assert.equal(bk.parseYouTubeId('https://example.com/video'), null);
  assert.equal(bk.parseYouTubeId(''), null);
});

test('soundfont: nuottien nimet ja tiedoston purku ilman ajamista', () => {
  assert.equal(bk.sfNoteName(60), 'C4');
  assert.equal(bk.sfNoteName(61), 'Db4');
  assert.equal(bk.sfNoteName(21), 'A0');
  assert.equal(bk.sfNoteName(70), 'Bb4');
  assert.equal(bk.soundfontFile(33), 'electric_bass_finger-mp3.js');
  const js = 'if (typeof(MIDI) === "undefined") var MIDI = {};\nMIDI.Soundfont.x = {\n"A0": "data:audio/mp3;base64,QUJD",\n"Bb0": "data:audio/mp3;base64,REVG+/=",\n};';
  assert.deepEqual([...bk.parseSoundfontJs(js)], [['A0', 'QUJD'], ['Bb0', 'REVG+/=']]);
  assert.deepEqual([...bk.parseSoundfontJs(js, new Set(['Bb0']))], [['Bb0', 'REVG+/=']]);
});

test('asetukset: oletukset ja tallennetun yhdistäminen; MP3:n kestovaroitus', () => {
  const s = bk.mergeSettings({ source: 'band', guideMute: true, outo: 1 });
  assert.equal(s.source, 'band');
  assert.equal(s.guideMute, true);
  assert.equal(s.backingVol, 0.8);
  assert.equal(s.outo, undefined);
  assert.deepEqual(bk.keys('m-1'), { settings: 'bk:m-1', mp3: 'bk:m-1:mp3', band: 'bk:m-1:band' });
  assert.equal(bk.durationWarning(META, 201), '');
  assert.match(bk.durationWarning(META, 230), /30 s pidempi/);
  assert.equal(bk.durationWarning(null, 230), '');
});
