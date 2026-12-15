import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, allItems, findItem, contextFor, parseNote, parseStaff, finnishName, beatsOf } from '../js/theory.js';
import { INTERVAL_CHOICES, TRIAD_CHOICES, intervalName } from '../js/chords.js';
import { EAR_LEVELS, INTERVAL_NAMES } from '../js/ear.js';

test('nuotin jäsennys: suomalaiset nimet ja MIDI-numerot', () => {
  assert.deepEqual(parseNote('C4'), { letter: 'C', acc: null, oct: 4, midi: 60, dia: 28 });
  assert.equal(parseNote('H3').midi, 59);
  assert.equal(parseNote('Hb4').midi, 70);
  assert.equal(parseNote('F#4').midi, 66);
  assert.equal(parseNote('Fn4').acc, 0);
  assert.throws(() => parseNote('B4'));
  assert.equal(finnishName(parseNote('F#4')), 'Fis');
  assert.equal(finnishName(parseNote('Eb4')), 'Es');
  assert.equal(finnishName(parseNote('Ab4')), 'As');
  assert.equal(finnishName(parseNote('Db4')), 'Des');
  assert.equal(finnishName(parseNote('Hb4')), 'B');
  assert.equal(finnishName(parseNote('Fn4')), 'F');
});

test('nuottikuvan merkkijono: soinnut, kestot, pisteet, tauot, palkit ja tahtiviivat', () => {
  const ev = parseStaff('C4+E4:2. r:4 | [C4:8 G4:8] D4');
  assert.deepEqual(ev.map((e) => e.type), ['note', 'rest', 'bar', 'note', 'note', 'note']);
  assert.equal(ev[0].notes.length, 2);
  assert.equal(beatsOf(ev[0]), 3);
  assert.equal(ev[3].beam, ev[4].beam);
  assert.ok(ev[3].beam > 0);
  assert.equal(ev[5].beam, 0);
  assert.equal(ev[5].value, 1);
  assert.throws(() => parseStaff('C4:3'));
});

test('termeillä on yksilölliset tunnisteet ja kaikki kuvat jäsentyvät', () => {
  const ids = allItems().map((it) => it.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const it of allItems()) {
    assert.ok(it.term && it.short, it.id);
    for (const f of it.fig || []) {
      if (f.staff) {
        const ev = parseStaff(f.staff).filter((e) => e.type !== 'bar');
        if (f.labels) assert.equal(f.labels.length, ev.length, it.id + ': selitteitä yhtä monta kuin nuotteja');
      }
      if (f.keys) {
        assert.ok(f.keys[0] < f.keys[1]);
        if (f.markNames) assert.equal(f.markNames.length, f.marks.length, it.id);
        for (const m of f.marks || []) assert.ok(m >= f.keys[0] && m <= f.keys[1], it.id);
      }
    }
  }
});

test('tahtiosoituksen kuvissa tahdit ovat täysiä', () => {
  for (const it of allItems()) {
    for (const f of it.fig || []) {
      if (!f.time) continue;
      const [n, d] = f.time.split('/').map(Number);
      let sum = 0;
      for (const e of [...parseStaff(f.staff), { type: 'bar' }]) {
        if (e.type === 'bar') { if (sum) assert.equal(sum, (n * 4) / d, it.id); sum = 0; } else sum += beatsOf(e);
      }
    }
  }
});

test('intervallien ja sointujen esimerkit vastaavat puolisävelaskelia', () => {
  for (const it of allItems()) {
    if (it.semis === undefined || !it.fig) continue;
    const first = parseStaff(it.fig[0].staff)[0].notes.map((n) => n.midi).sort((a, b) => a - b);
    const rel = first.map((m) => m - first[0]);
    if (Array.isArray(it.semis)) assert.deepEqual(rel, it.semis, it.id);
    else {
      assert.equal(rel[rel.length - 1], it.semis, it.id);
      assert.equal(intervalName(first[0], first[first.length - 1]).toLowerCase(), it.id, it.id + ': nuotinluvun nimi');
      assert.equal(INTERVAL_NAMES[it.semis].split(' ').pop(), it.id, it.id + ': korvakuulon nimi');
    }
    const keys = it.fig.find((f) => f.keys);
    if (keys) assert.deepEqual(keys.marks.map((m) => m - keys.marks[0]), Array.isArray(it.semis) ? it.semis : [0, it.semis], it.id + ': koskettimisto');
  }
});

test('jokaisella nuotinluvun intervallinapilla on selitys', () => {
  for (const c of INTERVAL_CHOICES) assert.ok(findItem(c.toLowerCase()), c);
  assert.ok(TRIAD_CHOICES.length);
});

test('harjoitusten termilistat viittaavat olemassa oleviin termeihin', () => {
  const ctxs = [
    ...['play', 'name', 'time', 'sight'].map((mode) => ({ view: 'drill', mode })),
    { view: 'drill', mode: 'chord', chordKind: 'int' },
    { view: 'drill', mode: 'chord', chordKind: 'tri' },
    ...['rhythm', 'tech', 'chords'].map((kind) => ({ view: 'train', kind })),
    ...[...new Set(EAR_LEVELS.map((l) => l.kind))].map((ear) => ({ view: 'train', kind: 'ear', ear })),
    { view: 'songs' },
  ];
  for (const c of ctxs) {
    const r = contextFor(c);
    assert.ok(r && r.title && r.ids.length, JSON.stringify(c));
    for (const id of r.ids) assert.ok(findItem(id), `${JSON.stringify(c)}: ${id}`);
  }
  assert.equal(contextFor({ view: 'drill', mode: 'chord', chordKind: 'int' }).ids[1], 'sekunti');
  assert.equal(contextFor({ view: 'progress' }), null);
  assert.ok(SECTIONS.length >= 8);
});
