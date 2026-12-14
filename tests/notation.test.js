import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateKey, spell, finnishName, keyName, keyAccidentals, pickValue, restsFor, layoutStaff, beatToSec, scalePcs, detectChords, chordLabels, fitLabels } from '../js/notation.js';

const n = (m, b, bd) => ({ m, b, bd, ref: { m } });

test('sävellajien nimet', () => {
  assert.equal(keyName(0), 'C-duuri');
  assert.equal(keyName(1), 'G-duuri');
  assert.equal(keyName(-1), 'F-duuri');
  assert.equal(keyName(-2), 'B-duuri'); // englannin B♭
  assert.equal(keyName(-3), 'Es-duuri');
  assert.equal(keyName(2), 'D-duuri');
  assert.deepEqual(scalePcs(1), [7, 9, 11, 0, 2, 4, 6]);
});

test('etumerkit kirjaimittain', () => {
  assert.deepEqual(keyAccidentals(2), [1, 0, 0, 1, 0, 0, 0]); // Fis, Cis
  assert.deepEqual(keyAccidentals(-1), [0, 0, 0, 0, 0, 0, -1]); // B
});

test('sävellajin arvaus', () => {
  const gMajor = [67, 69, 71, 72, 74, 76, 78, 79, 74, 71, 67].map((m, i) => n(m, i, 1));
  assert.equal(estimateKey(gMajor), 1);
  const fMajor = [65, 67, 69, 70, 72, 74, 76, 77, 72, 69, 65].map((m, i) => n(m, i, 1));
  assert.equal(estimateKey(fMajor), -1);
  const cMajor = [60, 62, 64, 65, 67, 69, 71, 72].map((m, i) => n(m, i, 1));
  assert.equal(estimateKey(cMajor), 0);
});

test('kirjoitusasu ja suomalaiset nimet', () => {
  assert.equal(finnishName(spell(70, 0)), 'Ais'); // C-duurissa ylennyksenä
  assert.equal(finnishName(spell(70, -1)), 'B'); // F-duurissa B
  assert.equal(finnishName(spell(63, -3)), 'Es');
  assert.equal(finnishName(spell(66, 1)), 'Fis');
  assert.equal(finnishName(spell(65, 1)), 'F'); // G-duurissa palautettu F
  assert.equal(finnishName(spell(71, 0)), 'H');
  assert.equal(spell(70, -1).dia, spell(71, 0).dia); // B ja H samalla askeleella
  assert.equal(spell(61, 0).dia, spell(60, 0).dia); // Cis C:n kohdalla
  assert.equal(spell(61, -2).dia, spell(62, 0).dia); // Des D:n kohdalla
});

test('nuottiarvot ja tauot', () => {
  assert.deepEqual(pickValue(1), { len: 1, value: 4, dots: 0 });
  assert.deepEqual(pickValue(1.5), { len: 1.5, value: 4, dots: 1 });
  assert.deepEqual(pickValue(3.9), { len: 3, value: 2, dots: 1 });
  assert.deepEqual(pickValue(0.1), { len: 0.25, value: 16, dots: 0 });
  assert.deepEqual(restsFor(0, 4).map((r) => r.value), [1]);
  assert.deepEqual(restsFor(1, 3).map((r) => r.value), [2, 4]);
  // iskun keskeltä alkava tauko pilkotaan iskun rajaan
  assert.deepEqual(restsFor(0.5, 1.5).map((r) => r.value), [8, 4]);
});

test('tahdin asettelu: nuotit, tauot ja kokotahdin tauko', () => {
  const ev = layoutStaff([n(60, 0, 1), n(62, 1, 1), n(64, 2, 2)], [0, 4, 8], { bottomDia: 30 });
  assert.deepEqual(ev.map((e) => [e.type, e.b, e.value]), [['chord', 0, 4], ['chord', 1, 4], ['chord', 2, 2], ['rest', 4, 1]]);
  assert.ok(ev[3].wholeBar);
});

test('tahdin asettelu: aukko täytetään tauolla ja sointu yhdistetään', () => {
  const ev = layoutStaff([n(60, 0, 1), n(64, 0, 1), n(67, 2, 1)], [0, 4], { bottomDia: 30 });
  assert.deepEqual(ev.map((e) => [e.type, e.b, e.value]), [['chord', 0, 4], ['rest', 1, 4], ['chord', 2, 4], ['rest', 3, 4]]);
  assert.equal(ev[0].notes.length, 2);
});

