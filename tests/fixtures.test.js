// Ajaa tests/fixtures/*.json -tiedostojen testitapaukset (syöte → odotettu tulos).
// Muoto on kuvattu tiedostossa docs/tallennusmuoto.md, kohta "Testitapaukset datana".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('./fixtures/', import.meta.url);
const EPS = 1e-6;

function hexToBuffer(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out.buffer;
}

function decodeArg(mod, a) {
  if (a && typeof a === 'object' && !Array.isArray(a)) {
    if ('$bytes' in a) return hexToBuffer(a.$bytes);
    if ('$call' in a) return mod[a.$call](...(a.args || []).map((x) => decodeArg(mod, x)));
  }
  return a;
}

/** Vertaa tulosta odotettuun; luvut toleranssilla, subset-tilassa vain mainitut avaimet. */
function compare(actual, expected, subset, path = 'tulos') {
  if (typeof expected === 'number') {
    assert.equal(typeof actual, 'number', `${path}: odotettiin lukua`);
    assert.ok(Math.abs(actual - expected) < EPS, `${path}: ${actual} ≠ ${expected}`);
  } else if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), `${path}: odotettiin taulukkoa`);
    assert.equal(actual.length, expected.length, `${path}: pituus`);
    expected.forEach((e, i) => compare(actual[i], e, subset, `${path}[${i}]`));
  } else if (expected && typeof expected === 'object') {
    assert.ok(actual && typeof actual === 'object', `${path}: odotettiin oliota`);
    if (!subset) assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), `${path}: avaimet`);
    for (const k of Object.keys(expected)) compare(actual[k], expected[k], subset, `${path}.${k}`);
  } else {
    assert.equal(actual, expected, path);
  }
}

const files = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('varmuuskopio-'));

for (const f of files) {
  const spec = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  test(`datatapaukset: ${f}`, async () => {
    const mod = await import(new URL('../' + spec.module, import.meta.url));
    assert.ok(spec.cases.length > 0);
    for (const c of spec.cases) {
      const fn = mod[c.fn];
      assert.equal(typeof fn, 'function', `${c.name}: ${c.fn} puuttuu moduulista ${spec.module}`);
      const run = () => fn(...(c.args || []).map((a) => decodeArg(mod, a)));
      if ('throws' in c) {
        assert.throws(run, (e) => String(e.message).includes(c.throws), c.name);
        continue;
      }
      try { compare(run(), c.expect, c.match === 'subset'); }
      catch (e) { e.message = `${c.name}: ${e.message}`; throw e; }
    }
  });
}
