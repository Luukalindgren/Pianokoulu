// Kappaleiden kertaus (DOM-riippumaton): opitut kappaleet ja seuraava kertauspäivä.
// Kun kappale menee hyvin, kertausväli kasvaa (1, 3, 7, 14, 30, 60 päivää). Jos kappale
// menee huonosti, väli palaa alkuun. Tila lasketaan harjoitteluloki-merkinnöistä
// (songLog: { id, title, mode, acc, tempo, d, part }), joten soittonäkymään ei tarvita muutoksia.

export const INTERVALS = [1, 3, 7, 14, 30, 60];
/** Tarkkuus, jolla koko kappaleen läpisoitto lasketaan onnistuneeksi. */
export const GOOD = 90;
/** Tätä heikompi läpisoitto palauttaa kertausvälin alkuun. */
export const WEAK = 70;
/** Tempotilassa vähintään tämä tempo (osuus alkuperäisestä), jotta kappale lasketaan opituksi. */
export const MIN_TEMPO = 0.75;

const DAY = 86400000;
const toUtc = (d) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const fromUtc = (t) => new Date(t).toISOString().slice(0, 10);

/** Päivämäärä (VVVV-KK-PP) + n päivää. */
export const addDays = (d, n) => fromUtc(toUtc(d) + n * DAY);
/** Päiviä päivästä a päivään b (b - a). */
export const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY);

export const emptyState = () => ({ songs: {}, cursor: { d: '', n: 0 } });

/** Onko lokimerkintä kertauksen kannalta merkitsevä: koko kappale soitettuna. */
const counts = (r) => r && r.id && !r.part && (r.mode === 'wait' || r.mode === 'tempo') && typeof r.acc === 'number' && r.d;
const isGood = (r) => r.acc >= GOOD && (r.mode !== 'tempo' || (r.tempo || 0) >= MIN_TEMPO);

/** Päivitä yhden kappaleen kertaustila yhdellä läpisoitolla. Palauttaa uuden olion (tai undefined). */
export function applyResult(entry, r) {
  if (!counts(r)) return entry;
  if (!entry) {
    if (!isGood(r)) return entry; // kappale tulee ohjelmistoon vasta ensimmäisestä hyvästä läpisoitosta
    return { title: r.title, stage: 0, due: addDays(r.d, INTERVALS[0]), last: r.d, learned: r.d };
  }
  const e = { ...entry, title: r.title || entry.title, last: r.d };
  if (isGood(r)) {
    // Väli kasvaa vain, kun kertaus on ajankohtainen; samana päivänä soitettu uusinta ei kasvata sitä.
    if (r.d >= entry.due) {
      e.stage = Math.min(entry.stage + 1, INTERVALS.length - 1);
      e.due = addDays(r.d, INTERVALS[e.stage]);
    }
  } else if (r.acc < WEAK) {
    e.stage = 0;
    e.due = addDays(r.d, INTERVALS[0]);
  }
  return e;
}

/**
 * Käy läpi lokin merkinnät, joita ei ole vielä käsitelty. Loki on aikajärjestyksessä ja
 * siitä karsitaan vain vanhimpia, joten kohta muistetaan päivänä ja sen päivän merkintöjen määränä.
 */
export function sync(state, log) {
  const st = state && state.songs ? state : emptyState();
  const out = { songs: { ...st.songs }, cursor: { ...st.cursor } };
  let seenToday = 0;
  for (const r of log || []) {
    if (!r || !r.d || r.d < out.cursor.d) continue;
    if (r.d === st.cursor.d && seenToday < st.cursor.n) { seenToday++; continue; }
    if (r.d !== out.cursor.d) out.cursor = { d: r.d, n: 0 };
    out.cursor.n++;
    if (r.d === st.cursor.d) seenToday++;
    const next = applyResult(out.songs[r.id], r);
    if (next) out.songs[r.id] = next;
  }
  return out;
}

/** Kappaleet, joiden kertaus on tänään tai myöhässä, myöhäisin ensin. */
export function dueSongs(state, today, exists = () => true) {
  return Object.entries((state && state.songs) || {})
    .filter(([id, e]) => e.due <= today && exists(id))
    .map(([id, e]) => ({ id, ...e, late: daysBetween(e.due, today) }))
    .sort((a, b) => b.late - a.late || a.title.localeCompare(b.title, 'fi'));
}

/** Ohjelmisto: kaikki opitut kappaleet seuraavan kertauksen mukaan järjestettyinä. */
export function repertoire(state, exists = () => true) {
  return Object.entries((state && state.songs) || {})
    .filter(([id]) => exists(id))
    .map(([id, e]) => ({ id, ...e }))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.title.localeCompare(b.title, 'fi')));
}

/** Seuraavan kertauksen kuvaus: "tänään", "huomenna", "3 päivää myöhässä", "10.1." */
export function dueText(due, today) {
  const n = daysBetween(today, due);
  if (n < 0) return n === -1 ? 'päivän myöhässä' : `${-n} päivää myöhässä`;
  if (n === 0) return 'tänään';
  if (n === 1) return 'huomenna';
  if (n < 7) return `${n} päivän päästä`;
  const [, m, d] = due.split('-').map(Number);
  return `${d}.${m}.`;
}
