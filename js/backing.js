// Taustasoiton säännöt ilman DOMia: PIANOKOULU:1-metatieto, bändi-MIDIn jäsennys
// (soitinvaihdot, rummut, raidat), lähteen valinta ja aikamuunnokset ohjauksen ja lähteen välillä.
// Soittimet ja mediasoittimet ovat tiedostoissa backingplayers.js ja bandplayer.js.
import { GM_NAMES, familyName } from './gm.js';

export const META_PREFIX = 'PIANOKOULU:1:';
/** Taustan lähteet. 'none' = ei taustaa. */
export const SOURCES = ['mp3', 'band', 'youtube', 'none'];
export const SOURCE_LABEL = { mp3: 'Alkuperäinen (MP3)', band: 'Koko bändi (MIDI)', youtube: 'YouTube', none: 'Ei taustaa' };

// ---------- MIDI-tiedoston lukeminen ----------

/**
 * Käy läpi MIDI-tiedoston raidat ja kutsu visit(trackIndex, tick, event) jokaiselle tapahtumalle.
 * event: { kind: 'meta', type, data } | { kind: 'midi', cmd, ch, a, b } | { kind: 'sysex' }.
 * Raidat numeroidaan nollasta tiedoston järjestyksessä (johtoraita mukaan lukien).
 * Palauttaa { format, ppq, ntracks }. Heittää virheen, jos tiedosto ei ole MIDI.
 */
export function walkMidi(buffer, visit) {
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
  const ppq = u16();
  p = 8 + hlen;
  if (ppq & 0x8000) throw new Error('SMPTE-ajoitettuja MIDI-tiedostoja ei tueta.');
  let ti = 0;
  while (ti < ntracks && p + 8 <= d.length) {
    const id = str4();
    p += 4;
    const len = u32();
    const end = Math.min(p + len, d.length);
    if (id !== 'MTrk') { p = end; continue; }
    let tick = 0, running = 0;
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
        if (type === 0x2f) break;
        if (visit(ti, tick, { kind: 'meta', type, data }) === false) return { format, ppq, ntracks };
      } else if (status === 0xf0 || status === 0xf7) {
        p += vlq();
      } else {
        running = status;
        const cmd = status & 0xf0, ch = status & 0x0f;
        const a = d[p++];
        const b = cmd === 0xc0 || cmd === 0xd0 ? 0 : d[p++];
        visit(ti, tick, { kind: 'midi', cmd, ch, a, b });
      }
    }
    p = end;
    ti++;
  }
  return { format, ppq, ntracks };
}

function ascii(data) {
  let s = '';
  for (const c of data) s += String.fromCharCode(c);
  return s;
}

/**
 * Lue valinnainen metatieto: tekstitapahtuma FF 01 raidalla 0 hetkellä 0, joka alkaa
 * "PIANOKOULU:1:" ja jatkuu JSONilla. Palauttaa siistityn olion tai null.
 * Kentät: artist, title, youtubeId, offsetMs, durationMs, rightTrack, leftTrack, sync.
 */
export function readMeta(buffer) {
  let text = null;
  try {
    walkMidi(buffer, (ti, tick, ev) => {
      if (ti > 0 || tick > 0) return false;
      if (ev.kind === 'meta' && ev.type === 0x01) {
        const s = ascii(ev.data);
        if (s.startsWith(META_PREFIX)) { text = s.slice(META_PREFIX.length); return false; }
      }
    });
  } catch (e) { return null; }
  if (text === null) return null;
  let raw;
  try { raw = JSON.parse(text); } catch (e) { return null; }
  return normalizeMeta(raw);
}

/** Tarkista metatiedon kentät: väärän tyyppiset jätetään pois. */
export function normalizeMeta(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  const str = (k) => { if (typeof raw[k] === 'string' && raw[k].trim()) out[k] = raw[k].trim().slice(0, 200); };
  const num = (k) => { if (typeof raw[k] === 'number' && Number.isFinite(raw[k])) out[k] = raw[k]; };
  const trackNo = (k) => { if (Number.isInteger(raw[k]) && raw[k] >= 0 && raw[k] < 1000) out[k] = raw[k]; };
  str('artist');
  str('title');
  if (typeof raw.youtubeId === 'string') { const id = parseYouTubeId(raw.youtubeId); if (id) out.youtubeId = id; }
  num('offsetMs');
  num('durationMs');
  trackNo('rightTrack');
  trackNo('leftTrack');
  if (raw.sync !== undefined) out.sync = raw.sync;
  return out;
}

