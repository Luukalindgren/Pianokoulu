// Kappaleharjoittelu. Tilat:
//   wait   – kappale etenee ja pysähtyy jokaiseen nuottiin/sointuun kunnes soitat sen
//   tempo  – kappale etenee valitulla tempolla, osumat ja ohitukset lasketaan
//   listen – kuuntele kappale ja katso koskettimia
// Näkymät: staff (nuotit isolla nuottiviivastolla) ja fall (putoavat nuotit koskettimiston yllä).
import { G_CLEF, F_CLEF } from './clefs.js';
import { isWhite, name, diaOf, BOTTOM_DIA } from './music.js';
import { onInput } from './input.js';
import * as audio from './audio.js';
import * as store from './storage.js';
import * as songs from './songs.js';
import { colors } from './theme.js';
import { layoutStaff, beatToSec, keyName, chordLabels, fitLabels } from './notation.js';
import { drawEvents, drawKeySignature, keySigWidth } from './notedraw.js';
import * as trouble from './trouble.js';
import * as dyn from './dynamics.js';
import { simplify, VERSIONS } from './simplify.js';
import { spbAt, beatsOf, leadIn, countBeat } from './countin.js';
import * as timing from './timing.js';
import * as play from './songplay.js';
import * as bkr from './backing.js';
import { createBacking } from './backingview.js';

const $ = (id) => document.getElementById(id);
const COL = {}; // teeman värit, päivitetään joka ruudulla (js/theme.js)
const HAND_LABEL = { R: 'Oikea käsi', L: 'Vasen käsi', S: 'Jaa keski-C:stä', X: 'Ei mukana' };

