import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMelody, summarize } from '../js/sightread.js';
import { isWhite, dia } from '../js/music.js';
import { LEVEL_POOLS, rng } from './rng.js';

test('melodia pysyy alueella ja liikkuu enimmäkseen askelin', () => {
  const r = rng(5);
  let steps = 0, moves = 0;
  for (const pools of LEVEL_POOLS) for (const [, lo, hi] of pools) {
    for (let k = 0; k < 100; k++) {
      const mel = makeMelody(lo, hi, 8, r);
      assert.equal(mel.length, 8);
      for (let i = 0; i < mel.length; i++) {
        assert.ok(mel[i] >= lo && mel[i] <= hi && isWhite(mel[i]));
        if (i) {
          const d = Math.abs(dia(mel[i]) - dia(mel[i - 1]));
          assert.ok(d <= 4, 'liian iso hyppy');
          if (i > 1) assert.ok(!(mel[i] === mel[i - 1] && mel[i] === mel[i - 2]), 'kolme samaa peräkkäin');
          moves++;
          if (d <= 1) steps++;
        }
      }
    }
  }
  assert.ok(steps / moves > 0.4, 'askelia liian vähän');
});

test('arviointi: oikeat, kesto ja tauko', () => {
  const target = [60, 62, 64, 65, 67, 65, 64, 62];
  const played = [60, 62, 64, 64, 67, 65, 64, 60];
  const times = [0, 500, 1000, 1500, 5000, 5500, 6000, 6500];
  const r = summarize(target, played, times);
  assert.equal(r.ok, 6);
  assert.equal(r.len, 8);
  assert.deepEqual(r.marks, [true, true, true, false, true, true, true, false]);
  assert.equal(r.total, 6.5);
  assert.deepEqual(r.pause, { before: 4, secs: 3.5 });
});

test('tasainen soitto ei anna taukohuomautusta', () => {
  const t = [60, 62, 64, 65];
  const r = summarize(t, t, [0, 800, 1600, 2500]);
  assert.equal(r.ok, 4);
  assert.equal(r.pause, null);
});

// ---------- Rikkaammat harjoitukset ----------
import { makeRhythm, makeExercise, scoreExercise, scaleNotes, handRange, METERS, quarterSec } from '../js/sightread.js';
import { READ_LEVELS, levelOptions, levelLabel, clampLevel, MAX_LEVEL } from '../js/readlevel.js';
import { scalePcs, layoutStaff } from '../js/notation.js';
import { BOTTOM_DIA } from '../js/music.js';

const ALLOWED = new Set([4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25]);

test('rytmi täyttää tahdit tarkasti ja käyttää tason arvoja', () => {
  const r = rng(11);
  for (const meter of Object.keys(METERS)) for (let level = 0; level <= 4; level++) for (let k = 0; k < 60; k++) {
    const bar = METERS[meter].bar;
    const ev = makeRhythm(4, meter, level, r);
    assert.equal(ev[0].rest, false, 'harjoitus alkaa tauolla');
    let pos = 0;
    for (const e of ev) {
      assert.ok(Math.abs(e.b - pos) < 1e-9, 'aukko tai päällekkäisyys rytmissä');
      assert.ok(ALLOWED.has(e.d), 'tuntematon kesto ' + e.d);
      const inBar = e.b - Math.floor(e.b / bar + 1e-9) * bar;
      assert.ok(inBar + e.d <= bar + 1e-9, 'nuotti ylittää tahtiviivan');
      if (level < 2 && meter !== '6/8') assert.ok(e.d >= 1 && !e.rest, 'tasolla 0–1 ei kahdeksasosia eikä taukoja');
      if (level < 4) assert.ok(e.d !== 0.25 || meter === '6/8' && level >= 3, 'kuudestoistaosa liian aikaisin');
      pos += e.d;
    }
    assert.ok(Math.abs(pos - 4 * bar) < 1e-9, 'rytmin pituus väärä');
    assert.equal(ev[ev.length - 1].rest, false, 'loppuu tauolla');
  }
});

