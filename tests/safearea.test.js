import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fallbackInsets } from '../js/safearea.js';

const iphone15 = { iphone: true, envTop: 0, envBottom: 0, innerWidth: 393, screenWidth: 393, screenHeight: 852 };

test('MIDIWebin koko näytön tila iPhonella: varataan tilaa kameralle ja kotipalkille', () => {
  assert.deepEqual(fallbackInsets({ ...iphone15, innerHeight: 852 }), { top: 54, bottom: 20 });
});

test('ei arvausta, kun selain kertoo turva-alueet itse', () => {
  assert.deepEqual(fallbackInsets({ ...iphone15, innerHeight: 852, envTop: 59, envBottom: 34 }), { top: 0, bottom: 0 });
});

test('ei arvausta selaimen tavallisessa tilassa, vaakatilassa eikä muilla laitteilla', () => {
  assert.deepEqual(fallbackInsets({ ...iphone15, innerHeight: 700 }), { top: 0, bottom: 0 });
  assert.deepEqual(fallbackInsets({ ...iphone15, innerHeight: 393, innerWidth: 852 }), { top: 0, bottom: 0 });
  assert.deepEqual(fallbackInsets({ ...iphone15, iphone: false, innerHeight: 852 }), { top: 0, bottom: 0 });
  assert.deepEqual(fallbackInsets({ ...iphone15, screenHeight: 667, screenWidth: 375, innerWidth: 375, innerHeight: 667 }), { top: 0, bottom: 0 });
});
