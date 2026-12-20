import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMidiOut, outputActive, chooseOutput, CH, CLICK_NOTES, LEAD_MS } from '../js/midiout.js';

// Valekello ja -ajastimet: aika etenee vain advance()-kutsulla.
function rig() {
  let t = 1000;
  let seq = 0;
  const timers = new Map();
  const sent = [];
  const port = { name: 'Yamaha P-125', send: (data, at) => sent.push({ data: [...data], at, t }) };
  const out = createMidiOut({
    now: () => t,
    setTimer: (fn, ms) => { const id = ++seq; timers.set(id, { fn, due: t + Math.max(0, ms) }); return id; },
    clearTimer: (id) => timers.delete(id),
  });
  const advance = (ms) => {
    const end = t + ms;
    for (;;) {
      const next = [...timers.entries()].filter(([, x]) => x.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
      if (!next) break;
      timers.delete(next[0]);
      t = next[1].due;
      next[1].fn();
    }
    t = end;
  };
  const notes = () => sent.filter((s) => (s.data[0] & 0xe0) === 0x80);
  return { out, port, sent, advance, notes, now: () => t };
}

test('ulostulo päällä vain kun portti löytyy eikä sitä ole kytketty pois', () => {
  assert.equal(outputActive({ pref: 'auto', hasPort: true }), true);
  assert.equal(outputActive({ pref: 'auto', hasPort: false }), false);
  assert.equal(outputActive({ pref: 'off', hasPort: true }), false);
  assert.equal(outputActive(), false);
});

test('ulostuloksi valitaan sama laite kuin sisääntulo', () => {
  const outs = [{ name: 'Verkko' }, { name: 'Digital Piano' }];
  assert.equal(chooseOutput(outs, ['Digital Piano']).name, 'Digital Piano');
  assert.equal(chooseOutput(outs, ['Muu']).name, 'Verkko');
  assert.equal(chooseOutput([], ['x']), null);
});

test('ilman porttia mitään ei lähetetä', () => {
  const { out, sent } = rig();
  assert.equal(out.active, false);
  assert.equal(out.play(CH.app, 60, 0.5), null);
  out.noteOn(CH.app, 60);
  assert.equal(sent.length, 0);
});

test('portin kytkeminen asettaa pianoäänen ja nuotti alkaa ja loppuu', () => {
  const { out, port, sent, advance, notes } = rig();
  out.setPort(port);
  assert.deepEqual(sent.map((s) => s.data), [[0xc0 | CH.app, 0], [0xc0 | CH.guide, 0]]);
  out.play(CH.app, 60, 0.5, 90);
  assert.deepEqual(notes().map((s) => s.data), [[0x91, 60, 90]]);
  advance(499);
  assert.equal(notes().length, 1);
  advance(2);
  assert.deepEqual(notes()[1].data, [0x81, 60, 0]);
});

test('käyttäjän kanavalle (1) ei lähetetä mitään', () => {
  const { out, port, sent, advance } = rig();
  out.setPort(port);
  out.play(CH.app, 60, 0.2);
  out.play(CH.guide, 62, 0.2);
  out.click(true);
  advance(1000);
  out.allOff();
  assert.ok(sent.every((s) => (s.data[0] & 0x0f) !== CH.user));
});

test('saman sävelen uusi soitto ei jää ensimmäisen lopetuksen katkaisemaksi', () => {
  const { out, port, advance, notes } = rig();
  out.setPort(port);
  out.play(CH.app, 64, 1);
  advance(500);
  out.play(CH.app, 64, 1);
  // vanha lopetetaan ennen uutta aloitusta
  assert.deepEqual(notes().map((s) => s.data[0]), [0x91, 0x81, 0x91]);
  advance(600); // ensimmäisen alkuperäinen loppuhetki ohitettu
  assert.equal(notes().length, 3);
  advance(500);
  assert.deepEqual(notes()[3].data, [0x81, 64, 0]);
});

test('ajastettu nuotti lähetetään hieman etukäteen aikaleimalla, ja sen voi perua', () => {
  const { out, port, advance, notes, now } = rig();
  out.setPort(port);
  const at = now() + 500;
  out.click(true, at);
  const h = out.click(false, at + 500);
  advance(500 - LEAD_MS - 1);
  assert.equal(notes().length, 0);
  advance(1);
  assert.deepEqual(notes()[0].data, [0x99, CLICK_NOTES.accent, 110]);
  assert.equal(notes()[0].at, at);
  h.stop();
  advance(2000);
  assert.equal(notes().filter((s) => s.data[0] === 0x99).length, 1, 'peruttu naksaus ei soi');
});

test('bändin soittimet saavat omat kanavansa ja ohjelmanvaihdon, rummut kanavalle 10', () => {
  const { out, port, sent, advance } = rig();
  out.setPort(port);
  out.band({ prog: 33, m: 40, v: 0.5 }, 0.5);
  out.band({ prog: 0, m: 60, v: 1 }, 0.5);
  out.band({ prog: 33, m: 43, v: 0.5 }, 0.5);
  out.band({ drum: true, m: 36, v: 1 }, 0.5);
  advance(1000);
  const pcs = sent.filter((s) => (s.data[0] & 0xf0) === 0xc0).slice(2).map((s) => s.data);
  assert.equal(pcs.length, 2);
  assert.deepEqual(pcs.map((d) => d[1]), [33, 0]);
  const chs = pcs.map((d) => d[0] & 0x0f);
  assert.notEqual(chs[0], chs[1]);
  for (const c of chs) assert.ok(![CH.user, CH.app, CH.guide, CH.drums].includes(c));
  const ons = sent.filter((s) => (s.data[0] & 0xf0) === 0x90);
  assert.equal(ons[2].data[0] & 0x0f, chs[0]);
  assert.equal(ons[3].data[0], 0x99);
});

test('bändin voimakkuus skaalaa nuotit ja nolla hiljentää', () => {
  const { out, port, notes } = rig();
  out.setPort(port);
  out.band({ prog: 0, m: 60, v: 1 }, 0.5, undefined, 0.5);
  assert.equal(notes()[0].data[2], 64);
  assert.equal(out.band({ prog: 0, m: 62, v: 1 }, 0.5, undefined, 0), null);
});

test('omat kanavat tunnistetaan kaiuksi, käyttäjän kanava ei koskaan', () => {
  const { out, port } = rig();
  out.setPort(port);
  out.play(CH.app, 60, 0.1);
  assert.equal(out.isOwnChannel(CH.app), true);
  assert.equal(out.isOwnChannel(CH.user), false);
  out.setPref('off');
  assert.equal(out.isOwnChannel(CH.app), false);
});

test('pois kytkeminen hiljentää soivat nuotit ja peruu odottavat', () => {
  const { out, port, sent, advance, now } = rig();
  out.setPort(port);
  out.play(CH.app, 60, 5);
  out.click(true, now() + 1000);
  const before = sent.length;
  out.setPref('off');
  assert.equal(out.active, false);
  const tail = sent.slice(before).map((s) => s.data);
  assert.ok(tail.some((d) => d[0] === 0x81 && d[1] === 60), 'nuotti lopetettu');
  assert.ok(sent.some((s) => s.data[0] === 0xb1 && s.data[1] === 123), 'All Notes Off');
  const n = sent.length;
  advance(6000);
  assert.equal(sent.length, n, 'mitään ei lähetetä enää');
  assert.equal(out.play(CH.app, 60, 0.5), null);
});

test('metronomi pianolle vain kun asetus päällä ja ulostulo käytössä', () => {
  const { out, port } = rig();
  assert.equal(out.clicks, false);
  out.setPort(port);
  assert.equal(out.clicks, true);
  out.setClicks(false);
  assert.equal(out.clicks, false);
});

test('ohjausnuottien voimakkuus menee CC7:llä ja palautuu uudelle portille', () => {
  const { out, port, sent } = rig();
  out.setVolume(CH.guide, 0.5);
  assert.equal(sent.length, 0);
  out.setPort(port);
  assert.ok(sent.some((s) => s.data[0] === (0xb0 | CH.guide) && s.data[1] === 7 && s.data[2] === 64));
});
