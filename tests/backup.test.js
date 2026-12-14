import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildBackup, parseBackup, backupStatus, backupFileName, BACKUP_VERSION, REMIND_DAYS } from '../js/backup.js';

const fixture = (name) => JSON.parse(readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8'));

test('varmuuskopio sisältää muodon, version ja vain Pianokoulun avaimet', () => {
  const b = buildBackup({ 'pianokoulu.sound': 'true', 'muu.avain': '1', 'pianokoulu.level': '2' }, { 'm-1': 'TVRoZA==' }, '2026-12-14T10:00:00.000Z');
  assert.deepEqual(b, {
    format: 'pianokoulu-varmuuskopio',
    version: BACKUP_VERSION,
    created: '2026-12-14T10:00:00.000Z',
    storage: { 'pianokoulu.level': '2', 'pianokoulu.sound': 'true' },
    files: { 'm-1': 'TVRoZA==' },
  });
  assert.deepEqual(parseBackup(JSON.parse(JSON.stringify(b))), { version: 1, storage: b.storage, files: b.files });
});

test('esimerkkivarmuuskopiot (versio 0 ja 1) luetaan samaksi sisällöksi', () => {
  const v0 = parseBackup(fixture('varmuuskopio-v0.json'));
  const v1 = parseBackup(fixture('varmuuskopio-v1.json'));
  assert.equal(v0.version, 0);
  assert.equal(v1.version, 1);
  assert.deepEqual(v0.storage, v1.storage);
  assert.deepEqual(v0.files, v1.files);
  // arvot ovat JSON-merkkijonoja, kuten localStoragessa
  for (const k in v1.storage) assert.doesNotThrow(() => JSON.parse(v1.storage[k]), k);
});

test('virheelliset ja uudemmat varmuuskopiot hylätään', () => {
  assert.throws(() => parseBackup(null), /ei ole Pianokoulun/);
  assert.throws(() => parseBackup([]), /ei ole Pianokoulun/);
  assert.throws(() => parseBackup({ foo: 1 }), /ei ole tietoja/);
  assert.throws(() => parseBackup({ version: 1, format: 'muu', storage: {} }), /ei ole Pianokoulun/);
  assert.throws(() => parseBackup({ version: BACKUP_VERSION + 1, format: 'pianokoulu-varmuuskopio' }), /uudemmalla/);
  assert.throws(() => parseBackup({ version: 'x' }), /tuntematon/);
  assert.throws(() => parseBackup({ 'pianokoulu.level': 3 }), /vioittunut/);
});

test('tila ja muistutus', () => {
  const today = '2026-12-14';
  // ei tietoja: ei muistuteta
  assert.deepEqual(backupStatus({ today }), { days: null, text: 'Varmuuskopiota ei ole vielä otettu.', remind: false });
  // harjoiteltu alle kaksi viikkoa ilman varmuuskopiota
  assert.equal(backupStatus({ since: '2026-12-01', today }).remind, false);
  // kaksi viikkoa harjoittelua ilman varmuuskopiota
  assert.equal(backupStatus({ since: '2026-11-30', today }).remind, true);
  assert.equal(backupStatus({ last: today, since: '2026-01-01', today }).text, 'Viimeisin varmuuskopio tänään.');
  assert.equal(backupStatus({ last: '2026-12-13', since: '2026-01-01', today }).text, 'Viimeisin varmuuskopio eilen.');
  const s = backupStatus({ last: '2026-12-11', since: '2026-01-01', today });
  assert.equal(s.text, 'Viimeisin varmuuskopio 3 pv sitten.');
  assert.equal(s.days, 3);
  assert.equal(s.remind, false);
  assert.equal(backupStatus({ last: '2026-11-30', since: '2026-01-01', today }).remind, true);
  assert.equal(REMIND_DAYS, 14);
  // kuittaus siirtää muistutusta kahdella viikolla
  assert.equal(backupStatus({ last: '2026-11-01', snooze: '2026-12-10', since: '2026-01-01', today }).remind, false);
  assert.equal(backupStatus({ last: '2026-11-01', snooze: '2026-11-30', since: '2026-01-01', today }).remind, true);
  // vuodenvaihde
  assert.equal(backupStatus({ last: '2026-12-31', since: '2026-01-01', today: '2027-01-02' }).days, 2);
});

test('tiedostonimi', () => {
  assert.equal(backupFileName('2026-12-14'), 'pianokoulu-varmuuskopio-2026-12-14.json');
});
