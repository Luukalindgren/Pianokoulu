// Pianoääni Web Audiolla: oikean flyygelin näytteet (Salamander Grand Piano), ja niiden
// latautuessa tai jos lataus ei onnistu, yksinkertainen pianomainen syntetisaattori.
// Käytetään ruudun koskettimille, tietokoneen näppäimille ja kappaleiden säestykselle.
// MIDI-pianolta tulevia nuotteja ei soiteta (piano soi itse).
// Kun MIDI-ulostulo on käytössä (midiout.js), nuotit lähetetään pianolle ja puhelin on hiljaa.
import { freq } from './music.js';
import { midiOut, CH } from './midiout.js';
import { nearestSample, loadOrder, velocityShape } from './samples.js';

let ctx = null;
let master = null;
let guide = null; // kappaleen ohjausnuotit (oma voimakkuus taustasoiton rinnalla)
let guideVol = 1;
const held = new Map(); // midi -> voice

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
    guide = ctx.createGain();
    guide.gain.value = guideVol;
    guide.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  loadSamples();
  return ctx;
}

// ---------- Näytteet ----------
// Ladataan kerran ja tallennetaan selaimen välimuistiin (Cache API), joten seuraavilla
// kerroilla ja ilman verkkoa ne tulevat suoraan laitteelta.
const SAMPLE_CACHE = 'pianokoulu-piano-v1';
const buffers = new Map(); // näytteen midi -> AudioBuffer
let loading = false;

function sampleBase() {
  // Yksitiedostoversio (avattu tiedostona) hakee näytteet julkaistulta sivulta.
  if (location.protocol === 'file:') return 'https://luukalindgren.github.io/Pianokoulu/audio/piano/';
  return new URL('audio/piano/', document.baseURI).href;
}

async function fetchSample(url) {
  const cache = typeof caches !== 'undefined' ? await caches.open(SAMPLE_CACHE).catch(() => null) : null;
  let res = cache && (await cache.match(url));
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(res.status + ' ' + url);
    if (cache) cache.put(url, res.clone()).catch(() => {});
  }
  return res.arrayBuffer();
}

function decode(data) {
  // Vanha Safari tuntee vain takaisinkutsuversion.
  return new Promise((ok, fail) => {
    const p = ctx.decodeAudioData(data, ok, fail);
    if (p && p.then) p.then(ok, fail);
  });
}

function loadSamples() {
  if (loading || !ctx) return;
  loading = true;
  const base = sampleBase();
  const queue = loadOrder();
  // Muutama rinnakkain, keskeltä koskettimistoa ulospäin.
  const worker = async () => {
    while (queue.length) {
      const m = queue.shift();
      try {
        buffers.set(m, await decode(await fetchSample(base + nearestSample(m).file)));
      } catch (e) {
        return; // verkko poikki tai tiedostoa ei ole: syntetisaattori hoitaa loput
      }
    }
  };
  for (let i = 0; i < 4; i++) worker();
}

/** Montako näytettä on valmiina (testejä ja kehitystä varten). */
export function samplesReady() { return buffers.size; }

function sampleVoice(m, vel, t, out) {
  const s = nearestSample(m);
  const buf = buffers.get(s.midi);
  if (!buf) return null;
  const c = ctx;
  const { gain, cutoff } = velocityShape(vel);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = s.rate;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(18000, cutoff);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  src.connect(lp);
  lp.connect(g);
  g.connect(out);
  src.start(t);
  return { g, src, c, sample: true };
}

// iOS vaatii että ääni avataan käyttäjän eleellä.
['pointerdown', 'keydown', 'touchend'].forEach((ev) =>
  document.addEventListener(ev, () => { ensure(); }, { once: false, passive: true })
);

function voice(m, vel, when, bus) {
  const c = ensure();
  if (!c) return null;
  const t = when ?? c.currentTime;
  const out = bus === 'guide' ? guide : master;
  return sampleVoice(m, vel, t, out) || synthVoice(c, m, vel, t, out);
}

