import { test } from 'node:test';
import assert from 'node:assert/strict';
import { velToDyn, markings, compare, newStats, record, summary } from '../js/dynamics.js';

test('voimakkuus merkinnäksi', () => {
  assert.equal(velToDyn(20), 'pp');
  assert.equal(velToDyn(45), 'p');
  assert.equal(velToDyn(64), 'mp');
  assert.equal(velToDyn(80), 'mf');
  assert.equal(velToDyn(100), 'f');
  assert.equal(velToDyn(120), 'ff');
});

test('merkinnät vain tason vaihtuessa', () => {
  const notes = [
    { bar: 0, v: 45 }, { bar: 0, v: 50 },
    { bar: 1, v: 48 },
    { bar: 2, v: 100 }, { bar: 2, v: 96 }, { bar: 2, v: 30 },
  ];
  assert.deepEqual(markings(notes), [{ bar: 0, mark: 'p' }, { bar: 2, mark: 'f' }]);
});

test('tasainen kappale ei saa merkintöjä', () => {
  assert.deepEqual(markings([{ bar: 0, v: 80 }, { bar: 1, v: 80 }, { bar: 2, v: 81 }]), []);
});

test('vertailu ja yhteenveto', () => {
  assert.equal(compare(80, 85), 0);
  assert.equal(compare(80, 100), 1);
  assert.equal(compare(80, 50), -1);
  const s = newStats();
  record(s, 60, 100);
  record(s, 60, 98);
  record(s, 60, 62);
  assert.equal(s.ok, 1);
  assert.equal(s.loud, 2);
  assert.match(summary(s), /33 %.*liian kovaa/);
  assert.equal(summary(newStats()), '');
});
