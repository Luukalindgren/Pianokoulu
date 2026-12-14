import test from 'node:test';
import assert from 'node:assert/strict';
import { spbAt, beatsOf, leadIn, countBeat } from '../js/countin.js';

test('spbAt valitsee tempokartasta voimassa olevan tempon', () => {
  const tmap = [{ b: 0, t: 0, spb: 0.5 }, { b: 8, t: 4, spb: 0.25 }];
  assert.equal(spbAt(tmap, 0), 0.5);
  assert.equal(spbAt(tmap, 3.9), 0.5);
  assert.equal(spbAt(tmap, 4), 0.25);
  assert.equal(spbAt([], 1, 0.6), 0.6);
  assert.equal(spbAt(undefined, 1), 0.5);
});

test('beatsOf lukee tahtilajin', () => {
  assert.equal(beatsOf('3/4'), 3);
  assert.equal(beatsOf('6/8'), 6);
  assert.equal(beatsOf(undefined), 4);
});

test('countBeat laskee iskut 1-2-3-4 ennen alkua', () => {
  const spb = 0.5, n = 4, start = 10;
  assert.equal(leadIn(spb, n), 2);
  assert.equal(countBeat(7.9, start, spb, n), -1);
  assert.equal(countBeat(8, start, spb, n), 0);
  assert.equal(countBeat(8.6, start, spb, n), 1);
  assert.equal(countBeat(9.2, start, spb, n), 2);
  assert.equal(countBeat(9.99, start, spb, n), 3);
  assert.equal(countBeat(10, start, spb, n), -1);
});

test('countBeat toimii myös negatiivisella ajalla (kappaleen alku)', () => {
  assert.equal(countBeat(-1.5, 0, 0.5, 3), 0);
  assert.equal(countBeat(-0.4, 0, 0.5, 3), 2);
});
