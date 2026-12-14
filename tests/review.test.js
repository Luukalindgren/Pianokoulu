import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, daysBetween, applyResult, sync, dueSongs, repertoire, dueText, emptyState, INTERVALS } from '../js/review.js';

const run = (d, acc, extra = {}) => ({ id: 'b-tuiki', title: 'Tuiki', mode: 'wait', acc, tempo: 1, d, part: '', ...extra });

test('päivämäärälaskut', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(daysBetween('2026-12-14', '2027-01-13'), 30);
  assert.equal(daysBetween('2026-12-14', '2026-12-13'), -1);
});

test('kappale tulee ohjelmistoon ensimmäisestä hyvästä läpisoitosta', () => {
  assert.equal(applyResult(undefined, run('2026-12-01', 80)), undefined);
  const e = applyResult(undefined, run('2026-12-01', 95));
  assert.deepEqual(e, { title: 'Tuiki', stage: 0, due: '2026-12-02', last: '2026-12-01', learned: '2026-12-01' });
});

test('osakohdan silmukka, kuuntelu ja hidas tempo eivät kasvata väliä', () => {
  assert.equal(applyResult(undefined, run('2026-12-01', 100, { part: '1–4' })), undefined);
  assert.equal(applyResult(undefined, run('2026-12-01', 100, { mode: 'listen' })), undefined);
  assert.equal(applyResult(undefined, run('2026-12-01', 100, { mode: 'tempo', tempo: 0.5 })), undefined);
  assert.ok(applyResult(undefined, run('2026-12-01', 100, { mode: 'tempo', tempo: 0.8 })));
});

test('väli kasvaa 1, 3, 7, 14, 30, 60 päivään', () => {
  let e = applyResult(undefined, run('2026-01-01', 95));
  const dues = [e.due];
  for (let k = 0; k < 7; k++) { e = applyResult(e, run(e.due, 92)); dues.push(e.due); }
  assert.deepEqual(dues.map((d, i) => (i ? daysBetween(dues[i - 1], d) : 1)), [1, 3, 7, 14, 30, 60, 60, 60]);
  assert.equal(e.stage, INTERVALS.length - 1);
});

test('ennen kertauspäivää soitettu ei kasvata väliä, heikko palauttaa alkuun', () => {
  let e = applyResult(undefined, run('2026-01-01', 95));
  e = applyResult(e, run('2026-01-02', 95)); // stage 1, due 01-05
  const same = applyResult(e, run('2026-01-03', 100));
  assert.equal(same.stage, 1);
  assert.equal(same.due, '2026-01-05');
  assert.equal(same.last, '2026-01-03');
  const mid = applyResult(e, run('2026-01-05', 80));
  assert.equal(mid.stage, 1);
  assert.equal(mid.due, '2026-01-05');
  const weak = applyResult(e, run('2026-01-05', 50));
  assert.equal(weak.stage, 0);
  assert.equal(weak.due, '2026-01-06');
});

test('synkronointi käsittelee vain uudet merkinnät, myös kun lokia karsitaan', () => {
  const log = [run('2026-01-01', 95), run('2026-01-01', 60)];
  let st = sync(emptyState(), log);
  assert.equal(st.songs['b-tuiki'].stage, 0);
  assert.deepEqual(st.cursor, { d: '2026-01-01', n: 2 });
  // Sama loki uudelleen ei muuta mitään
  assert.deepEqual(sync(st, log), st);
  // Uusi merkintä samalle päivälle ja seuraavalle
  st = sync(st, [...log, run('2026-01-01', 99, { id: 'b-oodi', title: 'Oodi' }), run('2026-01-02', 95)]);
  assert.equal(st.songs['b-oodi'].due, '2026-01-02');
  assert.equal(st.songs['b-tuiki'].stage, 1);
  assert.deepEqual(st.cursor, { d: '2026-01-02', n: 1 });
  // Vanhemmat päivät karsittu kokonaan: uusi päivä käsitellään silti
  const st2 = sync(st, [run('2026-01-02', 95), run('2026-01-05', 95)]);
  assert.equal(st2.songs['b-tuiki'].stage, 2);
  assert.equal(st2.songs['b-tuiki'].due, '2026-01-12');
});

test('tänään kerrattavat ja ohjelmisto', () => {
  const st = { songs: {
    a: { title: 'Aa', stage: 0, due: '2026-01-05', last: '2026-01-04' },
    b: { title: 'Bee', stage: 2, due: '2026-01-02', last: '2026-01-01' },
    c: { title: 'Cee', stage: 3, due: '2026-01-20', last: '2026-01-04' },
    gone: { title: 'Poistettu', stage: 0, due: '2026-01-01', last: '2026-01-01' },
  }, cursor: { d: '', n: 0 } };
  const exists = (id) => id !== 'gone';
  assert.deepEqual(dueSongs(st, '2026-01-05', exists).map((s) => [s.id, s.late]), [['b', 3], ['a', 0]]);
  assert.deepEqual(repertoire(st, exists).map((s) => s.id), ['b', 'a', 'c']);
});

test('kertauspäivän kuvaus', () => {
  assert.equal(dueText('2026-01-05', '2026-01-05'), 'tänään');
  assert.equal(dueText('2026-01-06', '2026-01-05'), 'huomenna');
  assert.equal(dueText('2026-01-04', '2026-01-05'), 'päivän myöhässä');
  assert.equal(dueText('2026-01-01', '2026-01-05'), '4 päivää myöhässä');
  assert.equal(dueText('2026-01-08', '2026-01-05'), '3 päivän päästä');
  assert.equal(dueText('2026-02-10', '2026-01-05'), '10.2.');
});