test('pitkä nuotti lyhenee seuraavaan alkuun asti', () => {
  const ev = layoutStaff([n(60, 0, 4), n(62, 2, 2)], [0, 4], { bottomDia: 30 });
  assert.deepEqual(ev.map((e) => [e.b, e.value]), [[0, 2], [2, 2]]);
});

test('kvantisointi pyöristää epätarkat soitot', () => {
  const ev = layoutStaff([n(60, 0.02, 0.97), n(62, 0.98, 1.01)], [0, 2], { bottomDia: 30 });
  assert.deepEqual(ev.map((e) => [e.b, e.value]), [[0, 4], [1, 4]]);
});

test('tahdin sisäiset etumerkit', () => {
  // Fis, Fis, F, F seuraavassa tahdissa (C-duuri)
  const ev = layoutStaff([n(66, 0, 1), n(66, 1, 1), n(65, 2, 1), n(65, 4, 1)], [0, 4, 8], { bottomDia: 30 });
  const shown = ev.filter((e) => e.type === 'chord').map((e) => [e.notes[0].acc, e.notes[0].showAcc]);
  assert.deepEqual(shown, [[1, true], [1, false], [0, true], [0, false]]);
  // G-duurissa Fis ei tarvitse merkkiä
  const g = layoutStaff([n(66, 0, 1)], [0, 4], { sf: 1, bottomDia: 30 });
  assert.equal(g[0].notes[0].showAcc, false);
});

test('palkitus iskuittain', () => {
  const eighths = [0, 0.5, 1, 1.5].map((b) => n(72, b, 0.5));
  const ev = layoutStaff(eighths, [0, 2], { bottomDia: 30 });
  assert.equal(ev[0].beam, ev[1].beam);
  assert.equal(ev[2].beam, ev[3].beam);
  assert.notEqual(ev[0].beam, ev[2].beam);
  // korkeat nuotit: varret alas
  assert.equal(ev[0].stemUp, false);
});

test('iskut sekunneiksi tempomuutoksen yli', () => {
  const tmap = [{ b: 0, t: 0, spb: 0.5 }, { b: 4, t: 2, spb: 1 }];
  assert.equal(beatToSec(tmap, 2), 1);
  assert.equal(beatToSec(tmap, 6), 4);
});

test('sointumerkit: tunnistus tahdeittain ja puolikkaittain', () => {
  const notes = [
    ...[48, 52, 55].map((m) => n(m, 0, 4)), // C
    ...[57, 60, 64].map((m) => n(m, 4, 2)), ...[55, 59, 62].map((m) => n(m, 6, 2)), // Am | G
    ...[60, 62, 64, 65].map((m, i) => n(m, 8 + i, 1)), // melodia, ei sointu
  ];
  assert.deepEqual(detectChords(notes, [0, 4, 8, 12]), [
    { b: 0, symbol: 'C' }, { b: 4, symbol: 'Am' }, { b: 6, symbol: 'G' },
  ]);
});

test('sointumerkit: kappaleen omat ensin, toistot pois', () => {
  const song = { notes: [n(60, 0, 4), n(64, 0, 4), n(67, 0, 4)], barsB: [0, 4, 8, 12], chords: [{ b: 4, symbol: 'G' }, { b: 0, symbol: 'C' }, { b: 8, symbol: 'G' }] };
  assert.deepEqual(chordLabels(song), [{ b: 0, symbol: 'C' }, { b: 4, symbol: 'G' }]);
  assert.deepEqual(chordLabels({ ...song, chords: undefined }), [{ b: 0, symbol: 'C' }]);
  assert.deepEqual(chordLabels({ ...song, chords: [] }, { detect: false }), []);
});

test('sointumerkit: päällekkäiset tekstit jätetään pois', () => {
  assert.deepEqual(fitLabels([{ x: 0, w: 20 }, { x: 22, w: 10 }, { x: 30, w: 10 }, { x: 60, w: 5 }], 4), [0, 2, 3]);
});
