import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMelody, summarize } from '../js/sightread.js';
import { isWhite, dia } from '../js/music.js';
import { LEVEL_POOLS, rng } from './rng.js';

test('melodia pysyy alueella ja liikkuu enimmäkseen askelin', () => {
  const r = rng(5);
  let steps = 0, moves = 0;
  for (const pools of LEVEL_POOLS) for (const [, lo, hi] of pools) {
    for (let k = 0; k < 100; k++) {
      const mel = makeMelody(lo, hi, 8, r);
      assert.equal(mel.length, 8);
      for (let i = 0; i < mel.length; i++) {
        assert.ok(mel[i] >= lo && mel[i] <= hi && isWhite(mel[i]));
        if (i) {
          const d = Math.abs(dia(mel[i]) - dia(mel[i - 1]));
          assert.ok(d <= 4, 'liian iso hyppy');
          if (i > 1) assert.ok(!(mel[i] === mel[i - 1] && mel[i] === mel[i - 2]), 'kolme samaa peräkkäin');
          moves++;
          if (d <= 1) steps++;
        }
      }
    }
  }
  assert.ok(steps / moves > 0.4, 'askelia liian vähän');
});

test('arviointi: oikeat, kesto ja tauko', () => {
  const target = [60, 62, 64, 65, 67, 65, 64, 62];
  const played = [60, 62, 64, 64, 67, 65, 64, 60];
  const times = [0, 500, 1000, 1500, 5000, 5500, 6000, 6500];
  const r = summarize(target, played, times);
  assert.equal(r.ok, 6);
  assert.equal(r.len, 8);
  assert.deepEqual(r.marks, [true, true, true, false, true, true, true, false]);
  assert.equal(r.total, 6.5);
  assert.deepEqual(r.pause, { before: 4, secs: 3.5 });
});

test('tasainen soitto ei anna taukohuomautusta', () => {
  const t = [60, 62, 64, 65];
  const r = summarize(t, t, [0, 800, 1600, 2500]);
  assert.equal(r.ok, 4);
  assert.equal(r.pause, null);
});