/** Kappaleen nimi metatiedosta: "Artisti – Nimi", pelkkä nimi tai null. */
export function metaTitle(meta) {
  if (!meta || !meta.title) return null;
  return meta.artist ? `${meta.artist} – ${meta.title}` : meta.title;
}

/**
 * Aseta osien kädet metatiedon raitanumeroista: rightTrack → oikea, leftTrack → vasen,
 * muut raidat pois (eivät näy eivätkä soi ohjauksena). Osien `track` = raidan numero.
 * Palauttaa true, jos jokin osa osui ohjausraidoille.
 */
export function applyMetaHands(song, meta) {
  if (!meta || (meta.rightTrack === undefined && meta.leftTrack === undefined)) return false;
  const hit = song.parts.some((p) => p.track === meta.rightTrack || p.track === meta.leftTrack);
  if (!hit) return false;
  for (const p of song.parts) {
    if (p.track === meta.rightTrack && p.track === meta.leftTrack) p.hand = 'S';
    else if (p.track === meta.rightTrack) p.hand = 'R';
    else if (p.track === meta.leftTrack) p.hand = 'L';
    else p.hand = 'X';
  }
  return true;
}

/**
 * Lähdekohtainen oletussiirto (ms) metatiedosta. sync voi olla olio, jossa on lähteen oma
 * siirto ({ mp3: 120, youtube: 300, band: 0 } tai { mp3: { offsetMs: 120 } }); muuten
 * offsetMs koskee äänitteitä (MP3 ja YouTube). Bändi-MIDI on samassa ajassa kuin ohjaus.
 */
export function metaOffset(meta, source) {
  if (!meta) return 0;
  const s = meta.sync;
  if (s && typeof s === 'object' && !Array.isArray(s) && s[source] !== undefined) {
    const v = typeof s[source] === 'object' && s[source] ? s[source].offsetMs : s[source];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  if (source === 'band') return 0;
  return meta.offsetMs || 0;
}

// ---------- Tempokartta ----------

/** Tempomuutoksista tick → sekunnit -muunnos. tempos: [{ tick, us }]. */
export function tempoMap(tempos, ppq) {
  const ts = tempos.slice().sort((a, b) => a.tick - b.tick);
  if (!ts.length || ts[0].tick > 0) ts.unshift({ tick: 0, us: 500000 });
  const map = [];
  let sec = 0;
  for (let i = 0; i < ts.length; i++) {
    if (i > 0) sec += ((ts[i].tick - ts[i - 1].tick) / ppq) * (ts[i - 1].us / 1e6);
    map.push({ tick: ts[i].tick, sec, us: ts[i].us });
  }
  return (tick) => {
    let lo = 0, hi = map.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (map[mid].tick <= tick) lo = mid; else hi = mid - 1; }
    const e = map[lo];
    return e.sec + ((tick - e.tick) / ppq) * (e.us / 1e6);
  };
}

// ---------- Bändi-MIDI ----------

export const DRUM_CH = 9;

/**
 * Jäsennä moniraitainen bändi-MIDI soitettavaksi. Toisin kuin pianon jäsennin, tämä säilyttää
 * rummut (kanava 10), soitinvaihdot (Program Change) ja kanavan voimakkuuden (CC 7).
 * Palauttaa { duration, tracks: [{ index, name, drums, programs, label, notes }] },
 * jossa notes: [{ t, d, m, v, ch, prog }] sekunteina, v = 0–1 (nuotin ja kanavan voimakkuus).
 * Vain raidat, joilla on nuotteja, ovat mukana. Kaikki nuotit ovat lisäksi aikajärjestyksessä
 * kentässä `events` (viittaus raitaan: `track`).
 */
