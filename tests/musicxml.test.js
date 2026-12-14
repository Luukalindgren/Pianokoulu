import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { parseXml, musicXmlToSong, readMusicXml, isMusicXml } from '../js/musicxml.js';
import { importFile, listSongs, loadSong, renameSong, deleteSong } from '../js/songs.js';
import { close } from './helpers.js';

const score = (parts, partList, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  ${extra}
  <part-list>${partList}</part-list>
  ${parts}
</score-partwise>`;

const pitchNote = (step, alter, octave, dur, more = '') =>
  `<note>${more.includes('<chord/>') ? '<chord/>' : ''}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch><duration>${dur}</duration>${more.replace('<chord/>', '')}</note>`;
const rest = (dur) => `<note><rest/><duration>${dur}</duration></note>`;

test('XML-jäsennin: attribuutit, entiteetit, kommentit ja CDATA', () => {
  const doc = parseXml('<?xml version="1.0"?><!-- k --><a x="1" y=\'&amp;\'><b>T&lt;&#65;</b><c/><![CDATA[<raw>]]></a>');
  const a = doc.children[0];
  assert.equal(a.name, 'a');
  assert.deepEqual(a.attrs, { x: '1', y: '&' });
  assert.equal(a.children[0].text, 'T<A');
  assert.equal(a.children[1].name, 'c');
  assert.equal(a.text, '<raw>');
});

test('tunnistaa MusicXML:n ja hylkää muun', () => {
  assert.ok(isMusicXml(score('', '')));
  assert.ok(!isMusicXml('<html></html>'));
  assert.throws(() => musicXmlToSong('<html></html>'), /MusicXML/);
});

test('yksiviivastoinen osa: nimi, tempo, tahtilaji, sävellaji, nuottiarvot', () => {
  const xml = score(
    `<part id="P1">
      <measure number="1">
        <attributes><divisions>2</divisions><key><fifths>-1</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
        <direction><sound tempo="60"/></direction>
        ${pitchNote('C', 0, 4, 4)}${pitchNote('B', -1, 4, 2)}
      </measure>
      <measure number="2">${pitchNote('F', 1, 4, 1)}${pitchNote('G', 0, 4, 1)}${rest(4)}</measure>
    </part>`,
    '<score-part id="P1"><part-name>Melodia</part-name></score-part>',
    '<work><work-title>Testilaulu</work-title></work>'
  );
  const song = musicXmlToSong(xml, 'tiedosto');
  assert.equal(song.title, 'Testilaulu');
  assert.equal(song.bpm, 60);
  assert.equal(song.timeSig, '3/4');
  assert.equal(song.keySig, -1);
  assert.deepEqual(song.notes.map((n) => n.m), [60, 70, 66, 67]); // C4, B4 (=Bb), Fis4, G4
  assert.deepEqual(song.parts.map((p) => p.name), ['Melodia']);
  assert.equal(song.parts[0].hand, 'S');
  // 60 bpm: neljäsosa = 1 s, divisions 2
  assert.ok(close(song.notes[0].d, 2));
  assert.ok(close(song.notes[1].t, 2));
  assert.ok(close(song.notes[2].t, 3));
  assert.ok(close(song.notes[3].t, 3.5));
  assert.deepEqual(song.bars.map((b) => Math.round(b * 1000) / 1000), [0, 3, 6]);
  assert.ok(close(song.duration, 4));
  // nuottikuvaa varten: iskut, tahdit iskuina, tempokartta ja sävellaji
  assert.equal(song.sf, -1);
  assert.deepEqual(song.notes.map((n) => [n.b, n.bd]), [[0, 2], [2, 1], [3, 0.5], [3.5, 0.5]]);
  assert.deepEqual(song.barsB, [0, 3, 6]);
  assert.deepEqual(song.tmap, [{ b: 0, t: 0, spb: 1 }]);
});

test('pianon kaksi viivastoa jaetaan käsiksi, backup ja sointu toimivat', () => {
  const xml = score(
    `<part id="P1">
      <measure number="1">
        <attributes><divisions>1</divisions><staves>2</staves><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
        ${pitchNote('E', 0, 5, 2, '<staff>1</staff>')}${pitchNote('G', 0, 5, 2, '<chord/><staff>1</staff>')}
        ${pitchNote('D', 0, 5, 2, '<staff>1</staff>')}
        <backup><duration>4</duration></backup>
        ${pitchNote('C', 0, 3, 4, '<staff>2</staff>')}
      </measure>
    </part>`,
    '<score-part id="P1"><part-name>Piano</part-name></score-part>'
  );
  const song = musicXmlToSong(xml);
  assert.equal(song.parts.length, 2);
  assert.deepEqual(song.parts.map((p) => p.hand), ['R', 'L']);
  assert.match(song.parts[0].name, /Piano/);
  const byM = Object.fromEntries(song.notes.map((n) => [n.m, n]));
  assert.ok(close(byM[76].t, 0) && close(byM[79].t, 0)); // sointu samaan aikaan
  assert.ok(close(byM[74].t, 1)); // oletustempo 120: 2 iskua = 1 s
  assert.ok(close(byM[48].t, 0) && close(byM[48].d, 2));
  assert.equal(byM[48].part, 1);
  assert.equal(song.bpm, 120);
});

test('sidotut nuotit yhdistetään, sormitus ja koristenuotit', () => {
  const xml = score(
    `<part id="P1">
      <measure number="1">
        <attributes><divisions>1</divisions></attributes>
        <note><grace/><pitch><step>D</step><octave>4</octave></pitch></note>
        ${pitchNote('C', 0, 4, 4, '<tie type="start"/><notations><technical><fingering>1</fingering></technical></notations>')}
      </measure>
      <measure number="2">
        ${pitchNote('C', 0, 4, 2, '<tie type="stop"/>')}${pitchNote('C', 0, 4, 2)}
      </measure>
    </part>`,
    '<score-part id="P1"><part-name>P</part-name></score-part>'
  );
  const song = musicXmlToSong(xml);
  assert.equal(song.notes.length, 2);
  assert.ok(close(song.notes[0].d, 3)); // 4 + 2 iskua, 120 bpm
  assert.equal(song.notes[0].f, 1);
  assert.ok(close(song.notes[1].t, 3));
});

test('tahdinosa (kohotahti) ja tempomuutos', () => {
  const xml = score(
    `<part id="P1">
      <measure number="0" implicit="yes">
        <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
        <direction><direction-type><metronome><beat-unit>half</beat-unit><per-minute>60</per-minute></metronome></direction-type></direction>
        ${pitchNote('G', 0, 4, 1)}
      </measure>
      <measure number="1">
        <direction><sound tempo="60"/></direction>
        ${pitchNote('C', 0, 5, 4)}
      </measure>
    </part>`,
    '<score-part id="P1"><part-name>P</part-name></score-part>'
  );
  const song = musicXmlToSong(xml);
  assert.equal(song.bpm, 120); // puolinuotti 60 = neljäsosa 120
  assert.ok(close(song.bars[1], 0.5));
  assert.ok(close(song.notes[1].t, 0.5));
  assert.ok(close(song.notes[1].d, 4));
  assert.ok(close(song.bars[2], 4.5));
});

test('useampi osa: korkeampi oikealle, tyhjä osa jätetään pois', () => {
  const m = (n) => `<measure number="1"><attributes><divisions>1</divisions></attributes>${n}</measure>`;
  const xml = score(
    `<part id="A">${m(pitchNote('C', 0, 3, 4))}</part><part id="B">${m(rest(4))}</part><part id="C">${m(pitchNote('C', 0, 5, 4))}</part>`,
    '<score-part id="A"><part-name>Basso</part-name></score-part><score-part id="B"><part-name>Tyhjä</part-name></score-part><score-part id="C"><part-name>Sopraano</part-name></score-part>'
  );
  const song = musicXmlToSong(xml);
  assert.deepEqual(song.parts.map((p) => [p.name, p.hand]), [['Basso', 'L'], ['Sopraano', 'R']]);
  assert.deepEqual(song.notes.map((n) => n.part), [0, 1]);
});

// Pienen zip-arkiston kirjoitus .mxl-testiä varten
function zip(files) {
  const u16 = (n) => [n & 255, (n >> 8) & 255];
  const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const local = [], central = [];
  let offset = 0;
  for (const [name, text] of files) {
    const nameB = [...Buffer.from(name)];
    const data = [...deflateRawSync(Buffer.from(text))];
    const head = [...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(8), 0, 0, 0, 0, ...u32(0), ...u32(data.length), ...u32(text.length), ...u16(nameB.length), ...u16(0), ...nameB];
    central.push(...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(8), 0, 0, 0, 0, ...u32(0), ...u32(data.length), ...u32(text.length), ...u16(nameB.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(offset), ...nameB);
    local.push(...head, ...data);
    offset += head.length + data.length;
  }
  const end = [...u32(0x06054b50), 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(central.length), ...u32(offset), 0, 0];
  return new Uint8Array([...local, ...central, ...end]).buffer;
}

test('pakattu .mxl puretaan container.xml:n mukaan', async () => {
  const xml = score(`<part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>${pitchNote('A', 0, 4, 4)}</measure></part>`, '<score-part id="P1"><part-name>P</part-name></score-part>');
  const buf = zip([
    ['mimetype', 'application/vnd.recordare.musicxml'],
    ['META-INF/container.xml', '<container><rootfiles><rootfile full-path="score/kappale.musicxml"/></rootfiles></container>'],
    ['score/kappale.musicxml', xml],
  ]);
  const text = await readMusicXml(buf);
  assert.equal(text, xml);
  assert.deepEqual(musicXmlToSong(text).notes.map((n) => n.m), [69]);
});

test('MIDI-tiedosto ei ole MusicXML', async () => {
  assert.equal(await readMusicXml(new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6]).buffer), null);
});

test('kirjasto: MusicXML-tuonti, lataus ja nimeäminen', async () => {
  globalThis.localStorage ??= (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
  const xml = score(`<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>2</fifths></key></attributes>${pitchNote('D', 0, 4, 1, '<notations><technical><fingering>2</fingering></technical></notations>')}${pitchNote('E', 0, 4, 3)}</measure></part>`, '<score-part id="P1"><part-name>P</part-name></score-part>', '<work><work-title>Nuotin nimi</work-title></work>');
  const buf = new TextEncoder().encode(xml).buffer;
  const id = await importFile({ name: 'tiedosto.musicxml', arrayBuffer: async () => buf });
  const item = listSongs().find((s) => s.id === id);
  assert.equal(item.title, 'Nuotin nimi');
  assert.equal(item.sub, 'Oma MusicXML-tiedosto');
  const song = await loadSong(id);
  assert.equal(song.notes.length, 2);
  assert.equal(song.notes[0].f, 2);
  assert.equal(song.keySig, 2);
  renameSong(id, 'Uusi nimi');
  assert.equal((await loadSong(id)).title, 'Uusi nimi');
  await deleteSong(id);
});

test('sointumerkit <harmony>-elementeistä', () => {
  const harm = (step, alter, kind, bass = '', offset = '') =>
    `<harmony><root><root-step>${step}</root-step>${alter ? `<root-alter>${alter}</root-alter>` : ''}</root><kind>${kind}</kind>${bass}${offset}</harmony>`;
  const xml = score(
    `<part id="P1">
      <measure number="1">
        <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
        ${harm('C', 0, 'major')}${pitchNote('E', 0, 4, 2)}
        ${harm('A', 0, 'minor-seventh')}${pitchNote('E', 0, 4, 2)}
      </measure>
      <measure number="2">
        ${harm('B', -1, 'dominant', '<bass><bass-step>D</bass-step></bass>')}${pitchNote('D', 0, 4, 2)}
        ${harm('F', 1, 'diminished', '', '<offset>1</offset>')}${pitchNote('D', 0, 4, 2)}
        ${harm('C', 0, 'none')}
      </measure>
    </part>`,
    '<score-part id="P1"><part-name>Melodia</part-name></score-part>',
  );
  const s = musicXmlToSong(xml);
  assert.deepEqual(s.chords, [
    { b: 0, symbol: 'C' }, { b: 2, symbol: 'Am7' }, { b: 4, symbol: 'B7/D' }, { b: 7, symbol: 'Fisdim' },
  ]);
  // ilman sointumerkkejä kenttää ei ole
  assert.equal(musicXmlToSong(score(`<part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>${pitchNote('C', 0, 4, 4)}</measure></part>`, '<score-part id="P1"/>')).chords, undefined);
});
