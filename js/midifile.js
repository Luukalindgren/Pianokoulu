// Standard MIDI File -lukija (formaatit 0 ja 1) ja muunnos harjoiteltavaksi kappaleeksi.
import { estimateKey } from './notation.js';

export function parseMidi(buffer) {
  const d = new Uint8Array(buffer);
  let p = 0;
  const str4 = () => String.fromCharCode(d[p], d[p + 1], d[p + 2], d[p + 3]);
  const u32 = () => { const v = (d[p] << 24 >>> 0) + (d[p + 1] << 16) + (d[p + 2] << 8) + d[p + 3]; p += 4; return v; };
  const u16 = () => { const v = (d[p] << 8) + d[p + 1]; p += 2; return v; };
  const vlq = () => { let v = 0, b; do { b = d[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80 && p < d.length); return v; };

  if (d.length < 14 || str4() !== 'MThd') throw new Error('Tiedosto ei ole MIDI-tiedosto.');
  p += 4;
  const hlen = u32();
  const format = u16();
  const ntracks = u16();
  const division = u16();
  p = 8 + hlen;
  if (division & 0x8000) throw new Error('SMPTE-ajoitettuja MIDI-tiedostoja ei tueta.');

  const tempos = [];
  const timeSigs = [];
  const keySigs = [];
  const tracks = [];
  for (let ti = 0; ti < ntracks && p + 8 <= d.length; ti++) {
    const id = str4();
    p += 4;
    const len = u32();
    const end = Math.min(p + len, d.length);
    if (id !== 'MTrk') { p = end; ti--; continue; }
    let tick = 0, running = 0, trackName = '';
    const open = new Map();
    const notes = [];
    while (p < end) {
      tick += vlq();
      let status = d[p];
      if (status & 0x80) p++;
      else status = running;
      if (status === 0xff) {
        const type = d[p++];
        const l = vlq();
        const data = d.subarray(p, p + l);
        p += l;
        if (type === 0x51 && l === 3) tempos.push({ tick, us: (data[0] << 16) | (data[1] << 8) | data[2] });
        else if (type === 0x58 && l >= 2) timeSigs.push({ tick, num: data[0], den: Math.pow(2, data[1]) });
        else if (type === 0x59 && l >= 2) keySigs.push({ tick, sf: data[0] > 127 ? data[0] - 256 : data[0], minor: data[1] === 1 });
        else if (type === 0x03 && !trackName) trackName = latin1(data);
        else if (type === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) {
        p += vlq();
      } else {
        running = status;
        const cmd = status & 0xf0, ch = status & 0x0f;
        const a = d[p++];
        const b = cmd === 0xc0 || cmd === 0xd0 ? 0 : d[p++];
        const k = ch * 128 + a;
        if (cmd === 0x90 && b > 0) {
          if (!open.has(k)) open.set(k, []);
          open.get(k).push({ tick, vel: b });
        } else if (cmd === 0x80 || (cmd === 0x90 && b === 0)) {
          const q = open.get(k);
          if (q && q.length) {
            const s = q.shift();
            notes.push({ note: a, ch, vel: s.vel, start: s.tick, end: Math.max(tick, s.tick + 1) });
          }
        }
      }
    }
    for (const [k, q] of open) for (const s of q) notes.push({ note: k % 128, ch: Math.floor(k / 128), vel: s.vel, start: s.tick, end: tick });
    tracks.push({ name: trackName, notes });
    p = end;
  }
  return { format, ppq: division, tempos, timeSigs, keySigs, tracks };
}

function latin1(arr) {
  let s = '';
  for (const c of arr) s += String.fromCharCode(c);
  try { return decodeURIComponent(escape(s)).trim(); } catch (e) { return s.trim(); }
}

/** Muunna jäsennetty MIDI kappaleeksi: nuotit sekunteina, osat (raita+kanava), tahtiviivat. */
export function midiToSong(midi, title) {
  const { ppq } = midi;
  const tempos = midi.tempos.slice().sort((a, b) => a.tick - b.tick);
  if (!tempos.length || tempos[0].tick > 0) tempos.unshift({ tick: 0, us: 500000 });
  // tempokartta: kumulatiiviset sekunnit
  const map = [];
  let sec = 0;
  for (let i = 0; i < tempos.length; i++) {
    if (i > 0) sec += ((tempos[i].tick - tempos[i - 1].tick) / ppq) * (tempos[i - 1].us / 1e6);
    map.push({ tick: tempos[i].tick, sec, us: tempos[i].us });
  }
  const toSec = (tick) => {
    let lo = 0, hi = map.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (map[mid].tick <= tick) lo = mid; else hi = mid - 1; }
    const e = map[lo];
    return e.sec + ((tick - e.tick) / ppq) * (e.us / 1e6);
  };

  // Osat = raita × kanava, rumpukanava 10 ohitetaan
  const partsMap = new Map();
  midi.tracks.forEach((tr, ti) => {
    for (const n of tr.notes) {
      if (n.ch === 9) continue;
      const k = ti + ':' + n.ch;
      if (!partsMap.has(k)) partsMap.set(k, { name: tr.name || `Raita ${ti + 1}`, ch: n.ch, track: ti, notes: [] });
      partsMap.get(k).notes.push(n);
    }
  });
  const parts = [...partsMap.values()].filter((p) => p.notes.length);
  // Nimeä samannimiset osat kanavan mukaan
  const nameCount = {};
  parts.forEach((p) => { nameCount[p.name] = (nameCount[p.name] || 0) + 1; });
  parts.forEach((p) => { if (nameCount[p.name] > 1) p.name += ` (kanava ${p.ch + 1})`; });

  let maxTick = 0;
  const notes = [];
  parts.forEach((p, pi) => {
    let sum = 0;
    for (const n of p.notes) {
      sum += n.note;
      maxTick = Math.max(maxTick, n.end);
      const t = toSec(n.start);
      notes.push({ m: n.note, t, d: Math.max(0.05, toSec(n.end) - t), v: n.vel, part: pi, b: n.start / ppq, bd: (n.end - n.start) / ppq });
    }
    p.avg = sum / p.notes.length;
    p.count = p.notes.length;
    delete p.notes;
  });
  notes.sort((a, b) => a.t - b.t || a.m - b.m);

  // Tahtiviivat
  const sigs = midi.timeSigs.slice().sort((a, b) => a.tick - b.tick);
  if (!sigs.length || sigs[0].tick > 0) sigs.unshift({ tick: 0, num: 4, den: 4 });
  const bars = [];
  const barsB = [];
  let si = 0, tick = 0;
  while (bars.length < 5000) {
    while (si + 1 < sigs.length && sigs[si + 1].tick <= tick) si++;
    bars.push(toSec(tick));
    barsB.push(tick / ppq);
    if (tick >= maxTick) break;
    tick += Math.round((ppq * 4 * sigs[si].num) / sigs[si].den);
  }
  const keySig = midi.keySigs.slice().sort((a, b) => a.tick - b.tick)[0];

  return finishSong({
    title,
    notes,
    parts: parts.map((p) => ({ name: p.name, avg: p.avg, count: p.count, track: p.track })),
    bars,
    barsB,
    tmap: map.map((e) => ({ b: e.tick / ppq, t: e.sec, spb: e.us / 1e6 })),
    sf: keySig ? Math.max(-7, Math.min(7, keySig.sf)) : null, // null = arvataan nuoteista
    bpm: Math.round(60e6 / tempos[0].us),
    timeSig: `${sigs[0].num}/${sigs[0].den}`,
  });
}

/** Oletuskäsijako, kesto ja sävellaji. Käsi: 'R' oikea, 'L' vasen, 'S' jaetaan keski-C:n kohdalta, 'X' pois. */
export function finishSong(song) {
  const ps = song.parts;
  if (!ps.every((p) => p.hand)) {
    if (ps.length === 1) ps[0].hand = 'S';
    else {
      const sorted = ps.map((p, i) => ({ i, avg: p.avg })).sort((a, b) => b.avg - a.avg);
      ps.forEach((p) => { p.hand = p.avg >= 60 ? 'R' : 'L'; });
      ps[sorted[0].i].hand = 'R';
      ps[sorted[sorted.length - 1].i].hand = 'L';
    }
  }
  const last = song.notes.reduce((a, n) => Math.max(a, n.t + n.d), 0);
  song.duration = last;
  if (song.sf === null || song.sf === undefined) song.sf = estimateKey(song.notes);
  return song;
}
