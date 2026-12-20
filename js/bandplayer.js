// Bändi-MIDIn soitto Web Audiolla: General MIDI -soittimet FluidR3-soundfontista
// (Frank Wen, CC BY 3.0, midi-js-soundfonts), ladataan tarvittaessa ja tallennetaan
// selaimen välimuistiin. Latauksen ajan ja ilman verkkoa soittimet ovat yksinkertaisia
// syntetisaattoriääniä. Rummut (kanava 10) syntetisoidaan aina.
import * as audio from './audio.js';
import { sfNoteName, soundfontFile, parseSoundfontJs } from './backing.js';
import { familyOf } from './gm.js';
import { midiOut } from './midiout.js';

const SF_BASES = [
  'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/',
  'https://raw.githubusercontent.com/gleitz/midi-js-soundfonts/gh-pages/FluidR3_GM/',
];
const SF_CACHE = 'pianokoulu-gm-v1';
const GRID = 4; // dekoodataan joka neljäs sävel, välit transponoidaan (muistia säästäen)
const buffers = new Map(); // `${prog}:${m}` -> AudioBuffer (mono)
const pending = new Map(); // `${prog}:${m}` -> Promise
const texts = new Map(); // prog -> Promise<string>

const anchorOf = (m) => Math.max(21, Math.min(108, Math.round(m / GRID) * GRID));

async function fetchSoundfont(prog) {
  if (texts.has(prog)) return texts.get(prog);
  const p = (async () => {
    const file = soundfontFile(prog);
    const cache = typeof caches !== 'undefined' ? await caches.open(SF_CACHE).catch(() => null) : null;
    for (const base of SF_BASES) {
      const url = base + file;
      try {
        let res = cache && (await cache.match(url));
        if (!res) {
          res = await fetch(url);
          if (!res.ok) continue;
          if (cache) cache.put(url, res.clone()).catch(() => {});
        }
        return await res.text();
      } catch (e) { /* kokeillaan seuraavaa osoitetta */ }
    }
    throw new Error('Soittimen lataus epäonnistui');
  })();
  texts.set(prog, p);
  p.catch(() => texts.delete(prog)); // yritetään uudelleen seuraavalla kerralla
  return p;
}

function decode(ctx, data) {
  return new Promise((ok, fail) => {
    const p = ctx.decodeAudioData(data, ok, fail);
    if (p && p.then) p.then(ok, fail);
  });
}

function toMono(ctx, buf) {
  if (buf.numberOfChannels === 1) return buf;
  const out = ctx.createBuffer(1, buf.length, buf.sampleRate);
  out.getChannelData(0).set(buf.getChannelData(0));
  return out;
}

/**
 * Lataa ohjelman tarvitsemat näytteet. notes = soitettavat sävelet.
 * Palauttaa ladattujen näytteiden määrän.
 */
async function loadProgram(ctx, prog, notes) {
  const anchors = [...new Set([...notes].map(anchorOf))].filter((a) => !buffers.has(prog + ':' + a));
  if (!anchors.length) return 0;
  const text = await fetchSoundfont(prog);
  const wanted = new Set(anchors.map(sfNoteName));
  const b64 = parseSoundfontJs(text, wanted);
  let n = 0;
  for (const a of anchors) {
    const key = prog + ':' + a;
    const s = b64.get(sfNoteName(a));
    if (!s || pending.has(key)) continue;
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const job = decode(ctx, bytes.buffer).then((buf) => { buffers.set(key, toMono(ctx, buf)); n++; }).catch(() => {});
    pending.set(key, job);
    await job;
  }
  return n;
}

// ---------- Syntetisaattoriäänet ----------

let noiseBuf = null;
function noise(ctx) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** Soitinperheen syntetisaattoriääni. Palauttaa { g, stop(t) }. */
function synthVoice(ctx, out, prog, m, vel, t, dur) {
  const fam = familyOf(prog);
  const f = 440 * Math.pow(2, (m - 69) / 12);
  const g = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const o = ctx.createOscillator();
  let type = 'triangle', cutoff = f * 6, attack = 0.005, sustain = 0.5, decay = 0.4;
  if (fam === 4) { type = 'triangle'; cutoff = 900; sustain = 0.6; decay = 0.3; } // basso
  else if (fam === 2) { type = 'square'; cutoff = 2200; sustain = 0.9; } // urut
  else if (fam === 3) { type = 'sawtooth'; cutoff = 1800; sustain = 0.15; decay = 0.8; } // kitara
  else if (fam === 5 || fam === 6 || fam === 11) { type = 'sawtooth'; cutoff = 1500; attack = 0.09; sustain = 0.8; } // jouset, matot
  else if (fam >= 7 && fam <= 9) { type = 'sawtooth'; cutoff = 2600; attack = 0.03; sustain = 0.75; } // puhaltimet
  else if (fam === 10) { type = 'square'; cutoff = 3000; sustain = 0.7; }
  o.type = type;
  o.frequency.value = f;
  lp.frequency.value = Math.min(12000, cutoff);
  const peak = 0.05 + 0.2 * vel;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(peak * sustain, t + attack, decay);
  o.connect(lp);
  lp.connect(g);
  g.connect(out);
  o.start(t);
  const stop = (at) => {
    try { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0.0001, at, 0.06); o.stop(at + 0.4); } catch (e) { /* jo pysäytetty */ }
  };
  stop(t + dur);
  return { g, stop };
}

