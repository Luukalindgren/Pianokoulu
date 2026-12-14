// MusicXML-lukija (.musicxml, .xml ja pakattu .mxl) ja muunnos harjoiteltavaksi kappaleeksi.
// Tuottaa saman kappaleolion kuin midifile.js:n midiToSong, joten muu sovellus ei erota tiedostotyyppejä.
// Riippumaton DOM:sta, jotta logiikkaa voi testata Nodella.
import { finishSong } from './midifile.js';
import { ROOT_NAMES } from './chords.js';

// ---------- Kevyt XML-jäsennin ----------

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENT[e] ?? m;
  });
}

/** Jäsennä XML-teksti puuksi: { name, attrs, children, text }. */
export function parseXml(text) {
  const root = { name: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^[>]|\[[^\]]*\])*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  const attrRe = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(text))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2] !== undefined) {
      // sulkeva tagi: pura pino vastaavaan avaavaan asti (sietää rikkinäistä sisäkkäisyyttä)
      const i = stack.map((e) => e.name).lastIndexOf(m[2]);
      if (i > 0) stack.length = i;
    } else if (m[3] !== undefined) {
      const el = { name: m[3], attrs: {}, children: [], text: '' };
      let a;
      attrRe.lastIndex = 0;
      while ((a = attrRe.exec(m[4]))) el.attrs[a[1]] = decodeEntities(a[2] ?? a[3]);
      top.children.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6] !== undefined) top.text += decodeEntities(m[6]);
  }
  return root;
}

const child = (el, name) => el && el.children.find((c) => c.name === name);
const kids = (el, name) => (el ? el.children.filter((c) => c.name === name) : []);
const txt = (el, name) => { const c = child(el, name); return c ? c.text.trim() : ''; };
const num = (el, name, def) => { const v = parseFloat(txt(el, name)); return Number.isFinite(v) ? v : def; };

// ---------- MusicXML → kappale ----------

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const UNIT = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125 };

// <harmony>-elementin <kind> → sointumerkin pääte (näyttöä varten, suomalaiset pohjasävelet)
const KIND_SUFFIX = {
  major: '', minor: 'm', augmented: 'aug', diminished: 'dim', dominant: '7', 'major-seventh': 'maj7',
  'minor-seventh': 'm7', 'diminished-seventh': 'dim7', 'augmented-seventh': 'aug7', 'half-diminished': 'm7♭5',
  'major-minor': 'm(maj7)', 'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9',
  'minor-ninth': 'm9', 'dominant-11th': '11', 'major-11th': 'maj11', 'minor-11th': 'm11', 'dominant-13th': '13',
  'major-13th': 'maj13', 'minor-13th': 'm13', 'suspended-second': 'sus2', 'suspended-fourth': 'sus4', power: '5',
  pedal: '', Neapolitan: '', Italian: '', French: '', German: '', Tristan: '',
};

/**
 * Sointumerkki MusicXML:n <harmony>-elementistä, esim. "Am", "G7", "C/E", "Es".
 * transpose = soittimen transponointi puolisävelaskelina. Palauttaa null, jos sointua ei ole (N.C.).
 */
export function harmonySymbol(h, transpose = 0) {
  const root = child(h, 'root');
  if (!root) return null;
  const step = STEP[txt(root, 'root-step').toUpperCase()];
  if (step === undefined) return null;
  const kindEl = child(h, 'kind');
  const kind = kindEl ? kindEl.text.trim() : 'major';
  if (kind === 'none') return null;
  const pcOf = (s, alter) => (((s + Math.round(alter) + transpose) % 12) + 12) % 12;
  const r = pcOf(step, num(root, 'root-alter', 0));
  const suffix = kind in KIND_SUFFIX ? KIND_SUFFIX[kind] : (kindEl && kindEl.attrs.text) || '';
  let sym = ROOT_NAMES[r] + suffix;
  const bass = child(h, 'bass');
  const bs = bass && STEP[txt(bass, 'bass-step').toUpperCase()];
  if (bs !== undefined && bs !== null) {
    const b = pcOf(bs, num(bass, 'bass-alter', 0));
    if (b !== r) sym += '/' + ROOT_NAMES[b];
  }
  return sym;
}

