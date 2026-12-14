// Rytmi-, korvakuulo- ja tekniikkatreenit (välilehti "Rytmi & korva").
// Logiikka on moduuleissa rhythm.js, ear.js ja technique.js; tämä tiedosto hoitaa näkymän ja äänet.
import * as audio from './audio.js';
import { onInput } from './input.js';
import { name, octave } from './music.js';
import * as store from './storage.js';
import { PATTERNS, BEATS_PER_BAR, countLabel, beatMs, expectedTimes, hitWindow, matchTaps, summarize, describeOffset, grade } from './rhythm.js';
import { PROGRESSIONS, KEYS, PATTERNS as ACC_PATTERNS, transposeAll, accompId } from './accomp.js';
import { parseProgression, parseChordSymbol, judgeBars } from './chords.js';
import { MAJOR_NAMES, MINOR_NAMES, exerciseId, exerciseTitle, bestTempos, keyLabel } from './technique.js';
import { EAR_LEVELS, makeQuestion, isCorrect, describe, statKey, isChordAnswer, chordStep, melodyStep } from './ear.js';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const BARS = 4;
const COLORS = { hyvä: 'var(--ok)', lähellä: '#c98a12', heikko: 'var(--bad)' };

const KINDS = ['rhythm', 'ear', 'tech', 'chords'];