/** GM-rumpukartan synteesi: potku, virveli, hi-hat, tomit, symbaalit, taputus. */
function drumVoice(ctx, out, m, vel, t) {
  const g = ctx.createGain();
  g.connect(out);
  const amp = 0.15 + 0.55 * vel;
  const nodes = [];
  const tone = (f0, f1, len, lvl) => {
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6);
    og.gain.setValueAtTime(lvl * amp, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(og); og.connect(g);
    o.start(t); o.stop(t + len + 0.05);
    nodes.push(o);
  };
  const hiss = (type, freq, len, lvl, q = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(lvl * amp, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(ng); ng.connect(g);
    s.start(t); s.stop(t + len + 0.05);
    nodes.push(s);
  };
  if (m === 35 || m === 36) tone(150, 45, 0.35, 1.2); // potku
  else if (m === 38 || m === 40) { tone(220, 160, 0.12, 0.5); hiss('bandpass', 1800, 0.18, 0.8, 0.7); } // virveli
  else if (m === 37) hiss('bandpass', 2500, 0.05, 0.6, 2); // reunalyönti
  else if (m === 39) { hiss('bandpass', 1200, 0.12, 0.9, 1.5); } // taputus
  else if (m === 42 || m === 44) hiss('highpass', 7000, 0.05, 0.35); // suljettu hi-hat
  else if (m === 46) hiss('highpass', 7000, 0.3, 0.35); // avoin hi-hat
  else if ([41, 43, 45, 47, 48, 50].includes(m)) { const f = 70 + (m - 41) * 14; tone(f * 1.6, f, 0.3, 0.9); }
  else if (m === 49 || m === 57 || m === 52 || m === 55) hiss('highpass', 5000, 1.2, 0.35); // crash
  else if (m === 51 || m === 59 || m === 53) { hiss('highpass', 8000, 0.5, 0.2); tone(5200, 5000, 0.4, 0.04); } // ride
  else if (m === 54 || m === 69 || m === 70) hiss('highpass', 6000, 0.08, 0.3); // tamburiini, shaker
  else if (m === 56) tone(800, 780, 0.15, 0.4); // lehmänkello
  else hiss('bandpass', 3000, 0.08, 0.3);
  return { g, stop: (at) => { try { for (const n of nodes) n.stop(at + 0.05); } catch (e) { /* ohi */ } } };
}

function sampleVoice(ctx, out, prog, m, vel, t, dur, offset = 0) {
  const a = anchorOf(m);
  const buf = buffers.get(prog + ':' + a);
  if (!buf) return null;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = Math.pow(2, (m - a) / 12);
  const g = ctx.createGain();
  const lvl = 0.1 + 0.9 * vel;
  g.gain.setValueAtTime(lvl, t);
  src.connect(g);
  g.connect(out);
  src.start(t, Math.min(offset, buf.duration - 0.05));
  const stop = (at) => {
    try { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0.0001, at, 0.08); src.stop(at + 0.6); } catch (e) { /* jo pysäytetty */ }
  };
  stop(t + dur);
  return { g, stop };
}

/**
 * Bändisoitin jäsennetylle bändi-MIDIlle (backing.parseBandMidi). Kello on AudioContextin
 * aika: time() kertoo kuuluvan kohdan bändi-MIDIn sekunteina (ulostuloviive huomioitu).
 * onStatus(teksti) kertoo soitinten latauksesta.
 */
