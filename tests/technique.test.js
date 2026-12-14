import { test } from 'node:test';
import assert from 'node:assert/strict';
import { techniqueSong, exerciseId, parseExerciseId, bestTempos, MAJOR_NAMES, BASE_BPM } from '../js/technique.js';
import { pc } from '../js/music.js';
import { scalePcs } from '../js/notation.js';

const fingersOf = (song, part) => song.notes.filter((n) => n.part === part).sort((a, b) => a.b - b.b).map((n) => n.finger).join('');
const pitchesOf = (song, part) => song.notes.filter((n) => n.part === part).sort((a, b) => a.b - b.b).map((n) => n.m);

test('tunniste edestakaisin', () => {
  const ex = { type: 'scale', mode: 'min', key: 9, hands: 'RL', octaves: 2 };
  assert.equal(exerciseId(ex), 't:scale:min:9:RL:2');
  assert.deepEqual(parseExerciseId(exerciseId(ex)), ex);
  assert.equal(parseExerciseId('t:scale:maj:12:R:1'), null);
  assert.equal(parseExerciseId('b-tuiki'), null);
  assert.equal(techniqueSong('x'), null);
  assert.equal(exerciseId({ type: 'cad', mode: 'maj', key: 0, hands: 'R', octaves: 2 }), 't:cad:maj:0:R:1');
});

test('C-duuriasteikko: sävelet ja vakiosormitukset', () => {
  const s = techniqueSong('t:scale:maj:0:RL:1');
  assert.deepEqual(pitchesOf(s, 0), [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]);
  assert.deepEqual(pitchesOf(s, 1), pitchesOf(s, 0).map((m) => m - 12));
  assert.equal(fingersOf(s, 0), '123123454321321');
  assert.equal(fingersOf(s, 1), '543213212312345');
  assert.equal(s.parts.map((p) => p.hand).join(), 'R,L');
  assert.equal(s.sf, 0);
  const two = techniqueSong('t:scale:maj:0:R:2');
  assert.equal(fingersOf(two, 0).slice(0, 15), '123123412312345');
  const twoL = techniqueSong('t:scale:maj:0:L:2');
  assert.equal(fingersOf(twoL, 0).slice(0, 15), '543213214321321');
  assert.equal(twoL.parts[0].hand, 'L');
});

test('kaikki asteikot: sävelet sävellajissa, etumerkit ja rakenne', () => {
  for (const mode of ['maj', 'min']) for (let key = 0; key < 12; key++) for (const oct of [1, 2]) {
    const s = techniqueSong(exerciseId({ type: 'scale', mode, key, hands: 'RL', octaves: oct }));
    const want = mode === 'maj' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 11];
    for (const part of [0, 1]) {
      const ms = pitchesOf(s, part);
      assert.equal(ms.length, 14 * oct + 1);
      assert.equal(pc(ms[0]), key);
      for (const m of ms) assert.ok(want.includes(pc(m - key)), `${MAJOR_NAMES[key]} ${mode}: ${m}`);
      const f = fingersOf(s, part);
      assert.equal(f.length, ms.length);
      assert.match(f, /^[1-5]+$/);
      // Peukalo ei koskaan mustalla koskettimella, paitsi kun sävellajin oma sormitus niin vaatii (ei tavallisissa)
      ms.forEach((m, i) => { if (f[i] === '1') assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pc(m)), `peukalo mustalla: ${MAJOR_NAMES[key]} ${mode} ${m}`); });
    }
    // Duurin etumerkit vastaavat sävellajia
    if (mode === 'maj') assert.equal(scalePcs(s.sf)[0], key);
    else assert.equal(scalePcs(s.sf)[0], (key + 3) % 12);
  }
});

