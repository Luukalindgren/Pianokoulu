import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChordSymbol, chordSymbol, transposeSymbol, parseProgression, recognizeChord, matchesSymbol, judgeBars } from '../js/chords.js';

test('sointumerkin jäsennys', () => {
  assert.deepEqual(parseChordSymbol('C').pcs, [0, 4, 7]);
  assert.deepEqual(parseChordSymbol('Am').pcs, [9, 0, 4]);
  assert.deepEqual(parseChordSymbol('G7').pcs, [7, 11, 2, 5]);
  assert.deepEqual(parseChordSymbol('Fmaj7').pcs, [5, 9, 0, 4]);
  assert.deepEqual(parseChordSymbol('Dsus4').pcs, [2, 7, 9]);
  assert.deepEqual(parseChordSymbol('H°').pcs, [11, 2, 5]);
  assert.equal(parseChordSymbol('B').root, 10); // suomalainen B = englannin Bb
  assert.equal(parseChordSymbol('Bb').root, 10);
  assert.equal(parseChordSymbol('H').root, 11);
  assert.equal(parseChordSymbol('Fis').root, 6);
  assert.equal(parseChordSymbol('F#m').symbol, 'Fism');
  assert.equal(parseChordSymbol('Es').root, 3);
  assert.equal(parseChordSymbol('Asm').root, 8);
  assert.equal(parseChordSymbol('Ebmaj7').symbol, 'Esmaj7');
  const slash = parseChordSymbol('C/E');
  assert.equal(slash.bass, 4);
  assert.equal(slash.symbol, 'C/E');
  assert.deepEqual(parseChordSymbol('D/Fis').pcs, [2, 6, 9]);
  assert.deepEqual(parseChordSymbol('C/B').pcs, [0, 4, 7, 10]); // vieras basso lisätään
  for (const bad of ['', 'X', 'Cx', 'Ds', 'C/', 'C/Q', 'mC']) assert.equal(parseChordSymbol(bad), null, bad);
});

test('nimet ja transponointi', () => {
  assert.equal(chordSymbol(1, 'm'), 'Desm');
  assert.equal(transposeSymbol('C', 2), 'D');
  assert.equal(transposeSymbol('Am7', 3), 'Cm7');
  assert.equal(transposeSymbol('G7/H', 5), 'C7/E');
  assert.equal(transposeSymbol('?', 1), null);
});

test('sointukierron jäsennys', () => {
  assert.deepEqual(parseProgression('C G Am F'), { chords: ['C', 'G', 'Am', 'F'], bad: [] });
  assert.deepEqual(parseProgression('C | G7, xx  Bb'), { chords: ['C', 'G7', 'B'], bad: ['xx'] });
});

test('soinnun tunnistus oktaavista riippumatta', () => {
  assert.equal(recognizeChord([60, 64, 67]), 'C');
  assert.equal(recognizeChord([48, 76, 67, 72]), 'C');
  assert.equal(recognizeChord([64, 67, 72]), 'C/E');
  assert.equal(recognizeChord([57, 60, 64]), 'Am');
  assert.equal(recognizeChord([55, 59, 62, 65]), 'G7');
  assert.equal(recognizeChord([53, 57, 60, 64]), 'Fmaj7');
  assert.equal(recognizeChord([60, 62]), null);
  assert.equal(recognizeChord([]), null);
});

test('soitto vastaa sointumerkkiä', () => {
  assert.ok(matchesSymbol('Am', [45, 60, 64, 69]));
  assert.ok(matchesSymbol('C/E', [52, 60, 67]));
  assert.ok(!matchesSymbol('Am', [57, 60]));
  assert.ok(!matchesSymbol('Am', [57, 60, 64, 67]));
  assert.ok(!matchesSymbol('Am', []));
});

test('arviointi tahdeittain', () => {
  const chords = ['C', 'G', 'Am', 'F'];
  const ev = [
    { t: 1000, m: 60 }, { t: 1010, m: 64 }, { t: 1020, m: 67 }, // C
    { t: 2900, m: 55 }, { t: 2910, m: 59 }, { t: 3500, m: 62 }, // G, aloitettu vähän etuajassa
    { t: 5000, m: 57 }, { t: 5100, m: 60 },                       // Am ilman E:tä
    { t: 7000, m: 53 }, { t: 7000, m: 57 }, { t: 7000, m: 60 }, { t: 7100, m: 62 }, // F + vieras D
  ];
  const r = judgeBars(chords, ev, 1000, 2000);
  assert.deepEqual(r.map((x) => x.ok), [true, true, false, false]);
  assert.deepEqual(r[2].missing, [4]);
  assert.deepEqual(r[3].extra, [2]);
  assert.deepEqual(r[1].played, [55, 59, 62]);
});