export function createBandPlayer(band, { onStatus } = {}) {
  const ctx = audio.context();
  const bus = ctx ? ctx.createGain() : null;
  if (bus) bus.connect(audio.output());
  let mutes = {};
  let running = false;
  let src0 = 0, ctx0 = 0, rate = 1, ptr = 0;
  let timer = 0;
  let destroyed = false;
  const active = new Set(); // { v, end, track }
  const LOOKAHEAD = 0.3;
  const lat = () => (ctx ? ctx.outputLatency || ctx.baseLatency || 0 : 0);

  function lowerBound(t) {
    const ev = band.events;
    let lo = 0, hi = ev.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ev[mid].t < t) lo = mid + 1; else hi = mid; }
    return lo;
  }

  let volume = 1;
  function startVoice(n, when, dur, offset = 0) {
    if (midiOut.active) {
      // Pianon kautta: AudioContextin aika muunnetaan MIDI-aikaleimaksi.
      const clk = audio.clock();
      const h = midiOut.band(n, dur, clk ? clk.toPerf(when) : undefined, volume);
      if (h) active.add({ v: { stop: () => h.stop() }, end: when + dur + 0.7, track: n.track });
      return;
    }
    const v = n.drum ? drumVoice(ctx, bus, n.m, n.v, when)
      : sampleVoice(ctx, bus, n.prog, n.m, n.v, when, dur, offset) || synthVoice(ctx, bus, n.prog, n.m, n.v, when, dur);
    active.add({ v, end: when + dur + 0.7, track: n.track });
  }

  function schedule() {
    if (!running || !ctx) return;
    const now = ctx.currentTime;
    const until = src0 + (now + LOOKAHEAD - ctx0) * rate;
    const ev = band.events;
    while (ptr < ev.length && ev[ptr].t < until) {
      const n = ev[ptr++];
      if (mutes[n.track]) continue;
      const when = ctx0 + (n.t - src0) / rate;
      if (when < now - 0.05) continue;
      startVoice(n, Math.max(now, when), n.d / rate);
    }
    for (const a of active) if (a.end < now) active.delete(a);
  }

  function silence(filter) {
    const now = ctx ? ctx.currentTime : 0;
    for (const a of active) if (!filter || filter(a)) { a.v.stop(now); active.delete(a); }
  }

  /** Soittimet ladataan taustalla (yksi lataus kerrallaan); syntetisaattori soi sillä välin. */
  let chain = Promise.resolve();
  function loadInstruments() { chain = chain.then(loadNow, loadNow); return chain; }
  async function loadNow() {
    if (!ctx) return;
    const byProg = new Map();
    for (const n of band.events) {
      if (n.drum || mutes[n.track]) continue; // mykistetyn raidan soitin ladataan vasta kun se otetaan käyttöön
      if (!byProg.has(n.prog)) byProg.set(n.prog, new Set());
      byProg.get(n.prog).add(n.m);
    }
    if (!byProg.size) return;
    let done = 0, failed = 0;
    const report = () => onStatus && onStatus(failed && done + failed === byProg.size
      ? `Soittimia ei saatu ladattua (${failed}/${byProg.size}), käytetään syntetisaattoria.`
      : done + failed < byProg.size ? `Ladataan soittimia ${done + failed}/${byProg.size}…` : '');
    report();
    for (const [prog, notes] of byProg) {
      if (destroyed) return;
      try { await loadProgram(ctx, prog, notes); done++; } catch (e) { failed++; }
      report();
    }
  }

  return {
    kind: 'band',
    get duration() { return band.duration; },
    state() { return running ? 'running' : 'idle'; },
    time() {
      if (!running || !ctx) return src0;
      return src0 + Math.max(0, ctx.currentTime - lat() - ctx0) * rate;
    },
    play(at, r = 1) {
      if (!ctx) return;
      if (running) this.pause();
      if (ctx.state === 'suspended') ctx.resume();
      rate = r;
      src0 = Math.max(0, at);
      ctx0 = ctx.currentTime + 0.05;
      ptr = lowerBound(src0);
      // kesken soimaan jääneet pitkät nuotit (haun jälkeen), esim. jousimatot
      for (let i = Math.max(0, ptr - 400); i < ptr; i++) {
        const n = band.events[i];
        const left = n.t + n.d - src0;
        if (!n.drum && left > 0.25 && !mutes[n.track]) startVoice(n, ctx0, left / rate, src0 - n.t);
      }
      running = true;
      schedule();
      clearInterval(timer);
      timer = setInterval(schedule, 40);
    },
    pause() {
      if (running) src0 = this.time();
      running = false;
      clearInterval(timer);
      silence();
    },
    setRate(r) { if (running) { const t = this.time(); this.play(t, r); } else rate = r; },
    setVolume(v) {
      volume = Math.max(0, Math.min(1, v)); // pianolle: nuottien voimakkuus
      if (bus) bus.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
    },
    setMutes(m) {
      mutes = { ...(m || {}) };
      silence((a) => mutes[a.track]);
      loadInstruments();
    },
    loadInstruments,
    /** Montako soundfont-näytettä on valmiina (testejä varten). */
    get samples() { return buffers.size; },
    unlock() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
    destroy() {
      destroyed = true;
      this.pause();
      if (bus) try { bus.disconnect(); } catch (e) { /* ohi */ }
    },
  };
}
