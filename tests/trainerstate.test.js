import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../js/trainerstate.js';

test('napautuksen ero lähimpään iskuun', () => {
  assert.equal(rules.nearestOffset([1000, 1500, 2000], 1530), 30);
  assert.equal(rules.nearestOffset([1000, 1500, 2000], 1460), -40);
  assert.equal(rules.nearestOffset([], 5), Infinity);
});

test('rytmin ohje vain johdonmukaisesta virheestä', () => {
  assert.equal(rules.rhythmAdvice({ hits: 0, mean: 80, meanAbs: 80 }), null);
  assert.equal(rules.rhythmAdvice({ hits: 5, mean: 20, meanAbs: 20 }), null);
  assert.equal(rules.rhythmAdvice({ hits: 5, mean: 40, meanAbs: 90 }), null); // hajontaa, ei suuntaa
  assert.match(rules.rhythmAdvice({ hits: 5, mean: 40, meanAbs: 45 }), /jäljessä/);
  assert.match(rules.rhythmAdvice({ hits: 5, mean: -40, meanAbs: 45 }), /Kiirehdit/);
});

test('rytmikuvion ennätys', () => {
  assert.deepEqual(rules.rhythmBest({}, 'a', { hits: 3, score: 70 }, 90), { a: { score: 70, bpm: 90 } });
  assert.equal(rules.rhythmBest({ a: { score: 70 } }, 'a', { hits: 3, score: 70 }, 90), null);
  assert.equal(rules.rhythmBest({}, 'a', { hits: 0, score: 0 }, 90), null);
});

test('korvakuulo: tilasto ja heikoimmat', () => {
  const s = {};
  for (const ok of [true, false, false]) rules.earRecord(s, 'tersi', ok);
  for (const ok of [true, true, true, false]) rules.earRecord(s, 'kvintti', ok);
  rules.earRecord(s, 'oktaavi', false);
  assert.deepEqual(s.tersi, { ok: 1, n: 3 });
  assert.deepEqual(rules.earWeakest(s).map((r) => r[0]), ['tersi', 'kvintti']);
});

test('korvakuulo: virhe kirjataan kerran, myöhempi ratkaisu ei ole oikein', () => {
  const e = { missed: false, ok: 0, bad: 0, streak: 3 };
  assert.equal(rules.earMiss(e), true);
  assert.equal(rules.earMiss(e), false);
  assert.equal(rules.earSolve(e), false);
  assert.deepEqual(e, { missed: true, ok: 0, bad: 1, streak: 0 });
  const f = { missed: false, ok: 2, bad: 0, streak: 2 };
  assert.equal(rules.earSolve(f), true);
  assert.deepEqual(f, { missed: false, ok: 3, bad: 0, streak: 3 });
});

test('sointutreeni: päättyneet tahdit ja esilasku', () => {
  assert.equal(rules.barsDone(-500, 2000, 4), 0);
  assert.equal(rules.barsDone(2100, 2000, 4), 0); // armonaika
  assert.equal(rules.barsDone(2200, 2000, 4), 1);
  assert.equal(rules.barsDone(99999, 2000, 4), 4);
  assert.equal(rules.countInBeat(-2000, 2000), 1);
  assert.equal(rules.countInBeat(-900, 2000), 3);
  assert.equal(rules.countInBeat(-1, 2000), 4);
});
