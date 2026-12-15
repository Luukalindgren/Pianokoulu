import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTheme } from '../js/themepick.js';

test('oletus on vaalea Pehmo', () => {
  assert.deepEqual(resolveTheme(null, null, true), { style: 'pehmo', mode: 'light', dark: false, attr: 'pehmo' });
});

test('Pehmon tumma tila ja Auto järjestelmän mukaan', () => {
  assert.equal(resolveTheme('pehmo', 'dark', false).dark, true);
  assert.equal(resolveTheme('pehmo', 'dark', false).attr, 'pehmo');
  assert.equal(resolveTheme('pehmo', 'auto', true).dark, true);
  assert.equal(resolveTheme('pehmo', 'auto', false).dark, false);
});

test('vanha tallennus (light/dark/auto) tarkoittaa klassista ilmettä', () => {
  assert.deepEqual(resolveTheme('dark', null, false), { style: 'classic', mode: 'dark', dark: true, attr: 'dark' });
  assert.deepEqual(resolveTheme('auto', null, true), { style: 'classic', mode: 'auto', dark: true, attr: 'dark' });
  assert.equal(resolveTheme('light', null, true).attr, 'light');
});

test('klassinen ilme tallennetulla tilalla', () => {
  assert.equal(resolveTheme('classic', 'dark', false).attr, 'dark');
  assert.equal(resolveTheme('classic', null, false).mode, 'auto');
});

test('tuntematon arvo palaa oletukseen', () => {
  assert.equal(resolveTheme('holo', 'violetti', false).attr, 'pehmo');
  assert.equal(resolveTheme('holo', 'violetti', false).mode, 'light');
});
