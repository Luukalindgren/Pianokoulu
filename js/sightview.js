// Prima vista -näkymä: generoitu harjoitus nuottikuvana, esilasku ja metronomi,
// soitto tempossa ja arviointi (sävelet + ajoitus). Logiikka on moduuleissa
// sightread.js (harjoitus ja arviointi) ja readlevel.js (tasot).
import { makeExercise, scoreExercise, matchNote, noteGrade, quarterSec, METERS } from './sightread.js';
import { READ_LEVELS, levelOptions, levelLabel, clampLevel, startTest, recordResult, testDone, testRating, addToHistory, chartPoints, TEST_LEN } from './readlevel.js';
import { layoutStaff, keyName } from './notation.js';
import { drawEvents, drawKeySignature, keySigWidth } from './notedraw.js';
import { G_CLEF, F_CLEF } from './clefs.js';
import { BOTTOM_DIA } from './music.js';
import { onInput } from './input.js';
import * as audio from './audio.js';
import * as store from './storage.js';
import { colors, onThemeChange } from './theme.js';

const $ = (id) => document.getElementById(id);
const BARS_PER_SYSTEM = 4;

export function createSightView({ keyboard, onPractice }) {
  const cv = $('svStaff');
  const fb = $('svFeedback');
  const clefG = new Path2D(G_CLEF);
  const clefF = new Path2D(F_CLEF);

  const S = {
    active: false,
    level: clampLevel(store.load('readLevel', 1)),
    over: store.load('readOver', {}), // käyttäjän valinnat: { meter, sf, hands }
    pct: store.load('readTempo', 100), // tempo prosentteina tason tempoista
    click: store.load('readClick', true),
    ex: null,
    bpm: 60,
    events: {},
    phase: 'idle', // idle | count | play | done
    t0: 0,
    played: [],
    match: null,
    marks: [],
    result: null,
    oscs: [],
    raf: 0,
    doneAt: 0,
    test: null, // käynnissä oleva prima vista -testi (readlevel.js)
  };

  // ---------- Harjoitus ----------
  function newExercise(level = S.level, over = S.over, pct = S.pct) {
    cancel();
    const opts = levelOptions(level, Math.random, over);
    S.bpm = Math.max(20, Math.round((opts.bpm * pct) / 100));
    S.ex = makeExercise(opts);
    S.events = {};
    for (const staff of S.ex.staves) {
      const notes = S.ex.notes.filter((n) => n.staff === staff).map((n) => ({ m: n.m, b: n.b, bd: n.bd, ref: n }));
      const ev = layoutStaff(notes, S.ex.barsB, { sf: S.ex.sf, bottomDia: BOTTOM_DIA[staff], beatGroup: S.ex.beatGroup });
      for (const e of ev) { e.t = e.b; e.tEnd = e.b + e.len; }
      S.events[staff] = ev;
    }
    S.marks = [];
    S.result = null;
    S.phase = 'idle';
    showInfo();
    updateButtons();
    if (S.active) setKeyboardRange();
    draw();
  }

  function showInfo() {
    const pre = S.test ? `Testi ${S.test.results.length + 1}/${TEST_LEN} · taso ${S.test.level} · ` : '';
    setFeedback(`${pre}${keyName(S.ex.sf)} · ${S.ex.meter} · tempo ${S.bpm}. Katso nuotit rauhassa ja aloita, kun olet valmis: paina Aloita tai mitä tahansa kosketinta.`, '');
  }

  function setKeyboardRange() {
    if (!S.ex) return;
    let lo = 127, hi = 0;
    for (const n of S.ex.notes) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
    keyboard.setRange(lo, hi, S.ex.staves.includes('G') ? 60 : 48);
  }

  // ---------- Soitto ----------
  const meterBeats = () => METERS[S.ex.meter].bar / S.ex.beatGroup; // metronomin iskut tahdissa
  const endBeat = () => S.ex.barsB[S.ex.barsB.length - 1];

  function start() {
    if (!S.ex) return;
    cancel();
    S.played = [];
    S.match = { taken: new Set() };
    S.marks = [];
    S.result = null;
    S.phase = 'count';
    const beat = 60 / S.bpm;
    const per = meterBeats();
    const clicks = per + (S.click ? per * (S.ex.barsB.length - 1) : 0);
    const clk = audio.clock();
    const a0 = (clk ? clk.now : 0) + 0.25;
    if (clk) for (let i = 0; i < clicks; i++) { const o = audio.click(i % per === 0, a0 + i * beat); if (o) S.oscs.push(o); }
    S.t0 = clk ? clk.toPerf(a0 + per * beat) : performance.now() + 250 + per * beat * 1000;
    updateButtons();
    loop();
  }

  function cancel() {
    cancelAnimationFrame(S.raf);
    for (const o of S.oscs) { try { o.stop(0); } catch (e) { /* jo loppunut */ } }
    S.oscs = [];
    if (S.phase === 'count' || S.phase === 'play') {
      S.phase = 'idle';
      S.marks = [];
      setFeedback('Keskeytetty. Aloita uudelleen, kun olet valmis.', '');
    }
    updateButtons();
  }

  function loop() {
    const rel = (performance.now() - S.t0) / 1000;
    const q = quarterSec(S.ex, S.bpm);
    if (rel < 0) {
      const left = Math.ceil(-rel / (60 / S.bpm));
      setFeedback(`Esilasku… ${Math.max(1, meterBeats() - left + 1)}`, '');
    } else {
      if (S.phase === 'count') { S.phase = 'play'; setFeedback('Soita!', ''); }
      if (rel > endBeat() * q + 0.4) { finish(); return; }
    }
    draw();
    S.raf = requestAnimationFrame(loop);
  }

  function finish() {
    cancelAnimationFrame(S.raf);
    S.oscs = [];
    S.phase = 'done';
    S.doneAt = performance.now();
    const r = scoreExercise(S.ex, S.played, S.bpm);
    S.result = r;
    S.marks = r.marks;
    const log = store.load('sightLog', []);
    log.push({ d: store.today(), lv: S.test ? S.test.level : S.level, ok: r.hits, len: r.total, score: r.score, test: !!S.test });
    store.save('sightLog', log.slice(-200));
    let msg = `${r.hits}/${r.total} säveltä · ajoitus keskim. ${r.meanErr} ms · ${r.score} pistettä.`;
    if (r.extra) msg += ` ${r.extra} väärää tai ylimääräistä.`;
    if (S.test) msg += ' ' + testStep(r.score);
    else msg += ' Uusi melodia: paina Uusi melodia tai mitä tahansa kosketinta.';
    setFeedback(msg, r.score >= 85 ? 'ok' : '');
    updateButtons();
    draw();
  }

  function onNote(m) {
    if (!S.active || !S.ex) return;
    if (S.phase === 'idle') { start(); return; }
    if (S.phase === 'done') { if (performance.now() - S.doneAt > 1200) next(); return; }
    onPractice();
    const t = (performance.now() - S.t0) / 1000;
    S.played.push({ m, t });
    const r = matchNote(S.ex, S.match, m, t, S.bpm);
    if (r) S.marks[r.i] = { st: noteGrade(r.err), err: r.err };
    keyboard.flash(m, r ? 'ok' : 'bad');
  }

  /** Seuraava harjoitus: testissä seuraava tehtävä, muuten uusi melodia. */
  function next() {
    if (S.test) { if (S.phase === 'done') newExercise(S.test.level, {}, 100); return; }
    newExercise();
  }

  // ---------- Prima vista -testi ----------
  const history = () => store.load('readTests', []);

  function beginTest() {
    if (S.test) return;
    S.test = startTest(history());
    testUI();
    newExercise(S.test.level, {}, 100);
  }

  function endTest(msg) {
    S.test = null;
    testUI();
    if (msg) setFeedback(msg, '');
  }

  /** Kirjaa tehtävän tulos; palauttaa palauteviestin lopun. */
  function testStep(score) {
    const t = S.test;
    const r = recordResult(t, score);
    if (!testDone(t)) return `Tehtävä ${t.results.length}/${TEST_LEN}: lukutaso ${r.rating}, seuraavaksi taso ${t.level}. Seuraava tehtävä: paina Seuraava tai mitä tahansa kosketinta.`;
    const prev = history();
    const h = addToHistory(prev, t, store.today());
    store.save('readTests', h);
    const val = testRating(t.results);
    const before = prev.length ? prev[prev.length - 1].rating : null;
    S.test = null;
    testUI();
    return `Testi valmis! Lukutaso ${val}` + (before !== null ? ` (edellinen ${before}, ${val >= before ? '+' : ''}${val - before}).` : '.') + ' Kehityksen näet Edistyminen-välilehdeltä.';
  }

  function testUI() {
    const on = !!S.test;
    $('svTest').textContent = on ? 'Lopeta testi' : 'Prima vista -testi';
    for (const id of ['svLevel', 'svKey', 'svMeter', 'svHands', 'svTempo']) $(id).disabled = on;
    $('svNew').textContent = on ? 'Seuraava' : 'Uusi melodia';
    const h = history();
    const last = h[h.length - 1];
    $('svRating').textContent = on
      ? `Testissä ${TEST_LEN} lyhyttä tehtävää. Taso nousee tai laskee jokaisen tuloksen mukaan. Tempo on tason oma.`
      : last ? `Lukutasosi ${last.rating} (${fmtDate(last.d)}). Tee testi säännöllisesti, esim. kerran viikossa.`
        : 'Prima vista -testi antaa lukutasostasi luvun 100–1000 ja seuraa sen kehitystä.';
    updateButtons();
  }

  // ---------- Piirto ----------
  function fitCanvas(W, H) {
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.height = H + 'px';
    }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return c;
  }

  /** Vaakasijoittelu: tahdin sisällä tila kasvaa keston neliöjuuren mukaan. Palauttaa xOf (iskut -> px) ja tahtiviivat. */
  function systemLayout(barFrom, barTo, headerPx, W, k) {
    const ex = S.ex;
    const pad = 14 * k;
    const bars = [];
    let raw = 0;
    for (let i = barFrom; i < barTo; i++) {
      const B0 = ex.barsB[i], B1 = ex.barsB[i + 1];
      const set = new Set([B0]);
      for (const st of ex.staves) for (const e of S.events[st]) if (e.bar === i) set.add(e.b);
      const on = [...set].sort((a, b) => a - b);
      const w = on.map((o, j) => 10 + 20 * Math.sqrt((on[j + 1] ?? B1) - o));
      raw += w.reduce((a, x) => a + x, 0);
      bars.push({ on, w, B1 });
    }
    const scale = Math.max(0.3, (W - 6 - headerPx - bars.length * pad) / (raw * k));
    const knots = [];
    const barX = [];
    let x = headerPx;
    for (const bar of bars) {
      barX.push(x);
      x += pad;
      bar.on.forEach((o, j) => { knots.push([o, x]); x += bar.w[j] * k * scale; });
      knots.push([bar.B1, x - 4 * k]);
    }
    barX.push(W - 4);
    const xOf = (b) => {
      if (b <= knots[0][0]) return knots[0][1];
      for (let j = 1; j < knots.length; j++) {
        const [b1, x1] = knots[j];
        if (b <= b1 + 1e-9) {
          const [b0, x0] = knots[j - 1];
          return b1 - b0 < 1e-9 ? x1 : x0 + ((b - b0) / (b1 - b0)) * (x1 - x0);
        }
      }
      return knots[knots.length - 1][1];
    };
    return { xOf, barX };
  }

  function draw() {
    const ex = S.ex;
    const W = cv.clientWidth;
    if (!ex || !W) return;
    const COL = colors();
    const grand = ex.staves.length === 2;
    const nb = ex.barsB.length - 1;
    const systems = Math.ceil(nb / BARS_PER_SYSTEM);
    const k = Math.max(0.8, Math.min(1.5, W / 520));
    const sysU = grand ? 230 : 140;
    const c = fitCanvas(W, Math.round(systems * sysU * k + 6 * k));
    const BOT = grand ? { G: 100, F: 200 } : { G: 100, F: 100 };
    c.fillStyle = COL.paper;
    c.fillRect(0, 0, W, cv.height);
    const names = store.load('hintMode', store.load('hints', false) ? 'name' : 'off') === 'name';
    const colorOf = (cn) => {
      const mk = S.marks[cn.ref.i];
      if (!mk) return COL.ink;
      return mk.st === 'ok' ? COL.ok : mk.st === 'miss' ? COL.bad : COL.accent;
    };
    const rel = S.phase === 'play' ? (performance.now() - S.t0) / 1000 / quarterSec(ex, S.bpm) : null;

    for (let s = 0; s < systems; s++) {
      const Y = (u) => (s * sysU + u - 20) * k;
      const top = Y(BOT.G - 40), bot = Y(BOT[ex.staves[ex.staves.length - 1]]);
      const barFrom = s * BARS_PER_SYSTEM, barTo = Math.min(nb, barFrom + BARS_PER_SYSTEM);
      const tsU = s === 0 ? 22 : 0;
      const header = (40 + keySigWidth(ex.sf) + tsU) * k;
      const { xOf, barX } = systemLayout(barFrom, barTo, header, W, k);

      // viivastot, avaimet, etumerkit ja tahtilaji
      c.strokeStyle = COL.ink;
      c.lineWidth = Math.max(1, k);
      for (const st of ex.staves) for (let i = 0; i < 5; i++) {
        const y = Y(BOT[st] - i * 10);
        c.beginPath(); c.moveTo(4, y); c.lineTo(W - 4, y); c.stroke();
      }
      c.fillStyle = COL.ink;
      for (const st of ex.staves) {
        c.save(); c.translate(8 * k, Y(st === 'G' ? BOT.G - 10 : BOT.F - 30)); c.scale(k, k); c.fill(st === 'G' ? clefG : clefF); c.restore();
      }
      drawKeySignature(c, ex.sf, 40 * k, { Y, BOT, k, staves: ex.staves }, COL.ink);
      if (tsU) {
        c.font = `700 ${21 * k}px Georgia, 'Times New Roman', serif`;
        c.textAlign = 'center';
        const tx = (40 + keySigWidth(ex.sf) + 9) * k;
        for (const st of ex.staves) {
          c.fillText(String(ex.num), tx, Y(BOT[st] - 21));
          c.fillText(String(ex.den), tx, Y(BOT[st] + 1));
        }
        c.textAlign = 'left';
      }
      // tahtiviivat
      c.lineWidth = Math.max(1, k);
      c.beginPath(); c.moveTo(4, top); c.lineTo(4, bot); c.stroke();
      barX.slice(1).forEach((x, i) => {
        const final = s === systems - 1 && i === barX.length - 2;
        if (final) {
          c.lineWidth = Math.max(1, k);
          c.beginPath(); c.moveTo(x - 5 * k, top); c.lineTo(x - 5 * k, bot); c.stroke();
          c.lineWidth = 3.5 * k;
          c.beginPath(); c.moveTo(x - 1.5 * k, top); c.lineTo(x - 1.5 * k, bot); c.stroke();
          c.lineWidth = Math.max(1, k);
        } else { c.beginPath(); c.moveTo(x, top); c.lineTo(x, bot); c.stroke(); }
      });

      // soittokohta
      const B0 = ex.barsB[barFrom], B1 = ex.barsB[barTo];
      if (rel !== null && rel >= B0 && rel < B1) {
        c.strokeStyle = COL.accent;
        c.globalAlpha = 0.45;
        c.lineWidth = 2.5 * k;
        const x = xOf(rel) + 4 * k;
        c.beginPath(); c.moveTo(x, top - 14 * k); c.lineTo(x, bot + 14 * k); c.stroke();
        c.globalAlpha = 1;
      }

      for (const st of ex.staves) {
        const ev = S.events[st].filter((e) => e.bar >= barFrom && e.bar < barTo);
        drawEvents(c, ev, { Y, BOT, k, xOf, staff: st, ink: COL.ink, restColor: COL.ink, colorOf, names, fingers: false, xMin: 0, xMax: W });
      }
    }
  }

  // ---------- Käyttöliittymä ----------
  function setFeedback(text, cls) { fb.textContent = text || ' '; fb.className = 'feedback ' + (cls || ''); }

  function updateButtons() {
    const running = S.phase === 'count' || S.phase === 'play';
    $('svStart').textContent = running ? 'Keskeytä' : S.phase === 'done' ? (S.test ? 'Seuraava tehtävä' : 'Soita uudelleen') : 'Aloita';
    $('svNew').disabled = !!S.test && S.phase !== 'done';
    $('svStart').classList.toggle('primary', !running);
  }

  function buildSettings() {
    const lv = $('svLevel');
    lv.innerHTML = '';
    READ_LEVELS.forEach((_, i) => lv.add(new Option(levelLabel(i + 1), String(i + 1), false, i + 1 === S.level)));
    const key = $('svKey');
    key.innerHTML = '';
    key.add(new Option('Sävellaji: tason mukaan', ''));
    for (const sf of [0, 1, -1, 2, -2, 3, -3, 4, -4]) key.add(new Option(keyName(sf), String(sf), false, S.over.sf === sf));
    $('svMeter').value = S.over.meter || '';
    $('svHands').value = S.over.hands || '';
    $('svTempo').value = S.pct;
    $('svTempoVal').textContent = S.pct + ' %';
    $('svClick').checked = S.click;
  }

  function saveOver() {
    const sf = $('svKey').value;
    S.over = {};
    if ($('svMeter').value) S.over.meter = $('svMeter').value;
    if (sf !== '') S.over.sf = Number(sf);
    if ($('svHands').value) S.over.hands = $('svHands').value;
    store.save('readOver', S.over);
    newExercise();
  }

  $('svLevel').addEventListener('change', () => { S.level = clampLevel($('svLevel').value); store.save('readLevel', S.level); newExercise(); });
  for (const id of ['svKey', 'svMeter', 'svHands']) $(id).addEventListener('change', saveOver);
  $('svTempo').addEventListener('input', () => { S.pct = Number($('svTempo').value); $('svTempoVal').textContent = S.pct + ' %'; });
  $('svTempo').addEventListener('change', () => {
    store.save('readTempo', S.pct);
    if (S.ex && S.phase !== 'count' && S.phase !== 'play') {
      const base = levelOptions(S.level, () => 0, { meter: S.ex.meter }).bpm;
      S.bpm = Math.max(20, Math.round((base * S.pct) / 100));
      if (S.phase === 'idle') showInfo();
    }
  });
  $('svClick').addEventListener('change', () => { S.click = $('svClick').checked; store.save('readClick', S.click); });
  $('svStart').addEventListener('click', () => {
    if (S.phase === 'count' || S.phase === 'play') cancel();
    else if (S.test && S.phase === 'done') next();
    else start();
  });
  $('svNew').addEventListener('click', () => next());
  $('svTest').addEventListener('click', () => {
    if (S.test) { endTest('Testi lopetettu. Keskeneräistä testiä ei tallennettu.'); newExercise(); } else beginTest();
  });
  // päivän ohjelman vaihe "Prima vista -testi" (planview.js)
  document.addEventListener('pianokoulu:sighttest', () => { if (S.active) beginTest(); });
  onInput((ev) => { if (ev.type === 'on') onNote(ev.note); });
  onThemeChange(() => draw());
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 100); });
  buildSettings();
  testUI();

  return {
    activate() {
      S.active = true;
      if (!S.ex) newExercise(); else { setKeyboardRange(); draw(); }
    },
    deactivate() { S.active = false; cancel(); },
    redraw: () => draw(),
    get state() { return S; },
  };
}