/** openExercise(id): avaa tekniikkaharjoituksen kappalenäkymään. */
export function createTrainers({ keyboard, onPractice, openExercise }) {
  let active = false;
  let kind = store.load('trainKind', 'rhythm');
  if (!KINDS.includes(kind)) kind = 'rhythm';

  // =====================================================================
  // Rytmi
  // =====================================================================
  const r = {
    pattern: Math.min(Math.max(store.load('rhythmPattern', 0), 0), PATTERNS.length - 1),
    bpm: store.load('rhythmBpm', 80),
    lat: store.load('rhythmLatency', 0),
    best: store.load('rhythmBest', {}),
    run: null, // { expected, window, taps, start, end, oscs, timer, raf, listen }
  };
  const svg = $('rStaff');
  const X0 = 24, X1 = 384;

  function svgEl(tag, attrs, parent = svg) {
    const e = document.createElementNS(NS, tag);
    // Värit tyylinä, jotta CSS-muuttujat (tumma teema) toimivat
    for (const k in attrs) if (k === 'fill' || k === 'stroke') e.style[k] = attrs[k]; else e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }
  const beatX = (b) => X0 + ((X1 - X0) * b) / BEATS_PER_BAR;

  function drawPattern(result) {
    svg.innerHTML = '';
    const beats = PATTERNS[r.pattern].beats;
    for (let b = 0; b <= BEATS_PER_BAR; b++) {
      svgEl('line', { x1: beatX(b), x2: beatX(b), y1: 8, y2: 90, stroke: b % BEATS_PER_BAR ? 'var(--line)' : 'var(--grey)', 'stroke-width': b % BEATS_PER_BAR ? 1 : 1.5 });
    }
    svgEl('line', { x1: X0, x2: X1, y1: 34, y2: 34, stroke: 'var(--ink)', 'stroke-width': 1 });
    for (const b of beats) {
      svgEl('circle', { cx: beatX(b), cy: 34, r: 7, fill: 'var(--accent)' });
      const t = svgEl('text', { x: beatX(b), y: 18, 'text-anchor': 'middle', 'font-size': 12, fill: 'var(--muted)' });
      t.textContent = countLabel(b);
    }
    // Napautukset riveittäin tahdeittain: x = todellinen ajankohta tahdin sisällä
    if (r.run && r.run.taps.length) {
      const bar = beatMs(r.bpm) * BEATS_PER_BAR;
      const start = r.run.expected[0] - beats[0] * beatMs(r.bpm);
      const hitAt = new Map();
      if (result) for (const h of result.hits) hitAt.set(Math.round(r.run.expected[h.index] + h.offset), h.offset);
      for (const t of r.run.taps) {
        const rel = t - start;
        const row = Math.floor(rel / bar);
        if (row < 0 || row >= BARS) continue;
        const x = X0 + ((X1 - X0) * (rel - row * bar)) / bar;
        const off = hitAt.get(Math.round(t));
        const col = off === undefined ? (result ? 'var(--grey)' : 'var(--accent)') : COLORS[grade(off)];
        svgEl('circle', { cx: x, cy: 54 + row * 10, r: 3.5, fill: col });
      }
    }
    if (r.run && r.run.cursor !== undefined) {
      svgEl('line', { id: 'rCursor', x1: r.run.cursor, x2: r.run.cursor, y1: 8, y2: 90, stroke: 'var(--accent)', 'stroke-width': 2, opacity: 0.6 });
    }
  }

  function buildPatterns() {
    const box = $('rPatterns');
    box.innerHTML = '';
    PATTERNS.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'lvl' + (i === r.pattern ? ' active' : '');
      b.append(p.title);
      const sm = document.createElement('small');
      const best = r.best[i];
      sm.textContent = p.beats.map(countLabel).join(' ') + (best ? ` · paras ${best.score} p (${best.bpm})` : '');
      b.appendChild(sm);
      b.addEventListener('click', () => { stopRhythm(); r.pattern = i; store.save('rhythmPattern', i); buildPatterns(); drawPattern(); });
      box.appendChild(b);
    });
  }

  function rFeedback(text, cls) {
    const el = $('rFeedback');
    el.textContent = text || ' ';
    el.className = 'feedback' + (cls ? ' ' + cls : '');
  }

  function stopRhythm() {
    const run = r.run;
    if (!run) return;
    for (const o of run.oscs) { try { o.stop(0); } catch (e) { /* jo loppunut */ } }
    clearTimeout(run.timer);
    cancelAnimationFrame(run.raf);
    r.run = null;
    $('rStart').textContent = 'Aloita';
    drawPattern();
  }

  /** Ajasta naksaukset; palauttaa ensimmäisen tahdin alun (perf-aika) tai null ilman ääntä. */
  function schedule(listen) {
    const clk = audio.clock();
    const beat = beatMs(r.bpm) / 1000;
    const beats = PATTERNS[r.pattern].beats;
    const oscs = [];
    const t0 = (clk ? clk.now : 0) + 0.2;
    const bars = listen ? 1 : BARS;
    if (clk) {
      for (let i = 0; i < BEATS_PER_BAR * (1 + bars); i++) {
        const o = audio.click(i % BEATS_PER_BAR === 0, t0 + i * beat, listen && i >= BEATS_PER_BAR ? 900 : undefined);
        if (o) oscs.push(o);
      }
      if (listen) {
        for (const b of beats) {
          const o = audio.click(true, t0 + (BEATS_PER_BAR + b) * beat, 620);
          if (o) oscs.push(o);
        }
      }
    }
    const barStart = clk ? clk.toPerf(t0 + BEATS_PER_BAR * beat) : performance.now() + 200 + BEATS_PER_BAR * beat * 1000;
    return { barStart, oscs, bars };
  }

  function animate() {
    const run = r.run;
    if (!run) return;
    const bar = beatMs(r.bpm) * BEATS_PER_BAR;
    const rel = performance.now() - run.barStart;
    if (rel < 0) {
      const left = Math.ceil(-rel / beatMs(r.bpm));
      if (!run.listen) rFeedback(`Esilasku… ${Math.max(1, BEATS_PER_BAR - left + 1)}`, '');
      run.cursor = undefined;
    } else {
      const row = Math.min(run.bars - 1, Math.floor(rel / bar));
      run.cursor = X0 + ((X1 - X0) * (rel - row * bar)) / bar;
      if (!run.listen && !run.lastTap) rFeedback(`Tahti ${row + 1} / ${run.bars}`, '');
    }
    const c = svg.querySelector('#rCursor');
    if (c && run.cursor !== undefined) { c.setAttribute('x1', run.cursor); c.setAttribute('x2', run.cursor); }
    else if (!c !== (run.cursor === undefined)) drawPattern();
    run.raf = requestAnimationFrame(animate);
  }

  function startRhythm(listen) {
    stopRhythm();
    $('rSummary').className = 'summary rsum';
    const beats = PATTERNS[r.pattern].beats;
    const s = schedule(listen);
    const expected = expectedTimes(beats, r.bpm, s.bars, s.barStart + r.lat);
    const win = hitWindow(beats, r.bpm);
    const endAt = s.barStart + s.bars * BEATS_PER_BAR * beatMs(r.bpm);
    r.run = { expected, window: win, taps: [], barStart: s.barStart, bars: s.bars, oscs: s.oscs, listen, cursor: undefined };
    $('rStart').textContent = listen ? 'Aloita' : 'Lopeta';
    rFeedback(listen ? 'Kuuntele kuvio…' : 'Esilasku…', '');
    drawPattern();
    r.run.raf = requestAnimationFrame(animate);
    r.run.timer = setTimeout(() => (listen ? (stopRhythm(), rFeedback('Paina Aloita ja taputa sama rytmi.', '')) : finishRhythm()), endAt - performance.now() + win + 50);
  }

  function finishRhythm() {
    const run = r.run;
    if (!run) return;
    cancelAnimationFrame(run.raf);
    clearTimeout(run.timer);
    const result = matchTaps(run.expected, run.taps, run.window);
    const sum = summarize(result, run.expected.length);
    r.run = null;
    $('rStart').textContent = 'Aloita';
    const lines = [`<b>${sum.score} pistettä</b> · osui ${sum.hits}/${run.expected.length}` + (sum.extra ? ` · ylimääräisiä ${sum.extra}` : '')];
    if (sum.hits) {
      lines.push(`Keskimäärin ${describeOffset(sum.mean)}, keskimääräinen heitto ${Math.round(sum.meanAbs)} ms.`);
      if (Math.abs(sum.mean) > 25 && Math.abs(sum.mean) > sum.meanAbs * 0.7) {
        lines.push(sum.mean > 0 ? 'Olit johdonmukaisesti jäljessä: kuuntele naksausta ja yritä osua sen kanssa yhtä aikaa.' : 'Kiirehdit: anna lyönnin tulla, älä ennakoi.');
      }
    }
    const box = $('rSummary');
    box.innerHTML = lines.join('<br>');
    box.className = 'summary rsum show' + (sum.score < 50 ? ' weak' : '');
    rFeedback('', '');
    const prev = r.best[r.pattern];
    if (sum.hits && (!prev || sum.score > prev.score)) {
      r.best[r.pattern] = { score: sum.score, bpm: r.bpm };
      store.save('rhythmBest', r.best);
      buildPatterns();
    }
    // Pidä viimeisimmän kierroksen napautukset näkyvissä
    r.last = { taps: run.taps, expected: run.expected, result };
    drawLast();
  }

  function drawLast() {
    if (!r.last) return;
    r.run = { taps: r.last.taps, expected: r.last.expected };
    drawPattern(r.last.result);
    r.run = null;
  }

  function tap() {
    const t = performance.now();
    const run = r.run;
    if (!active || kind !== 'rhythm' || !run || run.listen) return;
    onPractice();
    if (t < run.expected[0] - run.window) return; // esilaskun aikana
    run.taps.push(t);
    let best = Infinity;
    for (const e of run.expected) if (Math.abs(t - e) < Math.abs(best)) best = t - e;
    run.lastTap = true;
    if (Math.abs(best) <= run.window) rFeedback(describeOffset(best), grade(best) === 'heikko' ? 'bad' : grade(best) === 'hyvä' ? 'ok' : '');
    else rFeedback('Ylimääräinen isku', 'bad');
    drawPattern();
  }

  $('rStart').addEventListener('click', () => {
    if (r.run && !r.run.listen) { finishRhythm(); return; }
    r.last = null;
    startRhythm(false);
  });
  $('rListen').addEventListener('click', () => { r.last = null; startRhythm(true); });
  const pad = $('rPad');
  pad.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    tap();
    pad.classList.add('hit');
    setTimeout(() => pad.classList.remove('hit'), 90);
  });
  document.addEventListener('keydown', (ev) => {
    if (!active || kind !== 'rhythm' || ev.key !== ' ' || ev.repeat) return;
    ev.preventDefault();
    tap();
  });
  document.addEventListener('keyup', (ev) => { if (active && kind === 'rhythm' && ev.key === ' ') ev.preventDefault(); });
  const bpmEl = $('rBpm');
  bpmEl.value = r.bpm;
  $('rBpmVal').textContent = r.bpm;
  bpmEl.addEventListener('input', () => { stopRhythm(); r.bpm = +bpmEl.value; $('rBpmVal').textContent = r.bpm; store.save('rhythmBpm', r.bpm); });
  const latEl = $('rLat');
  latEl.value = r.lat;
  $('rLatVal').textContent = r.lat + ' ms';
  latEl.addEventListener('input', () => { r.lat = +latEl.value; $('rLatVal').textContent = r.lat + ' ms'; store.save('rhythmLatency', r.lat); });

  // =====================================================================
  // Korvakuulo
  // =====================================================================
  const e = {
    level: Math.min(Math.max(store.load('earLevel', 0), 0), EAR_LEVELS.length - 1),
    anyOct: store.load('earAnyOctave', true),
    stats: store.load('earStats', {}), // avain -> { ok, n }
    q: null, missed: false, locked: false, timer: null,
    found: new Set(), pos: 0, playId: 0, // sointu: löydetyt sävelluokat; melodia: vuorossa oleva nuotti
    ok: 0, bad: 0, streak: 0,
  };

  function eFeedback(text, cls) {
    const el = $('eFeedback');
    el.textContent = text || ' ';
    el.className = 'feedback' + (cls ? ' ' + cls : '');
  }

  function playQuestion() {
    if (!e.q) return;
    const id = ++e.playId; // uusi soitto keskeyttää edellisen melodian
    if (e.q.kind === 'chord') {
      for (const m of e.q.notes) audio.play(m, 1.4, 70);
      return;
    }
    const gap = e.q.kind === 'melody' ? 600 : 750;
    e.q.notes.forEach((m, i) => {
      if (!i) { audio.play(m, 0.9); return; }
      setTimeout(() => { if (active && kind === 'ear' && e.playId === id) audio.play(m, e.q.kind === 'melody' ? 0.55 : 0.9); }, i * gap);
    });
  }

  function prompt(reveal) {
    const box = $('ePrompt');
    box.innerHTML = '';
    if (!e.q) return;
    const main = document.createElement('div');
    const first = `${name(e.q.notes[0])}${octave(e.q.notes[0])}`;
    if (e.q.kind === 'note') main.textContent = reveal ? name(e.q.target) + octave(e.q.target) : '?';
    else if (e.q.kind === 'chord') main.textContent = reveal ? describe(e.q) : `${name(e.q.target)} + ?`;
    else if (e.q.kind === 'melody') {
      // Soitetut nuotit näkyvät nimillä, loput kysymysmerkkeinä
      main.textContent = e.q.notes.map((m, i) => (reveal || i < e.pos ? name(m) : i === 0 ? first : '?')).join(' · ');
    } else main.textContent = reveal ? describe(e.q) : `${first} → ?`;
    box.append(main);
  }

  /** Laatunapit sointutasoille. */
  function buildChoices() {
    const box = $('eChoices');
    const L = EAR_LEVELS[e.level];
    box.innerHTML = '';
    box.classList.toggle('show', L.kind === 'chord');
    if (L.kind !== 'chord') return;
    for (const qual of L.qualities) {
      const b = document.createElement('button');
      b.textContent = qual[0].toUpperCase() + qual.slice(1);
      b.dataset.q = qual;
      b.addEventListener('click', () => onChoice(qual));
      box.appendChild(b);
    }
  }

  function nextQuestion() {
    clearTimeout(e.timer);
    e.q = makeQuestion(EAR_LEVELS[e.level], Math.random, e.q);
    e.missed = false;
    e.locked = false;
    e.found = new Set();
    e.pos = 0;
    keyboard.setMarks(new Set(e.q.kind === 'note' ? [] : [e.q.notes[0]]));
    prompt(false);
    eFeedback('', '');
    playQuestion();
  }

  function record(ok) {
    const k = statKey(e.q);
    const s = e.stats[k] || { ok: 0, n: 0 };
    s.n++;
    if (ok) s.ok++;
    e.stats[k] = s;
    store.save('earStats', e.stats);
  }

  function updateEarPanel() {
    $('eOk').textContent = e.ok;
    $('eBad').textContent = e.bad;
    $('eStreak').textContent = e.streak;
    const ul = $('eWeak');
    ul.innerHTML = '';
    const rows = Object.entries(e.stats).filter(([, s]) => s.n >= 3).map(([k, s]) => [k, s.ok / s.n, s.n]).sort((a, b) => a[1] - b[1]).slice(0, 4);
    for (const [k, p, n] of rows) {
      const li = document.createElement('li');
      const l = document.createElement('span');
      l.textContent = k;
      const rr = document.createElement('span');
      rr.className = 't';
      rr.textContent = `${Math.round(p * 100)} % (${n})`;
      li.append(l, rr);
      ul.appendChild(li);
    }
  }

  function solved(replay) {
    e.locked = true;
    if (!e.missed) { e.ok++; e.streak++; record(true); }
    updateEarPanel();
    prompt(true);
    eFeedback(e.missed ? 'Nyt oikein.' : 'Oikein!', 'ok');
    if (replay) { keyboard.setMarks(new Set(e.q.notes)); playQuestion(); }
    e.timer = setTimeout(nextQuestion, replay ? 1800 : 1100);
  }

  function missed(text) {
    if (!e.missed) { e.missed = true; e.bad++; e.streak = 0; record(false); updateEarPanel(); }
    eFeedback(text, 'bad');
  }

  function onChoice(qual) {
    if (!active || kind !== 'ear' || !e.q || e.locked || e.q.kind !== 'chord') return;
    onPractice();
    if (isChordAnswer(e.q, qual)) solved(true);
    else missed(`Ei ${qual}. Kuuntele uudelleen.`);
  }

  function onEarNote(m) {
    if (!active || kind !== 'ear' || !e.q || e.locked) return;
    onPractice();
    if (e.q.kind === 'chord') {
      const r = chordStep(e.q, e.found, m);
      keyboard.flash(m, r === 'wrong' ? 'bad' : 'ok');
      if (r === 'done') solved(false);
      else if (r === 'wrong') { e.found = new Set(); missed(`${name(m)} ei kuulu sointuun. Aloita alusta.`); }
      else eFeedback(`${e.found.size}/${e.q.notes.length} säveltä`, '');
      return;
    }
    if (e.q.kind === 'melody') {
      const r = melodyStep(e.q, e.pos, m, e.anyOct);
      keyboard.flash(m, r === 'wrong' ? 'bad' : 'ok');
      if (r === 'wrong') { missed(`Soitit ${name(m)}${octave(m)}. Kokeile ${e.pos + 1}. nuottia uudelleen.`); return; }
      e.pos++;
      if (r === 'done') solved(false);
      else { prompt(false); eFeedback(`${e.pos}/${e.q.notes.length}`, ''); }
      return;
    }
    if (e.q.notes.length > 1 && m === e.q.notes[0] && m !== e.q.target) return; // alkunuotin kokeilu
    if (isCorrect(e.q, m, e.anyOct)) {
      keyboard.flash(m, 'ok');
      solved(false);
    } else {
      keyboard.flash(m, 'bad');
      missed(`Soitit ${name(m)}${octave(m)}. Kuuntele uudelleen ja kokeile.`);
    }
  }

  function buildEarLevels() {
    const box = $('eLevels');
    box.innerHTML = '';
    EAR_LEVELS.forEach((L, i) => {
      const b = document.createElement('button');
      b.className = 'lvl' + (i === e.level ? ' active' : '');
      b.append(L.title);
      const sm = document.createElement('small');
      sm.textContent = L.sub;
      b.appendChild(sm);
      b.addEventListener('click', () => { e.level = i; store.save('earLevel', i); buildEarLevels(); earHelp(); buildChoices(); if (active && kind === 'ear') nextQuestion(); });
      box.appendChild(b);
    });
  }

  const HELP = {
    note: 'Sivu soittaa nuotin. Etsi se koskettimistolta korvakuulolta. Soita uudelleen -napista kuulet sen taas.',
    interval: 'Sivu soittaa kaksi nuottia peräkkäin. Ensimmäinen on merkitty; soita toinen.',
    chord: 'Sivu soittaa soinnun, jonka pohjasävel on merkitty. Valitse laatu napista tai soita soinnun sävelet (oktaavilla ja järjestyksellä ei väliä).',
    melody: 'Sivu soittaa lyhyen melodian C-duurista. Ensimmäinen nuotti on merkitty; soita koko melodia perässä alusta alkaen.',
  };
  function earHelp() { $('eHelp').textContent = HELP[EAR_LEVELS[e.level].kind]; }

  $('eReplay').addEventListener('click', playQuestion);
  $('eSkip').addEventListener('click', () => {
    if (!e.q || e.locked) return;
    e.locked = true;
    if (!e.missed) { e.bad++; e.streak = 0; record(false); updateEarPanel(); }
    keyboard.setMarks(new Set(e.q.notes));
    prompt(true);
    eFeedback('Kuuntele vielä kerran.', '');
    playQuestion();
    e.timer = setTimeout(nextQuestion, Math.max(2200, e.q.notes.length * 600 + 1200));
  });
  const anyEl = $('eAnyOct');
  anyEl.checked = e.anyOct;
  anyEl.addEventListener('change', () => { e.anyOct = anyEl.checked; store.save('earAnyOctave', e.anyOct); });

  // =====================================================================
  // Tekniikka
  // =====================================================================
  const t = { type: 'scale', mode: 'maj', key: 0, hands: 'R', octaves: 1, ...store.load('techSel', {}) };

  function techRender() {
    store.save('techSel', t);
    for (const [id, k] of [['tType', 'type'], ['tMode', 'mode'], ['tHands', 'hands'], ['tOct', 'octaves']]) {
      document.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle('active', b.dataset.v === String(t[k])));
    }
    $('tOct').style.display = t.type === 'cad' ? 'none' : '';
    const best = bestTempos(store.load('songBest', {}), t);
    const names = t.mode === 'maj' ? MAJOR_NAMES : MINOR_NAMES;
    const box = $('tKeys');
    box.innerHTML = '';
    names.forEach((n, key) => {
      const b = document.createElement('button');
      b.className = key === t.key ? 'active' : '';
      b.dataset.key = key;
      b.append(n);
      const sm = document.createElement('small');
      sm.textContent = best[key] ? best[key].bpm : ' ';
      b.appendChild(sm);
      b.addEventListener('click', () => { t.key = key; techRender(); });
      box.appendChild(b);
    });
    $('tStart').textContent = 'Harjoittele: ' + exerciseTitle(t);
    // Sivupaneeli: paras tempo sävellajeittain tälle valinnalle
    const what = { scale: 'asteikot', arp: 'murtosoinnut', cad: 'kadenssit' }[t.type];
    $('tBestNote').textContent = `${t.mode === 'maj' ? 'Duuri' : 'Molli'}${what}, ${exerciseTitle(t).split(' · ').slice(1).join(', ')}. Tempo-tilan paras kierros (bpm, osumatarkkuus).`;
    const ul = $('tBest');
    ul.innerHTML = '';
    const keys = Object.keys(best).map(Number);
    if (!keys.length) { const li = document.createElement('li'); li.textContent = 'Ei vielä tuloksia.'; ul.appendChild(li); }
    for (const key of keys) {
      const li = document.createElement('li');
      const l = document.createElement('span');
      l.textContent = keyLabel(t.mode, key);
      const r = document.createElement('span');
      r.className = 't';
      r.textContent = `${best[key].bpm} bpm · ${best[key].acc} %`;
      li.append(l, r);
      ul.appendChild(li);
    }
  }
  for (const [id, k] of [['tType', 'type'], ['tMode', 'mode'], ['tHands', 'hands'], ['tOct', 'octaves']]) {
    document.querySelectorAll(`#${id} button`).forEach((b) => b.addEventListener('click', () => {
      t[k] = k === 'octaves' ? +b.dataset.v : b.dataset.v;
      techRender();
    }));
  }
  $('tStart').addEventListener('click', () => openExercise(exerciseId(t)));

  // =====================================================================
  // Sointumerkit
  // =====================================================================
  const c = {
    prog: store.load('chordProg', 'pop'), key: store.load('chordKey', 0), custom: store.load('chordCustom', 'C G Am F'),
    bpm: store.load('chordBpm', 80), play: store.load('chordPlay', false),
    pattern: store.load('chordPattern', 'block'), hands: store.load('chordHands', 'L'),
    run: null, // { chords, start, barMs, events, timers, oscs, raf, judged }
  };
  if (!ACC_PATTERNS[c.pattern]) c.pattern = 'block';

  /** Nykyinen kierto sointumerkkeinä (oma kierto ilman siirtoa). */
  function currentChords() {
    if (c.prog === 'oma') return parseProgression(c.custom).chords;
    const p = PROGRESSIONS.find((x) => x.id === c.prog) || PROGRESSIONS[0];
    return transposeAll(p.chords, c.key);
  }

  function cFeedback(text, cls) {
    const el = $('cFeedback');
    el.textContent = text || ' ';
    el.className = 'feedback' + (cls ? ' ' + cls : '');
  }

  const pcName = (p) => name(60 + p);

  function drawChart(cur = -1, results = []) {
    const box = $('cChart');
    box.innerHTML = '';
    currentChords().forEach((sym, i) => {
      const d = document.createElement('div');
      const r = results[i];
      d.className = 'cbar' + (i === cur ? ' cur' : '') + (r ? (r.ok ? ' ok' : ' bad') : '');
      d.append(sym);
      const sm = document.createElement('small');
      if (r && !r.ok) sm.textContent = r.played.length ? [r.missing.length ? 'puuttui ' + r.missing.map(pcName).join(' ') : '', r.extra.length ? 'ylim. ' + r.extra.map(pcName).join(' ') : ''].filter(Boolean).join(', ') : 'ei soitettu';
      else sm.textContent = ' ';
      d.appendChild(sm);
      box.appendChild(d);
    });
  }

  function chordsRender() {
    $('cCustomRow').style.display = c.prog === 'oma' ? '' : 'none';
    $('cKey').disabled = c.prog === 'oma';
    document.querySelectorAll('#cPattern button').forEach((b) => b.classList.toggle('active', b.dataset.v === c.pattern));
    document.querySelectorAll('#cHands button').forEach((b) => b.classList.toggle('active', b.dataset.v === c.hands));
    const chords = currentChords();
    $('cStart').disabled = $('cOpen').disabled = !chords.length;
    if (c.prog === 'oma') {
      const bad = parseProgression(c.custom).bad;
      cFeedback(bad.length ? `Tuntematon sointumerkki: ${bad.join(', ')}` : chords.length ? '' : 'Kirjoita soinnut välilyönnein erotettuina.', bad.length ? 'bad' : '');
    }
    if (!c.run) drawChart();
  }

  function stopChords() {
    const run = c.run;
    if (!run) return;
    for (const o of run.oscs) { try { o.stop(0); } catch (err) { /* jo loppunut */ } }
    run.timers.forEach(clearTimeout);
    cancelAnimationFrame(run.raf);
    c.run = null;
    $('cStart').textContent = 'Aloita';
  }

  function startChords() {
    stopChords();
    const chords = currentChords();
    if (!chords.length) return;
    $('cSummary').className = 'summary rsum';
    const clk = audio.clock();
    const beat = 60 / c.bpm;
    const barMs = beat * 4000;
    const oscs = [];
    const t0 = (clk ? clk.now : 0) + 0.2;
    if (clk) {
      for (let i = 0; i < 4 * (chords.length + 1); i++) {
        const o = audio.click(i % 4 === 0, t0 + i * beat);
        if (o) oscs.push(o);
      }
    }
    const start = clk ? clk.toPerf(t0 + 4 * beat) : performance.now() + 200 + barMs;
    const timers = [];
    if (c.play) {
      chords.forEach((sym, i) => {
        const ch = parseChordSymbol(sym);
        timers.push(setTimeout(() => { for (const p of ch.pcs) audio.play(48 + ((p - ch.root + 12) % 12) + ch.root, beat * 3.6, 55); }, start + i * barMs - performance.now()));
      });
    }
    c.run = { chords, start, barMs, events: [], timers, oscs, judged: 0, results: [] };
    timers.push(setTimeout(finishChords, start + chords.length * barMs - performance.now() + 250));
    $('cStart').textContent = 'Lopeta';
    cFeedback('Esilasku…', '');
    const anim = () => {
      const run = c.run;
      if (!run) return;
      const rel = performance.now() - run.start;
      const bar = Math.floor(rel / run.barMs);
      if (rel < 0) cFeedback(`Esilasku… ${Math.min(4, Math.floor((rel + run.barMs) / (run.barMs / 4)) + 1)}`, '');
      // Arvioi tahdit sitä mukaa kuin ne päättyvät (pieni viive myöhästelyille)
      const done = Math.max(0, Math.min(run.chords.length, Math.floor((rel - 150) / run.barMs)));
      if (done > run.judged) {
        run.results = judgeBars(run.chords, run.events, run.start, run.barMs).slice(0, done);
        run.judged = done;
        const last = run.results[done - 1];
        cFeedback(last.ok ? `${last.symbol}: oikein` : `${last.symbol}: ${last.played.length ? 'ei aivan' : 'ei soitettu'}`, last.ok ? 'ok' : 'bad');
      }
      if (bar !== run.bar) { run.bar = bar; drawChart(bar, run.results); }
      run.raf = requestAnimationFrame(anim);
    };
    c.run.raf = requestAnimationFrame(anim);
  }

  function finishChords() {
    const run = c.run;
    if (!run) return;
    const results = judgeBars(run.chords, run.events, run.start, run.barMs);
    stopChords();
    const ok = results.filter((r) => r.ok).length;
    drawChart(-1, results);
    cFeedback('', '');
    const box = $('cSummary');
    box.innerHTML = `<b>${ok}/${results.length} tahtia oikein</b>` + (ok === results.length ? '<br>Hienoa! Kokeile nopeampaa tempoa tai säestyskuviota.' : '');
    box.className = 'summary rsum show' + (ok < results.length / 2 ? ' weak' : '');
  }

  function onChordNote(m) {
    if (!active || kind !== 'chords') return;
    onPractice();
    keyboard.flash(m, 'ok');
    if (c.run) c.run.events.push({ t: performance.now(), m });
  }

  const progEl = $('cProg');
  for (const p of PROGRESSIONS) progEl.add(new Option(p.title, p.id));
  progEl.add(new Option('Oma kierto', 'oma'));
  progEl.value = c.prog;
  if (progEl.value !== c.prog) { c.prog = 'pop'; progEl.value = 'pop'; }
  progEl.addEventListener('change', () => { stopChords(); c.prog = progEl.value; store.save('chordProg', c.prog); chordsRender(); });
  const keyEl = $('cKey');
  for (const k of KEYS) keyEl.add(new Option(k.name + '-duuri', k.shift));
  keyEl.value = c.key;
  keyEl.addEventListener('change', () => { stopChords(); c.key = +keyEl.value; store.save('chordKey', c.key); chordsRender(); });
  const customEl = $('cCustom');
  customEl.value = c.custom;
  customEl.addEventListener('input', () => { stopChords(); c.custom = customEl.value; store.save('chordCustom', c.custom); chordsRender(); });
  // Tietokoneen näppäimistö soittaa nuotteja: kirjoittaessa ei soiteta
  customEl.addEventListener('keydown', (ev) => ev.stopPropagation());
  const cBpmEl = $('cBpm');
  cBpmEl.value = c.bpm;
  $('cBpmVal').textContent = c.bpm;
  cBpmEl.addEventListener('input', () => { stopChords(); c.bpm = +cBpmEl.value; $('cBpmVal').textContent = c.bpm; store.save('chordBpm', c.bpm); });
  const cPlayEl = $('cPlay');
  cPlayEl.checked = c.play;
  cPlayEl.addEventListener('change', () => { c.play = cPlayEl.checked; store.save('chordPlay', c.play); });
  $('cStart').addEventListener('click', () => (c.run ? finishChords() : startChords()));
  document.querySelectorAll('#cPattern button').forEach((b) => b.addEventListener('click', () => { c.pattern = b.dataset.v; store.save('chordPattern', c.pattern); chordsRender(); }));
  document.querySelectorAll('#cHands button').forEach((b) => b.addEventListener('click', () => { c.hands = b.dataset.v; store.save('chordHands', c.hands); chordsRender(); }));
  $('cOpen').addEventListener('click', () => {
    const chords = currentChords();
    if (chords.length) { stopChords(); openExercise(accompId({ pattern: c.pattern, hands: c.hands, bpm: c.bpm, chords })); }
  });

  // =====================================================================
  // Yhteiset
  // =====================================================================
  onInput((ev) => {
    if (ev.type !== 'on') return;
    if (kind === 'rhythm') tap();
    else if (kind === 'ear') onEarNote(ev.note);
    else if (kind === 'chords') onChordNote(ev.note);
  });

  function setKind(k) {
    if (!KINDS.includes(k)) k = 'rhythm';
    kind = k;
    store.save('trainKind', k);
    document.querySelectorAll('#tKind button').forEach((b) => b.classList.toggle('active', b.dataset.kind === k));
    const show = (ids, on) => ids.forEach((id) => { $(id).style.display = on ? '' : 'none'; });
    show(['rBox', 'rSide'], k === 'rhythm');
    show(['eBox', 'eSide', 'eStatsCard'], k === 'ear');
    show(['tBox', 'tSide'], k === 'tech');
    show(['cBox', 'cSide'], k === 'chords');
    if (k === 'tech') techRender();
    if (k === 'chords') chordsRender();
    if (!active) return;
    $('kbdock').style.display = k === 'ear' || k === 'chords' ? '' : 'none';
    if (k !== 'rhythm') stopRhythm();
    if (k !== 'chords') stopChords();
    else keyboard.setRange(36, 84, 55);
    if (k !== 'ear') { clearTimeout(e.timer); keyboard.setMarks(new Set()); }
    else { keyboard.setRange(48, 84, 60); nextQuestion(); }
  }
  document.querySelectorAll('#tKind button').forEach((b) => b.addEventListener('click', () => setKind(b.dataset.kind)));

  buildPatterns();
  drawPattern();
  buildEarLevels();
  earHelp();
  buildChoices();
  updateEarPanel();
  setKind(kind);

  return {
    activate() { active = true; setKind(kind); },
    deactivate() { if (active) keyboard.setMarks(new Set()); active = false; stopRhythm(); stopChords(); clearTimeout(e.timer); },
    wantsKeyboard: () => kind === 'ear' || kind === 'chords',
  };
}
