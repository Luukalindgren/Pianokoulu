import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { SAMPLE_NOTES, sampleFile, nearestSample, loadOrder, velocityShape } from '../js/samples.js';

test('näytteiden nimet', () => {
  assert.equal(SAMPLE_NOTES.length, 30);
  assert.equal(sampleFile(21), 'A0.mp3');
  assert.equal(sampleFile(60), 'C4.mp3');
  assert.equal(sampleFile(63), 'Ds4.mp3');
  assert.equal(sampleFile(66), 'Fs4.mp3');
  assert.equal(sampleFile(108), 'C8.mp3');
  assert.throws(() => sampleFile(61));
});

test('jokaiselle näytteelle on tiedosto', () => {
  const files = new Set(readdirSync(new URL('../audio/piano/', import.meta.url)));
  for (const m of SAMPLE_NOTES) assert.ok(files.has(sampleFile(m)), sampleFile(m));
});

test('lähin näyte ja toistonopeus', () => {
  assert.deepEqual(nearestSample(60), { midi: 60, file: 'C4.mp3', rate: 1 });
  const cis = nearestSample(61);
  assert.equal(cis.midi, 60);
  assert.ok(Math.abs(cis.rate - Math.pow(2, 1 / 12)) < 1e-9);
  const d = nearestSample(62);
  assert.equal(d.midi, 63);
  assert.ok(d.rate < 1);
  // Koskettimiston ulkopuolella käytetään reunimmaista näytettä
  assert.equal(nearestSample(10).midi, 21);
  assert.equal(nearestSample(120).midi, 108);
  for (let m = 21; m <= 108; m++) assert.ok(Math.abs(nearestSample(m).midi - m) <= 1);
});

test('latausjärjestys alkaa keski-C:stä', () => {
  const o = loadOrder();
  assert.equal(o[0], 60);
  assert.equal(o.length, SAMPLE_NOTES.length);
  assert.deepEqual([...o].sort((a, b) => a - b), SAMPLE_NOTES);
});

test('voimakkuus vaikuttaa äänenvoimakkuuteen ja sävyyn', () => {
  const soft = velocityShape(30), loud = velocityShape(120);
  assert.ok(soft.gain < loud.gain);
  assert.ok(soft.cutoff < loud.cutoff);
  assert.ok(velocityShape(0).gain > 0);
  assert.ok(velocityShape(500).gain <= 0.8);
});
