import { test } from 'node:test';
import assert from 'node:assert/strict';
import { name, fullName, octave, isWhite, dia, diaOf, parseNoteName, naturals, BOTTOM_DIA, freq } from '../js/music.js';

test('suomalaiset nuottinimet', () => {
  assert.equal(name(60), 'C');
  assert.equal(name(71), 'H'); // englannin B
  assert.equal(name(70), 'B'); // englannin B♭
  assert.equal(name(61), 'Cis');
  assert.equal(name(66), 'Fis');
  assert.equal(fullName(60), 'keski-C (C4)');
  assert.equal(fullName(69), 'A4');
});

test('oktaavit ja koskettimet', () => {
  assert.equal(octave(60), 4);
  assert.equal(octave(59), 3);
  assert.ok(isWhite(64));
  assert.ok(!isWhite(63));
  assert.deepEqual(naturals(60, 67), [60, 62, 64, 65, 67]);
});

test('diatoninen sijainti', () => {
  assert.equal(dia(62) - dia(60), 1);
  assert.equal(dia(72) - dia(60), 7);
  // musta kosketin piirretään alemman valkoisen kohdalle
  assert.equal(diaOf(61), dia(60));
  assert.equal(diaOf(70), dia(69));
});

test('viivastojen alimmat viivat', () => {
  assert.equal(BOTTOM_DIA.G, dia(64)); // E4
  assert.equal(BOTTOM_DIA.F, dia(43)); // G2
  // G-avaimen ylin viiva on F5 (8 askelta alimmasta)
  assert.equal(dia(77) - BOTTOM_DIA.G, 8);
  // F-avaimen ylin viiva on A3
  assert.equal(dia(57) - BOTTOM_DIA.F, 8);
});

test('nuottinimen jäsennys', () => {
  assert.equal(parseNoteName('C4'), 60);
  assert.equal(parseNoteName('A4'), 69);
  assert.equal(parseNoteName('F#3'), 54);
  assert.equal(parseNoteName('Bb2'), 46);
  assert.throws(() => parseNoteName('X9'));
});

test('taajuus', () => {
  assert.equal(freq(69), 440);
  assert.ok(Math.abs(freq(60) - 261.6256) < 0.001);
});
