// Nuotinlukutreeni: yksi nuotti kerrallaan viivastolla.
// Tavat: Soita (soita oikea kosketin), Nimeä (valitse nuotin nimi), Aikahaaste (montako 60 sekunnissa),
// Soinnut (intervallit ja kolmisoinnut) ja Prima vista (lyhyt melodia kerralla läpi).
import { G_CLEF, F_CLEF } from './clefs.js';
import { isWhite, name, fullName, diaOf, pc, BOTTOM_DIA, fmtS } from './music.js';
import { PRESETS, DEFAULT_CUSTOM, customLevel, levelNotes, statKey, answerNames, spelledFull, keySigSteps, keyName, ACC_LABELS, CLEF_LABELS } from './levels.js';
import { nearestLandmark, landmarkHint, showLandmark, HINT_MODES, AUTO_HINT_MS } from './landmarks.js';
import { accidentalSharp, accidentalFlat, accidentalNatural } from './glyphs.js';
import { onInput } from './input.js';
import * as store from './storage.js';
import { makeChordTask, isAnswer, chordProgress, INTERVAL_CHOICES, TRIAD_CHOICES } from './chords.js';
import { makeMelody, summarize } from './sightread.js';
import { colors, onThemeChange } from './theme.js';

// Valmiit tasot (js/levels.js) ja viimeisenä oma taso, joka päivitetään paikallaan.
export const LEVELS = [...PRESETS, customLevel(store.load('customLevel', DEFAULT_CUSTOM))];
const CUSTOM = LEVELS.length - 1;

const NS = 'http://www.w3.org/2000/svg';
let INK, OK, BAD, PAPER; // päivitetään teeman väreistä joka piirrolla
const STAFF_X0 = 6, STAFF_X1 = 194, NOTE_X = 112, GHOST_X = 170, LANDMARK_X = 144, KEYSIG_X = 40;
const CHALLENGE_MS = 60000;
const SIGHT_LEN = 8, SIGHT_X0 = 56, SIGHT_DX = 30, SIGHT_W = SIGHT_X0 + SIGHT_LEN * SIGHT_DX;

const $ = (id) => document.getElementById(id);