function synthVoice(c, m, vel, t, out) {
  const f = freq(m);
  const g = c.createGain();
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(12000, f * 8);
  const o1 = c.createOscillator();
  o1.type = 'triangle';
  o1.frequency.value = f;
  const o2 = c.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = f * 2;
  const g2 = c.createGain();
  g2.gain.value = 0.25;
  o1.connect(lp);
  o2.connect(g2);
  g2.connect(lp);
  lp.connect(g);
  g.connect(out);
  const peak = 0.12 + 0.3 * (vel / 127);
  const decay = Math.max(0.8, 3.2 - (m - 48) * 0.03);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o1.start(t);
  o2.start(t);
  o1.stop(t + decay + 0.05);
  o2.stop(t + decay + 0.05);
  return { g, o1, o2, c };
}

function release(v, when) {
  if (!v) return;
  const t = when ?? v.c.currentTime;
  try {
    v.g.gain.cancelScheduledValues(t);
    if (v.sample) {
      // Vaimennin laskeutuu kieleen: nopea mutta pehmeä hiljeneminen.
      v.g.gain.setTargetAtTime(0.0001, t, 0.09);
      v.src.stop(t + 0.8);
      return;
    }
    v.g.gain.setTargetAtTime(0.0001, t, 0.06);
    v.o1.stop(t + 0.4);
    v.o2.stop(t + 0.4);
  } catch (e) { /* jo pysäytetty */ }
}

const viaMidi = new Set(); // pianolle lähetetyt, vielä pohjassa olevat nuotit

export function noteOn(m, vel = 90) {
  noteOff(m);
  if (midiOut.active) { midiOut.noteOn(CH.app, m, vel); viaMidi.add(m); return; }
  held.set(m, voice(m, vel));
}

export function noteOff(m) {
  if (viaMidi.delete(m)) midiOut.noteOff(CH.app, m);
  const v = held.get(m);
  if (v) { release(v); held.delete(m); }
}

/** Soita nuotti tietyn keston ajan (sekunteina). bus = 'guide': kappaleen ohjausääni (oma voimakkuus). */
export function play(m, dur, vel = 80, bus) {
  if (midiOut.active) { midiOut.play(bus === 'guide' ? CH.guide : CH.app, m, Math.max(0.08, dur), vel); return; }
  const v = voice(m, vel, undefined, bus);
  if (!v) return;
  release(v, v.c.currentTime + Math.max(0.08, dur));
}

/** Metronomin naksaus. when = AudioContextin aika (oletus heti), freq = korkeus. */
export function click(accent, when, freq) {
  const c = ensure();
  if (midiOut.clicks) {
    const at = c && when !== undefined ? clock().toPerf(when) : undefined;
    return midiOut.click(accent, at);
  }
  if (!c) return;
  const t = Math.max(c.currentTime, when ?? c.currentTime);
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = freq || (accent ? 1500 : 1000);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + 0.08);
  return o;
}

/**
 * AudioContextin kello: now = nykyhetki sekunteina, toPerf(t) = hetki jolloin ajassa t
 * ajastettu ääni kuuluu, performance.now()-asteikolla (ulostuloviive mukana).
 * null, jos selaimessa ei ole Web Audiota.
 */
export function clock() {
  const c = ensure();
  if (!c) return null;
  const ts = c.getOutputTimestamp ? c.getOutputTimestamp() : null;
  if (ts && ts.performanceTime > 0) {
    return { now: c.currentTime, toPerf: (t) => ts.performanceTime + (t - ts.contextTime) * 1000 };
  }
  const p = performance.now(), n = c.currentTime;
  const lat = (c.outputLatency || c.baseLatency || 0) * 1000;
  return { now: n, toPerf: (t) => p + (t - n) * 1000 + lat };
}

export function allOff() {
  for (const m of [...held.keys(), ...viaMidi]) noteOff(m);
  if (midiOut.active) midiOut.allOff([CH.app, CH.guide, CH.drums]);
}

/** Kappaleen ohjausäänen voimakkuus 0–1 (0 = mykistetty). */
export function setGuideVolume(v) {
  guideVol = Math.max(0, Math.min(1, v));
  midiOut.setVolume(CH.guide, guideVol);
  if (guide) guide.gain.setTargetAtTime(guideVol, ctx.currentTime, 0.02);
}

/** AudioContext ja pääväylä taustasoitolle (null, jos Web Audiota ei ole). */
export function context() { return ensure(); }
export function output() { ensure(); return master; }
