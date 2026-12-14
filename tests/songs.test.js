import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listSongs, loadSong } from '../js/songs.js';

test('valmiit kappaleet latautuvat', () => {
  const list = listSongs().filter((s) => !s.own && !s.classic);
  assert.ok(list.length >= 5);
  for (const s of list) {
    const song = loadSong(s.id);
    assert.ok(song.notes.length > 0, s.title);
    assert.ok(song.duration > 0, s.title);
    // nuotit aikajärjestyksessä
    for (let i = 1; i < song.notes.length; i++) assert.ok(song.notes[i].t >= song.notes[i - 1].t, s.title);
    // kädet ovat yhtä pitkiä: viimeinen tahtiviiva on kappaleen lopussa
    const last = song.bars[song.bars.length - 1];
    assert.ok(Math.abs(last - song.duration) < 0.2, `${s.title}: tahdit ${last} vs kesto ${song.duration}`);
    // kaikki nuotit pianon alueella
    assert.ok(song.notes.every((n) => n.m >= 21 && n.m <= 108), s.title);
  }
});

test('mikään nuotti ei jatku viimeisen tahdin yli', () => {
  for (const s of listSongs().filter((x) => !x.own && !x.classic)) {
    const song = loadSong(s.id);
    const last = song.bars[song.bars.length - 1];
    for (const n of song.notes) assert.ok(n.t + n.d <= last + 0.01, `${s.title}: nuotti ${n.m} @ ${n.t}`);
  }
});

test('tuntematon kappale heittää virheen', () => {
  assert.throws(() => loadSong('ei-ole'));
});
