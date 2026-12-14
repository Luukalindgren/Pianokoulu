// Varmuuskopion muoto ja muistutuslogiikka (DOM-vapaa, testataan Nodella).
// Muoto on kuvattu tiedostossa docs/tallennusmuoto.md.

export const BACKUP_FORMAT = 'pianokoulu-varmuuskopio';
/** Nykyinen versio. Kasvata, kun muoto muuttuu, ja lisää muunnos parseBackupiin. */
export const BACKUP_VERSION = 1;
export const PREFIX = 'pianokoulu.';
/** Muistutusväli päivinä. */
export const REMIND_DAYS = 14;

/**
 * Rakenna varmuuskopio-olio.
 * @param {Record<string,string>} storage localStoragen avaimet (etuliitteellä) → JSON-merkkijono
 * @param {Record<string,string>} files kappaletunniste → tiedosto base64:nä
 * @param {string} created ISO-aikaleima
 */
export function buildBackup(storage, files, created) {
  const st = {};
  for (const k of Object.keys(storage).sort()) if (k.startsWith(PREFIX)) st[k] = storage[k];
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, created, storage: st, files: { ...files } };
}

/**
 * Tulkitse varmuuskopio. Hyväksyy myös version 0 (vanha muoto ilman version-kenttää,
 * jossa localStorage-avaimet ovat suoraan juuressa). Palauttaa { version, storage, files }
 * tai heittää virheen, jonka viesti on näytettävissä käyttäjälle.
 */
export function parseBackup(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Tiedosto ei ole Pianokoulun varmuuskopio.');
  const version = data.version === undefined ? 0 : data.version;
  if (!Number.isInteger(version) || version < 0) throw new Error('Varmuuskopion versio on tuntematon.');
  if (version > BACKUP_VERSION) throw new Error('Varmuuskopio on tehty uudemmalla Pianokoulun versiolla. Päivitä sivu ja yritä uudelleen.');
  let storage;
  if (version === 0) {
    storage = {};
    for (const k in data) if (k.startsWith(PREFIX)) storage[k] = data[k];
  } else {
    if (data.format !== BACKUP_FORMAT) throw new Error('Tiedosto ei ole Pianokoulun varmuuskopio.');
    storage = {};
    for (const k in data.storage || {}) if (k.startsWith(PREFIX)) storage[k] = data.storage[k];
  }
  for (const k in storage) {
    if (typeof storage[k] !== 'string') throw new Error('Varmuuskopio on vioittunut.');
  }
  const files = {};
  const src = data.files && typeof data.files === 'object' ? data.files : {};
  for (const id in src) if (typeof src[id] === 'string') files[id] = src[id];
  if (!Object.keys(storage).length && !Object.keys(files).length) throw new Error('Varmuuskopiossa ei ole tietoja.');
  return { version, storage, files };
}

/** Päivien määrä päivämäärästä a päivämäärään b (YYYY-MM-DD). */
export function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

/**
 * Varmuuskopion tila Edistyminen-näkymää varten.
 * @param {{ last?: string|null, snooze?: string|null, since?: string|null, today: string }} p
 *   last = viimeisimmän varmuuskopion päivä, snooze = päivä jolloin muistutus kuitattiin,
 *   since = ensimmäinen harjoituspäivä (null, jos tietoja ei vielä ole), today = tämä päivä.
 * @returns {{ days: number|null, text: string, remind: boolean }}
 */
export function backupStatus({ last = null, snooze = null, since = null, today }) {
  const days = last ? Math.max(0, daysBetween(last, today)) : null;
  let text;
  if (days === null) text = 'Varmuuskopiota ei ole vielä otettu.';
  else if (days === 0) text = 'Viimeisin varmuuskopio tänään.';
  else if (days === 1) text = 'Viimeisin varmuuskopio eilen.';
  else text = `Viimeisin varmuuskopio ${days} pv sitten.`;
  // Muistutuksen lähtöpäivä: myöhäisin varmuuskopio, kuittaus tai ensimmäinen harjoituspäivä.
  const ref = [last, snooze, since].filter(Boolean).sort().pop();
  const remind = !!since && !!ref && daysBetween(ref, today) >= REMIND_DAYS;
  return { days, text, remind };
}

/** Varmuuskopiotiedoston nimi. */
export const backupFileName = (today) => `pianokoulu-varmuuskopio-${today}.json`;