/** Tunnistaako teksti MusicXML:ksi. */
export function isMusicXml(text) {
  return /<score-(partwise|timewise)[\s>]/.test(text.slice(0, 5000));
}

/**
 * Muunna MusicXML-teksti kappaleeksi. Toistomerkit soitetaan kertaalleen suoraan läpi.
 * Moniviivastoiset osat (piano) jaetaan nuottiviivastoittain omiksi osikseen.
 */
export function musicXmlToSong(text, fallbackTitle = '') {
  const doc = parseXml(text);
  const score = child(doc, 'score-partwise');
  if (!score) {
    if (child(doc, 'score-timewise')) throw new Error('MusicXML timewise -muotoa ei tueta. Vie tiedosto partwise-muodossa.');
    throw new Error('Tiedosto ei ole MusicXML-tiedosto.');
  }
  const title = txt(child(score, 'work'), 'work-title') || txt(score, 'movement-title') || fallbackTitle;

  const partNames = {};
  for (const sp of kids(child(score, 'part-list'), 'score-part')) {
    partNames[sp.attrs.id] = txt(sp, 'part-name') || txt(sp, 'part-abbreviation');
  }

  const tempos = []; // { q: aloitus neljäsosina, bpm: neljäsosaa minuutissa }
  const outParts = new Map(); // avain osa:viivasto
  const raw = []; // nuotit neljäsosina: { m, q, len, v, key, f }
  const harmonies = new Map(); // sointumerkit: aloitus neljäsosina -> merkki (ensimmäinen osa voittaa)
  let measureStarts = null, timeSigs = null, keySig = null, endQ = 0;

  kids(score, 'part').forEach((part, pi) => {
    const pname = partNames[part.attrs.id] || `Osa ${pi + 1}`;
    let divisions = 1, transpose = 0, staves = 1, pos = 0, measureStart = 0, lastStart = 0, velocity = 80;
    const starts = [], sigs = [];
    const openTies = new Map();
    for (const measure of kids(part, 'measure')) {
      starts.push(measureStart);
      let maxPos = measureStart;
      pos = measureStart;
      for (const el of measure.children) {
        if (el.name === 'attributes') {
          divisions = num(el, 'divisions', divisions) || 1;
          staves = num(el, 'staves', staves);
          const t = child(el, 'time');
          if (t && txt(t, 'beats')) sigs.push({ q: measureStart, num: parseInt(txt(t, 'beats'), 10) || 4, den: parseInt(txt(t, 'beat-type'), 10) || 4 });
          const k = child(el, 'key');
          if (k && keySig === null && txt(k, 'fifths')) keySig = parseInt(txt(k, 'fifths'), 10);
          const tr = child(el, 'transpose');
          if (tr) transpose = num(tr, 'chromatic', 0) + 12 * num(tr, 'octave-change', 0);
        } else if (el.name === 'backup') {
          pos -= num(el, 'duration', 0) / divisions;
        } else if (el.name === 'forward') {
          pos += num(el, 'duration', 0) / divisions;
          maxPos = Math.max(maxPos, pos);
        } else if (el.name === 'direction' || el.name === 'sound') {
          const snd = el.name === 'sound' ? el : child(el, 'sound');
          const offset = num(el, 'offset', 0) / divisions;
          let bpm = snd && parseFloat(snd.attrs.tempo);
          if (!bpm) {
            const met = child(child(el, 'direction-type'), 'metronome');
            const pm = num(met, 'per-minute', NaN);
            if (Number.isFinite(pm)) bpm = pm * (UNIT[txt(met, 'beat-unit')] || 1) * (child(met, 'beat-unit-dot') ? 1.5 : 1);
          }
          if (bpm > 0) tempos.push({ q: pos + offset, bpm });
          const dyn = snd && parseFloat(snd.attrs.dynamics);
          if (dyn > 0) velocity = Math.max(1, Math.min(127, Math.round(dyn * 0.9)));
        } else if (el.name === 'harmony') {
          const sym = harmonySymbol(el, transpose);
          const q = Math.round((pos + num(el, 'offset', 0) / divisions) * 1e4) / 1e4;
          if (sym && !harmonies.has(q)) harmonies.set(q, sym);
        } else if (el.name === 'note') {
          const isChord = !!child(el, 'chord');
          const grace = !!child(el, 'grace') || !!child(el, 'cue');
          const len = grace ? 0 : num(el, 'duration', 0) / divisions;
          const start = isChord ? lastStart : pos;
          if (!isChord) { lastStart = pos; pos += len; maxPos = Math.max(maxPos, pos); }
          const pitch = child(el, 'pitch');
          if (grace || !pitch || len <= 0) continue;
          const step = STEP[txt(pitch, 'step').toUpperCase()];
          if (step === undefined) continue;
          const m = 12 * (num(pitch, 'octave', 4) + 1) + step + Math.round(num(pitch, 'alter', 0)) + transpose;
          if (m < 0 || m > 127) continue;
          const staff = staves > 1 ? num(el, 'staff', 1) : 1;
          const key = pi + ':' + staff;
          if (!outParts.has(key)) {
            const name = staves > 1 ? `${pname} (${staff === 1 ? 'ylä' : staff === 2 ? 'ala' : staff + '.'}viivasto)` : pname;
            outParts.set(key, { name, index: outParts.size });
          }
          const ties = kids(el, 'tie').map((t) => t.attrs.type);
          const tieKey = key + ':' + m;
          const prev = openTies.get(tieKey);
          if (ties.includes('stop') && prev && Math.abs(prev.q + prev.len - start) < 1e-6) {
            prev.len += len; // sidottu nuotti jatkaa edellistä
            if (!ties.includes('start')) openTies.delete(tieKey);
            continue;
          }
          const dyn = parseFloat(el.attrs.dynamics);
          const n = { m, q: start, len, v: dyn > 0 ? Math.max(1, Math.min(127, Math.round(dyn * 0.9))) : velocity, key };
          const fing = parseInt(txt(child(child(el, 'notations'), 'technical'), 'fingering'), 10);
          if (fing >= 1 && fing <= 5) n.f = fing;
          raw.push(n);
          if (ties.includes('start')) openTies.set(tieKey, n);
          else openTies.delete(tieKey);
        }
      }
      measureStart = maxPos;
    }
    endQ = Math.max(endQ, measureStart);
    // Tahtijako ja tahtilaji ensimmäisestä osasta
    if (!measureStarts) { measureStarts = starts.concat(measureStart); timeSigs = sigs; }
  });

  // Tempokartta: neljäsosat → sekunnit
  tempos.sort((a, b) => a.q - b.q);
  const tmap = [];
  for (const t of tempos) {
    const last = tmap[tmap.length - 1];
    if (last && Math.abs(last.q - t.q) < 1e-9) last.bpm = t.bpm;
    else tmap.push({ q: t.q, bpm: t.bpm });
  }
  if (!tmap.length || tmap[0].q > 0) tmap.unshift({ q: 0, bpm: tmap.length ? tmap[0].bpm : 120 });
  let sec = 0;
  tmap.forEach((e, i) => { if (i > 0) sec += ((e.q - tmap[i - 1].q) * 60) / tmap[i - 1].bpm; e.sec = sec; });
  const toSec = (q) => {
    let i = tmap.length - 1;
    while (i > 0 && tmap[i].q > q + 1e-9) i--;
    return tmap[i].sec + ((q - tmap[i].q) * 60) / tmap[i].bpm;
  };

  const partList = [...outParts.values()];
  const stats = partList.map(() => ({ sum: 0, count: 0 }));
  const notes = raw.map((n) => {
    const pi = outParts.get(n.key).index;
    stats[pi].sum += n.m;
    stats[pi].count++;
    const t = toSec(n.q);
    const out = { m: n.m, t, d: Math.max(0.05, toSec(n.q + n.len) - t), v: n.v, part: pi, b: n.q, bd: n.len };
    if (n.f) { out.f = n.f; out.finger = n.f; }
    return out;
  });
  notes.sort((a, b) => a.t - b.t || a.m - b.m);

  // Käytä vain osia, joissa on nuotteja, ja numeroi ne uudelleen
  const keep = partList.map((p, i) => stats[i].count > 0);
  const remap = [];
  let next = 0;
  keep.forEach((k, i) => { if (k) remap[i] = next++; });
  notes.forEach((n) => { n.part = remap[n.part]; });
  const parts = partList
    .map((p, i) => ({ name: p.name, avg: stats[i].count ? stats[i].sum / stats[i].count : 0, count: stats[i].count }))
    .filter((p, i) => keep[i]);

  const bars = (measureStarts || [0, endQ]).map(toSec);
  const sig = timeSigs && timeSigs.length ? timeSigs[0] : { num: 4, den: 4 };
  const song = finishSong({
    title,
    notes,
    parts,
    bars,
    barsB: measureStarts || [0, endQ],
    tmap: tmap.map((e) => ({ b: e.q, t: e.sec, spb: 60 / e.bpm })),
    sf: keySig !== null && Number.isFinite(keySig) ? keySig : null,
    bpm: Math.round(tmap[0].bpm),
    timeSig: `${sig.num}/${sig.den}`,
  });
  if (keySig !== null && Number.isFinite(keySig)) song.keySig = keySig;
  if (harmonies.size) song.chords = [...harmonies].sort((a, b) => a[0] - b[0]).map(([b, symbol]) => ({ b, symbol }));
  return song;
}

