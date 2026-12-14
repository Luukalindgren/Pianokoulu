import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PATTERNS, countLabel, beatMs, expectedTimes, hitWindow, matchTaps, summarize, describeOffset, grade } from '../js/rhythm.js';

test('laskusanat', () => {
  assert.deepEqual([0, 0.5, 1, 1.25, 1.75, 3].map(countLabel), ['1', 'ja', '2', 'e', 'a', '4']);
});

test('kuviot ovat yhden 4/4-tahdin sisällä ja järjestyksessä', () => {
  for (const p of PATTERNS) {
    assert.ok(p.beats.length > 0, p.title);
    assert.ok(p.beats.every((b, i) => b >= 0 && b < 4 && (i === 0 || b > p.beats[i - 1])), p.title);
  }
});

test('odotetut iskut', () => {
  assert.equal(beatMs(120), 500);
  assert.deepEqual(expectedTimes([0, 2], 120, 2, 1000), [1000, 2000, 3000, 4000]);
});

test('osumaikkuna on puolet lyhyimmästä välistä, enintään 300 ms', () => {
  assert.equal(hitWindow([0, 0.5, 1], 120), 125);
  assert.equal(hitWindow([0, 2], 60), 300);
  assert.equal(hitWindow([0], 60), 300);
});

test('napautukset yhdistetään lähimpään iskuun', () => {
  const exp = [0, 500, 1000, 1500];
  const r = matchTaps(exp, [520, -10, 1700, 990, 1005], 200);
  assert.deepEqual(r.hits, [{ index: 0, offset: -10 }, { index: 1, offset: 20 }, { index: 2, offset: -10 }, { index: 3, offset: 200 }]);
  assert.deepEqual(r.missed, []);
  assert.deepEqual(r.extra, [1005]);
});

test('ohitetut iskut ja ikkunan ulkopuoliset napautukset', () => {
  const r = matchTaps([0, 500, 1000], [10, 760], 100);
  assert.deepEqual(r.hits, [{ index: 0, offset: 10 }]);
  assert.deepEqual(r.missed, [1, 2]);
  assert.deepEqual(r.extra, [760]);
});

test('yhteenveto ja pisteet', () => {
  const perfect = summarize({ hits: [{ index: 0, offset: 0 }, { index: 1, offset: 0 }], missed: [], extra: [] }, 2);
  assert.equal(perfect.score, 100);
  const s = summarize({ hits: [{ index: 0, offset: -20 }, { index: 1, offset: 40 }], missed: [2], extra: [] }, 3);
  assert.equal(s.mean, 10);
  assert.equal(s.meanAbs, 30);
  assert.equal(s.missed, 1);
  assert.ok(s.score > 50 && s.score < 67);
  assert.equal(summarize({ hits: [], missed: [0], extra: [5, 6] }, 1).score, 0);
});

test('poikkeaman kuvaus', () => {
  assert.equal(describeOffset(-12.4), '12 ms edellä');
  assert.equal(describeOffset(30), '30 ms jäljessä');
  assert.equal(describeOffset(0.2), 'täsmälleen ajallaan');
  assert.equal(grade(-25), 'hyvä');
  assert.equal(grade(60), 'lähellä');
  assert.equal(grade(150), 'heikko');
});
