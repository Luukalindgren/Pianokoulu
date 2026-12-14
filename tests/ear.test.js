import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAR_LEVELS, CHORD_QUALITIES, intervalName, makeQuestion, isCorrect, describe, statKey, isChordAnswer, chordStep, melodyStep } from '../js/ear.js';
import { isWhite } from '../js/music.js';

// Toistettava satunnaislukugeneraattori
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

test('intervallien nimet', () => {
  assert.equal(intervalName(0), 'priimi');
  assert.equal(intervalName(4), 'suuri terssi');
  assert.equal(intervalName(-7), 'kvintti');
  assert.equal(intervalName(12), 'oktaavi');
});

test('nuottitasot pysyvät alueella', () => {
  const rnd = seeded(1);
  for (const L of EAR_LEVELS.filter((l) => l.kind === 'note')) {
    for (let i = 0; i < 200; i++) {
      const q = makeQuestion(L, rnd);
      assert.equal(q.notes.length, 1);
      assert.ok(q.target >= L.lo && q.target <= L.hi);
      if (L.white) assert.ok(isWhite(q.target));
    }
  }
});

test('intervallitasot käyttävät sallittuja välejä', () => {
  const rnd = seeded(2);
  for (const L of EAR_LEVELS.filter((l) => l.kind === 'interval')) {
    let down = 0;
    for (let i = 0; i < 300; i++) {
      const q = makeQuestion(L, rnd);
      assert.equal(q.notes.length, 2);
      assert.equal(q.target, q.notes[1]);
      assert.equal(q.notes[1] - q.notes[0], q.semis);
      assert.ok(L.intervals.includes(Math.abs(q.semis)));
      for (const n of q.notes) assert.ok(n >= 48 && n <= 84, `${n} alueen ulkopuolella`);
      if (q.semis < 0) down++;
    }
    if (L.down) assert.ok(down > 50); else assert.equal(down, 0);
  }
});

test('sama kysymys ei toistu heti', () => {
  const rnd = seeded(3);
  let q = null;
  for (let i = 0; i < 100; i++) {
    const n = makeQuestion(EAR_LEVELS[0], rnd, q);
    if (q) assert.notEqual(n.target, q.target);
    q = n;
  }
});

test('vastauksen tarkistus', () => {
  const note = { notes: [64], target: 64 };
  assert.ok(isCorrect(note, 64, false));
  assert.ok(!isCorrect(note, 76, false));
  assert.ok(isCorrect(note, 76, true));
  assert.ok(!isCorrect(note, 65, true));
  const iv = { notes: [60, 67], target: 67, semis: 7 };
  assert.ok(isCorrect(iv, 67, true));
  assert.ok(!isCorrect(iv, 79, true)); // intervallissa oktaavilla on väliä
});

test('kuvaus ja tilastoavain', () => {
  assert.equal(describe({ notes: [71], target: 71 }), 'H4');
  assert.equal(statKey({ notes: [70], target: 70 }), 'B');
  const iv = { notes: [62, 59], target: 59, semis: -3 };
  assert.equal(describe(iv), 'pieni terssi alas (D → H)');
  assert.equal(statKey(iv), 'pieni terssi');
});

test('sointutasot: laadut, alue ja rakenne', () => {
  const rnd = seeded(4);
  for (const L of EAR_LEVELS.filter((l) => l.kind === 'chord')) {
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
      const q = makeQuestion(L, rnd);
      assert.equal(q.kind, 'chord');
      assert.ok(L.qualities.includes(q.quality));
      seen.add(q.quality);
      assert.equal(q.target, q.notes[0]);
      assert.deepEqual(q.notes.map((n) => n - q.target), CHORD_QUALITIES[q.quality]);
      for (const n of q.notes) assert.ok(n >= 48 && n <= 72, `${n} alueen ulkopuolella`);
    }
    assert.equal(seen.size, L.qualities.length);
  }
});

test('soinnun laatu napista ja soittamalla', () => {
  const q = { kind: 'chord', notes: [62, 65, 69], target: 62, quality: 'molli' }; // Dm
  assert.ok(isChordAnswer(q, 'molli'));
  assert.ok(!isChordAnswer(q, 'duuri'));
  const found = new Set();
  assert.equal(chordStep(q, found, 50), 'more'); // D3: oktaavilla ei väliä
  assert.equal(chordStep(q, found, 66), 'wrong'); // Fis ei kuulu Dm:ään
  assert.equal(chordStep(q, found, 77), 'more'); // F5
  assert.equal(chordStep(q, found, 62), 'more'); // sama sävelluokka uudelleen
  assert.equal(chordStep(q, found, 57), 'done'); // A3
  assert.equal(describe(q), 'Dm (molli)');
  assert.equal(statKey(q), 'molli');
  const d7 = { kind: 'chord', notes: [55, 59, 62, 65], target: 55, quality: 'dominanttiseptimi' };
  assert.equal(describe(d7), 'G7 (dominanttiseptimi)');
  const f = new Set();
  for (const n of [55, 59, 62]) assert.equal(chordStep(d7, f, n), 'more');
  assert.equal(chordStep(d7, f, 65), 'done');
});

test('melodiasanelu: pituus, sävellaji ja askeleet', () => {
  const rnd = seeded(5);
  const L = EAR_LEVELS.find((l) => l.kind === 'melody');
  const lens = new Set();
  for (let i = 0; i < 300; i++) {
    const q = makeQuestion(L, rnd);
    assert.equal(q.kind, 'melody');
    assert.ok(q.notes.length >= L.min && q.notes.length <= L.max);
    lens.add(q.notes.length);
    assert.equal(q.target, q.notes[q.notes.length - 1]);
    for (const n of q.notes) assert.ok(isWhite(n) && n >= L.lo && n <= L.hi);
    for (let k = 1; k < q.notes.length; k++) {
      const d = Math.abs(q.notes[k] - q.notes[k - 1]);
      assert.ok(d > 0 && d <= 6, `liian iso hyppy ${d}`); // enintään kvartti (F–H tritonus)
    }
  }
  assert.equal(lens.size, L.max - L.min + 1);
});

test('melodiasanelun tarkistus nuotti kerrallaan', () => {
  const q = { kind: 'melody', notes: [60, 62, 64], target: 64 };
  assert.equal(melodyStep(q, 0, 60, false), 'more');
  assert.equal(melodyStep(q, 1, 64, false), 'wrong');
  assert.equal(melodyStep(q, 1, 74, false), 'wrong');
  assert.equal(melodyStep(q, 1, 74, true), 'more');
  assert.equal(melodyStep(q, 2, 64, false), 'done');
  assert.equal(describe(q), 'C D E');
  assert.equal(statKey(q), 'melodia, 3 nuottia');
});
