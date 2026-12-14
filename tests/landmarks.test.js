import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestLandmark, landmarkHint, showLandmark, AUTO_HINT_MS } from '../js/landmarks.js';
import { dia } from '../js/music.js';

test('lähin maamerkki G-avaimella', () => {
  assert.equal(nearestLandmark('G', dia(69)).landmark.short, 'G4'); // A4: G:stä 1 ylös
  assert.equal(nearestLandmark('G', dia(69)).diff, 1);
  assert.equal(nearestLandmark('G', dia(62)).landmark.short, 'C4'); // D4
  assert.equal(nearestLandmark('G', dia(74)).landmark.short, 'C5'); // E5
  assert.equal(nearestLandmark('G', dia(81)).landmark.short, 'F5'); // A5
  assert.equal(nearestLandmark('G', dia(83)).landmark.short, 'C6'); // H5
});

test('lähin maamerkki F-avaimella ei käytä G-avaimen maamerkkejä', () => {
  assert.equal(nearestLandmark('F', dia(55)).landmark.short, 'F3'); // G3
  assert.equal(nearestLandmark('F', dia(57)).landmark.short, 'C4'); // A3: keski-C 2 alas, F3 3 ylös
  assert.equal(nearestLandmark('F', dia(57)).diff, -2);
  assert.equal(nearestLandmark('F', dia(40)).landmark.short, 'G2'); // E2
  assert.equal(nearestLandmark('F', dia(38)).landmark.short, 'C2'); // D2
});

test('tasapelissä tutumpi maamerkki voittaa', () => {
  // E4 on 2 askelta keski-C:stä ja 2 G4:stä: keski-C ensin.
  assert.equal(nearestLandmark('G', dia(64)).landmark.short, 'C4');
});

test('vihjeteksti', () => {
  assert.equal(landmarkHint('G', dia(64)), 'Maamerkki C4 (keski-C): 2 askelta ylöspäin.');
  assert.equal(landmarkHint('F', dia(52)), 'Maamerkki F3 (F-avaimen F): 1 askel alaspäin.');
  assert.equal(landmarkHint('G', dia(60)), 'Maamerkki C4 (keski-C): tämä on se.');
  // ylennetty nuotti luetaan kirjoitetun askeleen mukaan (Fis4 = F4:n paikka)
  assert.match(landmarkHint('G', dia(65)), /G4.*1 askel alaspäin/);
});

test('milloin maamerkki näytetään', () => {
  assert.equal(showLandmark('off', 99999, true), false);
  assert.equal(showLandmark('name', 99999, true), false);
  assert.equal(showLandmark('landmark', 0, false), true);
  assert.equal(showLandmark('auto', 100, false), false);
  assert.equal(showLandmark('auto', AUTO_HINT_MS, false), true);
  assert.equal(showLandmark('auto', 100, true), true);
});
