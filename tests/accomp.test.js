import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROGRESSIONS, KEYS, transposeAll, accompId, parseAccompId, accompSong, barPattern, guessSf } from '../js/accomp.js';
import { parseChordSymbol, recognizeChord } from '../js/chords.js';
import { pc } from '../js/music.js';

const partNotes = (s, part) => s.notes.filter((n) => n.part === part);

test('valmiit kierrot ovat kelvollisia ja siirtyvät', () => {
  for (const p of PROGRESSIONS) for (const k of KEYS) for (const c of transposeAll(p.chords, k.shift)) assert.ok(parseChordSymbol(c), `${p.id} ${k.name} ${c}`);
  assert.deepEqual(transposeAll(['C', 'G', 'Am', 'F'], 7), ['G', 'D', 'Em', 'C']);
  assert.deepEqual(transposeAll(['C', 'G', 'Am', 'F'], 10), ['B', 'F', 'Gm', 'Es']);
});

test('tunniste edestakaisin', () => {
  const a = { pattern: 'alberti', hands: 'L', bpm: 80, chords: ['C', 'G7', 'Am', 'F/A'] };
  assert.equal(accompId(a), 'c:alberti:L:80:C-G7-Am-F/A');
  assert.deepEqual(parseAccompId(accompId(a)), a);
  assert.equal(parseAccompId('c:alberti:L:80:C-Xx'), null);
  assert.equal(parseAccompId('c:outo:L:80:C'), null);
  assert.equal(accompSong('t:scale'), null);
});

test('kuviot: rytmi ja sormitus', () => {
  const tri = [48, 52, 55];
  assert.deepEqual(barPattern('block', tri, 'L'), [{ m: tri, b: 0, bd: 4, f: [5, 3, 1] }]);
  assert.equal(barPattern('half', tri, 'R').length, 2);
  const br = barPattern('broken', tri, 'L');
  assert.deepEqual(br.map((e) => e.m[0]), [48, 52, 55, 52]);
  assert.deepEqual(br.map((e) => e.f[0]), [5, 3, 1, 3]);
  const al = barPattern('alberti', tri, 'L');
  assert.deepEqual(al.map((e) => e.m[0]), [48, 55, 52, 55, 48, 55, 52, 55]);
  assert.deepEqual(al.map((e) => e.f[0]).slice(0, 4), [5, 1, 3, 1]);
  assert.ok(al.every((e) => e.bd === 0.5));
  const sev = barPattern('broken', [55, 59, 62, 65], 'R');
  assert.deepEqual(sev.map((e) => e.m[0]), [55, 59, 62, 65]);
  assert.deepEqual(sev.map((e) => e.f[0]), [1, 2, 3, 5]);
});

test('säestys kappale-olioksi: soinnut tunnistuvat tahdeittain', () => {
  for (const pattern of ['block', 'half', 'broken', 'alberti']) {
    const chords = ['C', 'G', 'Am', 'F'];
    const s = accompSong({ pattern, hands: 'L', bpm: 90, chords });
    assert.equal(s.parts.length, 1);
    assert.equal(s.parts[0].hand, 'L');
    assert.deepEqual(s.barsB, [0, 4, 8, 12, 16]);
    chords.forEach((c, bar) => {
      const ms = s.notes.filter((n) => n.b >= bar * 4 && n.b < bar * 4 + 4).map((n) => n.m);
      assert.equal(recognizeChord(ms), c, `${pattern} tahti ${bar + 1}`);
      for (const m of ms) assert.ok(m >= 48 && m < 60 + 12);
    });
    for (const n of s.notes) { assert.ok(n.finger >= 1 && n.finger <= 5); assert.ok(Math.abs(n.t - n.b * (60 / 90)) < 1e-9); }
    assert.equal(s.sf, 0); // C-duuri
  }
});

test('molemmat kädet: oikealla kuvio, vasemmalla basso', () => {
  const s = accompSong({ pattern: 'half', hands: 'RL', bpm: 80, chords: ['C/E', 'G7'] });
  assert.deepEqual(s.parts.map((p) => p.hand), ['R', 'L']);
  assert.deepEqual(partNotes(s, 1).map((n) => n.m), [40, 43]); // E2, G2
  const r1 = partNotes(s, 0).filter((n) => n.b === 0).map((n) => n.m);
  assert.deepEqual(r1, [60, 64, 67]);
  assert.deepEqual(partNotes(s, 0).filter((n) => n.b === 4).map((n) => pc(n.m)).sort((a, b) => a - b), [2, 5, 7, 11]);
});

test('kauttaviivasointu yhdellä kädellä: basso alimmaisena', () => {
  const s = accompSong({ pattern: 'block', hands: 'L', bpm: 80, chords: ['C/E'] });
  const ms = s.notes.map((n) => n.m);
  assert.equal(pc(Math.min(...ms)), 4);
  assert.equal(recognizeChord(ms), 'C/E');
});

test('etumerkit kierron ensimmäisestä soinnusta', () => {
  assert.equal(guessSf(['C7', 'F7']), 0);
  assert.equal(guessSf(['Am', 'F']), 0);
  assert.equal(guessSf(['G', 'D']), 1);
  assert.equal(guessSf(['B', 'F']), -2);
  assert.equal(guessSf(['Em7', 'A7']), 1);
  assert.equal(guessSf(['Fmaj7']), -1);
});

test('säestyskuvion sointumerkit tahtien alkuun', () => {
  const s = accompSong({ pattern: 'block', hands: 'L', bpm: 80, chords: ['C', 'G7', 'Am', 'F/A'] });
  assert.deepEqual(s.chords, [{ b: 0, symbol: 'C' }, { b: 4, symbol: 'G7' }, { b: 8, symbol: 'Am' }, { b: 12, symbol: 'F/A' }]);
});
