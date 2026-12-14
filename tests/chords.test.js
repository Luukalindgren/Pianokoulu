import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intervalName, triadName, makeChordTask, isAnswer, chordProgress, INTERVAL_CHOICES, TRIAD_CHOICES } from '../js/chords.js';
import { LEVEL_POOLS, rng } from './rng.js';

test('intervallien nimet', () => {
  assert.equal(intervalName(60, 64), 'terssi'); // C–E
  assert.equal(intervalName(60, 67), 'kvintti'); // C–G
  assert.equal(intervalName(65, 71), 'kvartti'); // F–H (ylinouseva kvartti on silti kvartti)
  assert.equal(intervalName(62, 60), 'sekunti');
  assert.equal(intervalName(60, 72), 'oktaavi');
  assert.equal(INTERVAL_CHOICES[0], 'Sekunti');
});

test('kolmisointujen nimet', () => {
  assert.equal(triadName([60, 64, 67]), 'C');
  assert.equal(triadName([62, 65, 69]), 'Dm');
  assert.equal(triadName([57, 60, 64]), 'Am');
  assert.equal(triadName([71, 74, 77]), 'H°');
  assert.equal(triadName([60, 62, 64]), null);
});

test('tehtävät pysyvät tason alueella ja vastaus täsmää', () => {
  const r = rng(7);
  for (const pools of LEVEL_POOLS) {
    for (const kind of ['int', 'tri']) {
      let prev = null;
      for (let k = 0; k < 200; k++) {
        const t = makeChordTask(kind, pools, prev, r);
        if (!t) { assert.equal(kind, 'tri'); break; }
        const pool = pools.find((p) => p[0] === t.clef);
        for (const n of t.notes) assert.ok(n >= pool[1] && n <= pool[2], `${n} alueen ulkopuolella`);
        if (kind === 'tri') {
          assert.equal(t.notes.length, 3);
          assert.ok(TRIAD_CHOICES.includes(t.answer));
          assert.equal(t.answer, triadName(t.notes));
        } else {
          assert.equal(t.notes.length, 2);
          assert.equal(t.answer, intervalName(t.notes[0], t.notes[1]));
          assert.ok(INTERVAL_CHOICES.map((s) => s.toLowerCase()).includes(t.answer));
        }
        prev = t;
      }
    }
  }
});

test('kaikki intervallikoot tulevat vastaan', () => {
  const r = rng(3);
  const seen = new Set();
  for (let k = 0; k < 300; k++) seen.add(makeChordTask('int', [['G', 57, 84]], null, r).answer);
  assert.equal(seen.size, 7);
});

test('tehtävä ei toistu peräkkäin', () => {
  const r = rng(11);
  let prev = makeChordTask('tri', [['G', 60, 79]], null, r);
  for (let k = 0; k < 100; k++) {
    const t = makeChordTask('tri', [['G', 60, 79]], prev, r);
    assert.notEqual(t.notes.join(), prev.notes.join());
    prev = t;
  }
});

test('vastaus ja edistyminen', () => {
  const t = { kind: 'tri', clef: 'G', notes: [60, 64, 67], answer: 'C' };
  assert.ok(isAnswer(t, 'C'));
  assert.ok(!isAnswer(t, 'Am'));
  assert.ok(isAnswer({ answer: 'terssi' }, 'Terssi'));
  assert.deepEqual(chordProgress(t, new Set([60, 67])), { got: 2, total: 3, done: false });
  assert.equal(chordProgress(t, new Set([60, 64, 67])).done, true);
});