export function createPractice({ keyboard, onPractice, showLibrary }) {
  const staffCv = $('sStaff');
  const fallCv = $('fall');
  const sctx = staffCv.getContext('2d');
  const fctx = fallCv.getContext('2d');
  const clefG = new Path2D(G_CLEF);
  const clefF = new Path2D(F_CLEF);

  const S = {
    active: false,
    song: null,
    notes: [],
    steps: [],
    mode: store.load('songMode', 'wait'),
    hands: store.load('songHands', 'B'),
    view: store.load('songView', 'staff'),
    tempo: 1,
    zoom: store.load('songZoom', 1),
    accomp: store.load('songAccomp', true),
    keysHint: store.load('songKeysHint', true),
    names: store.load('songNames', false),
    metro: store.load('songMetro', false),
    countIn: store.load('songCountIn', true),
    count: -1,
    rhythm: store.load('songRhythm', true),
    fingers: store.load('songFingers', true),
    chordSyms: store.load('songChordSyms', true),
    chordLabels: [],
    editing: false,
    editList: [],
    editIdx: 0,
    trouble: { bars: {} },
    dynOn: store.load('songDynamics', true),
    dynMarks: [],
    dynStats: dyn.newStats(),
    lastBar: -1,
    events: { G: [], F: [] },
    autoTempo: store.load('songAutoTempo', false),
    time: 0,
    playing: false,
    last: 0,
    ptr: 0,
    judge: 0,
    stepIdx: 0,
    loopA: 1,
    loopB: 1,
    loop: false,
    stats: { hit: 0, miss: 0, wrong: 0 },
    maxD: 1,
    raf: 0,
    sounding: new Map(),
    scrubbing: false, // edistymispalkkia vedetään: kello ja tausta odottavat
    held: false, // Odota-tila pysähtyi soittamattomaan askeleeseen (tausta tauolla)
  };

  // Taustasoitto (MP3, bändi-MIDI, YouTube): ohjaus seuraa valitun lähteen kelloa.
  const bkv = createBacking({
    onExternalPause: () => { if (S.playing) { S.playing = false; updatePlayBtn(); } },
    onSourceChange: () => { const p = bkv.player(); if (p) p.pause(); updateTempoLabel(); },
  });

  // ---------- Kappaleen valmistelu ----------
  function prepare() {
    Object.assign(S, play.prepareNotes(S.song, S.hands, S.mode));
    layoutNotation();
    const forDyn = S.notes.some((n) => n.active) ? S.notes.filter((n) => n.active) : S.notes;
    S.dynMarks = dyn.markings(forDyn.map((n) => ({ v: n.v, bar: barOf(n.t) })));
    let lo = 127, hi = 0;
    for (const n of S.notes) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
    if (lo > hi) { lo = 48; hi = 72; }
    keyboard.setRange(Math.min(lo, 60), Math.max(hi, 60), 60);
  }

  /** Nuottikuva (rytmit, tauot, etumerkit) kummallekin viivastolle. */
  function layoutNotation() {
    const song = S.song;
    const [num, den] = song.timeSig.split('/').map(Number);
    const beatGroup = den === 8 && num % 3 === 0 ? 1.5 : 1;
    for (const staff of ['G', 'F']) {
      const notes = S.notes.filter((n) => n.staff === staff).map((n) => ({ m: n.m, b: n.b, bd: n.bd, letter: n.letter, ref: n }));
      const ev = layoutStaff(notes, song.barsB, { sf: song.sf, bottomDia: BOTTOM_DIA[staff], beatGroup });
      for (const e of ev) { e.t = beatToSec(song.tmap, e.b); e.tEnd = beatToSec(song.tmap, e.b + e.len); }
      S.events[staff] = ev;
    }
    // sointumerkit: kappaleen omat tai nuoteista tunnistetut
    S.chordLabels = chordLabels(song).map((c) => ({ ...c, t: beatToSec(song.tmap, c.b) }));
  }

  function barCount() { return Math.max(1, S.song.bars.filter((b) => b < S.song.duration - 0.01).length); }
  function loopStart() { return S.loop ? S.song.bars[S.loopA - 1] ?? 0 : play.songStart(S.notes, S.song.bars); }
  function loopEnd() {
    if (!S.loop) return S.song.duration;
    return S.song.bars[S.loopB] ?? S.song.duration;
  }

  const lowerBound = (t) => play.lowerBound(S.notes, t);

  /** Siirry alkuun (tai silmukan alkuun) ja nollaa tulokset. */
  function reset(keepPlaying = false) {
    if (S.editing) startEditing(false);
    const a = loopStart(), b = loopEnd();
    play.resetRange(S, a, b);
    // Tempotilassa yhden tahdin esisyke (jos päällä)
    S.time = a - (useCountIn() ? leadIn(countSpb(), beatsPerBar()) : S.mode === 'wait' ? 0.6 : 1.0);
    S.count = -1;
    S.seekT = undefined;
    S.ptr = lowerBound(S.time);
    S.dynStats = dyn.newStats();
    S.tmStats = timing.newStats();
    S.holding = new Map();
    for (const n of S.notes) delete n.tm;
    showDyn('', '');
    S.lastBar = S.song ? barOf(loopStart()) : -1;
    S.playing = keepPlaying;
    S.held = false;
    bkv.stopAll(); // seuraava ruutu käynnistää taustan uudesta kohdasta
    audio.allOff();
    $('sSummary').classList.remove('show');
    updatePlayBtn();
    updateInfo();
  }

  // ---------- Silmukka ----------
  function frame(now) {
    S.raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - (S.last || now)) / 1000);
    S.last = now;
    Object.assign(COL, colors());
    if (S.playing && !S.scrubbing) advance(dt);
    syncBacking();
    updateMarks();
    if (S.view === 'staff') drawStaff(); else drawFall();
    drawCount();
  }

  /** Esisykkeen numero (1-2-3-4) näkymän keskelle. */
  function drawCount() {
    $('sView').dataset.count = S.playing ? S.count + 1 : 0; // testejä varten
    if (S.count < 0 || !S.playing) return;
    const cv = S.view === 'staff' ? staffCv : fallCv, c = S.view === 'staff' ? sctx : fctx;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    c.save();
    c.font = `700 ${Math.round(Math.min(W, H) * 0.35)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.globalAlpha = 0.85;
    c.fillStyle = S.count === 0 ? COL.accent : COL.ink;
    c.fillText(String(S.count + 1), W / 2, H / 2);
    c.restore();
  }

  function beatSec() { return 60 / (S.song.bpm || 120); }
  function beatsPerBar() { return beatsOf(S.song.timeSig); }
  const useCountIn = () => S.mode === 'tempo' && S.countIn;
  /** Esisykkeen iskun pituus silmukan (tai kappaleen) alkukohdan tempossa. */
  function countSpb() { return spbAt(S.song.tmap, loopStart(), beatSec()); }

  function advance(dt) {
    const prev = S.time;
    const end = loopEnd();
    // Kello: soiva tausta määrää ajan (midiTime = sourceTime - siirto); muuten oma kello.
    // Taustan käynnistyessä tai puskuroidessa aika odottaa.
    let nt = S.time + dt * S.tempo;
    const src = bkv.player();
    if (src) {
      const st = src.state();
      if (st === 'running') nt = Math.max(S.time, bkr.toMidi(src.time(), bkv.offsetMs()));
      else if (st === 'starting' || st === 'buffering') nt = S.time;
    }
    S.time = play.clampTime(S, nt, end);
    S.held = nt > S.time + 1e-6;

    // Esisyke: korostettu ykkönen ja iso numero ruudulla
    const counting = useCountIn() && S.time < loopStart();
    if (counting) {
      const k = countBeat(S.time, loopStart(), countSpb(), beatsPerBar());
      if (k !== S.count && k >= 0) audio.click(k === 0);
      S.count = k;
    } else {
      S.count = -1;
      // Metronomi
      if (S.metro) {
        const b = beatSec();
        const bi = Math.floor((S.time + 1e-6) / b), bp = Math.floor((prev + 1e-6) / b);
        const n = beatsPerBar();
        if (bi !== bp && S.time >= loopStart() - 1e-6) audio.click(((bi % n) + n) % n === 0);
      }
    }

    // Soitetut tahdit vaikeimpien kohtien tilastoon
    if (S.mode !== 'listen') {
      const bar = barOf(S.time);
      if (bar > S.lastBar) {
        for (let b = Math.max(0, S.lastBar); b < bar; b++) if (S.song.bars[b] >= loopStart() - 0.001) trouble.addPass(S.trouble, b);
        S.lastBar = bar;
      }
    }

    // Säestys ja kuuntelu
    while (S.ptr < S.notes.length && S.notes[S.ptr].t <= S.time) {
      const n = S.notes[S.ptr++];
      if (n.t < end && (S.mode === 'listen' || (!n.active && S.accomp))) {
        audio.play(n.m, n.d / S.tempo, n.v, 'guide');
        if (S.mode === 'listen') S.sounding.set(n, n.t + n.d);
      }
    }

    // Tempotila: ohitetut nuotit
    for (const n of play.sweepMisses(S, end)) markError(n.t);

    if (play.roundDone(S, end)) {
      if (S.loop) {
        const acc = finish(true);
        // Automaattinen tempon nosto: hyvin mennyt kierros nostaa tempoa 5 %
        const up = S.autoTempo ? play.autoTempo(acc, S.tempo, S.mode) : null;
        if (up) {
          tempoEl.value = up;
          tempoEl.dispatchEvent(new Event('input'));
          flashMsg(`${acc} %, tempo nousi: ${tempoEl.value} %`);
        } else if (S.mode !== 'listen') flashMsg(`Kierros: ${acc} %`);
        reset(true);
      }
      else finish(false);
    }
    updateInfo();
  }

  /** Käynnistä, pysäytä tai siirrä taustaa harjoituksen tilan mukaan (joka ruudulla). */
  function syncBacking() {
    const src = bkv.player();
    if (!src) return;
    const st = src.state();
    if (st === 'blocked') {
      src.pause();
      if (S.playing) { S.playing = false; updatePlayBtn(); flashMsg(`Selain esti taustaäänen. Paina ${S.mode === 'wait' ? 'Aloita' : 'Soita'} uudelleen.`); }
      return;
    }
    const srcT = bkr.toSource(S.time, bkv.offsetMs());
    const run = bkr.shouldRun({ playing: S.playing && S.active && !S.editing && !S.scrubbing, held: S.held, srcT, duration: src.duration, midiT: S.time, end: loopEnd() });
    if (run && st === 'idle') src.play(srcT, S.tempo);
    else if (!run && st !== 'idle') src.pause();
  }

  function updateMarks() {
    if (!S.active) return;
    const set = new Set();
    if (S.editing) { const n = editTarget(); if (n) set.add(n.m); keyboard.setMarks(set); return; }
    if (S.mode === 'listen') {
      for (const [n, endT] of S.sounding) { if (S.time < endT && S.playing) set.add(n.m); else S.sounding.delete(n); }
    } else if (S.keysHint) {
      if (S.mode === 'wait') {
        const step = S.steps[S.stepIdx];
        if (step && step.t - S.time < 1.5) for (const n of step.notes) if (n.st === 0) set.add(n.m);
      } else {
        for (let i = S.judge; i < S.notes.length && S.notes[i].t < S.time + 0.5 * S.tempo; i++) {
          const n = S.notes[i];
          if (n.active && n.st === 0) set.add(n.m);
        }
      }
    }
    keyboard.setMarks(set);
  }

  // ---------- Syöte ----------
  onInput((ev) => {
    if (!S.active || !S.song || S.mode === 'listen') return;
    if (ev.type === 'off') { releaseNote(ev.note); return; }
    if (ev.type !== 'on') return;
    if (S.editing) { selectByPitch(ev.note); return; }
    onPractice();
    const m = ev.note;
    if (S.mode === 'wait') {
      if (!S.playing) { S.playing = true; S.last = 0; updatePlayBtn(); }
      const r = play.pressWait(S, m);
      if (r.kind === 'hit') { checkDynamics(r.notes[0], ev); keyboard.flash(m, 'ok', 300); }
      else if (r.kind === 'wrong') { markError(r.t); keyboard.flash(m, 'bad'); }
    } else if (S.playing) {
      const r = play.pressTempo(S, m);
      if (r.kind === 'hit') { checkDynamics(r.note, ev); keyboard.flash(m, 'ok', 300); recordTiming(r.note); }
      else { markError(r.t); keyboard.flash(m, 'bad'); }
    }
    updateInfo();
  });

  /** Tempotila: osuman aikaero ja luokka (ajoissa / etuajassa / myöhässä). */
  function recordTiming(n) {
    const ms = timing.offsetMs(S.time, n.t, S.tempo);
    n.tm = timing.record(S.tmStats, barOf(n.t), ms);
    if (timing.isTimingError(ms)) markError(n.t);
    S.holding.set(n.m, n);
  }

  /** Päästö: pidettiinkö pitkä nuotti tarpeeksi kauan. */
  function releaseNote(m) {
    const n = S.holding && S.holding.get(m);
    if (!n || S.mode !== 'tempo') return;
    S.holding.delete(m);
    if (timing.recordRelease(S.tmStats, S.time - n.t, n.d)) n.tm = n.tm === 'ok' ? 'short' : n.tm;
  }

  /** Osuman väri ajoituksen mukaan. */
  function hitColor(n) {
    if (n.tm === 'early') return COL.early;
    if (n.tm === 'late') return COL.late;
    if (n.tm === 'short') return COL.short;
    return COL.ok;
  }

  // ---------- Tulokset ----------
  const accuracy = () => play.accuracy(S.stats, S.mode);

  function finish(looping) {
    saveTrouble();
    renderTrouble();
    if (S.mode === 'listen') { if (!looping) { S.playing = false; updatePlayBtn(); } return 0; }
    const acc = accuracy();
    const id = S.song.id;
    const best = store.load('songBest', {});
    const key = id + ':' + S.mode;
    const prev = best[key];
    const isBest = !prev || acc > prev.acc || (acc === prev.acc && S.tempo > prev.tempo);
    if (isBest && S.stats.hit > 0) { best[key] = { acc, tempo: S.tempo, d: store.today() }; store.save('songBest', best); }
    const log = store.load('songLog', []);
    log.push({ id, title: S.song.title + (S.version ? ` (${VERSIONS[S.version].name})` : ''), mode: S.mode, hands: S.hands, acc, tempo: S.tempo, d: store.today(), part: S.loop ? `${S.loopA}–${S.loopB}` : '' });
    store.save('songLog', log.slice(-300));
    if (!looping) {
      S.playing = false;
      updatePlayBtn();
      const { hit, miss, wrong } = S.stats;
      const sum = $('sSummary');
      let text = S.mode === 'wait'
        ? `Valmis! ${hit} nuottia oikein, ${wrong} väärää painallusta. Tarkkuus ${acc} %.`
        : `Valmis! Osuit ${hit} nuottiin, ohitit ${miss}, vääriä ${wrong}. Tarkkuus ${acc} %.`;
      if (isBest && prev) text += ' Uusi ennätys!';
      const ds = dyn.summary(S.dynStats);
      if (ds) text += ' ' + ds;
      const ts = S.mode === 'tempo' ? timing.summary(S.tmStats) : '';
      if (ts) text += ' ' + ts;
      if (acc >= 95 && S.tempo < 1) text += ' Kokeile seuraavaksi nopeampaa tempoa.';
      else if (acc < 70) text += ' Hidasta tempoa tai harjoittele lyhyempi pätkä silmukalla.';
      sum.textContent = text;
      sum.classList.add('show');
    }
    return acc;
  }

  let msgTimer;
  function flashMsg(text) {
    const sum = $('sSummary');
    sum.textContent = text;
    sum.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => sum.classList.remove('show'), 2500);
  }

  // ---------- Sormitusten muokkaus ----------
  // Valittu nuotti näkyy korostettuna soittokohdassa. Numero 1–5 asettaa sormen ja siirtyy seuraavaan.
  function editTarget() { return S.editList[S.editIdx]; }

  function startEditing(on) {
    S.editing = on;
    S.playing = false;
    audio.allOff();
    updatePlayBtn();
    $('sFingerBar').classList.toggle('show', on);
    $('sEditFingers').classList.toggle('active', on);
    if (on) {
      if (!S.fingers) { S.fingers = true; $('sFingers').checked = true; store.save('songFingers', true); }
      S.editList = S.notes.filter((n) => n.active).sort((a, b) => a.t - b.t || b.m - a.m);
      if (!S.editList.length) S.editList = S.notes.slice();
      const i = S.editList.findIndex((n) => n.t >= S.time - 0.01);
      selectEdit(i < 0 ? 0 : i);
    } else updateInfo();
  }

  function selectEdit(i) {
    if (!S.editList.length) return;
    S.editIdx = Math.max(0, Math.min(S.editList.length - 1, i));
    const n = editTarget();
    S.time = n.t;
    S.ptr = lowerBound(S.time);
    const hand = n.hand === 'R' ? 'oikea' : 'vasen';
    $('sFingerNote').textContent = `${S.editIdx + 1}/${S.editList.length} · ${name(n.m)}${Math.floor(n.m / 12) - 1} · ${hand} käsi · sormi ${n.finger || '–'}`;
    keyboard.setMarks(new Set([n.m]));
  }

  function setFinger(f) {
    const n = editTarget();
    if (!n) return;
    n.finger = f;
    const orig = S.song.notes[n.i];
    if (orig) orig.finger = f;
    songs.saveFinger(S.song.id, n.i, f);
    selectEdit(S.editIdx + (f ? 1 : 0));
  }

  /** Pianolla soitettu nuotti valitsee seuraavan samankorkuisen nuotin. */
  function selectByPitch(m) {
    for (let k = 0; k < S.editList.length; k++) {
      const i = (S.editIdx + k) % S.editList.length;
      if (S.editList[i].m === m) { selectEdit(i); return; }
    }
  }

  document.addEventListener('keydown', (e) => {
    if (!S.active || !S.editing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key >= '0' && e.key <= '5') { setFinger(+e.key); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { selectEdit(S.editIdx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { selectEdit(S.editIdx - 1); e.preventDefault(); }
    else if (e.key === 'Escape') startEditing(false);
  });

  // ---------- Dynamiikka ----------
  /** Vertaa pianolta tulleen nuotin voimakkuutta kappaleen voimakkuuteen (vain jos kappaleessa on dynamiikkaa). */
  function checkDynamics(n, ev) {
    if (!S.dynOn || !S.dynMarks.length || ev.source !== 'midi') return;
    const c = dyn.record(S.dynStats, n.v, ev.vel);
    const word = c > 0 ? 'liian kovaa' : c < 0 ? 'liian hiljaa' : 'sopiva';
    showDyn(`Voimakkuus ${dyn.velToDyn(ev.vel)}, tavoite ${dyn.velToDyn(n.v)}: ${word}`, c === 0 ? 'ok' : 'bad');
  }

  function showDyn(text, cls) {
    const el = $('sDyn');
    el.textContent = text;
    el.className = 'dyn ' + (cls || '');
  }

  // ---------- Vaikeimmat kohdat ----------
  function barOf(t) {
    const bars = S.song.bars;
    let lo = 0, hi = bars.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (bars[mid] <= t + 1e-6) lo = mid; else hi = mid - 1; }
    return lo;
  }

  function markError(t) {
    trouble.addError(S.trouble, barOf(t));
    saveTrouble(); // tallennetaan heti, ettei tieto katoa jos sivu suljetaan kesken
  }

  function saveTrouble() {
    if (!S.song) return;
    const all = store.load('trouble', {});
    all[S.song.id] = S.trouble;
    store.save('trouble', all);
  }

  function renderTrouble() {
    const box = $('sTrouble');
    box.innerHTML = '';
    const ranges = trouble.hardestRanges(S.trouble, barCount(), 3);
    if (!ranges.length) { box.innerHTML = '<span class="muted">Ei vielä virheitä tallessa. Soita kappaletta, niin sivu kertoo missä kohdissa tulee eniten virheitä.</span>'; return; }
    const lab = document.createElement('span');
    lab.className = 'muted';
    lab.textContent = 'Harjoittele:';
    box.appendChild(lab);
    for (const r of ranges) {
      const b = document.createElement('button');
      b.className = 'small';
      b.textContent = r.from === r.to ? `Tahti ${r.from + 1}` : `Tahdit ${r.from + 1}–${r.to + 1}`;
      b.title = 'Toista tätä kohtaa silmukassa';
      b.addEventListener('click', () => practiceRange(r.from + 1, r.to + 1));
      box.appendChild(b);
    }
    const clear = document.createElement('button');
    clear.className = 'linkbtn';
    clear.textContent = 'Nollaa';
    clear.addEventListener('click', () => { S.trouble = { bars: {} }; saveTrouble(); renderTrouble(); });
    box.appendChild(clear);
  }

  /** Aseta silmukka vaikeaan kohtaan. Tempo hidastetaan 70 %:iin, jos se on nopeampi. */
  function practiceRange(a, b) {
    loopEl.checked = true;
    fromEl.value = Math.max(1, a);
    toEl.value = b;
    if (S.tempo > 0.7) { tempoEl.value = 70; tempoEl.dispatchEvent(new Event('input')); }
    readLoop();
    flashMsg(`Silmukka tahdeille ${a}${a === b ? '' : '–' + b}, tempo ${Math.round(S.tempo * 100)} %. Paina ${S.mode === 'wait' ? 'Aloita' : 'Soita'}.`);
  }

  function updateInfo() {
    if (!S.song) return;
    const a = loopStart(), b = loopEnd();
    const pr = Math.max(0, Math.min(1, (S.time - a) / Math.max(0.1, b - a)));
    $('sProgress').style.width = (pr * 100).toFixed(1) + '%';
    $('sSeek').setAttribute('aria-valuenow', Math.round(pr * 100));
    const bar = Math.max(1, S.song.bars.filter((x) => x <= S.time + 0.001).length);
    let txt = `Tahti ${Math.min(bar, barCount())}/${barCount()}`;
    if (S.mode !== 'listen') txt += ` · oikein ${S.stats.hit}` + (S.mode === 'tempo' ? ` · ohi ${S.stats.miss}` : '') + ` · väärät ${S.stats.wrong}`;
    const best = store.load('songBest', {})[S.song.id + ':' + S.mode];
    if (best && S.mode !== 'listen') txt += ` · ennätys ${best.acc} % (${Math.round(best.tempo * 100)} %)`;
    $('sInfo').textContent = txt;
  }

  function updatePlayBtn() {
    $('sPlay').textContent = S.playing ? 'Tauko' : (S.mode === 'wait' ? 'Aloita' : 'Soita');
    $('sPlay').classList.toggle('primary', !S.playing);
  }

  // ---------- Piirto: nuottiviivasto ----------
  function fitCanvas(cv, cssW, cssH) {
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
      cv.width = Math.round(cssW * dpr);
      cv.height = Math.round(cssH * dpr);
      cv.style.height = cssH + 'px';
    }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return c;
  }

  function drawStaff() {
    const W = staffCv.clientWidth;
    if (!W) return;
    const H = Math.max(220, Math.min(340, Math.round(window.innerHeight * 0.4)));
    const c = fitCanvas(staffCv, W, H);
    const k = H / 222;
    const Y = (u) => (u - 20) * k; // näkymän yksiköt -> pikselit
    const BOT = { G: 100, F: 200 };
    const clefW = (40 + keySigWidth(S.song.sf)) * k;
    const playX = Math.max(clefW + 30, W * 0.28);
    const pps = 120 * k * S.zoom;
    const xOf = (t) => playX + (t - S.time) * pps;

    c.fillStyle = COL.paper;
    c.fillRect(0, 0, W, H);

    // tahtiviivat
    c.strokeStyle = COL.bar;
    c.lineWidth = 1;
    S.song.bars.forEach((b, i) => {
      const x = xOf(b);
      if (x < clefW || x > W) return;
      c.beginPath(); c.moveTo(x, Y(60)); c.lineTo(x, Y(200)); c.stroke();
      c.fillStyle = COL.grey;
      c.font = `${10 * k}px -apple-system, sans-serif`;
      c.fillText(String(i + 1), x + 3, Y(34));
    });

    // vaikeat tahdit punertavalla taustalla
    let maxD = 0;
    for (const k2 in S.trouble.bars) maxD = Math.max(maxD, trouble.difficulty(S.trouble, +k2));
    if (maxD > 0) {
      c.fillStyle = COL.bad;
      S.song.bars.forEach((b, i) => {
        const dd = trouble.difficulty(S.trouble, i);
        if (!dd) return;
        const xa = Math.max(clefW, xOf(b)), xb = Math.min(W, xOf(S.song.bars[i + 1] ?? S.song.duration));
        if (xb <= xa) return;
        c.globalAlpha = 0.04 + 0.12 * (dd / maxD);
        c.fillRect(xa, Y(50), xb - xa, Y(212) - Y(50));
      });
      c.globalAlpha = 1;
    }

    // ajoituksen lämpökartta: ohut palkki tahdin yläpuolella (vihreä = ajoissa, sininen = etuajassa, oranssi = myöhässä)
    if (S.mode === 'tempo' && S.tmStats && S.tmStats.n) {
      for (const bm of timing.barMeans(S.tmStats)) {
        const xa = Math.max(clefW, xOf(S.song.bars[bm.bar] ?? 0)), xb = Math.min(W, xOf(S.song.bars[bm.bar + 1] ?? S.song.duration));
        if (xb <= xa) continue;
        const cls = timing.classify(bm.mean);
        c.fillStyle = cls === 'early' ? COL.early : cls === 'late' ? COL.late : COL.ok;
        c.globalAlpha = 0.35 + 0.5 * Math.min(1, bm.abs / (timing.TOLERANCE * 3));
        c.fillRect(xa + 2, Y(38), xb - xa - 4, 3 * k);
      }
      c.globalAlpha = 1;
    }

    // sointumerkit ylimmän viivaston yläpuolelle (tahtinumeroiden riville, niiden jälkeen)
    const chordRow = S.chordSyms && S.chordLabels.length > 0;
    if (chordRow) {
      const barNo = new Map(S.song.bars.map((b, i) => [Math.round(b * 1000), i + 1]));
      const items = [];
      for (const ch of S.chordLabels) {
        let x = xOf(ch.t);
        if (x > W) break;
        // tahdin alussa tahtinumeron perään
        const no = barNo.get(Math.round(ch.t * 1000));
        if (no) { c.font = `${10 * k}px -apple-system, sans-serif`; x += 3 + c.measureText(String(no)).width + 4 * k; }
        c.font = `700 ${11 * k}px -apple-system, sans-serif`;
        const w = c.measureText(ch.symbol).width;
        if (x < clefW) continue;
        items.push({ x, w, symbol: ch.symbol });
      }
      c.fillStyle = COL.ink;
      for (const i of fitLabels(items, 4 * k)) c.fillText(items[i].symbol, items[i].x, Y(32));
    }

    // dynamiikkamerkinnät viivastojen väliin
    if (S.dynOn && S.dynMarks.length) {
      c.fillStyle = COL.ink;
      c.font = `italic 700 ${13 * k}px Georgia, 'Times New Roman', serif`;
      for (const d of S.dynMarks) {
        const x = xOf(S.song.bars[d.bar] ?? 0) + 4 * k;
        if (x > clefW - 10 && x < W) c.fillText(d.mark, x, Y(136));
      }
    }

    // silmukan rajat
    if (S.loop) {
      c.fillStyle = 'rgba(47,93,138,0.06)';
      const xa = Math.max(clefW, xOf(loopStart())), xb = Math.min(W, xOf(loopEnd()));
      if (xb > xa) c.fillRect(xa, Y(50), xb - xa, Y(212) - Y(50));
    }

    // viivastot
    c.strokeStyle = COL.ink;
    c.lineWidth = Math.max(1, k);
    for (const s of ['G', 'F']) for (let i = 0; i < 5; i++) {
      const y = Y(BOT[s] - i * 10);
      c.beginPath(); c.moveTo(4, y); c.lineTo(W - 4, y); c.stroke();
    }

    // nuotit
    const t0 = S.time - playX / pps - S.maxD;
    const t1 = S.time + (W - playX) / pps;
    const step = S.mode === 'wait' ? S.steps[S.stepIdx] : null;
    if (S.rhythm) {
      const colorOf = (cn) => {
        const n = cn.ref;
        if (S.editing && n === editTarget()) return COL.accent;
        if (n.st === 1) return hitColor(n);
        if (n.st === 2) return COL.bad;
        if (step && step.notes.includes(n)) return COL.accent;
        return n.active || S.mode === 'listen' ? COL.ink : COL.grey;
      };
      for (const staff of ['G', 'F']) {
        const ev = S.events[staff];
        let a = 0, b = ev.length;
        while (a < b) { const mid = (a + b) >> 1; if (ev[mid].tEnd < t0) a = mid + 1; else b = mid; }
        let e2 = a;
        while (e2 < ev.length && ev[e2].t <= t1 + 1) e2++;
        // palkkiryhmän alku voi olla ruudun ulkopuolella: aloita ryhmän ensimmäisestä
        while (a > 0 && ev[a].beam && ev[a - 1].beam === ev[a].beam) a--;
        drawEvents(c, ev.slice(a, e2), { Y, BOT, k, xOf, staff, ink: COL.ink, restColor: COL.ink, colorOf, names: S.names, fingers: S.fingers, fingerTop: chordRow ? Y(44) : -Infinity, xMin: clefW, xMax: W });
      }
    }
    for (let i = lowerBound(t0); !S.rhythm && i < S.notes.length && S.notes[i].t <= t1; i++) {
      const n = S.notes[i];
      const x = xOf(n.t);
      if (x + n.d * pps < clefW) continue;
      const d = diaOf(n.m) - BOTTOM_DIA[n.staff];
      const yb = BOT[n.staff];
      const y = Y(yb - d * 5);
      let col = n.active || S.mode === 'listen' ? COL.ink : COL.grey;
      if (n.st === 1) col = hitColor(n);
      else if (n.st === 2) col = COL.bad;
      else if ((step && step.notes.includes(n)) || (S.editing && n === editTarget())) col = COL.accent;
      // kesto
      c.fillStyle = col;
      c.globalAlpha = 0.16;
      c.fillRect(x, y - 2.5 * k, Math.max(0, n.d * pps - 2), 5 * k);
      c.globalAlpha = 1;
      // apuviivat
      c.strokeStyle = COL.ink;
      c.lineWidth = Math.max(1, 1.1 * k);
      for (let s = -2; s >= d; s -= 2) { const ly = Y(yb - s * 5); c.beginPath(); c.moveTo(x - 10 * k, ly); c.lineTo(x + 10 * k, ly); c.stroke(); }
      for (let s = 10; s <= d; s += 2) { const ly = Y(yb - s * 5); c.beginPath(); c.moveTo(x - 10 * k, ly); c.lineTo(x + 10 * k, ly); c.stroke(); }
      // nuotinpää
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y, 6.2 * k, 4.4 * k, -0.33, 0, Math.PI * 2);
      c.fill();
      if (!isWhite(n.m)) drawSharp(c, x - 14 * k, y, k, col);
      if (S.fingers && n.finger) {
        c.font = `700 ${9 * k}px -apple-system, sans-serif`;
        c.textAlign = 'center';
        c.fillText(String(n.finger), x, n.staff === 'G' ? Math.max(y - 9 * k, chordRow ? Y(44) : -Infinity) : y + 16 * k);
        c.textAlign = 'left';
      }
      if (S.names) {
        c.font = `600 ${8.5 * k}px -apple-system, sans-serif`;
        c.textAlign = 'center';
        c.fillText(name(n.m), x, y + (d % 2 ? 13 : 14) * k * (d > 4 ? -1 : 1) + (d > 4 ? 0 : 0));
        c.textAlign = 'left';
      }
    }

    // avaimet vasemmalla
    c.fillStyle = COL.paper;
    c.fillRect(0, 0, clefW, H);
    c.strokeStyle = COL.ink;
    c.lineWidth = Math.max(1, k);
    for (const s of ['G', 'F']) for (let i = 0; i < 5; i++) {
      const y = Y(BOT[s] - i * 10);
      c.beginPath(); c.moveTo(4, y); c.lineTo(clefW, y); c.stroke();
    }
    c.lineWidth = Math.max(1.4, 1.4 * k);
    c.beginPath(); c.moveTo(4, Y(60)); c.lineTo(4, Y(200)); c.stroke();
    c.fillStyle = COL.ink;
    c.save(); c.translate(8 * k, Y(90)); c.scale(k, k); c.fill(clefG); c.restore();
    c.save(); c.translate(8 * k, Y(170)); c.scale(k, k); c.fill(clefF); c.restore();
    drawKeySignature(c, S.song.sf, 40 * k, { Y, BOT, k }, COL.ink);

    // soittokohta
    c.strokeStyle = COL.accent;
    c.globalAlpha = 0.5;
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(playX, Y(40)); c.lineTo(playX, Y(220)); c.stroke();
    c.globalAlpha = 1;
  }

  function drawSharp(c, x, y, k, col) {
    c.strokeStyle = col;
    c.lineWidth = Math.max(1, 1 * k);
    c.beginPath();
    c.moveTo(x - 2 * k, y - 8 * k); c.lineTo(x - 2 * k, y + 9 * k);
    c.moveTo(x + 2 * k, y - 9 * k); c.lineTo(x + 2 * k, y + 8 * k);
    c.stroke();
    c.lineWidth = 2.2 * k;
    c.beginPath();
    c.moveTo(x - 4.5 * k, y - 1.5 * k); c.lineTo(x + 4.5 * k, y - 4 * k);
    c.moveTo(x - 4.5 * k, y + 4 * k); c.lineTo(x + 4.5 * k, y + 1.5 * k);
    c.stroke();
  }

  // ---------- Piirto: putoavat nuotit ----------
  function drawFall() {
    const W = keyboard.kb.clientWidth;
    if (!W) return;
    const H = Math.max(160, Math.min(380, Math.round(window.innerHeight * (window.innerWidth < 900 ? 0.3 : 0.42))));
    fallCv.style.width = W + 'px';
    const c = fitCanvas(fallCv, W, H);
    const pps = 150 * S.zoom;
    const yOf = (t) => H - (t - S.time) * pps;
    c.fillStyle = COL.fallBg;
    c.fillRect(0, 0, W, H);

    // C-viivat pystyyn ja tahtiviivat vaakaan
    c.fillStyle = 'rgba(255,255,255,0.06)';
    for (let m = keyboard.lo; m <= keyboard.hi; m++) {
      if (m % 12 === 0) { const g = keyboard.geom(m); if (g) c.fillRect(g.x, 0, 1, H); }
    }
    c.fillStyle = 'rgba(255,255,255,0.12)';
    for (const b of S.song.bars) { const y = yOf(b); if (y > 0 && y < H) c.fillRect(0, y, W, 1); }

    const t0 = S.time - S.maxD - 0.1;
    const t1 = S.time + H / pps;
    const step = S.mode === 'wait' ? S.steps[S.stepIdx] : null;
    c.font = '600 11px -apple-system, sans-serif';
    c.textAlign = 'center';
    for (let i = lowerBound(t0); i < S.notes.length && S.notes[i].t <= t1; i++) {
      const n = S.notes[i];
      const g = keyboard.geom(n.m);
      if (!g) continue;
      const yb = yOf(n.t), yt = yOf(n.t + n.d);
      if (yb < 0) continue;
      let col = n.active || S.mode === 'listen' ? COL[n.hand] : '#6c655c';
      if (n.st === 1) col = hitColor(n);
      else if (n.st === 2) col = COL.bad;
      c.fillStyle = col;
      const x = g.x + 2, w = g.w - 4;
      roundRect(c, x, yt, w, Math.max(6, yb - yt), 4);
      c.fill();
      if (step && step.notes.includes(n) && n.st === 0) {
        c.strokeStyle = '#fff';
        c.lineWidth = 2;
        roundRect(c, x, yt, w, Math.max(6, yb - yt), 4);
        c.stroke();
      }
      const label = S.fingers && n.finger ? String(n.finger) : S.names ? name(n.m) : '';
      if (label && yb - yt > 14) { c.fillStyle = '#fff'; c.fillText(label, x + w / 2, yb - 4); }
    }
    c.textAlign = 'left';
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.fillRect(0, H - 2, W, 2);
  }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // ---------- Ohjaimet ----------
  function seg(id, value, onChange) {
    const box = $(id);
    const set = (v) => box.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === v));
    set(value);
    box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { set(b.dataset.v); onChange(b.dataset.v); }));
    return set;
  }

  seg('sMode', S.mode, (v) => { S.mode = v; store.save('songMode', v); prepare(); reset(); });
  seg('sHand', S.hands, (v) => { S.hands = v; store.save('songHands', v); prepare(); reset(); });
  seg('sView', S.view, (v) => { S.view = v; store.save('songView', v); applyView(); });
  $('sVersion').innerHTML = VERSIONS.map((v, i) => `<button data-v="${i}">${v.name}</button>`).join('');
  const versionSeg = seg('sVersion', '0', (v) => { if (S.base && +v !== S.version) setVersion(+v); });

  const tempoEl = $('sTempo');
  function updateTempoLabel() {
    let txt = tempoEl.value + ' %' + (S.song ? ` (${Math.round(S.song.bpm * S.tempo)} bpm)` : '');
    // YouTube tukee vain tiettyjä nopeuksia: kerrotaan todellinen
    if (bkv.source === 'youtube') { const r = bkr.snapRate(S.tempo); if (Math.abs(r - S.tempo) > 1e-6) txt += ` · YouTube ${Math.round(r * 100)} %`; }
    $('sTempoVal').textContent = txt;
  }
  tempoEl.addEventListener('input', () => {
    S.tempo = tempoEl.value / 100;
    updateTempoLabel();
    const src = bkv.player();
    if (src && src.state() !== 'idle') src.setRate(S.tempo);
  });
  const zoomEl = $('sZoom');
  zoomEl.value = S.zoom * 100;
  zoomEl.addEventListener('input', () => { S.zoom = zoomEl.value / 100; store.save('songZoom', S.zoom); });

  function toggle(id, key, prop, after) {
    const el = $(id);
    el.checked = S[prop];
    el.addEventListener('change', () => { S[prop] = el.checked; store.save(key, el.checked); if (after) after(); });
  }
  toggle('sAccomp', 'songAccomp', 'accomp');
  toggle('sKeysHint', 'songKeysHint', 'keysHint');
  toggle('sNames', 'songNames', 'names', () => keyboard.setShowNames(S.names));
  toggle('sMetro', 'songMetro', 'metro');
  toggle('sCountIn', 'songCountIn', 'countIn', () => { if (!S.playing && S.song) reset(); });
  toggle('sRhythm', 'songRhythm', 'rhythm');
  toggle('sFingers', 'songFingers', 'fingers');
  toggle('sChordSyms', 'songChordSyms', 'chordSyms');
  toggle('sDynamics', 'songDynamics', 'dynOn', () => showDyn('', ''));
  $('sEditFingers').addEventListener('click', () => startEditing(!S.editing));
  $('sFingerBar').querySelectorAll('button[data-f]').forEach((b) => b.addEventListener('click', () => setFinger(+b.dataset.f)));
  $('sFingerPrev').addEventListener('click', () => selectEdit(S.editIdx - 1));
  $('sFingerNext').addEventListener('click', () => selectEdit(S.editIdx + 1));
  $('sFingerDone').addEventListener('click', () => startEditing(false));
  toggle('sAutoTempo', 'songAutoTempo', 'autoTempo');

  const loopEl = $('sLoop'), fromEl = $('sFrom'), toEl = $('sTo');
  function readLoop() {
    const n = barCount();
    let a = Math.max(1, Math.min(n, parseInt(fromEl.value, 10) || 1));
    let b = Math.max(a, Math.min(n, parseInt(toEl.value, 10) || n));
    fromEl.value = a; toEl.value = b;
    S.loopA = a; S.loopB = b; S.loop = loopEl.checked;
    reset();
  }
  [loopEl, fromEl, toEl].forEach((e) => e.addEventListener('change', readLoop));

  $('sPlay').addEventListener('click', () => {
    if (!S.song) return;
    if (S.editing) startEditing(false);
    if (!S.playing && S.time >= loopEnd()) reset();
    S.playing = !S.playing;
    S.last = 0;
    if (!S.playing) audio.allOff();
    updatePlayBtn();
    // iOS: ääni käynnistetään tämän napautuksen aikana
    bkv.unlock();
    syncBacking();
  });
  $('sPractice').addEventListener('pointerdown', () => { if (S.active) bkv.unlock(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && S.active && S.playing) { S.playing = false; audio.allOff(); updatePlayBtn(); syncBacking(); }
  });
  $('sRestart').addEventListener('click', () => reset());

  // ---------- Kelaus edistymispalkista ----------
  // Napautus tai veto siirtää kappaleen (tai silmukan) sen tahdin alkuun. Vedon ajan kello ja
  // tausta odottavat; irrotettaessa tausta käynnistyy uudesta kohdasta (syncBacking).
  const seekEl = $('sSeek');
  function seekTo(t) {
    if (!S.song) return;
    if (S.editing) startEditing(false);
    const b = loopEnd();
    // Tempotilassa soitettaessa yksi isku aikaa valmistautua; Odota-tila pysähtyy askeleeseen joka tapauksessa.
    const lead = S.mode === 'tempo' && S.playing ? spbAt(S.song.tmap, t, beatSec()) : S.mode === 'wait' ? 0.3 : 0;
    play.seek(S, t, b, lead);
    S.seekT = t;
    S.ptr = lowerBound(S.time);
    S.lastBar = barOf(t);
    S.count = -1;
    S.held = false;
    S.holding = new Map();
    S.sounding.clear();
    audio.allOff();
    bkv.stopAll(); // syncBacking käynnistää taustan uudesta kohdasta
    $('sSummary').classList.remove('show');
    updateInfo();
  }
  const seekFrac = (x) => S.song && seekTo(play.seekTarget(S.song.bars, x, loopStart(), loopEnd()));
  const fracAt = (e) => { const r = seekEl.getBoundingClientRect(); return (e.clientX - r.left) / Math.max(1, r.width); };
  let scrubId = null;
  seekEl.addEventListener('pointerdown', (e) => {
    if (!S.song || e.button > 0) return;
    e.preventDefault();
    scrubId = e.pointerId;
    try { seekEl.setPointerCapture(e.pointerId); } catch { /* vanha selain */ }
    S.scrubbing = true;
    seekEl.classList.add('scrubbing');
    seekFrac(fracAt(e));
  });
  seekEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== scrubId) return;
    const t = play.seekTarget(S.song.bars, fracAt(e), loopStart(), loopEnd());
    if (t !== S.seekT) seekTo(t); // uusi tahti vasta kun sormi siirtyy sen kohdalle
  });
  const endScrub = (e) => {
    if (e.pointerId !== scrubId) return;
    scrubId = null;
    S.scrubbing = false;
    S.last = 0;
    seekEl.classList.remove('scrubbing');
    bkv.unlock();
    syncBacking();
  };
  seekEl.addEventListener('pointerup', endScrub);
  seekEl.addEventListener('pointercancel', endScrub);
  seekEl.addEventListener('keydown', (e) => {
    if (!S.song || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const bars = S.song.bars, a = loopStart(), b = loopEnd();
    const ref = S.seekT !== undefined && S.time < S.seekT ? S.seekT : Math.max(S.time, a);
    const i = barOf(ref) + (e.key === 'ArrowRight' ? 1 : -1);
    const t = bars[Math.max(0, Math.min(bars.length - 1, i))];
    if (t >= a - 1e-6 && t < b - 1e-6) seekTo(t);
  });
  $('sBack').addEventListener('click', () => { close(); showLibrary(); });

  function applyView() {
    $('sStaffCard').style.display = S.view === 'staff' ? '' : 'none';
    fallCv.style.display = S.view === 'fall' && S.active ? 'block' : 'none';
  }

  function buildParts() {
    const box = $('sParts');
    box.innerHTML = '';
    // osat valitaan alkuperäisestä kappaleesta; helpotettu versio lasketaan niiden mukaan
    S.base.parts.forEach((p, i) => {
      const row = document.createElement('label');
      row.className = 'row';
      const span = document.createElement('span');
      span.textContent = `${p.name} (${p.count} nuottia)`;
      const sel = document.createElement('select');
      for (const h of ['R', 'L', 'S', 'X']) {
        const o = document.createElement('option');
        o.value = h; o.textContent = HAND_LABEL[h];
        if (p.hand === h) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => {
        p.hand = sel.value;
        songs.saveHands(S.base.id, S.base.parts);
        if (S.version) S.song = versioned(S.base, S.version);
        prepare(); reset();
      });
      row.append(span, sel);
      box.appendChild(row);
    });
  }

  async function open(id) {
    S.base = await songs.loadSong(id);
    await bkv.open(S.base);
    S.version = store.load('songVersion', {})[id] || 0;
    if (!VERSIONS[S.version]) S.version = 0;
    S.active = true;
    show();
  }

  /** Helpotettu versio omine sormituksineen (sormitukset tallennetaan versioittain). */
  function versioned(base, level) {
    const song = simplify(base, level);
    if (level) {
      const own = store.load('fingers', {})[song.id];
      if (own) for (const i in own) if (song.notes[i]) song.notes[i].finger = own[i];
    }
    return song;
  }

  function setVersion(level) {
    S.version = level;
    const all = store.load('songVersion', {});
    if (level) all[S.base.id] = level; else delete all[S.base.id];
    store.save('songVersion', all);
    saveTrouble();
    S.playing = false;
    audio.allOff();
    show();
  }

  /** Näytä S.base valitussa versiossa: nollaa tempo, silmukka ja tilastot. */
  function show() {
    const song = versioned(S.base, S.version);
    S.song = song;
    const id = song.id;
    versionSeg(String(S.version));
    $('sTitle').textContent = song.title;
    $('sMeta').textContent = `${song.keyLabel || keyName(song.sf)} · ${song.timeSig} · ${song.bpm} bpm · ${barCount()} tahtia` + (S.version ? ` · ${VERSIONS[S.version].name}` : '');
    tempoEl.value = 100;
    tempoEl.dispatchEvent(new Event('input'));
    loopEl.checked = false;
    fromEl.value = 1;
    toEl.value = barCount();
    fromEl.max = toEl.max = barCount();
    S.loop = false; S.loopA = 1; S.loopB = barCount();
    S.trouble = store.load('trouble', {})[id] || { bars: {} };
    trouble.decay(S.trouble, 0.9); // vanhat virheet painavat vähemmän
    renderTrouble();
    buildParts();
    keyboard.setShowNames(S.names);
    prepare();
    reset();
    applyView();
    cancelAnimationFrame(S.raf);
    S.last = 0;
    S.raf = requestAnimationFrame(frame);
  }

  function close() {
    saveTrouble();
    if (S.editing) startEditing(false);
    S.active = false;
    S.playing = false;
    bkv.close(); // kaikki tausta-äänet pois
    audio.allOff();
    cancelAnimationFrame(S.raf);
    keyboard.setMarks(new Set());
    keyboard.setShowNames(false);
    fallCv.style.display = 'none';
  }

  return {
    open,
    close,
    get isOpen() { return S.active; },
    resume() { if (S.song) { S.active = true; bkv.refresh(); keyboard.setShowNames(S.names); prepare(); reset(); applyView(); cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(frame); } },
    pause() { if (S.active) close(); },
    _state: S,
    _backing: bkv,
  };
}
