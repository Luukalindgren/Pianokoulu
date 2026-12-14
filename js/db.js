// Pieni avain–arvo-varasto IndexedDB:n päällä isoille tiedoille (tuodut MIDI-tiedostot).
// Jos IndexedDB ei ole käytettävissä (esim. Node-testit tai estetty selain),
// käytetään muistinvaraista varastoa, jotta sivu toimii silti.

const DB_NAME = 'pianokoulu';
const STORE = 'files';
let dbPromise = null;
const memory = new Map();

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { resolve(null); return; }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
}

/** Aja yksi pyyntö transaktiossa ja palauta sen tulos, kun transaktio on valmis. */
async function request(mode, make) {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = make(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Tallennus keskeytyi.'));
  });
}

export async function get(key) {
  if (!(await open())) return memory.get(key);
  return request('readonly', (s) => s.get(key));
}

export async function put(key, value) {
  if (!(await open())) { memory.set(key, value); return; }
  await request('readwrite', (s) => s.put(value, key));
}

export async function del(key) {
  if (!(await open())) { memory.delete(key); return; }
  await request('readwrite', (s) => s.delete(key));
}