// ---------- Pakattu MusicXML (.mxl = zip) ----------

/** Onko tavujono zip-arkisto (.mxl). */
export function isZip(bytes) {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
}

/** Lue zip-arkiston keskushakemisto: [{ name, method, offset, csize }]. */
export function zipEntries(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Pakattu MusicXML-tiedosto on rikki.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = [];
  const dec = new TextDecoder();
  for (let i = 0; i < count && p + 46 <= bytes.length; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    entries.push({ name: dec.decode(bytes.subarray(p + 46, p + 46 + nlen)), method, offset, csize });
    p += 46 + nlen + xlen + clen;
  }
  return entries;
}

async function readEntry(bytes, e) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(e.offset, true) !== 0x04034b50) throw new Error('Pakattu MusicXML-tiedosto on rikki.');
  const start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  const data = bytes.subarray(start, start + e.csize);
  if (e.method === 0) return data;
  if (e.method !== 8) throw new Error('Pakkausmenetelmää ei tueta.');
  if (typeof DecompressionStream === 'undefined') throw new Error('Selain ei osaa purkaa .mxl-tiedostoja. Vie kappale pakkaamattomana MusicXML-tiedostona.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Pura .mxl-arkistosta varsinainen MusicXML-teksti. */
export async function unzipMxl(bytes) {
  const entries = zipEntries(bytes);
  let target = null;
  const container = entries.find((e) => e.name === 'META-INF/container.xml');
  if (container) {
    const root = child(child(child(parseXml(decodeText(await readEntry(bytes, container))), 'container'), 'rootfiles'), 'rootfile');
    if (root) target = entries.find((e) => e.name === root.attrs['full-path']);
  }
  if (!target) target = entries.find((e) => !e.name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(e.name));
  if (!target) throw new Error('Pakatusta tiedostosta ei löytynyt MusicXML-nuottia.');
  return decodeText(await readEntry(bytes, target));
}

/** Tavut tekstiksi: UTF-8 tai BOM:n mukaan UTF-16. */
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  return new TextDecoder('utf-8').decode(bytes);
}

/** Tunnista MusicXML (pakattu tai ei) tavuista ja palauta XML-teksti, tai null jos kyse ei ole MusicXML:stä. */
export async function readMusicXml(buffer) {
  const bytes = new Uint8Array(buffer);
  if (isZip(bytes)) return unzipMxl(bytes);
  const text = decodeText(bytes);
  return isMusicXml(text) ? text : null;
}
