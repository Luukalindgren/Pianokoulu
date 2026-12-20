// Kaikki soittosyötteet yhteen: Web MIDI, ruudun koskettimisto ja tietokoneen näppäimistö.
// Kuuntelijat saavat { type: 'on' | 'off', note, vel, source: 'midi' | 'screen' | 'keys' }.
import * as audio from './audio.js';
import { midiOut, chooseOutput } from './midiout.js';

const listeners = new Set();
const statusListeners = new Set();
let status = { connected: false, text: 'MIDI: haetaan…' };
let soundOn = true;

export function onInput(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function onStatus(fn) { statusListeners.add(fn); fn(status); }
export function setSound(on) { soundOn = on; }

export function emit(ev) {
  if (ev.source !== 'midi' && soundOn) {
    if (ev.type === 'on') audio.noteOn(ev.note, ev.vel || 90);
    else audio.noteOff(ev.note);
  }
  for (const fn of listeners) fn(ev);
}

function setStatus(s) { status = s; for (const fn of statusListeners) fn(s); }

// ---------- Web MIDI ----------
function onMidiMessage(e) {
  const [st, d1, d2] = e.data;
  const cmd = st & 0xf0;
  // Pianolle lähettämämme nuotit eivät ole käyttäjän soittoa, jos laite kaiuttaa ne takaisin.
  if ((cmd === 0x90 || cmd === 0x80) && midiOut.isOwnChannel(st & 0x0f)) return;
  if (cmd === 0x90 && d2 > 0) emit({ type: 'on', note: d1, vel: d2, source: 'midi' });
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) emit({ type: 'off', note: d1, vel: 0, source: 'midi' });
}

function refresh(access) {
  const names = [];
  access.inputs.forEach((inp) => { inp.onmidimessage = onMidiMessage; names.push(inp.name || 'MIDI-laite'); });
  const outs = [];
  if (access.outputs) access.outputs.forEach((o) => outs.push(o));
  midiOut.setPort(chooseOutput(outs, names));
  if (names.length) setStatus({ connected: true, text: 'MIDI: ' + names.join(', ') });
  else setStatus({ connected: false, text: 'MIDI: kytke piano' });
}

export function initMidi() {
  if (!navigator.requestMIDIAccess) {
    setStatus({ connected: false, text: 'Ei Web MIDI:ä (avaa MIDIWeb Browserissa)' });
    return;
  }
  navigator.requestMIDIAccess().then(
    (access) => { refresh(access); access.onstatechange = () => refresh(access); },
    () => setStatus({ connected: false, text: 'MIDI: lupa evätty' })
  );
}

// ---------- Tietokoneen näppäimistö ----------
const KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14 };
let kbOct = 4;
const down = new Map();
const octListeners = new Set();
export function onOctave(fn) { octListeners.add(fn); fn(kbOct); }
export function setOctave(o) { kbOct = Math.max(1, Math.min(7, o)); for (const fn of octListeners) fn(kbOct); }

function typing(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' && t.type !== 'checkbox' && t.type !== 'range' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing(e)) return;
  const c = e.key.toLowerCase();
  if (c === 'z') { setOctave(kbOct - 1); return; }
  if (c === 'x') { setOctave(kbOct + 1); return; }
  if (c in KEYMAP) {
    const m = (kbOct + 1) * 12 + KEYMAP[c];
    down.set(c, m);
    emit({ type: 'on', note: m, vel: 90, source: 'keys' });
  }
});
document.addEventListener('keyup', (e) => {
  const c = e.key.toLowerCase();
  if (down.has(c)) { emit({ type: 'off', note: down.get(c), vel: 0, source: 'keys' }); down.delete(c); }
});
