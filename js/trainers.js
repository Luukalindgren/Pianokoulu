// Rytmi-, korvakuulo- ja tekniikkatreenit (välilehti "Rytmi & korva").
// Logiikka on moduuleissa rhythm.js, ear.js ja technique.js; tämä tiedosto hoitaa näkymän ja äänet.
import * as audio from './audio.js';
import { onInput } from './input.js';
import { name, octave } from './music.js';
import * as store from './storage.js';
import { PATTERNS, BEATS_PER_BAR, countLabel, beatMs, expectedTimes, hitWindow, matchTaps, summarize, describeOffset, grade } from './rhythm.js';
import { MAJOR_NAMES, MINOR_NAMES, exerciseId, exerciseTitle, bestTempos, keyLabel } from './technique.js';
import { EAR_LEVELS, makeQuestion, isCorrect, describe, statKey, isChordAnswer, chordStep, melodyStep } from './ear.js';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const BARS = 4;
const COLORS = { hyvä: 'var(--ok)', lähellä: '#c98a12', heikko: 'var(--bad)' };

const KINDS = ['rhythm', 'ear', 'tech'];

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
  // Yhteiset
  // =====================================================================
  onInput((ev) => {
    if (ev.type !== 'on') return;
    if (kind === 'rhythm') tap();
    else if (kind === 'ear') onEarNote(ev.note);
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
    if (k === 'tech') techRender();
    if (!active) return;
    $('kbdock').style.display = k === 'ear' ? '' : 'none';
    if (k !== 'rhythm') stopRhythm();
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
    deactivate() { if (active) keyboard.setMarks(new Set()); active = false; stopRhythm(); clearTimeout(e.timer); },
    wantsKeyboard: () => kind === 'ear',
  };
}