export function createDrill({ keyboard, onPractice }) {
  const svg = $('dStaff');
  const fb = $('dFeedback');
  const BOTTOM = { G: 100, F: 100 };

  const st = {
    active: false,
    mode: store.load('drillMode', 'play'),
    level: Math.min(Math.max(store.load('level', 0), 0), LEVELS.length - 1),
    hintMode: store.load('hintMode', store.load('hints', false) ? 'name' : 'off'), // off | landmark | auto | name
    get hints() { return this.hintMode === 'name'; },
    hintTimer: null,
    stats: store.load('stats', {}), // "G60" -> { t: [5 viimeistä aikaa], e: virheitä }
    best: store.load('drillBest', {}), // taso -> paras aikahaaste
    target: null,
    shownAt: 0,
    missed: false,
    wrong: null,
    locked: false,
    ok: 0, bad: 0, streak: 0,
    recent: [],
    ch: { running: false, end: 0, score: 0, timer: null },
    chordKind: store.load('chordKind', 'int'), // 'int' = intervallit, 'tri' = kolmisoinnut
    task: null, // sointutehtävä { kind, clef, notes, answer }
    found: new Set(),
    mel: null, // prima vista { clef, notes, played, times, done }
  };
  let staffX1 = STAFF_X1;

  // ---------- Piirto ----------
  function el(tag, attrs, parent = svg) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }

  function layout() {
    const lv = LEVELS[st.level];
    BOTTOM.G = 100;
    BOTTOM.F = lv.grand ? 200 : 100;
    const w = st.mode === 'sight' ? SIGHT_W : 200;
    staffX1 = w - 6;
    svg.setAttribute('viewBox', lv.grand ? `0 20 ${w} 222` : `0 20 ${w} 130`);
  }

  function drawStaff(clef, sf = 0) {
    const b = BOTTOM[clef];
    for (let i = 0; i < 5; i++) el('line', { x1: STAFF_X0, x2: staffX1, y1: b - i * 10, y2: b - i * 10, stroke: INK, 'stroke-width': 1 });
    el('path', { d: clef === 'G' ? G_CLEF : F_CLEF, fill: INK, transform: `translate(10,${clef === 'G' ? b - 10 : b - 30})` });
    keySigSteps(sf, clef).forEach((s, i) => {
      el('path', { d: (sf > 0 ? accidentalSharp : accidentalFlat).d, fill: INK, transform: `translate(${KEYSIG_X + i * 9},${b - (s - BOTTOM_DIA[clef]) * 5})` });
    });
  }

  // Nuotin x-paikka: sävellajin etumerkit siirtävät nuottia oikealle.
  const noteX = (sf) => Math.max(NOTE_X, KEYSIG_X + Math.abs(sf || 0) * 9 + 30);

  /** sp = { step, acc } kirjoitusasu; ilman sitä mustat koskettimet ylennyksinä. */
  function drawNote(clef, m, x, color, label, sp) {
    const step = sp ? sp.step : diaOf(m);
    const acc = sp ? sp.acc : isWhite(m) ? null : 1;
    const d = step - BOTTOM_DIA[clef];
    const y = BOTTOM[clef] - d * 5;
    const g = el('g', {});
    for (let s = -2; s >= d; s -= 2) el('line', { x1: x - 11, x2: x + 11, y1: BOTTOM[clef] - s * 5, y2: BOTTOM[clef] - s * 5, stroke: INK, 'stroke-width': 1.2 }, g);
    for (let s = 10; s <= d; s += 2) el('line', { x1: x - 11, x2: x + 11, y1: BOTTOM[clef] - s * 5, y2: BOTTOM[clef] - s * 5, stroke: INK, 'stroke-width': 1.2 }, g);
    el('ellipse', { cx: x, cy: y, rx: 7, ry: 5, fill: color, transform: `rotate(-18 ${x} ${y})` }, g);
    el('ellipse', { cx: x, cy: y, rx: 2.6, ry: 4.1, fill: PAPER, transform: `rotate(-55 ${x} ${y})` }, g);
    if (acc !== null) {
      const gl = acc > 0 ? accidentalSharp : acc < 0 ? accidentalFlat : accidentalNatural;
      el('path', { d: gl.d, fill: color, transform: `translate(${x - 11 - gl.w},${y})` }, g);
    }
    if (label) {
      const ly = d > 9 ? y - 11 : Math.max(y + 20, BOTTOM[clef] + 16);
      const t = el('text', { x, y: ly, 'text-anchor': 'middle', 'font-size': 11, fill: color }, g);
      t.textContent = label;
    }
    return g;
  }

  function render(flash) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    ({ ink: INK, ok: OK, bad: BAD, paper: PAPER } = colors());
    const lv = LEVELS[st.level];
    const sf = st.mode === 'play' || st.mode === 'name' || st.mode === 'time' ? st.target?.sf || 0 : 0;
    if (lv.grand) {
      drawStaff('G', sf);
      drawStaff('F', sf);
      el('line', { x1: STAFF_X0, x2: STAFF_X0, y1: BOTTOM.G - 40, y2: BOTTOM.F, stroke: INK, 'stroke-width': 1.4 });
    } else drawStaff(lv.pools[0][0], sf);
    if (st.mode === 'chord') { renderChord(flash); return; }
    if (st.mode === 'sight') { renderSight(); return; }
    const t = st.target;
    if (!t) return;
    drawNote(t.clef, t.midi, noteX(t.sf), flash === 'ok' ? OK : INK, st.hints ? t.name : '', t);
    if (landmarkOn()) {
      const { landmark: lm, diff } = nearestLandmark(t.clef, t.step);
      if (diff) {
        const g = drawNote(t.clef, 0, LANDMARK_X, INK, '', { step: lm.step, acc: null });
        g.setAttribute('opacity', 0.4);
        const y = BOTTOM[t.clef] - (lm.step - BOTTOM_DIA[t.clef]) * 5;
        el('text', { x: LANDMARK_X, y: y - 9, 'text-anchor': 'middle', 'font-size': 10, fill: INK }, g).textContent = lm.short;
      }
    }
    if (st.wrong !== null && st.mode !== 'name') {
      const gc = lv.grand ? (st.wrong >= 60 ? 'G' : 'F') : t.clef;
      const d = diaOf(st.wrong) - BOTTOM_DIA[gc];
      if (d >= -14 && d <= 22) drawNote(gc, st.wrong, GHOST_X, BAD, name(st.wrong));
    }
  }

  function drawGhost(clef, m) {
    const gc = LEVELS[st.level].grand ? (m >= 60 ? 'G' : 'F') : clef;
    const d = diaOf(m) - BOTTOM_DIA[gc];
    if (d >= -14 && d <= 22) drawNote(gc, m, GHOST_X, BAD, name(m));
  }

  function renderChord(flash) {
    const t = st.task;
    if (!t) return;
    // Sekunnin ylempi nuotti siirretään sivuun, jotta nuppit eivät mene päällekkäin.
    let prevD = null, shifted = false;
    for (const m of [...t.notes].sort((a, b) => a - b)) {
      const d = diaOf(m);
      shifted = prevD !== null && d - prevD === 1 && !shifted;
      prevD = d;
      drawNote(t.clef, m, NOTE_X + (shifted ? 13 : 0), flash === 'ok' || st.found.has(m) ? OK : INK, '');
    }
    if (st.wrong !== null) drawGhost(t.clef, st.wrong);
  }

  function renderSight() {
    const s = st.mel;
    if (!s) return;
    const top = LEVELS[st.level].grand ? BOTTOM.G - 40 : BOTTOM[s.clef] - 40;
    const bot = LEVELS[st.level].grand ? BOTTOM.F : BOTTOM[s.clef];
    const i0 = s.played.length;
    if (!s.done && i0 < s.notes.length) {
      const y = BOTTOM[s.clef] - (diaOf(s.notes[i0]) - BOTTOM_DIA[s.clef]) * 5;
      el('rect', { x: SIGHT_X0 + i0 * SIGHT_DX - 13, y: y - 22, width: 26, height: 44, rx: 5, fill: '#e9c46a', opacity: 0.3 });
    }
    for (let i = 4; i < s.notes.length; i += 4) {
      const x = SIGHT_X0 + (i - 0.5) * SIGHT_DX;
      el('line', { x1: x, x2: x, y1: top, y2: bot, stroke: INK, 'stroke-width': 1 });
    }
    el('line', { x1: staffX1 - 4, x2: staffX1 - 4, y1: top, y2: bot, stroke: INK, 'stroke-width': 1 });
    el('line', { x1: staffX1, x2: staffX1, y1: top, y2: bot, stroke: INK, 'stroke-width': 3 });
    s.notes.forEach((m, i) => {
      const p = s.played[i];
      const color = p === undefined ? INK : p === m ? OK : BAD;
      const label = p !== undefined && p !== m ? name(p) : st.hints && p === undefined ? name(m) : '';
      drawNote(s.clef, m, SIGHT_X0 + i * SIGHT_DX, color, label);
    });
  }

  // ---------- Tehtävät ----------
  const key = statKey;
  function avgTime(k) {
    const s = st.stats[k];
    if (!s || !s.t.length) return null;
    return s.t.reduce((a, b) => a + b, 0) / s.t.length;
  }
  let cand = null; // välimuisti: tason nuotit kirjoitusasuineen
  function candidates() {
    return cand || (cand = levelNotes(LEVELS[st.level]));
  }
  function pick() {
    const c = candidates(), prev = st.target;
    const w = c.map((n) => {
      if (prev && prev.clef === n.clef && prev.midi === n.midi && prev.step === n.step) return 0;
      const a = avgTime(key(n)), s = st.stats[key(n)];
      let x = a === null ? 1.5 : 0.6 + Math.min(a, 6) * 0.6; // hitaat nuotit useammin
      if (s && s.e) x += Math.min(s.e, 5) * 0.15;
      return x;
    });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < c.length; i++) { r -= w[i]; if (r <= 0) return c[i]; }
    return c[c.length - 1] || null;
  }
  const landmarkOn = () => st.target && !st.locked && (st.mode === 'play' || st.mode === 'name' || st.mode === 'time')
    && showLandmark(st.hintMode, performance.now() - st.shownAt, st.missed);
  const landmarkText = () => (landmarkOn() ? landmarkHint(st.target.clef, st.target.step) : '');

  function next() {
    clearTimeout(st.hintTimer);
    st.wrong = null;
    st.missed = false;
    st.locked = false;
    st.shownAt = performance.now();
    if (st.mode === 'chord') { nextChord(); return; }
    if (st.mode === 'sight') { nextMelody(); return; }
    st.target = pick();
    setFeedback(st.target ? landmarkText() : 'Näillä asetuksilla ei löydy yhtään nuottia. Muuta oman tason asetuksia.', st.target ? '' : 'bad');
    render();
    if (st.hintMode === 'auto' && st.target) {
      const t = st.target;
      st.hintTimer = setTimeout(() => {
        if (st.active && st.target === t && !st.locked && !st.missed) { setFeedback(landmarkText(), ''); render(); }
      }, AUTO_HINT_MS);
    }
  }

  function nextChord() {
    st.task = makeChordTask(st.chordKind, LEVELS[st.level].pools, st.task);
    st.found = new Set();
    if (!st.task) setFeedback('Tälle tasolle ei mahdu kolmisointuja. Valitse laajempi taso.', '');
    else setFeedback(st.hints ? 'Vihje: ' + st.task.notes.map(name).join(' – ') + ' (' + st.task.answer + ')' : '', '');
    render();
  }

  function nextMelody() {
    const pools = LEVELS[st.level].pools;
    const [clef, lo, hi] = pools[Math.floor(Math.random() * pools.length)];
    st.mel = { clef, notes: makeMelody(lo, hi, SIGHT_LEN), played: [], times: [], done: false, doneAt: 0 };
    setFeedback('Soita melodia alusta loppuun pysähtymättä. Virheitä ei korjata.', '');
    render();
  }

  function setFeedback(text, cls) { fb.textContent = text || ' '; fb.className = 'feedback ' + (cls || ''); }

  // ---------- Vastaukset ----------
  function correct(answerText) {
    const t = st.target, k = key(t);
    const secs = (performance.now() - st.shownAt) / 1000;
    const s = st.stats[k] || (st.stats[k] = { t: [], e: 0 });
    s.t.push(Math.round(secs * 100) / 100);
    if (s.t.length > 5) s.t.shift();
    store.save('stats', st.stats);
    st.ok++;
    st.streak = st.missed ? 0 : st.streak + 1;
    st.recent.push({ first: !st.missed, t: secs });
    if (st.recent.length > 20) st.recent.shift();
    st.locked = true;
    st.wrong = null;
    if (st.ch.running) st.ch.score++;
    setFeedback('Oikein: ' + answerText + ' · ' + fmtS(secs), 'ok');
    render('ok');
    updatePanel();
    if (st.mode !== 'time') checkPromotion();
    setTimeout(() => { if (st.active && (st.mode !== 'time' || st.ch.running)) next(); }, st.mode === 'time' ? 250 : 650);
  }

  function wrongAnswer(text, m) {
    st.bad++;
    st.streak = 0;
    const k = key(st.target);
    if (!st.missed) {
      const s = st.stats[k] || (st.stats[k] = { t: [], e: 0 });
      s.e++;
      store.save('stats', st.stats);
    }
    st.missed = true;
    st.wrong = m ?? null;
    const lm = landmarkText();
    setFeedback(text + (lm ? ' ' + lm : ''), 'bad');
    render();
    updatePanel();
  }

  // ---------- Soinnut ----------
  function chordDone() {
    const t = st.task;
    st.ok++;
    st.streak = st.missed ? 0 : st.streak + 1;
    st.locked = true;
    st.wrong = null;
    setFeedback('Oikein: ' + t.notes.map(name).join(' – ') + ' · ' + t.answer + ' · ' + fmtS((performance.now() - st.shownAt) / 1000), 'ok');
    render('ok');
    updatePanel();
    setTimeout(() => { if (st.active && st.mode === 'chord') next(); }, 1100);
  }

  function chordWrong(text, m) {
    st.bad++;
    st.streak = 0;
    st.missed = true;
    st.wrong = m ?? null;
    setFeedback(text, 'bad');
    render();
    updatePanel();
  }

  function onChordNote(m) {
    const t = st.task;
    if (!t || st.locked) return;
    onPractice();
    if (t.notes.includes(m)) {
      keyboard.flash(m, 'ok');
      st.found.add(m);
      st.wrong = null;
      const p = chordProgress(t, st.found);
      if (p.done) chordDone();
      else { setFeedback(`${p.got}/${p.total} säveltä`, ''); render(); }
      return;
    }
    keyboard.flash(m, 'bad');
    const sameName = t.notes.some((n) => name(n) === name(m));
    chordWrong('Soitit ' + fullName(m) + ', se ei kuulu tähän.' + (sameName ? ' Oikea nimi, väärä oktaavi.' : ''), m);
  }

  function onChordName(n) {
    if (!st.active || st.mode !== 'chord' || !st.task || st.locked) return;
    onPractice();
    if (isAnswer(st.task, n)) chordDone();
    else chordWrong('Valitsit ' + n + '. Kokeile uudelleen.', null);
  }

  // ---------- Prima vista ----------
  function onSightNote(m) {
    const s = st.mel;
    if (!s) return;
    if (s.done) { if (performance.now() - s.doneAt > 800) next(); return; } // mikä tahansa kosketin aloittaa uuden
    onPractice();
    const i = s.played.length;
    const good = m === s.notes[i];
    s.played.push(m);
    s.times.push(performance.now());
    keyboard.flash(m, good ? 'ok' : 'bad');
    if (good) { st.ok++; st.streak++; } else { st.bad++; st.streak = 0; }
    if (s.played.length >= s.notes.length) finishMelody();
    else { setFeedback(`${s.played.length}/${s.notes.length}`, ''); render(); }
    updatePanel();
  }

  function finishMelody() {
    const s = st.mel;
    s.done = true;
    s.doneAt = performance.now();
    const r = summarize(s.notes, s.played, s.times);
    let msg = `${r.ok}/${r.len} oikein · ${fmtS(r.total)}.`;
    if (r.pause) msg += ` Pisin tauko ${fmtS(r.pause.secs)} ennen nuottia ${r.pause.before + 1}.`;
    msg += ' Soita mikä tahansa kosketin, niin saat uuden melodian.';
    setFeedback(msg, r.ok === r.len ? 'ok' : '');
    const log = store.load('sightLog', []);
    log.push({ d: store.today(), level: st.level, ok: r.ok, len: r.len, t: Math.round(r.total * 10) / 10 });
    store.save('sightLog', log.slice(-200));
    render();
  }

  function onNote(m) {
    if (!st.active) return;
    if (st.mode === 'chord') { onChordNote(m); return; }
    if (st.mode === 'sight') { onSightNote(m); return; }
    if (!st.target || st.locked) return;
    if (st.mode === 'time' && !st.ch.running) return;
    const t = st.target;
    onPractice();
    if (st.mode === 'name') {
      if (pc(m) === pc(t.midi)) { keyboard.flash(m, 'ok'); correct(t.name); }
      else { keyboard.flash(m, 'bad'); wrongAnswer('Soitit ' + name(m) + '. Kokeile uudelleen.'); }
      return;
    }
    if (m === t.midi) { keyboard.flash(m, 'ok'); correct(m === 60 && !t.alter ? fullName(m) : spelledFull(t)); return; }
    keyboard.flash(m, 'bad');
    let hint;
    if (name(m) === name(t.midi)) hint = ' Oikea nimi, väärä oktaavi.';
    else hint = m < t.midi ? ' Etsi ylempää.' : ' Etsi alempaa.';
    wrongAnswer('Soitit ' + fullName(m) + '.' + hint, m);
  }

  function onName(n) {
    if (!st.active || !st.target || st.locked || st.mode !== 'name') return;
    onPractice();
    if (n === st.target.name) correct(n);
    else wrongAnswer('Valitsit ' + n + '. Kokeile uudelleen.');
  }

  onInput((ev) => { if (ev.type === 'on') onNote(ev.note); });

  // ---------- Tason nosto ----------
  function checkPromotion() {
    const b = $('dBanner');
    const r = st.recent;
    if (st.level >= CUSTOM - 1 || r.length < 20) { b.classList.remove('show'); return; }
    const first = r.filter((x) => x.first).length;
    const times = r.map((x) => x.t).sort((a, c) => a - c);
    if (first >= 18 && times[10] < 2.5) {
      $('dBannerText').textContent = `Hyvin menee: ${first}/20 ensimmäisellä yrityksellä. Kokeile seuraavaa tasoa?`;
      b.classList.add('show');
    } else b.classList.remove('show');
  }

  // ---------- Aikahaaste ----------
  function challengeUI() {
    const box = $('dChallenge');
    const best = st.best[st.level];
    if (st.mode !== 'time') { box.classList.remove('show'); $('dTimer').textContent = ''; return; }
    box.classList.toggle('show', !st.ch.running);
    $('dBest').textContent = best ? `Ennätys tällä tasolla: ${best} nuottia.` : 'Ei vielä ennätystä tällä tasolla.';
  }
  function startChallenge() {
    st.ch.running = true;
    st.ch.score = 0;
    st.ch.end = performance.now() + CHALLENGE_MS;
    $('dResult').textContent = '';
    challengeUI();
    next();
    clearInterval(st.ch.timer);
    st.ch.timer = setInterval(tick, 100);
    tick();
  }
  function tick() {
    const left = Math.max(0, st.ch.end - performance.now());
    $('dTimer').textContent = Math.ceil(left / 1000) + ' s · ' + st.ch.score;
    if (left <= 0) stopChallenge(true);
  }
  function stopChallenge(finished) {
    clearInterval(st.ch.timer);
    if (!st.ch.running) return;
    st.ch.running = false;
    st.locked = true;
    if (finished) {
      const prev = st.best[st.level] || 0;
      let msg = `${st.ch.score} oikein 60 sekunnissa.`;
      if (st.ch.score > prev) { st.best[st.level] = st.ch.score; store.save('drillBest', st.best); msg += prev ? ' Uusi ennätys!' : ''; }
      $('dResult').textContent = msg;
      const log = store.load('challengeLog', []);
      log.push({ d: store.today(), level: st.level, score: st.ch.score });
      store.save('challengeLog', log.slice(-200));
      setFeedback('Aika loppui.', '');
    }
    $('dTimer').textContent = '';
    challengeUI();
  }

  // ---------- Paneeli ----------
  function updatePanel() {
    $('dOk').textContent = st.ok;
    $('dBad').textContent = st.bad;
    $('dStreak').textContent = st.streak;
    const list = candidates()
      .map((n) => ({ n, a: avgTime(key(n)), e: st.stats[key(n)]?.e || 0 }))
      .filter((x) => x.a !== null)
      .sort((x, y) => y.a - x.a)
      .slice(0, 5);
    const ul = $('dSlow');
    ul.innerHTML = '';
    if (!list.length) { ul.innerHTML = '<li class="empty">Tilastot kertyvät, kun soitat.</li>'; return; }
    for (const x of list) {
      const li = document.createElement('li');
      const l = document.createElement('span');
      l.textContent = (x.n.clef === 'G' ? 'G-avain' : 'F-avain') + ' · ' + spelledFull(x.n) + (x.n.sf ? ' · ' + keyName(x.n.sf).replace(/ \(.*/, '') : '');
      const r = document.createElement('span');
      r.className = 't';
      r.textContent = fmtS(x.a) + (x.e ? ` · ${x.e} virhe${x.e > 1 ? 'ttä' : ''}` : '');
      li.append(l, r);
      ul.appendChild(li);
    }
  }

  function buildLevels() {
    const box = $('dLevels');
    box.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const b = document.createElement('button');
      b.className = 'lvl' + (i === st.level ? ' active' : '');
      b.append(lv.title);
      const sm = document.createElement('small');
      sm.textContent = lv.sub + (st.best[i] ? ` · ennätys ${st.best[i]}/60 s` : '');
      b.appendChild(sm);
      b.addEventListener('click', () => setLevel(i));
      box.appendChild(b);
    });
    $('dLevelName').textContent = LEVELS[st.level].title;
  }

  function setKeyboardRange() {
    let lo = 127, hi = 0;
    for (const p of LEVELS[st.level].pools) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[2]); }
    if (lo > hi) { lo = 60; hi = 72; }
    keyboard.setRange(lo, hi, LEVELS[st.level].pools[0][0] === 'F' && !LEVELS[st.level].grand ? 48 : 60);
  }

  function setLevel(i) {
    stopChallenge(false);
    st.level = i;
    store.save('level', i);
    st.recent = [];
    st.target = null;
    cand = null;
    buildNames();
    $('dCustom').classList.toggle('show', i === CUSTOM);
    $('dBanner').classList.remove('show');
    layout();
    buildLevels();
    if (st.active) setKeyboardRange();
    updatePanel();
    challengeUI();
    if (st.mode === 'time') { st.target = null; render(); setFeedback('Paina Aloita, kun olet valmis.', ''); }
    else next();
  }

  function setMode(m) {
    stopChallenge(false);
    st.mode = m;
    store.save('drillMode', m);
    document.querySelectorAll('#dModes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    $('dNames').classList.toggle('show', m === 'name');
    $('dChordNames').classList.toggle('show', m === 'chord');
    $('dChordKind').classList.toggle('show', m === 'chord');
    $('dSight').classList.toggle('show', m === 'sight');
    const help = {
      play: 'Soita nuotti, jonka näet viivastolla. Väärä kosketin näyttää mitä soitit.',
      name: 'Valitse nuotin nimi. Oktaavilla ei ole väliä, joten tämän voi tehdä ilman pianoakin.',
      time: 'Soita niin monta nuottia kuin ehdit 60 sekunnissa.',
      chord: 'Soita kaikki viivastolla näkyvät nuotit yhtä aikaa tai yksi kerrallaan, tai valitse nimi napeista.',
      sight: 'Lue lyhyt melodia ja soita se kerran läpi tasaisesti. Jokainen kosketin vie eteenpäin, myös väärä.',
    };
    layout();
    $('dHelp').textContent = help[m];
    $('dResult').textContent = '';
    challengeUI();
    if (m === 'time') { st.target = null; render(); setFeedback('Paina Aloita, kun olet valmis.', ''); }
    else next();
  }

  function buildChordNames() {
    const box = $('dChordNames');
    box.innerHTML = '';
    for (const n of st.chordKind === 'tri' ? TRIAD_CHOICES : INTERVAL_CHOICES) {
      const b = document.createElement('button');
      b.textContent = n;
      b.addEventListener('click', () => onChordName(n));
      box.appendChild(b);
    }
    document.querySelectorAll('#dChordKind button').forEach((b) => b.classList.toggle('active', b.dataset.k === st.chordKind));
  }

  function setChordKind(k) {
    st.chordKind = k;
    store.save('chordKind', k);
    buildChordNames();
    st.task = null;
    if (st.mode === 'chord') next();
  }

  // ---------- Kytkennät ----------
  document.querySelectorAll('#dChordKind button').forEach((b) => b.addEventListener('click', () => setChordKind(b.dataset.k)));
  $('dSightNew').addEventListener('click', () => { if (st.mode === 'sight') next(); });
  buildChordNames();
  function buildNames() {
    const names = $('dNames');
    names.innerHTML = '';
    for (const n of answerNames(candidates())) {
      const b = document.createElement('button');
      b.textContent = n;
      b.addEventListener('click', () => onName(n));
      names.appendChild(b);
    }
  }

  // ---------- Oma taso ----------
  function buildCustom() {
    const cfg = { ...DEFAULT_CUSTOM, ...store.load('customLevel', DEFAULT_CUSTOM) };
    const fill = (id, opts, val) => {
      const s = $(id);
      s.innerHTML = '';
      for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); }
      s.value = String(val);
    };
    const range = [];
    for (let m = 36; m <= 96; m++) if (isWhite(m)) range.push([m, fullName(m)]);
    fill('dcClef', Object.entries(CLEF_LABELS), cfg.clef);
    fill('dcLo', range, cfg.lo);
    fill('dcHi', range, cfg.hi);
    fill('dcLedger', [0, 1, 2, 3, 4].map((n) => [n, n === 0 ? 'Ei apuviivoja' : `Enintään ${n}`]), cfg.ledger);
    fill('dcAcc', Object.entries(ACC_LABELS), cfg.acc);
    const keys = [];
    for (let sf = -6; sf <= 6; sf++) keys.push([sf, keyName(sf)]);
    fill('dcKey', keys, cfg.sf);
  }
  function readCustom() {
    const cfg = {
      clef: $('dcClef').value, lo: +$('dcLo').value, hi: +$('dcHi').value,
      ledger: +$('dcLedger').value, acc: $('dcAcc').value, sf: +$('dcKey').value,
    };
    store.save('customLevel', cfg);
    LEVELS[CUSTOM] = customLevel(cfg);
    setLevel(CUSTOM);
  }
  buildCustom();
  for (const id of ['dcClef', 'dcLo', 'dcHi', 'dcLedger', 'dcAcc', 'dcKey']) $(id).addEventListener('change', readCustom);
  buildNames();
  $('dCustom').classList.toggle('show', st.level === CUSTOM);
  document.querySelectorAll('#dModes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('dStart').addEventListener('click', startChallenge);
  $('dBannerBtn').addEventListener('click', () => setLevel(Math.min(st.level + 1, CUSTOM - 1)));
  const hintsEl = $('dHints');
  for (const [v, t] of Object.entries(HINT_MODES)) { const o = document.createElement('option'); o.value = v; o.textContent = t; hintsEl.appendChild(o); }
  hintsEl.value = st.hintMode;
  hintsEl.addEventListener('change', () => { st.hintMode = hintsEl.value; store.save('hintMode', st.hintMode); render(); if (st.target && !st.locked) setFeedback(landmarkText(), ''); });
  $('dReset').addEventListener('click', () => {
    if (!confirm('Nollataanko nuotinluvun tilastot?')) return;
    st.stats = {};
    store.save('stats', {});
    updatePanel();
  });

  layout();
  buildLevels();
  updatePanel();
  setMode(st.mode);
  onThemeChange(() => render());

  return {
    activate() { st.active = true; setKeyboardRange(); keyboard.setMarks(new Set()); },
    deactivate() { st.active = false; stopChallenge(false); },
    get state() { return st; },
  };
}
