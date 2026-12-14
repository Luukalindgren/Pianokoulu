// Apurit testeille: pienten MIDI-tiedostojen kirjoitus.

function vlq(n) {
  const out = [n & 0x7f];
  n >>= 7;
  while (n) { out.unshift((n & 0x7f) | 0x80); n >>= 7; }
  return out;
}

const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >>> 8) & 255, n & 255];

/**
 * Rakenna raita tapahtumalistasta. Tapahtuma: [tick, ...tavut].
 * Jos runningStatus on tosi, toistuva statustavu jätetään pois.
 */
export function track(events, { runningStatus = false } = {}) {
  const sorted = events.slice().sort((a, b) => a[0] - b[0]);
  const bytes = [];
  let t = 0, last = -1;
  for (const [tick, ...data] of sorted) {
    bytes.push(...vlq(tick - t));
    t = tick;
    if (runningStatus && data[0] === last && data[0] < 0xf0) bytes.push(...data.slice(1));
    else bytes.push(...data);
    if (data[0] < 0xf0) last = data[0];
  }
  bytes.push(0, 0xff, 0x2f, 0);
  return [...'MTrk'].map((c) => c.charCodeAt(0)).concat(u32(bytes.length), bytes);
}

export function midiFile(format, ppq, tracks) {
  const head = [...'MThd'].map((c) => c.charCodeAt(0)).concat(u32(6), u16(format), u16(tracks.length), u16(ppq));
  return new Uint8Array(head.concat(...tracks)).buffer;
}

export const tempo = (tick, bpm) => {
  const us = Math.round(60e6 / bpm);
  return [tick, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255];
};
export const timeSig = (tick, num, den) => [tick, 0xff, 0x58, 4, num, Math.log2(den), 24, 8];
export const trackName = (tick, name) => [tick, 0xff, 0x03, name.length, ...[...name].map((c) => c.charCodeAt(0))];
export const on = (tick, ch, note, vel = 90) => [tick, 0x90 | ch, note, vel];
export const off = (tick, ch, note) => [tick, 0x80 | ch, note, 0];

export const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