export function parseBandMidi(buffer) {
  const tempos = [];
  const programs = []; // { tick, ch, prog, order }
  const volumes = []; // { tick, ch, vol, order }
  const raw = []; // { ti, ch, m, vel, start, end }
  const names = [];
  const open = new Map();
  let order = 0;
  let curTrack = -1;
  const closeOpen = (endTick) => {
    for (const [k, q] of open) for (const s of q) raw.push({ ti: curTrack, ch: (k >> 7) & 15, m: k & 127, vel: s.vel, start: s.tick, end: Math.max(endTick, s.tick + 1), order: s.order });
    open.clear();
  };
  let lastTick = 0;
  const info = walkMidi(buffer, (ti, tick, ev) => {
    if (ti !== curTrack) { closeOpen(lastTick); curTrack = ti; }
    lastTick = tick;
    if (ev.kind === 'meta') {
      if (ev.type === 0x51 && ev.data.length === 3) tempos.push({ tick, us: (ev.data[0] << 16) | (ev.data[1] << 8) | ev.data[2] });
      else if (ev.type === 0x03 && !names[ti]) names[ti] = ascii(ev.data).trim();
      return;
    }
    if (ev.kind !== 'midi') return;
    const { cmd, ch, a, b } = ev;
    if (cmd === 0xc0) programs.push({ tick, ch, prog: a, order: order++ });
    else if (cmd === 0xb0 && a === 7) volumes.push({ tick, ch, vol: b / 127, order: order++ });
    else if (cmd === 0x90 && b > 0) {
      const k = (ch << 7) | a;
      if (!open.has(k)) open.set(k, []);
      open.get(k).push({ tick, vel: b, order: order++ });
    } else if (cmd === 0x80 || (cmd === 0x90 && b === 0)) {
      const q = open.get((ch << 7) | a);
      if (q && q.length) {
        const s = q.shift();
        raw.push({ ti, ch, m: a, vel: s.vel, start: s.tick, end: Math.max(tick, s.tick + 1), order: s.order });
      }
    }
  });
  closeOpen(lastTick);

  const toSec = tempoMap(tempos, info.ppq);
  // Kanavan tila nuotin alkuhetkellä: viimeisin samaan aikaan tai aiemmin tullut muutos.
  // Samalla tickillä ennen nuottia tullut muutos pätee (order).
  const byCh = (list) => {
    const out = Array.from({ length: 16 }, () => []);
    for (const e of list) out[e.ch].push(e);
    for (const l of out) l.sort((x, y) => x.tick - y.tick || x.order - y.order);
    return out;
  };
  const progCh = byCh(programs), volCh = byCh(volumes);
  const stateAt = (lists, ch, tick, ord, key, def) => {
    const l = lists[ch];
    let lo = 0, hi = l.length; // ensimmäinen muutos, joka ei päde
    while (lo < hi) { const mid = (lo + hi) >> 1; const e = l[mid]; if (e.tick < tick || (e.tick === tick && e.order < ord)) lo = mid + 1; else hi = mid; }
    return lo ? l[lo - 1][key] : def;
  };

  const byTrack = new Map();
  let duration = 0;
  for (const r of raw) {
    const drum = r.ch === DRUM_CH;
    const prog = drum ? 0 : stateAt(progCh, r.ch, r.start, r.order, 'prog', 0);
    const vol = stateAt(volCh, r.ch, r.start, r.order, 'vol', 100 / 127);
    const t = toSec(r.start);
    const d = Math.max(0.03, toSec(r.end) - t);
    duration = Math.max(duration, t + d);
    if (!byTrack.has(r.ti)) byTrack.set(r.ti, { index: r.ti, name: names[r.ti] || '', notes: [], progs: new Set(), drumNotes: 0 });
    const tr = byTrack.get(r.ti);
    tr.notes.push({ t, d, m: r.m, v: (r.vel / 127) * vol, ch: r.ch, prog, drum });
    if (drum) tr.drumNotes++; else tr.progs.add(prog);
  }
  const tracks = [...byTrack.values()].sort((a, b) => a.index - b.index).map((tr) => {
    tr.notes.sort((a, b) => a.t - b.t || a.m - b.m);
    const drums = tr.drumNotes > tr.notes.length / 2;
    const programsList = [...tr.progs].sort((a, b) => a - b);
    const out = { index: tr.index, name: tr.name, drums, programs: programsList, notes: tr.notes };
    out.label = trackLabel(out);
    return out;
  });
  const events = [];
  for (const tr of tracks) for (const n of tr.notes) events.push({ ...n, track: tr.index });
  events.sort((a, b) => a.t - b.t || a.m - b.m);
  return { duration, tracks, events };
}

