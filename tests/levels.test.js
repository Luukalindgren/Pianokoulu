import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, levelNotes, spelledName, midiOf, ledgerLines, keyAlter, customLevel, answerNames, statKey, keySigSteps, spelledFull } from '../js/levels.js';
import { dia } from '../js/music.js';

test('nimet kirjoitusasun mukaan', () => {
  assert.equal(spelledName(dia(60), 1), 'Cis');
  assert.equal(spelledName(dia(64), -1), 'Es');
  assert.equal(spelledName(dia(71), -1), 'B');
  assert.equal(spelledName(dia(71), 0), 'H');
  assert.equal(spelledName(dia(69), 1), 'Ais');
  assert.equal(midiOf(dia(71), -1), 70);
  assert.equal(midiOf(dia(60), -1), 59); // Ces
});

test('vanhat tasot: vain valkoiset koskettimet kuten ennen', () => {
  const n = levelNotes(PRESETS[0]);
  assert.deepEqual(n.map((x) => x.midi), [60, 62, 64, 65, 67]);
  assert.ok(n.every((x) => x.acc === null && x.alter === 0 && x.clef === 'G'));
  assert.equal(statKey(n[0]), 'G60');
});

test('ylennystaso sisältää mustat koskettimet ylennyksinä', () => {
  const n = levelNotes(PRESETS[6]);
  const black = n.filter((x) => x.alter);
  assert.ok(black.length > 0);
  assert.ok(black.every((x) => x.alter === 1 && x.acc === 1));
  assert.deepEqual([...new Set(black.map((x) => x.name))].sort(), ['Ais', 'Cis', 'Dis', 'Fis', 'Gis']);
  assert.ok(!n.some((x) => x.name === 'Eis' || x.name === 'His'));
});

test('alennustaso ja molemmat', () => {
  const f = levelNotes(PRESETS[7]).filter((x) => x.alter);
  assert.deepEqual([...new Set(f.map((x) => x.name))].sort(), ['As', 'B', 'Des', 'Es', 'Ges']);
  const both = levelNotes(PRESETS[8]);
  const m49 = both.filter((x) => x.midi === 49).map((x) => x.name).sort();
  assert.deepEqual(m49, ['Cis', 'Des']);
  assert.notEqual(statKey(both.find((x) => x.name === 'Cis')), statKey(both.find((x) => x.name === 'Des')));
});

test('sävellaji: etumerkit sävellajissa eivät tarvitse merkkiä', () => {
  const g = levelNotes({ pools: [['G', 60, 72]], keys: [1] });
  const fis = g.find((x) => x.midi === 66);
  assert.equal(fis.name, 'Fis');
  assert.equal(fis.acc, null);
  assert.ok(!g.some((x) => x.midi === 65), 'F ei kuulu G-duuriin');
  assert.equal(keyAlter(-2, 2), -1); // Es B-duurissa
  assert.equal(keyAlter(-2, 3), 0);
  const ces = levelNotes({ pools: [['G', 59, 61]], keys: [-7] }).map((x) => x.name);
  assert.ok(ces.includes('Ces'));
});

test('sävellajin etumerkkien paikat', () => {
  assert.deepEqual(keySigSteps(1, 'G'), [dia(77)]); // Fis ylimmällä viivalla
  assert.deepEqual(keySigSteps(-1, 'G'), [dia(71)]); // B keskiviivalla
  assert.deepEqual(keySigSteps(1, 'F'), [dia(53)]);
  assert.deepEqual(keySigSteps(0, 'G'), []);
});

test('apuviivat', () => {
  assert.equal(ledgerLines('G', dia(60)), 1);
  assert.equal(ledgerLines('G', dia(62)), 0);
  assert.equal(ledgerLines('G', dia(79)), 0);
  assert.equal(ledgerLines('G', dia(81)), 1);
  assert.equal(ledgerLines('G', dia(84)), 2);
  assert.equal(ledgerLines('G', dia(57)), 2);
  assert.equal(ledgerLines('F', dia(40)), 1);
});

test('oma taso: alue, apuviivat, etumerkit ja sävellaji', () => {
  const lv = customLevel({ clef: 'G', lo: 48, hi: 96, ledger: 1, acc: 'none', sf: 0 });
  const n = levelNotes(lv);
  assert.equal(Math.min(...n.map((x) => x.midi)), 59); // H3 roikkuu yhden apuviivan alla
  assert.equal(Math.max(...n.map((x) => x.midi)), 83);
  const g = customLevel({ clef: 'GF', lo: 40, hi: 84, ledger: 2, acc: 'flat', sf: 2 });
  assert.ok(g.grand);
  assert.equal(g.pools.length, 2);
  const gn = levelNotes(g);
  assert.ok(gn.some((x) => x.clef === 'F') && gn.some((x) => x.clef === 'G'));
  assert.ok(gn.every((x) => x.sf === 2));
  assert.ok(gn.some((x) => x.name === 'Es' && x.acc === -1));
  assert.ok(gn.some((x) => x.name === 'Fis' && x.acc === null));
  assert.match(g.sub, /D-duuri/);
  // ylin ja alin vaihdettu: korjataan
  assert.ok(levelNotes(customLevel({ clef: 'F', lo: 60, hi: 48, ledger: 4 })).length > 0);
});

test('vastausvaihtoehdot', () => {
  assert.deepEqual(answerNames(levelNotes(PRESETS[0])), ['C', 'D', 'E', 'F', 'G', 'A', 'H']);
  const a = answerNames(levelNotes(PRESETS[8]));
  assert.deepEqual(a.slice(0, 7), ['C', 'D', 'E', 'F', 'G', 'A', 'H']);
  assert.ok(a.includes('Cis') && a.includes('Des') && a.includes('B'));
  assert.equal(spelledFull({ name: 'B', step: dia(71) }), 'B4');
});
