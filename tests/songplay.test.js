import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as play from '../js/songplay.js';

const song = {
  parts: [{ hand: 'R' }, { hand: 'L' }, { hand: 'X' }, { hand: 'S' }],
  notes: [
    { t: 0, d: 0.5, m: 60, v: 80, part: 0 },
    { t: 0.02, d: 1, m: 48, v: 80, part: 1 },
    { t: 0.5, d: 0.5, m: 62, v: 80, part: 0 },
    { t: 0.5, d: 0.5, m: 30, v: 80, part: 2 },
    { t: 1, d: 2, m: 72, v: 80, part: 0 },
    { t: 1.5, d: 0.5, m: 55, v: 80, part: 3 },
  ],
};

function state(mode, hands = 'B') {
  return { mode, tempo: 1, time: 0, ...play.prepareNotes(song, hands, mode), stepIdx: 0, judge: 0, stats: null };
}

test('kädet ja viivastot', () => {
  assert.equal(play.handOf(song, song.notes[3]), null);
  assert.equal(play.handOf(song, song.notes[5]), 'L'); // jaettu keski-C:stä
  const { notes, steps, maxD } = play.prepareNotes(song, 'R', 'wait');
  assert.equal(notes.length, 5); // X-stemma pois
  assert.deepEqual(notes.filter((n) => n.active).map((n) => n.m), [60, 62, 72]);
  assert.deepEqual(notes.map((n) => n.staff), ['G', 'F', 'G', 'G', 'F']);
  assert.equal(steps.length, 3);
  assert.equal(maxD, 2);
  assert.equal(play.prepareNotes(song, 'B', 'listen').notes.some((n) => n.active), false);
});

test('yhtä aikaa alkavat nuotit samaan askeleeseen', () => {
  const P = state('wait');
  assert.deepEqual(P.steps.map((s) => s.notes.map((n) => n.m)), [[60, 48], [62], [72], [55]]);
});

test('Odota-tila: aika pysähtyy askeleeseen ja etenee kun sointu on soitettu', () => {
  const P = state('wait');
  play.resetRange(P, 0, 9);
  assert.equal(play.clampTime(P, 0.3, 9), 0);
  assert.deepEqual(play.pressWait(P, 61), { kind: 'wrong', t: 0 });
  assert.equal(play.pressWait(P, 60).kind, 'hit');
  assert.equal(play.pressWait(P, 60).kind, 'none'); // jo soitettu
  assert.equal(P.stepIdx, 0);
  assert.equal(play.pressWait(P, 48).kind, 'hit');
  assert.equal(P.stepIdx, 1);
  assert.equal(play.clampTime(P, 0.7, 9), 0.5);
  assert.equal(play.clampTime(P, 0.7, 0.5), 0.7); // askel silmukan ulkopuolella
  assert.deepEqual(P.stats, { hit: 2, miss: 0, wrong: 1 });
  assert.equal(play.accuracy(P.stats, 'wait'), 67);
});

test('Tempo-tila: osumaikkuna ja ohitukset', () => {
  const P = state('tempo');
  play.resetRange(P, 0, 9);
  P.time = 0.15;
  assert.equal(play.pressTempo(P, 60).kind, 'hit');
  assert.equal(play.pressTempo(P, 62).kind, 'wrong'); // 0.35 s etuajassa
  P.time = 0.8;
  const missed = play.sweepMisses(P, 9);
  assert.deepEqual(missed.map((n) => n.m), [48, 62]);
  assert.deepEqual(P.stats, { hit: 1, miss: 2, wrong: 1 });
  assert.equal(play.accuracy(P.stats, 'tempo'), 29);
  assert.equal(play.hitWindow(0.5), 0.12);
});

test('kierroksen loppu ja tempon nosto', () => {
  const P = state('wait');
  play.resetRange(P, 0, 1);
  P.time = 1.4;
  assert.equal(play.roundDone(P, 1), false); // askeleet soittamatta
  P.stepIdx = 2;
  assert.equal(play.roundDone(P, 1), true);
  assert.equal(play.autoTempo(95, 1, 'tempo'), 105);
  assert.equal(play.autoTempo(85, 1, 'tempo'), null);
  assert.equal(play.autoTempo(95, 1.5, 'tempo'), null);
  assert.equal(play.autoTempo(95, 1.48, 'tempo'), 150);
  assert.equal(play.autoTempo(95, 1, 'wait'), null);
});

test('nollaus palauttaa vain välin nuotit', () => {
  const P = state('wait');
  for (const n of P.notes) n.st = 1;
  play.resetRange(P, 0.5, 1);
  assert.deepEqual(P.notes.map((n) => n.st), [1, 1, 0, 1, 1]);
  assert.equal(P.stepIdx, 1);
  assert.equal(P.judge, 2);
});

test('pitkä hiljaisuus alussa ohitetaan ensimmäisen nuotin tahtiin', () => {
  const bars = [0, 2, 4, 6, 8, 10];
  assert.equal(play.songStart([{ t: 1.5 }], bars), 0); // lyhyt tauko: alusta
  assert.equal(play.songStart([{ t: 7.2 }, { t: 8 }], bars), 6); // tahdin alusta
  assert.equal(play.songStart([{ t: 6 }], bars), 6); // nuotti tahdin alussa
  assert.equal(play.songStart([], bars), 0);
  assert.equal(play.songStart([{ t: 36.4 }]), 0); // ilman tahtiviivoja alusta
});
