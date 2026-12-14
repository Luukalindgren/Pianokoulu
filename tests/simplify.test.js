import test from 'node:test';
import assert from 'node:assert/strict';
import { simplify, handOf, VERSIONS } from '../js/simplify.js';

// 4/4, 120 bpm (0,5 s / isku), kaksi tahtia. Oikea käsi: sointuja ja kuudestoistaosia, vasen: murtosointu.
function song() {
  const N = (m, b, bd, part) => ({ m, b, bd, part, v: 80, finger: 0, t: b * 0.5, d: bd * 0.5 });
  const notes = [
    N(64, 0, 1, 0), N(67, 0, 1, 0), N(72, 0, 1, 0), // C-sointu: melodia C5
    N(74, 1, 0.25, 0), N(76, 1.27, 0.25, 0), // epätarkka ajoitus kvantisoituu
    N(77, 2, 2, 0),
    N(48, 0, 0.5, 1), N(55, 0.5, 0.5, 1), N(52, 1, 0.5, 1), N(55, 1.5, 0.5, 1),
    N(43, 4, 4, 1), N(74, 4, 4, 0),
  ];
  return {
    id: 'x', title: 'Testi', notes, bpm: 120, timeSig: '4/4', sf: 0,
    parts: [{ name: 'RH', hand: 'R' }, { name: 'LH', hand: 'L' }],
    barsB: [0, 4], bars: [0, 2], tmap: [{ b: 0, t: 0, spb: 0.5 }], duration: 4,
  };
}

test('taso 0 palauttaa alkuperäisen', () => {
  const s = song();
  assert.equal(simplify(s, 0), s);
  assert.equal(VERSIONS[0].name, 'Alkuperäinen');
});

test('handOf: S jaetaan keski-C:n kohdalla, X jätetään pois', () => {
  const s = { parts: [{ hand: 'S' }, { hand: 'X' }] };
  assert.equal(handOf(s, { part: 0, m: 60 }), 'R');
  assert.equal(handOf(s, { part: 0, m: 59 }), 'L');
  assert.equal(handOf(s, { part: 1, m: 70 }), null);
});

test('Melodia + basso: ylin ääni oikeasta (rytmi 1/8), basso iskun alin sävel', () => {
  const s = simplify(song(), 1);
  assert.equal(s.id, 'x~1');
  assert.equal(s.baseId, 'x');
  const mel = s.notes.filter((n) => n.part === 0).map((n) => [n.m, n.b]);
  assert.deepEqual(mel, [[72, 0], [74, 1], [76, 1.5], [77, 2], [74, 4]]);
  // basso iskuittain: alimmat sävelet 48 (iskut 0–0.5) ja 52 (1–1.5)
  const bass = s.notes.filter((n) => n.part === 1).map((n) => [n.m, n.b, n.bd]);
  assert.deepEqual(bass, [[48, 0, 1], [52, 1, 1], [43, 4, 4]]);
  // kvantisoitu 1.27 → 1.5, ja edellinen nuotti katkaistaan siihen
  assert.equal(s.notes.find((n) => n.m === 74 && n.b === 1).bd, 0.5);
  // ajat lasketaan tempokartasta
  assert.equal(s.notes.find((n) => n.m === 77).t, 1);
  s.notes.forEach((n, i) => assert.equal(n.i, i));
  assert.deepEqual(s.parts.map((p) => p.hand), ['R', 'L']);
});

test('Kevyt basso: yksi bassosävel tahtia kohden koko tahdin mittaisena', () => {
  const s = simplify(song(), 2);
  const bass = s.notes.filter((n) => n.part === 1).map((n) => [n.m, n.b, n.bd]);
  assert.deepEqual(bass, [[48, 0, 4], [43, 4, 4]]);
  // rytmi neljäsosiin: 74@1 ja 76@1.27→1 yhdistyvät, ylin jää
  const mel = s.notes.filter((n) => n.part === 0).map((n) => n.m);
  assert.deepEqual(mel, [72, 76, 77, 74]);
});

test('Vain melodia: vasen käsi pois', () => {
  const s = simplify(song(), 3);
  assert.ok(s.notes.every((n) => n.part === 0));
  assert.equal(s.parts[1].hand, 'X');
  // kappaleen muut kentät säilyvät nuottikuvaa varten
  for (const k of ['barsB', 'tmap', 'sf', 'bars', 'timeSig']) assert.deepEqual(s[k], song()[k]);
});
