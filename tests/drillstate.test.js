import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextStreak } from '../js/drillstate.js';

test('putki kasvaa vain ensimmäisellä yrityksellä', () => {
  assert.equal(nextStreak(0, true), 1);
  assert.equal(nextStreak(4, true), 5);
  assert.equal(nextStreak(4, false), 0);
  assert.equal(nextStreak(undefined, true), 1);
});
