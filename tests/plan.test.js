import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLAN, normalizePlan, totalMinutes, startRun, remaining, elapsed, isOver, isPaused,
  pause, resume, next, progress, fmtClock, MAX_STEPS,
} from '../js/plan.js';

const MIN = 60000;

test('oletusohjelma: 5 min nuotinlukua, 10 min kappaletta, 2 min aikahaaste', () => {
  assert.deepEqual(DEFAULT_PLAN.map((s) => [s.type, s.min]), [['play', 5], ['song', 10], ['time', 2]]);
  assert.equal(totalMinutes(DEFAULT_PLAN), 17);
});

test('nuotinluvun vaiheet vastaavat sivun tilapainikkeita', async () => {
  const { readFileSync } = await import('node:fs');
  const { STEP_TYPES } = await import('../js/plan.js');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const t of Object.values(STEP_TYPES)) if (t.mode) assert.ok(html.includes(`data-mode="${t.mode}"`), t.mode);
  for (const t of Object.values(STEP_TYPES)) if (t.kind) assert.ok(html.includes(`data-kind="${t.kind}"`), t.kind);
});

test('ohjelman korjaus', () => {
  assert.deepEqual(normalizePlan(null), DEFAULT_PLAN);
  assert.deepEqual(normalizePlan([]), DEFAULT_PLAN);
  assert.deepEqual(normalizePlan([{ type: 'outo', min: 3 }, { type: 'name', min: '7' }]), [{ type: 'name', min: 7 }]);
  assert.deepEqual(normalizePlan([{ type: 'play', min: 0 }, { type: 'time', min: 999 }, { type: 'song', min: 'x' }]),
    [{ type: 'play', min: 1 }, { type: 'time', min: 60 }, { type: 'song', min: 5 }]);
  assert.deepEqual(normalizePlan([{ type: 'song', min: 4, song: 'abc' }]), [{ type: 'song', min: 4, song: 'abc' }]);
  assert.equal(normalizePlan(Array(20).fill({ type: 'play', min: 1 })).length, MAX_STEPS);
  // Oletusohjelma ei muutu, vaikka palautettua kopiota muokataan
  normalizePlan(null)[0].min = 99;
  assert.equal(DEFAULT_PLAN[0].min, 5);
});

test('ajastin kulkee ja vaihe vaihtuu', () => {
  let r = startRun(DEFAULT_PLAN, 1000);
  assert.equal(r.i, 0);
  assert.equal(remaining(r, 1000), 5 * MIN);
  assert.equal(remaining(r, 1000 + MIN), 4 * MIN);
  assert.ok(!isOver(r, 1000 + 4 * MIN));
  assert.ok(isOver(r, 1000 + 5 * MIN));
  assert.equal(remaining(r, 1000 + 6 * MIN), -MIN);
  r = next(r, 1000 + 6 * MIN);
  assert.equal(r.i, 1);
  assert.equal(remaining(r, 1000 + 6 * MIN), 10 * MIN);
});

test('tauko pysäyttää ajan', () => {
  let r = startRun(DEFAULT_PLAN, 0);
  r = pause(r, MIN);
  assert.ok(isPaused(r));
  assert.equal(elapsed(r, 10 * MIN), MIN);
  assert.equal(pause(r, 2 * MIN), r); // tauko kahdesti ei muuta mitään
  r = resume(r, 10 * MIN);
  assert.ok(!isPaused(r));
  assert.equal(elapsed(r, 11 * MIN), 2 * MIN);
  assert.equal(resume(r, 12 * MIN), r);
});

test('ohjelma valmistuu viimeisen vaiheen jälkeen', () => {
  let r = startRun([{ type: 'play', min: 1 }, { type: 'time', min: 2 }], 0);
  assert.equal(progress(r, 0), 0);
  assert.ok(Math.abs(progress(r, MIN) - 1 / 3) < 1e-9);
  r = next(r, MIN);
  r = next(r, 3 * MIN);
  assert.ok(r.done);
  assert.equal(progress(r, 5 * MIN), 1);
  assert.ok(!isOver(r, 99 * MIN));
  assert.equal(next(r, 99 * MIN), r);
});

test('ajan muotoilu', () => {
  assert.equal(fmtClock(5 * MIN), '5:00');
  assert.equal(fmtClock(65000), '1:05');
  assert.equal(fmtClock(500), '0:01');
  assert.equal(fmtClock(0), '0:00');
  assert.equal(fmtClock(-12000), '+0:12');
});