test('sävelalueet ja asteikko', () => {
  assert.deepEqual(handRange('five', 'R', 0), [60, 67]);
  assert.deepEqual(handRange('five', 'L', 1), [43, 50]);
  assert.deepEqual(handRange('five', 'L', -2), [46, 53]);
  assert.deepEqual(handRange('octave', 'R', -2), [58, 70]);
  assert.deepEqual(scaleNotes(60, 72, 1), [60, 62, 64, 66, 67, 69, 71, 72]);
});

test('harjoitus: sävellaji, alue, hypyt, säestys ja loppu toonikaan', () => {
  const r = rng(3);
  for (let level = 1; level <= MAX_LEVEL; level++) {
    for (let k = 0; k < 40; k++) {
      const o = levelOptions(level, r);
      const ex = makeExercise(o, r);
      const pcs = scalePcs(o.sf);
      const mel = ex.notes.filter((n) => n.hand === (o.hands === 'L' ? 'L' : 'R'));
      const [lo, hi] = handRange(o.range, o.hands === 'L' ? 'L' : 'R', o.sf);
      let chrom = 0;
      mel.forEach((n, i) => {
        assert.ok(n.m >= lo - 1 && n.m <= hi + 1, 'alueen ulkopuolella');
        if (!pcs.includes(n.m % 12)) chrom++;
        if (i) {
          const steps = scaleNotes(Math.min(n.m, mel[i - 1].m), Math.max(n.m, mel[i - 1].m), o.sf).length - 1;
          assert.ok(steps <= o.maxLeap + 1, `liian iso hyppy tasolla ${level}`);
        }
      });
      if (!o.chrom) assert.equal(chrom, 0, 'etumerkkejä vaikka kromatiikka pois');
      assert.equal(mel[mel.length - 1].m % 12, pcs[0], 'ei pääty toonikaan');
      assert.equal(ex.staves.length, o.hands === 'B' ? 2 : 1);
      if (o.hands === 'B') {
        const lh = ex.notes.filter((n) => n.hand === 'L');
        assert.ok(lh.length >= 4, 'säestys puuttuu');
        for (const n of lh) assert.ok(n.m >= 40 && n.m <= 67 && n.staff === 'F');
      }
      ex.notes.forEach((n, i) => assert.equal(n.i, i));
      // nuottikuvan asettelu onnistuu ilman ylimääräisiä taukoja
      for (const st of ex.staves) {
        const ev = layoutStaff(ex.notes.filter((n) => n.staff === st), ex.barsB, { sf: ex.sf, bottomDia: BOTTOM_DIA[st], beatGroup: ex.beatGroup });
        const total = ev.reduce((a, e) => a + e.len, 0);
        assert.ok(Math.abs(total - ex.barsB[ex.barsB.length - 1]) < 1e-9, 'asettelun kestot eivät täsmää');
      }
    }
  }
});

test('kromatiikka tuottaa etumerkkejä vaativilla tasoilla', () => {
  const r = rng(8);
  let chrom = 0;
  for (let k = 0; k < 50; k++) {
    const o = levelOptions(18, r);
    const ex = makeExercise(o, r);
    const pcs = scalePcs(o.sf);
    chrom += ex.notes.filter((n) => !pcs.includes(n.m % 12)).length;
  }
  assert.ok(chrom > 5);
});

test('arviointi: sävelet ja ajoitus', () => {
  const ex = makeExercise({ bars: 2, meter: '4/4', rhythm: 1, hands: 'R' }, rng(2));
  const q = quarterSec(ex, 60);
  const perfect = ex.notes.map((n) => ({ m: n.m, t: n.b * q }));
  const a = scoreExercise(ex, perfect, 60);
  assert.equal(a.score, 100);
  assert.equal(a.hits, ex.notes.length);
  assert.ok(a.marks.every((m) => m.st === 'ok'));
  // myöhässä 0,2 s: osuu mutta pisteet laskevat
  const late = scoreExercise(ex, ex.notes.map((n) => ({ m: n.m, t: n.b * q + 0.2 })), 60);
  assert.equal(late.hits, ex.notes.length);
  assert.ok(late.score < 100 && late.score >= 50);
  assert.ok(late.marks.every((m) => m.st === 'late'));
  assert.equal(late.meanErr, 200);
  // väärä sävel ja puuttuva nuotti
  const wrong = perfect.slice(1).map((p, i) => (i === 0 ? { m: p.m + 1, t: p.t } : p));
  const w = scoreExercise(ex, wrong, 60);
  assert.equal(w.hits, ex.notes.length - 2);
  assert.equal(w.extra, 1);
  assert.equal(w.marks[0].st, 'miss');
  // liian kaukana ajasta ei kelpaa
  assert.equal(scoreExercise(ex, ex.notes.map((n) => ({ m: n.m, t: n.b * q + 0.6 })), 60).hits, 0);
});

