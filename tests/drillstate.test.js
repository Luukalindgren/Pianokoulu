import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../js/drillstate.js';

test('putki kasvaa vain ensimmäisellä yrityksellä', () => {
  assert.equal(rules.nextStreak(0, true), 1);
  assert.equal(rules.nextStreak(4, true), 5);
  assert.equal(rules.nextStreak(4, false), 0);
  assert.equal(rules.nextStreak(undefined, true), 1);
});

test('tilastot: ajat, virheet ja keskiarvo', () => {
  const stats = {};
  assert.equal(rules.avgTime(stats, 'G60'), null);
  for (const s of [1, 2, 3, 4, 5, 6.004]) rules.recordTime(stats, 'G60', s);
  assert.deepEqual(stats.G60.t, [2, 3, 4, 5, 6]);
  assert.equal(rules.avgTime(stats, 'G60'), 4);
  rules.recordError(stats, 'G60');
  rules.recordError(stats, 'F48');
  assert.equal(stats.G60.e, 1);
  assert.deepEqual(stats.F48, { t: [], e: 1 });
});

test('arvonta painottaa hitaita eikä toista edellistä', () => {
  const a = { clef: 'G', midi: 60, step: 35 }, b = { clef: 'G', midi: 62, step: 36 }, c = { clef: 'G', midi: 64, step: 37 };
  const key = (n) => n.clef + n.midi;
  const stats = { G62: { t: [6], e: 5 }, G64: { t: [1], e: 0 } };
  assert.equal(rules.pickWeight(stats, a, 'G60', a), 0);
  assert.equal(rules.pickWeight(stats, a, 'G60', null), 1.5); // ei tilastoa
  assert.ok(Math.abs(rules.pickWeight(stats, b, 'G62', null) - 4.95) < 1e-9);
  assert.ok(Math.abs(rules.pickWeight(stats, c, 'G64', null) - 1.2) < 1e-9);
  for (const r of [0, 0.3, 0.6, 0.999, 1]) assert.notEqual(rules.pickNote([a, b, c], stats, a, key, r), a);
  assert.equal(rules.pickNote([a, b, c], stats, a, key, 0.5), b);
  assert.equal(rules.pickNote([], stats, null, key, 0.5), null);
});

test('tason nosto vaatii 18/20 ja nopean mediaanin', () => {
  const r = [];
  for (let i = 0; i < 19; i++) rules.pushRecent(r, true, 1);
  assert.equal(rules.promotion(r).ready, false);
  rules.pushRecent(r, false, 9);
  assert.deepEqual(rules.promotion(r), { ready: true, first: 19 });
  rules.pushRecent(r, false, 9);
  rules.pushRecent(r, false, 9);
  assert.equal(r.length, 20);
  assert.deepEqual(rules.promotion(r), { ready: false, first: 17 });
  const slow = [];
  for (let i = 0; i < 20; i++) rules.pushRecent(slow, true, 3);
  assert.equal(rules.promotion(slow).ready, false);
});

test('väärän nuotin vihje', () => {
  assert.equal(rules.wrongHint(48, 60, true), ' Oikea nimi, väärä oktaavi.');
  assert.equal(rules.wrongHint(55, 60, false), ' Etsi ylempää.');
  assert.equal(rules.wrongHint(65, 60, false), ' Etsi alempaa.');
});

test('aikahaasteen ennätys', () => {
  const r = rules.challengeResult({ 2: 20 }, 2, 25);
  assert.deepEqual(r, { best: { 2: 25 }, record: true, prev: 20 });
  assert.equal(rules.challengeResult({ 2: 20 }, 2, 20).record, false);
  assert.deepEqual(rules.challengeResult({}, 3, 5), { best: { 3: 5 }, record: true, prev: 0 });
});
