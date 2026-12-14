import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addError, addPass, difficulty, hardestRanges, decay } from '../js/trouble.js';

const make = (rows) => {
  const s = { bars: {} };
  rows.forEach(([bar, e, p]) => { for (let i = 0; i < p; i++) addPass(s, bar); for (let i = 0; i < e; i++) addError(s, bar); });
  return s;
};

test('vaikeus on virheet soittokertaa kohden', () => {
  const s = make([[0, 4, 2], [1, 0, 2]]);
  assert.equal(difficulty(s, 0), 2);
  assert.equal(difficulty(s, 1), 0);
  assert.equal(difficulty(s, 9), 0);
});

test('vaikeimmat alueet eivät mene päällekkäin', () => {
  const s = make([[2, 6, 2], [3, 4, 2], [7, 3, 1], [10, 1, 4]]);
  const r = hardestRanges(s, 12, 3);
  assert.deepEqual(r.map((x) => [x.from, x.to]), [[2, 3], [7, 7], [10, 10]]);
});

test('ei virheitä, ei alueita', () => {
  assert.deepEqual(hardestRanges(make([[0, 0, 3]]), 4), []);
});

test('vanheneminen pienentää ja lopulta poistaa', () => {
  const s = make([[0, 1, 1]]);
  decay(s, 0.5);
  assert.equal(s.bars[0].e, 0.5);
  for (let i = 0; i < 10; i++) decay(s, 0.5);
  assert.equal(s.bars[0], undefined);
});