test('6/8: metronomi lyö pisteellisiä neljäsosia', () => {
  const ex = makeExercise({ meter: '6/8' }, rng(4));
  assert.equal(ex.num, 6);
  assert.equal(ex.den, 8);
  assert.equal(quarterSec(ex, 40), 1);
});

test('tasot: kuvaus, rajat ja omat valinnat', () => {
  assert.equal(READ_LEVELS.length, 18);
  assert.equal(clampLevel(0), 1);
  assert.equal(clampLevel(99), 18);
  assert.match(levelLabel(1), /^Taso 1: oikea käsi/);
  const o = levelOptions(1, rng(1), { meter: '6/8', sf: 2, hands: 'B' });
  assert.equal(o.meter, '6/8');
  assert.equal(o.sf, 2);
  assert.equal(o.hands, 'B');
  assert.equal(o.lh, 'bass');
  assert.ok(o.bpm < READ_LEVELS[0].bpm);
});

// ---------- Prima vista -testi ----------
import { rating, nextLevel, startTest, recordResult, testDone, testRating, addToHistory, chartPoints, TEST_LEN } from '../js/readlevel.js';

test('lukutaso: 100–1000', () => {
  assert.equal(rating(1, 0), 100);
  assert.equal(rating(18, 100), 1000);
  assert.equal(rating(5, 50), 325);
  assert.equal(rating(30, 200), 1000);
});

test('testin taso mukautuu tuloksiin', () => {
  assert.equal(nextLevel(5, 100), 7);
  assert.equal(nextLevel(5, 90), 6);
  assert.equal(nextLevel(5, 70), 5);
  assert.equal(nextLevel(5, 40), 4);
  assert.equal(nextLevel(1, 0), 1);
  assert.equal(nextLevel(18, 100), 18);
  const t = startTest([]);
  assert.equal(t.level, 1);
  const scores = [100, 100, 90, 90, 60, 40, 80, 70];
  for (const s of scores) { assert.ok(!testDone(t)); recordResult(t, s); }
  assert.ok(testDone(t));
  assert.equal(t.results.length, TEST_LEN);
  assert.deepEqual(t.results.map((r) => r.level), [1, 3, 5, 6, 7, 7, 6, 6]);
  // kaksi ensimmäistä ovat lämmittelyä
  const exp = Math.round(t.results.slice(2).reduce((a, r) => a + r.rating, 0) / 6);
  assert.equal(testRating(t.results), exp);
  const h = addToHistory([], t, '2026-12-14');
  assert.deepEqual(h, [{ d: '2026-12-14', rating: exp, level: 6 }]);
  // seuraava testi alkaa tasoa alempaa
  assert.equal(startTest(h).level, 5);
});

test('kuvaajan pisteet', () => {
  assert.deepEqual(chartPoints([], 300, 100).pts, []);
  const { pts, lo, hi } = chartPoints([{ rating: 250 }, { rating: 420 }, { rating: 380 }], 300, 120, 20);
  assert.equal(lo, 200);
  assert.equal(hi, 500);
  assert.equal(pts[0].x, 20);
  assert.equal(pts[2].x, 280);
  assert.ok(pts[1].y < pts[2].y && pts[2].y < pts[0].y);
  assert.equal(chartPoints([{ rating: 990 }], 300, 120).hi, 1000);
});
