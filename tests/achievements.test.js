import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeGoal, weekStart, weekProgress, streakDays, longestStreak, anyWeekDone, allFast, BADGES, evaluate, DEFAULT_GOAL,
} from '../js/achievements.js';

test('viikkotavoitteen korjaus', () => {
  assert.deepEqual(normalizeGoal(null), DEFAULT_GOAL);
  assert.deepEqual(normalizeGoal({ days: 9, min: 0 }), { days: 7, min: 1 });
  assert.deepEqual(normalizeGoal({ days: '3', min: '20' }), { days: 3, min: 20 });
});

test('viikko alkaa maanantaina', () => {
  assert.equal(weekStart('2026-12-14'), '2026-12-14'); // ma
  assert.equal(weekStart('2026-12-20'), '2026-12-14'); // su
  assert.equal(weekStart('2027-01-01'), '2026-12-28'); // pe
});

test('viikon edistyminen', () => {
  const log = { '2026-12-14': 16 * 60, '2026-12-15': 5 * 60, '2026-12-16': 30 * 60, '2026-12-13': 99 * 60 };
  const w = weekProgress(log, { days: 2, min: 15 }, '2026-12-16');
  assert.equal(w.met, 2);
  assert.equal(w.done, true);
  assert.equal(w.total, 51);
  assert.deepEqual(w.days.map((d) => d.met), [true, false, true, false, false, false, false]);
  assert.deepEqual(w.days.map((d) => d.future), [false, false, false, true, true, true, true]);
  assert.equal(weekProgress(log, { days: 5, min: 15 }, '2026-12-16').done, false);
});

test('putket', () => {
  const log = { '2026-12-10': 60, '2026-12-11': 120, '2026-12-12': 600, '2026-12-14': 61 };
  assert.equal(streakDays(log, '2026-12-14'), 1);
  assert.equal(streakDays(log, '2026-12-13'), 3); // tämä päivä ei katkaise
  assert.equal(streakDays(log, '2026-12-15'), 1);
  assert.equal(streakDays({}, '2026-12-15'), 0);
  assert.equal(longestStreak(log), 3);
  assert.equal(longestStreak({ ...log, '2026-12-11': 10 }), 1);
});

test('viikkotavoite jonain viikkona', () => {
  const log = { '2026-12-07': 900, '2026-12-08': 900, '2026-12-14': 900 }; // eri viikkoja
  assert.equal(anyWeekDone(log, { days: 2, min: 15 }), true);
  assert.equal(anyWeekDone(log, { days: 3, min: 15 }), false);
  assert.equal(anyWeekDone(log, { days: 2, min: 16 }), false);
});

test('nopea tunnistus vaatii kaikki valkoiset nuotit', () => {
  const stats = {};
  for (let m = 40; m <= 60; m++) stats['F' + m] = { t: [1.5, 1.8], e: 0 };
  assert.equal(allFast(stats, 'F', 40, 60), true);
  stats.F41 = { t: [9] }; // F2 on hidas
  assert.equal(allFast(stats, 'F', 40, 60), false);
  stats.F41 = { t: [1] };
  stats.F42 = { t: [9] }; // Fis2, musta: ei vaikuta
  assert.equal(allFast(stats, 'F', 40, 60), true);
  delete stats.F43;
  assert.equal(allFast(stats, 'F', 40, 60), false);
});

test('merkit avautuvat kerran ja säilyvät', () => {
  const ids = new Set(BADGES.map((b) => b.id));
  assert.equal(ids.size, BADGES.length);
  for (const b of BADGES) assert.equal(b.check({}), false, `${b.id} ei saa avautua tyhjästä`);
  const facts = {
    songLog: [{ id: 'a', mode: 'wait', acc: 95, d: '2026-12-14', part: '' }, { id: 'a', mode: 'wait', acc: 100, d: '2026-12-14', part: '1–4' }],
    drillBest: { 2: 31 },
    planDone: { '2026-12-14': 1 },
    path: [{ count: 3, total: 3 }],
  };
  const r = evaluate({}, facts, '2026-12-14');
  assert.deepEqual(r.fresh.map((b) => b.id).sort(), ['aikahaaste-30', 'eka-kappale', 'ohjelma', 'polku-1']);
  assert.equal(r.earned['eka-kappale'], '2026-12-14');
  const r2 = evaluate(r.earned, {}, '2026-12-15');
  assert.deepEqual(r2.fresh, []);
  assert.equal(r2.earned['eka-kappale'], '2026-12-14');
});

test('kymmenen tuntia ja pitkä putki', () => {
  const log = {};
  for (let i = 1; i <= 30; i++) log[`2026-11-${String(i).padStart(2, '0')}`] = 1200;
  const r = evaluate({}, { log, goal: { days: 5, min: 15 } }, '2026-12-01');
  assert.deepEqual(r.fresh.map((b) => b.id).sort(), ['putki-30', 'putki-7', 'tunnit-10', 'viikko']);
});

test('molemmin käsin vaatii kokonaisen soiton molemmilla käsillä', () => {
  const run = (hands, extra = {}) => evaluate({}, { songLog: [{ id: 'a', mode: 'wait', hands, acc: 95, part: '', ...extra }] }, '2026-12-14').earned['molemmat-kadet'];
  assert.equal(run('R'), undefined);
  assert.equal(run(undefined), undefined); // vanha merkintä ilman käsitietoa
  assert.equal(run('B', { part: '1–4' }), undefined);
  assert.equal(run('B', { acc: 80 }), undefined);
  assert.equal(run('B'), '2026-12-14');
});

test('sata nuottia putkeen', () => {
  assert.equal(evaluate({}, { drillStreak: 99 }, 'x').earned['nuottiputki-100'], undefined);
  assert.equal(evaluate({}, { drillStreak: 100 }, 'x').earned['nuottiputki-100'], 'x');
});
