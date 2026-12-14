import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LESSONS, taskScore, taskDone, pathState, nextTask, pathProgress, taskLabel, goalLabel } from '../js/path.js';
import { PATTERNS } from '../js/rhythm.js';
import { PRESETS } from '../js/levels.js';

test('polun viittaukset osoittavat olemassa oleviin tasoihin, kuvioihin ja kappaleisiin', () => {
  const levels = PRESETS.length;
  const songs = readFileSync(new URL('../js/songs.js', import.meta.url), 'utf8');
  const classics = readFileSync(new URL('../js/classics.js', import.meta.url), 'utf8');
  const ids = new Set(LESSONS.map((l) => l.id));
  assert.equal(ids.size, LESSONS.length, 'oppituntien tunnisteet ovat yksilöllisiä');
  for (const L of LESSONS) {
    assert.ok(L.text.length > 50 && L.tasks.length, L.id);
    for (const t of L.tasks) {
      if (t.kind === 'level') assert.ok(t.level >= 0 && t.level < levels, `${L.id}: taso ${t.level}`);
      else if (t.kind === 'rhythm') assert.ok(PATTERNS[t.pattern], `${L.id}: kuvio ${t.pattern}`);
      else if (t.kind === 'song') {
        const src = t.id.startsWith('k-') ? classics : songs;
        const key = t.id.startsWith('k-') ? `id: '${t.id.slice(2)}'` : `id: '${t.id}'`;
        assert.ok(src.includes(key), `${L.id}: kappale ${t.id}`);
      } else assert.fail('tuntematon tehtävä ' + t.kind);
    }
  }
});

test('tehtävän tulos luetaan ennätyksistä', () => {
  const data = {
    drillBest: { 0: 18 },
    rhythmBest: { 1: { score: 64, bpm: 80 } },
    songBest: { 'b-tuiki:wait': { acc: 88 }, 'b-tuiki:tempo': { acc: 93, tempo: 0.8 } },
  };
  assert.equal(taskScore({ kind: 'level', level: 0, goal: 15 }, data), 18);
  assert.equal(taskScore({ kind: 'level', level: 1, goal: 15 }, data), null);
  assert.equal(taskScore({ kind: 'rhythm', pattern: 1, goal: 70 }, data), 64);
  assert.equal(taskScore({ kind: 'song', id: 'b-tuiki', goal: 90 }, data), 93);
  assert.equal(taskDone({ kind: 'level', level: 0, goal: 15 }, data), true);
  assert.equal(taskDone({ kind: 'rhythm', pattern: 1, goal: 70 }, data), false);
  assert.equal(taskDone({ kind: 'song', id: 'b-oodi', goal: 90 }, {}), false);
});

const lessons = [
  { id: 'a', tasks: [{ kind: 'level', level: 0, goal: 10 }, { kind: 'level', level: 1, goal: 10 }] },
  { id: 'b', tasks: [{ kind: 'level', level: 2, goal: 10 }] },
  { id: 'c', tasks: [{ kind: 'level', level: 3, goal: 10 }] },
];

test('oppitunnit avautuvat järjestyksessä', () => {
  let st = pathState({}, {}, lessons);
  assert.deepEqual(st.map((s) => s.open), [true, false, false]);
  assert.deepEqual(nextTask(st), { lesson: 0, task: 0 });
  assert.equal(pathProgress(st), 0);
  st = pathState({ drillBest: { 0: 12 } }, {}, lessons);
  assert.deepEqual(nextTask(st), { lesson: 0, task: 1 });
  assert.equal(st[0].count, 1);
  st = pathState({ drillBest: { 0: 12, 1: 10 } }, {}, lessons);
  assert.deepEqual(st.map((s) => s.open), [true, true, false]);
  assert.deepEqual(nextTask(st), { lesson: 1, task: 0 });
  assert.equal(pathProgress(st), 0.5);
  // Myöhemmän oppitunnin tehtävä voi olla tehty, mutta oppitunti pysyy kiinni
  st = pathState({ drillBest: { 3: 99 } }, {}, lessons);
  assert.equal(st[2].complete, true);
  assert.equal(st[2].open, false);
  // Kaikki tehty
  st = pathState({ drillBest: { 0: 10, 1: 10, 2: 10, 3: 10 } }, {}, lessons);
  assert.equal(nextTask(st), null);
  assert.equal(pathProgress(st), 1);
});

test('oppitunnin voi merkitä osatuksi', () => {
  const st = pathState({}, { a: true }, lessons);
  assert.equal(st[0].complete, true);
  assert.equal(st[0].skipped, true);
  assert.equal(st[1].open, true);
  assert.deepEqual(nextTask(st), { lesson: 1, task: 0 });
  assert.equal(pathProgress(st), 0.5);
});

test('tehtävien kuvaukset', () => {
  assert.equal(taskLabel({ kind: 'level', level: 0 }, { level: ['1. G-avain'] }), 'Nuotinluku: 1. G-avain');
  assert.equal(taskLabel({ kind: 'rhythm', pattern: 2 }), 'Rytmi: kuvio 3');
  assert.equal(taskLabel({ kind: 'song', id: 'b-tuiki' }, { song: { 'b-tuiki': 'Tuiki' } }), 'Kappale: Tuiki');
  assert.equal(goalLabel({ kind: 'level', goal: 15 }), 'aikahaaste 15 oikein');
  assert.equal(goalLabel({ kind: 'song', goal: 90 }), 'tarkkuus 90 %');
});