/** Raidan nimi listaan: oma nimi ja soitin, esim. "Bass (Basso)" tai "Raita 3 (Rummut)". */
export function trackLabel(tr) {
  const inst = tr.drums ? 'Rummut' : tr.programs.length ? familyName(tr.programs[0]) : 'Piano';
  const name = tr.name || `Raita ${tr.index}`;
  return name.toLowerCase() === inst.toLowerCase() ? name : `${name} (${inst})`;
}

/**
 * Oletusmykistykset bändi-MIDIlle, jotta harjoiteltava piano ei soi kahteen kertaan:
 * raita mykistetään, jos sen kaikki soittimet ovat pianoja (GM 0–5) tai nimi viittaa pianoon.
 * Palauttaa { [raidan numero]: true }.
 */
export function defaultMutes(tracks) {
  const out = {};
  for (const tr of tracks) {
    if (tr.drums) continue;
    const pianoProg = tr.programs.length > 0 && tr.programs.every((p) => p <= 5);
    if (pianoProg || /piano|klaviatuuri|flyygeli/i.test(tr.name)) out[tr.index] = true;
  }
  return out;
}

/** midi-js-soundfonts-tiedoston nuotin nimi: C4 = 60, alennukset b:llä (Db4, Eb4, Gb4, Ab4, Bb4). */
const SF_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export function sfNoteName(m) { return SF_NAMES[m % 12] + (Math.floor(m / 12) - 1); }

export function soundfontFile(program) { return `${GM_NAMES[program] || GM_NAMES[0]}-mp3.js`; }

/**
 * Pura midi-js-soundfonts-tiedosto (JavaScript, jossa nuotit base64-MP3:na) ilman sen ajamista.
 * Palauttaa Mapin nuotin nimi → base64. wanted = valinnainen Set nimistä, joita tarvitaan.
 */
export function parseSoundfontJs(text, wanted) {
  const out = new Map();
  const re = /"([A-G]b?-?\d)"\s*:\s*"data:audio\/[\w-]+;base64,([A-Za-z0-9+/=]+)"/g;
  let m;
  while ((m = re.exec(text))) if (!wanted || wanted.has(m[1])) out.set(m[1], m[2]);
  return out;
}

// ---------- Lähteen valinta ja tahdistus ----------

/**
 * Valittava lähde: tallennettu valinta, jos se on käytettävissä, muuten MP3, sitten bändi-MIDI,
 * muuten ei taustaa. YouTube valitaan vain käyttäjän valinnasta. avail: { mp3, band, youtube }.
 */
export function pickSource(saved, avail) {
  if (saved === 'none') return 'none';
  if (saved && avail[saved]) return saved;
  if (avail.mp3) return 'mp3';
  if (avail.band) return 'band';
  return 'none';
}

/** Lähteen aika ohjauksen (MIDI) ajasta: sourceTime = midiTime + offsetMs / 1000. */
export const toSource = (midiT, offsetMs) => midiT + (offsetMs || 0) / 1000;
/** Ohjauksen (MIDI) aika lähteen ajasta. */
export const toMidi = (srcT, offsetMs) => srcT - (offsetMs || 0) / 1000;

/** Siirron rajat ja pyöristys (ms). */
export const MAX_OFFSET_MS = 600000;
export function clampOffset(ms) {
  const v = Math.round(Number(ms) || 0);
  return Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, v));
}