test('murtosoinnut ja sormitukset', () => {
  const c = techniqueSong('t:arp:maj:0:RL:2');
  assert.deepEqual(pitchesOf(c, 0).slice(0, 7), [60, 64, 67, 72, 76, 79, 84]);
  assert.equal(fingersOf(c, 0).slice(0, 7), '1231235');
  assert.equal(fingersOf(c, 1).slice(0, 7), '5421421');
  const as = techniqueSong('t:arp:maj:8:R:1');
  assert.equal(fingersOf(as, 0), '4124214');
  const am = techniqueSong('t:arp:min:9:R:1');
  assert.deepEqual(pitchesOf(am, 0), [57, 60, 64, 69, 64, 60, 57]);
  for (const mode of ['maj', 'min']) for (let key = 0; key < 12; key++) {
    const s = techniqueSong(exerciseId({ type: 'arp', mode, key, hands: 'RL', octaves: 2 }));
    const allBlack = (mode === 'maj' && key === 6) || (mode === 'min' && key === 3); // Fis-duuri, es-molli: 1235
    for (const part of [0, 1]) {
      const ms = pitchesOf(s, part);
      assert.equal(ms.length, 13);
      ms.forEach((m, i) => { if (fingersOf(s, part)[i] === '1') assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pc(m)) || allBlack, `peukalo mustalla ${key} ${mode}`); });
    }
  }
});

test('kadenssi I–IV–V–I', () => {
  const s = techniqueSong('t:cad:maj:0:RL:1');
  const chords = [0, 2, 4, 6].map((b) => s.notes.filter((n) => n.b === b && n.part === 0).map((n) => n.m).sort((x, y) => x - y));
  assert.deepEqual(chords, [[60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]]);
  assert.deepEqual(pitchesOf(s, 1), [48, 53, 55, 48]);
  const am = techniqueSong('t:cad:min:9:R:1');
  const v = am.notes.filter((n) => n.b === 4).map((n) => n.m).sort((x, y) => x - y);
  assert.deepEqual(v, [56, 59, 64]); // E-duuri (harmoninen molli): Gis H E
});

test('kappale-olion kentät nuottikuvaa varten', () => {
  const s = techniqueSong('t:scale:maj:7:RL:2');
  for (const k of ['notes', 'parts', 'bars', 'barsB', 'tmap', 'sf', 'bpm', 'timeSig', 'duration']) assert.ok(s[k] !== undefined, k);
  assert.equal(s.bpm, BASE_BPM.scale);
  for (const n of s.notes) { assert.ok(n.bd > 0); assert.ok(Math.abs(n.t - n.b * s.tmap[0].spb) < 1e-9); }
  const end = Math.max(...s.notes.map((n) => n.b + n.bd));
  assert.equal(end % 4, 0);
  assert.equal(s.barsB[s.barsB.length - 1], end);
  assert.ok(s.title.startsWith('G-duuri asteikko'));
});

test('paras tempo sävellajeittain', () => {
  const best = { 't:scale:maj:2:R:1:tempo': { acc: 95, tempo: 1.25 }, 't:scale:maj:2:L:1:tempo': { acc: 99, tempo: 2 } };
  assert.deepEqual(bestTempos(best, { type: 'scale', mode: 'maj', hands: 'R', octaves: 1 }), { 2: { bpm: 90, acc: 95 } });
});

test('harmonisen mollin johtosävel kirjoitetaan oikein', async () => {
  const { spell, finnishName } = await import('../js/notation.js');
  const names = (id) => {
    const s = techniqueSong(id);
    return s.notes.filter((n) => n.part === 0).sort((a, b) => a.b - b.b).map((n) => finnishName(spell(n.m, s.sf, n.letter)));
  };
  assert.deepEqual(names('t:scale:min:6:R:1').slice(0, 8), ['Fis', 'Gis', 'A', 'H', 'Cis', 'D', 'Eis', 'Fis']);
  assert.deepEqual(names('t:scale:min:1:R:1').slice(0, 8), ['Cis', 'Dis', 'E', 'Fis', 'Gis', 'A', 'His', 'Cis']);
  assert.deepEqual(names('t:scale:maj:1:R:1').slice(0, 8), ['Des', 'Es', 'F', 'Ges', 'As', 'B', 'C', 'Des']);
  assert.deepEqual(names('t:arp:min:3:R:1').slice(0, 4), ['Es', 'Ges', 'B', 'Es']);
  assert.deepEqual(names('t:cad:min:6:R:1').slice(6, 9), ['Eis', 'Gis', 'Cis']); // V-sointu
  // gis-mollin Fisis (kaksoisylennys) jää F-kirjaimen ulkopuolelle: ilman vihjettä kirjoitetaan G
  assert.equal(names('t:scale:min:8:R:1')[6], 'G');
});
