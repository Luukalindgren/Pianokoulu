import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { track, midiFile, on, off } from './helpers.js';

// Yksinkertainen localStorage Nodea varten. IndexedDB puuttuu, joten db.js käyttää muistia.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  key: (i) => [...mem.keys()][i],
  get length() { return mem.size; },
};

const songs = await import('../js/songs.js');
const midi = () => midiFile(0, 480, [track([on(0, 0, 60), off(480, 0, 60), on(480, 0, 64), off(960, 0, 64)])]);
const file = (name) => ({ name, arrayBuffer: async () => midi() });

beforeEach(() => mem.clear());

test('tuonti tallentaa tiedoston erilleen kappalelistasta', async () => {
  const id = await songs.importFile(file('Lempibiisi.mid'));
  const list = JSON.parse(localStorage.getItem('pianokoulu.songs'));
  assert.equal(list[0].title, 'Lempibiisi');
  assert.equal(list[0].data, undefined); // tiedosto ei ole localStoragessa
  const song = await songs.loadSong(id);
  assert.deepEqual(song.notes.map((n) => n.m), [60, 64]);
  assert.ok(songs.listSongs().some((s) => s.id === id && s.own));
});

test('vanhat base64-kappaleet siirretään', async () => {
  const b64 = Buffer.from(new Uint8Array(midi())).toString('base64');
  localStorage.setItem('pianokoulu.songs', JSON.stringify([{ id: 'm-vanha', title: 'Vanha', data: b64 }]));
  assert.equal((await songs.loadSong('m-vanha')).notes.length, 2); // toimii jo ennen siirtoa
  await songs.migrate();
  const list = JSON.parse(localStorage.getItem('pianokoulu.songs'));
  assert.equal(list[0].data, undefined);
  assert.equal((await songs.loadSong('m-vanha')).notes.length, 2);
});

test('poisto ja varmuuskopio', async () => {
  const a = await songs.importFile(file('A.mid'));
  const b = await songs.importFile(file('B.mid'));
  const backup = await songs.exportFiles();
  assert.deepEqual(Object.keys(backup).sort(), [a, b].sort());
  await songs.deleteSong(a);
  assert.ok(!songs.listSongs().some((s) => s.id === a));
  await assert.rejects(() => songs.loadSong(a));
});

test('rikkinäinen tiedosto hylätään', async () => {
  await assert.rejects(() => songs.importFile({ name: 'x.mid', arrayBuffer: async () => new ArrayBuffer(20) }), /MIDI/);
  assert.equal(songs.listSongs().filter((s) => s.own).length, 0);
});

test('omat sormitukset tallentuvat kappaleelle', async () => {
  const id = await songs.importFile(file('Sormet.mid'));
  songs.saveFinger(id, 1, 3);
  const song = await songs.loadSong(id);
  assert.deepEqual(song.notes.map((n) => n.finger), [0, 3]);
  songs.saveFinger(id, 1, 0);
  assert.equal((await songs.loadSong(id)).notes[1].finger, 0);
});
