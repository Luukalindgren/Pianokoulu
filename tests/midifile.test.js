import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMidi, midiToSong } from '../js/midifile.js';
import { track, midiFile, tempo, timeSig, trackName, on, off, close } from './helpers.js';

const PPQ = 480;

test('hylkää muun kuin MIDI-tiedoston', () => {
  assert.throws(() => parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).buffer), /MIDI/);
});

test('formaatti 1: kaksi raitaa, tempo ja tahtilaji', () => {
  const buf = midiFile(1, PPQ, [
    track([tempo(0, 120), timeSig(0, 3, 4), trackName(0, 'Melodia'), on(0, 0, 60), off(480, 0, 60), on(480, 0, 64), off(960, 0, 64)]),
    track([trackName(0, 'Basso'), on(0, 1, 48), off(1440, 1, 48)]),
  ]);
  const midi = parseMidi(buf);
  assert.equal(midi.format, 1);
  assert.equal(midi.tracks.length, 2);
  const song = midiToSong(midi, 'testi');
  assert.equal(song.bpm, 120);
  assert.equal(song.timeSig, '3/4');
  assert.equal(song.notes.length, 3);
  assert.deepEqual(song.parts.map((p) => p.name), ['Melodia', 'Basso']);
  // korkeampi osa oikealle, matalampi vasemmalle
  assert.deepEqual(song.parts.map((p) => p.hand), ['R', 'L']);
  const e = song.notes.find((n) => n.m === 64);
  assert.ok(close(e.t, 0.5));
  assert.ok(close(e.d, 0.5));
  // 3/4, 120 bpm: tahti 1,5 s
  assert.ok(close(song.bars[1], 1.5));
  assert.ok(close(song.duration, 1.5));
});

test('juokseva status ja note on -viesti nollavoimakkuudella', () => {
  const buf = midiFile(0, PPQ, [
    track([on(0, 0, 60), [480, 0x90, 60, 0], on(480, 0, 62), [960, 0x90, 62, 0]], { runningStatus: true }),
  ]);
  const song = midiToSong(parseMidi(buf), 'rs');
  assert.deepEqual(song.notes.map((n) => n.m), [60, 62]);
  assert.ok(close(song.notes[1].t, 0.5)); // oletustempo 120
});

test('tempomuutos vaikuttaa sekunteihin', () => {
  const buf = midiFile(1, PPQ, [
    track([tempo(0, 120), tempo(960, 60)]),
    track([on(0, 0, 60), off(480, 0, 60), on(1440, 0, 62), off(1920, 0, 62)]),
  ]);
  const song = midiToSong(parseMidi(buf), 'tempo');
  // 960 tickiä 120 bpm:llä = 1 s, sitten 480 tickiä 60 bpm:llä = 1 s
  assert.ok(close(song.notes[1].t, 2));
  assert.ok(close(song.notes[1].d, 1));
});

test('formaatti 0: kanavat jaetaan osiksi ja rummut ohitetaan', () => {
  const buf = midiFile(0, PPQ, [
    track([on(0, 0, 72), off(480, 0, 72), on(0, 1, 40), off(480, 1, 40), on(0, 9, 36), off(480, 9, 36)]),
  ]);
  const song = midiToSong(parseMidi(buf), 'kanavat');
  assert.equal(song.parts.length, 2);
  assert.ok(!song.notes.some((n) => n.m === 36));
  assert.deepEqual(song.parts.map((p) => p.hand), ['R', 'L']);
});

test('yksi osa jaetaan keski-C:n kohdalta', () => {
  const buf = midiFile(0, PPQ, [track([on(0, 0, 60), off(480, 0, 60), on(0, 0, 48), off(480, 0, 48)])]);
  const song = midiToSong(parseMidi(buf), 'yksi');
  assert.equal(song.parts.length, 1);
  assert.equal(song.parts[0].hand, 'S');
});

test('sulkematon nuotti päättyy raidan loppuun', () => {
  const buf = midiFile(0, PPQ, [track([on(0, 0, 60), [960, 0xff, 0x01, 0]])]);
  const song = midiToSong(parseMidi(buf), 'auki');
  assert.equal(song.notes.length, 1);
  assert.ok(close(song.notes[0].d, 1));
});

test('iskut, tempokartta ja sävellaji', () => {
  const keySig = (tick, sf) => [tick, 0xff, 0x59, 2, sf < 0 ? 256 + sf : sf, 0];
  const buf = midiFile(1, PPQ, [
    track([tempo(0, 60), keySig(0, -2)]),
    track([on(240, 0, 70), off(720, 0, 70)]),
  ]);
  const song = midiToSong(parseMidi(buf), 'b');
  assert.equal(song.sf, -2);
  assert.ok(close(song.notes[0].b, 0.5));
  assert.ok(close(song.notes[0].bd, 1));
  assert.deepEqual(song.tmap, [{ b: 0, t: 0, spb: 1 }]);
  assert.deepEqual(song.barsB, [0, 4]);
});

test('sävellaji arvataan, jos tiedostossa ei ole sitä', () => {
  const notes = [67, 69, 71, 72, 74, 76, 78, 79].flatMap((m, i) => [on(i * 480, 0, m), off(i * 480 + 470, 0, m)]);
  const song = midiToSong(parseMidi(midiFile(0, PPQ, [track(notes)])), 'g');
  assert.equal(song.sf, 1);
});
