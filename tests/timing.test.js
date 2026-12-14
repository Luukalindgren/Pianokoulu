import test from 'node:test';
import assert from 'node:assert/strict';
import * as tm from '../js/timing.js';

test('offsetMs ottaa tempon huomioon', () => {
  assert.equal(tm.offsetMs(1.05, 1), 50);
  assert.equal(tm.offsetMs(0.95, 1), -50);
  assert.equal(tm.offsetMs(1.05, 1, 0.5), 100); // puolella tempolla sama kappaleaika on pidempi reaaliaika
});

test('classify', () => {
  assert.equal(tm.classify(0), 'ok');
  assert.equal(tm.classify(-60), 'ok');
  assert.equal(tm.classify(-61), 'early');
  assert.equal(tm.classify(80), 'late');
});

test('record ja barMeans', () => {
  const s = tm.newStats();
  assert.equal(tm.record(s, 0, -80), 'early');
  tm.record(s, 0, -40);
  tm.record(s, 1, 100);
  assert.equal(s.n, 3);
  assert.equal(s.early, 1); assert.equal(s.ok, 1); assert.equal(s.late, 1);
  assert.equal(tm.mean(s), -7);
  assert.deepEqual(tm.barMeans(s), [{ bar: 0, mean: -60, abs: 60, n: 2 }, { bar: 1, mean: 100, abs: 100, n: 1 }]);
});

test('recordRelease ohittaa lyhyet nuotit', () => {
  const s = tm.newStats();
  assert.equal(tm.recordRelease(s, 0.05, 0.2), false);
  assert.equal(s.held, 0);
  assert.equal(tm.recordRelease(s, 0.3, 1), true);
  assert.equal(tm.recordRelease(s, 0.9, 1), false);
  assert.equal(s.held, 2); assert.equal(s.short, 1);
});

test('summary', () => {
  const s = tm.newStats();
  assert.equal(tm.summary(s), '');
  for (let i = 0; i < 4; i++) tm.record(s, 0, -40);
  assert.match(tm.summary(s), /100 % nuoteista ajoissa/);
  assert.match(tm.summary(s), /40 ms etuajassa/);
  tm.record(s, 2, 200); tm.record(s, 2, 180);
  assert.match(tm.summary(s), /Epätasaisin tahti 3/);
  for (let i = 0; i < 4; i++) tm.recordRelease(s, 0.1, 1);
  assert.match(tm.summary(s), /Päästit 4 pitkää nuottia/);
});

test('isTimingError', () => {
  assert.equal(tm.isTimingError(100), false);
  assert.equal(tm.isTimingError(-200), true);
});
