import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyboardHidden, KB_MODES } from '../js/kbvisible.js';

test('automaattinen: piilossa vain kun MIDI on kytketty', () => {
  assert.equal(keyboardHidden({ pref: 'auto', connected: true }), true);
  assert.equal(keyboardHidden({ pref: 'auto', connected: false }), false);
  assert.equal(keyboardHidden({}), false);
  assert.equal(keyboardHidden(), false);
});

test('aina näkyvissä ja aina piilossa eivät välitä MIDIstä', () => {
  assert.equal(keyboardHidden({ pref: 'show', connected: true }), false);
  assert.equal(keyboardHidden({ pref: 'hide', connected: false }), true);
});

test('tilapäinen ohitus voittaa asetuksen', () => {
  assert.equal(keyboardHidden({ pref: 'auto', connected: true, override: false }), false);
  assert.equal(keyboardHidden({ pref: 'show', connected: false, override: true }), true);
  assert.equal(keyboardHidden({ pref: 'hide', override: null }), true);
});

test('tuntematon asetus toimii kuin automaattinen', () => {
  assert.equal(keyboardHidden({ pref: 'outo', connected: true }), true);
  assert.deepEqual(Object.keys(KB_MODES), ['auto', 'show', 'hide']);
});