const fmtDate = (d) => d.slice(5).split('-').reverse().map(Number).join('.') + '.';

/** Edistyminen-näkymän kuvaaja: lukutaso testeittäin. svg = <svg>, info = selite. */
export function renderReadingChart(svg, info) {
  const h = store.load('readTests', []);
  const W = 600, H = 180;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = '';
  if (!h.length) { info.textContent = 'Ei vielä testejä. Prima vista -testi löytyy Nuotinluku-välilehden Prima vista -tilasta.'; return; }
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    svg.appendChild(e);
    return e;
  };
  const { pts, lo, hi } = chartPoints(h, W, H, 28);
  for (let v = lo; v <= hi; v += 100) {
    const y = 28 + ((hi - v) * (H - 56)) / (hi - lo);
    el('line', { x1: 28, x2: W - 8, y1: y, y2: y, class: 'gridline' });
    el('text', { x: 2, y: y + 4, class: 'axis' }, String(v));
  }
  el('polyline', { points: pts.map((p) => `${p.x},${p.y}`).join(' '), class: 'readline' });
  pts.forEach((p, i) => {
    el('circle', { cx: p.x, cy: p.y, r: 4, class: 'readdot' }).appendChild(document.createElementNS(NS, 'title')).textContent = `${fmtDate(p.d)} ${p.v}`;
    if (i === pts.length - 1 || pts.length <= 8) el('text', { x: p.x, y: p.y - 9, class: 'readval' }, String(p.v));
  });
  const last = h[h.length - 1], first = h[0];
  info.textContent = `Viimeisin ${last.rating} (${fmtDate(last.d)}), ${h.length} testiä` + (h.length > 1 ? `, muutos alusta ${last.rating - first.rating >= 0 ? '+' : ''}${last.rating - first.rating}.` : '.');
}
