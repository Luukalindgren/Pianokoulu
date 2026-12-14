import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMidi, midiToSong } from '../js/midifile.js';
import { normalize, buildDataModule } from '../tools/classics.mjs';
import { CLASSICS } from '../js/classics.js';
import { listSongs, loadSong } from '../js/songs.js';
import { track, midiFile, tempo, timeSig, on, off } from './helpers.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const buf = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);

test('normalize yhdistää viivaston äänet ja nimeää kädet', () => {
  // LilyPond-tyylinen tiedosto: metaraita, ylä- ja alaviivasto, yläviivastossa kaksi ääntä eri kanavilla
  const raw = midiFile(1, 384, [
    track([tempo(0, 90), timeSig(0, 3, 4)]),
    track([on(0, 0, 72), off(0 + 384, 0, 72), on(0, 1, 64), off(768, 1, 64), on(384, 0, 64), off(768, 0, 64)]),
    track([on(0, 2, 48), off(1152, 2, 48)]),
  ]);
  const midi = parseMidi(buf(normalize(parseMidi(raw))));
  const notesTracks = midi.tracks.filter((t) => t.notes.length);
  assert.equal(notesTracks.length, 2);
  assert.equal(notesTracks[0].name, 'Oikea käsi');
  assert.equal(notesTracks[1].name, 'Vasen käsi');
  // kaikki yhden viivaston nuotit samalla kanavalla
  assert.deepEqual([...new Set(notesTracks[0].notes.map((n) => n.ch))], [0]);
  // päällekkäiset E4:t yhdistyvät yhdeksi nuotiksi 0..768
  const e4 = notesTracks[0].notes.filter((n) => n.note === 64);
  assert.equal(e4.length, 1);
  assert.equal(e4[0].start, 0);
  assert.equal(e4[0].end, 768);
  assert.equal(midi.tempos[0].us, Math.round(60e6 / 90));
  assert.deepEqual(midi.timeSigs[0], { tick: 0, num: 3, den: 4 });
  const song = midiToSong(midi, 'x');
  assert.deepEqual(song.parts.map((p) => p.hand), ['R', 'L']);
});

test('classics-data.js vastaa songs/klassikot-kansion tiedostoja', () => {
  const now = readFileSync(join(root, 'js/classics-data.js'), 'utf8');
  assert.equal(now, buildDataModule(), 'aja: node tools/classics.mjs koosta');
});

test('jokaisella klassikko-MIDIllä on lähdetiedot ja jokainen latautuu', async () => {
  const files = readdirSync(join(root, 'songs/klassikot')).filter((f) => f.endsWith('.mid')).map((f) => f.slice(0, -4));
  assert.deepEqual(CLASSICS.map((c) => c.id).sort(), files.sort(), 'jokaisella tiedostolla rivi js/classics.js:ssä');
  const lahteet = readFileSync(join(root, 'songs/klassikot/LÄHTEET.md'), 'utf8');
  const listed = listSongs().filter((s) => s.classic);
  assert.equal(listed.length, CLASSICS.length);
  for (const c of CLASSICS) {
    assert.ok(['CC0-1.0', 'CC-BY-SA-4.0', 'CC-BY-4.0', 'Public Domain'].includes(c.license), c.id);
    assert.ok(lahteet.includes(c.src), `${c.id} puuttuu LÄHTEET.md:stä`);
    const song = await loadSong('k-' + c.id);
    assert.ok(song.notes.length > 20, c.id);
    assert.ok(song.duration > 10, c.id);
    assert.ok(song.notes.every((n) => n.m >= 21 && n.m <= 108), c.id);
    assert.deepEqual(song.parts.map((p) => p.hand), ['R', 'L'], c.id);
  }
});

test('kohotahti siirtää nuotit niin, että ensimmäinen kokonainen tahti alkaa tahtiviivalta', () => {
  // 3/8-tahti, kahdeksasosan kohotahti: ensimmäinen kokonainen tahti alkaa tickistä 240
  const raw = midiFile(1, 480, [
    track([tempo(0, 60), timeSig(0, 3, 8)]),
    track([on(0, 0, 76), off(240, 0, 76), on(240, 0, 69), off(960, 0, 69)]),
    track([on(240, 1, 45), off(960, 1, 45)]),
  ]);
  const midi = parseMidi(buf(normalize(parseMidi(raw), 1 / 8)));
  const rh = midi.tracks.find((t) => t.name === 'Oikea käsi').notes;
  assert.equal(rh.find((n) => n.note === 76).start, 480); // 720 (tahti) - 240 (kohotahti)
  assert.equal(rh.find((n) => n.note === 69).start, 720);
  assert.equal(midi.timeSigs[0].tick, 0);
  assert.throws(() => normalize(parseMidi(raw), 1 / 2));
});
