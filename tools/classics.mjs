// Klassikkokirjaston työkalu.
//
//   node tools/classics.mjs tuo <lähde.mid> <id> [kohotahti]
//       Siistii (esim. LilyPondin tuottaman) MIDI-tiedoston kirjastoon: songs/klassikot/<id>.mid.
//       Jokainen nuottiraita (= nuottiviivasto) yhdistetään yhdeksi raidaksi yhdelle kanavalle,
//       ja raidat nimetään käsien mukaan: ylin viivasto "Oikea käsi", alin "Vasen käsi".
//       Tempo- ja tahtilajitiedot säilyvät, dynamiikka (nuottien voimakkuudet) myös.
//       Kohotahti (LilyPondin \partial, esim. 1/8) annetaan murtolukuna kokonuotista: MIDI ei
//       kerro sitä, joten kappaleen alkuun lisätään tauko, jotta tahtiviivat osuvat oikein.
//
//   node tools/classics.mjs koosta
//       Kokoaa songs/klassikot/*.mid -tiedostot moduuliksi js/classics-data.js (base64),
//       jotta kappaleet toimivat myös yksitiedostoversiossa ja ilman verkkoa.
//       Kappaleiden nimet, säveltäjät ja lisenssit ovat tiedostossa js/classics.js.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMidi } from '../js/midifile.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'songs/klassikot');

// ---------- MIDI-kirjoitus ----------
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >>> 8) & 255, n & 255];
function vlq(n) {
  const out = [n & 0x7f];
  n >>= 7;
  while (n) { out.unshift((n & 0x7f) | 0x80); n >>= 7; }
  return out;
}
function trackChunk(events) {
  // events: [tick, järjestys, ...tavut]; note off ennen note onia samalla hetkellä
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const bytes = [];
  let t = 0;
  for (const [tick, , ...data] of events) {
    bytes.push(...vlq(tick - t), ...data);
    t = tick;
  }
  bytes.push(0, 0xff, 0x2f, 0);
  return [...'MTrk'].map((c) => c.charCodeAt(0)).concat(u32(bytes.length), bytes);
}
const metaText = (tick, type, text) => {
  const b = [...Buffer.from(text, 'utf8')];
  return [tick, 0, 0xff, type, ...vlq(b.length), ...b];
};

/** Siisti jäsennetty MIDI kahden käden (tai useamman viivaston) tiedostoksi. */
export function normalize(midi, pickup = 0) {
  // Kohotahti: siirrä kaikkea eteenpäin niin, että ensimmäinen kokonainen tahti alkaa tahtiviivalta.
  let shift = 0;
  if (pickup > 0) {
    const sig = midi.timeSigs.find((x) => x.tick === 0) || { num: 4, den: 4 };
    const bar = (midi.ppq * 4 * sig.num) / sig.den;
    shift = Math.round(bar - pickup * 4 * midi.ppq);
    if (shift <= 0) throw new Error('Kohotahti on pidempi kuin tahti.');
  }
  const at = (tick) => (tick > 0 ? tick + shift : 0);
  midi = {
    ...midi,
    tempos: midi.tempos.map((t) => ({ ...t, tick: at(t.tick) })),
    timeSigs: midi.timeSigs.map((t) => ({ ...t, tick: at(t.tick) })),
    tracks: midi.tracks.map((tr) => ({ ...tr, notes: tr.notes.map((n) => ({ ...n, start: n.start + shift, end: n.end + shift })) })),
  };

  const noteTracks = midi.tracks.filter((t) => t.notes.some((n) => n.ch !== 9));
  if (!noteTracks.length) throw new Error('Tiedostossa ei ole nuotteja.');
  const names = noteTracks.length === 1 ? ['Piano']
    : noteTracks.map((_, i) => (i === 0 ? 'Oikea käsi' : i === noteTracks.length - 1 ? 'Vasen käsi' : `Viivasto ${i + 1}`));

  const meta = [metaText(0, 0x03, 'Pianokoulu')];
  for (const t of midi.tempos) meta.push([t.tick, 0, 0xff, 0x51, 3, (t.us >> 16) & 255, (t.us >> 8) & 255, t.us & 255]);
  for (const s of midi.timeSigs) meta.push([s.tick, 0, 0xff, 0x58, 4, s.num, Math.log2(s.den), 24, 8]);

  const chunks = [trackChunk(meta)];
  noteTracks.forEach((tr, i) => {
    const ch = i;
    const ev = [metaText(0, 0x03, names[i]), [0, 0, 0xc0 | ch, 0]];
    // Päällekkäiset samat sävelet (eri äänistä) yhdistetään, jotta note off ei katkaise toista.
    const byKey = new Map();
    for (const n of tr.notes.filter((x) => x.ch !== 9).sort((a, b) => a.start - b.start)) {
      const list = byKey.get(n.note) || [];
      const prev = list[list.length - 1];
      if (prev && n.start < prev.end) { prev.end = Math.max(prev.end, n.end); continue; }
      list.push({ ...n });
      byKey.set(n.note, list);
    }
    for (const list of byKey.values()) {
      for (const n of list) {
        ev.push([n.start, 2, 0x90 | ch, n.note, Math.max(1, Math.min(127, n.vel))]);
        ev.push([n.end, 1, 0x80 | ch, n.note, 0]);
      }
    }
    chunks.push(trackChunk(ev));
  });
  const head = [...'MThd'].map((c) => c.charCodeAt(0)).concat(u32(6), u16(1), u16(chunks.length), u16(midi.ppq));
  return new Uint8Array(head.concat(...chunks));
}

function readMidi(path) {
  const b = readFileSync(path);
  return parseMidi(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

export function buildDataModule() {
  const files = readdirSync(dir).filter((f) => f.endsWith('.mid')).sort();
  const lines = files.map((f) => `  '${f.replace(/\.mid$/, '')}': '${readFileSync(join(dir, f)).toString('base64')}',`);
  return '// Generoitu tiedosto: node tools/classics.mjs koosta. Älä muokkaa käsin.\n'
    + '// Lähteet ja lisenssit: songs/klassikot/LÄHTEET.md\n'
    + `export const CLASSICS_DATA = {\n${lines.join('\n')}\n};\n`;
}

function fraction(str) {
  if (!str) return 0;
  const [n, d] = str.split('/').map(Number);
  const v = d ? n / d : n;
  if (!(v > 0)) throw new Error('Kohotahti murtolukuna, esim. 1/8');
  return v;
}

const [cmd, a, b, c] = process.argv.slice(2);
if (cmd === 'tuo' && a && b) {
  const out = normalize(readMidi(a), fraction(c));
  writeFileSync(join(dir, b + '.mid'), out);
  console.log(`songs/klassikot/${b}.mid`, out.length, 'tavua');
} else if (cmd === 'koosta') {
  writeFileSync(join(root, 'js/classics-data.js'), buildDataModule());
  console.log('js/classics-data.js päivitetty');
} else if (cmd) {
  console.error('Käyttö: node tools/classics.mjs tuo <lähde.mid> <id> [kohotahti, esim. 1/8] | koosta');
  process.exit(1);
}
