import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAR_LEVELS, intervalName, makeQuestion, isCorrect, describe, statKey } from '../js/ear.js';
import { isWhite } from '../js/music.js';

// Toistettava satunnaislukugeneraattori
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

test('intervallien nimet', () => {
  assert.equal(intervalName(0), 'priimi');
  assert.equal(intervalName(4), 'suuri terssi');
  assert.equal(intervalName(-7), 'kvintti');
  assert.equal(intervalName(12), 'oktaavi');
});

test('nuottitasot pysyvät alueella', () => {
  const rnd = seeded(1);
  for (const L of EAR_LEVELS.filter((l) => l.kind === 'note')) {
    for (let i = 0; i < 200; i++) {
      const q = makeQuestion(L, rnd);
      assert.equal(q.notes.length, 1);
      assert.ok(q.target >= L.lo && q.target <= L.hi);
      if (L.white) assert.ok(isWhite(q.target));
    }
  }
});

test('intervallitasot käyttävät sallittuja välejä', () => {
  const rnd = seeded(2);
  for (const L of EAR_LEVELS.filter((l) => l.kind === 'interval')) {
    let down = 0;
    for (let i = 0; i < 300; i++) {
      const q = makeQuestion(L, rnd);
      assert.equal(q.notes.length, 2);
      assert.equal(q.target, q.notes[1]);
      assert.equal(q.notes[1] - q.notes[0], q.semis);
      assert.ok(L.intervals.includes(Math.abs(q.semis)));
      for (const n of q.notes) assert.ok(n >= 48 && n <= 84, `${n} alueen ulkopuolella`);
      if (q.semis < 0) down++;
    }
    if (L.down) assert.ok(down > 50); else assert.equal(down, 0);
  }
});

test('sama kysymys ei toistu heti', () => {
  const rnd = seeded(3);
  let q = null;
  for (let i = 0; i < 100; i++) {
    const n = makeQuestion(EAR_LEVELS[0], rnd, q);
    if (q) assert.notEqual(n.target, q.target);
    q = n;
  }
});

test('vastauksen tarkistus', () => {
  const note = { notes: [64], target: 64 };
  assert.ok(isCorrect(note, 64, false));
  assert.ok(!isCorrect(note, 76, false));
  assert.ok(isCorrect(note, 76, true));
  assert.ok(!isCorrect(note, 65, true));
  const iv = { notes: [60, 67], target: 67, semis: 7 };
  assert.ok(isCorrect(iv, 67, true));
  assert.ok(!isCorrect(iv, 79, true)); // intervallissa oktaavilla on väliä
});

test('kuvaus ja tilastoavain', () => {
  assert.equal(describe({ notes: [71], target: 71 }), 'H4');
  assert.equal(statKey({ notes: [70], target: 70 }), 'B');
  const iv = { notes: [62, 59], target: 59, semis: -3 };
  assert.equal(describe(iv), 'pieni terssi alas (D → H)');
  assert.equal(statKey(iv), 'pieni terssi');
});