/**
 * Pitäisikö lähteen soida nyt. playing = harjoitus käynnissä, held = Odota-tila odottaa
 * soittamatonta askelta, srcT = lähteen aika, duration = lähteen kesto (0 = tuntematon),
 * midiT = ohjauksen aika, end = kierroksen loppu (kappale tai silmukka).
 */
export function shouldRun({ playing, held, srcT, duration, midiT, end }) {
  if (!playing || held) return false;
  if (srcT < 0) return false;
  if (duration > 0 && srcT >= duration - 0.02) return false;
  return midiT < end + 0.3;
}

/** Tarvitaanko haku: lähteen aika poikkeaa toivotusta yli toleranssin (s). */
export const needsSeek = (actual, wanted, tol = 0.25) => Math.abs(actual - wanted) > tol;

/** Lähin YouTuben tukema nopeus. rates = soittimen tarjoamat nopeudet. */
export function snapRate(rate, rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]) {
  let best = rates[0];
  for (const r of rates) if (Math.abs(r - rate) < Math.abs(best - rate) - 1e-9) best = r;
  return best;
}

/**
 * Pehmennetty kello harvakseltaan päivittyvälle lähteelle (YouTube, osa selaimista):
 * ilmoitetun ajan välillä aika etenee nopeudella rate, mutta enintään maxAhead sekuntia
 * viimeisen ilmoituksen ohi. st = tilaolio (alussa {}), nowMs = performance.now().
 */
export function smoothTime(st, reported, nowMs, rate, maxAhead = 0.5) {
  if (st.rep !== reported || st.rate !== rate || st.at === undefined) {
    // uusi lukema: ei hypätä taaksepäin pieniä määriä (lukeman värinä)
    const est = st.at === undefined ? reported : st.base + ((nowMs - st.at) / 1000) * st.rate;
    st.base = Math.abs(est - reported) < 0.08 && est > reported ? est : reported;
    st.rep = reported;
    st.at = nowMs;
    st.rate = rate;
  }
  return Math.min(st.base + ((nowMs - st.at) / 1000) * rate, st.rep + maxAhead);
}

/** YouTube-videon tunniste osoitteesta tai pelkästä tunnisteesta. */
export function parseYouTubeId(text) {
  const s = String(text || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})(?![\w-])/);
  return m ? m[1] : null;
}

/** Kappalekohtaiset taustan asetukset oletusarvoineen (tallennetaan IndexedDB:hen). */
export function defaultSettings() {
  return {
    source: null, // null = valitaan automaattisesti (pickSource)
    offsets: {}, // { mp3, band, youtube } ms
    backingVol: 0.8,
    guideVol: 0.8,
    guideMute: false,
    mutes: null, // bändi-MIDIn raidat { [raita]: true }, null = oletukset
    youtubeId: null,
    mp3Name: null,
    bandName: null,
  };
}

export function mergeSettings(saved) {
  const s = defaultSettings();
  if (saved && typeof saved === 'object') for (const k of Object.keys(s)) if (saved[k] !== undefined) s[k] = saved[k];
  return s;
}

/** Lähteen siirto asetuksista tai metatiedosta. */
export function offsetFor(settings, meta, source) {
  const v = settings.offsets && settings.offsets[source];
  return typeof v === 'number' ? v : metaOffset(meta, source);
}

/** IndexedDB-avaimet kappaleen taustatiedostoille ja asetuksille. */
export const keys = (id) => ({ settings: `bk:${id}`, mp3: `bk:${id}:mp3`, band: `bk:${id}:band` });

/** Varoitus, jos MP3:n kesto poikkeaa metatiedon kestosta yli 3 s. */
export function durationWarning(meta, mp3Duration) {
  if (!meta || !meta.durationMs || !mp3Duration) return '';
  const diff = mp3Duration - meta.durationMs / 1000;
  if (Math.abs(diff) <= 3) return '';
  return `MP3 on ${Math.abs(diff).toFixed(0)} s ${diff > 0 ? 'pidempi' : 'lyhyempi'} kuin MIDIn kertoma kesto. Onko tiedosto oikea versio kappaleesta?`;
}

export { GM_NAMES };
