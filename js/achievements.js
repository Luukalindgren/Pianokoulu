// Saavutukset ja viikkotavoite (DOM-riippumaton). Ehdot lasketaan olemassa olevista tilastoista:
//   log:        päivä -> harjoitussekunnit
//   songLog:    [{ id, mode, hands, acc, tempo, d, part }]  (hands: R/L/B, puuttuu vanhoista)
//   drillBest:  taso -> paras aikahaaste
//   drillStreak: pisin oikeiden nuottien putki nuotinluvussa
//   stats:      "G60" -> { t: [viimeiset vastausajat sekunteina], e }
//   rhythmBest: kuvio -> { score }
//   planDone:   päivä -> tehtyjen ohjelmien määrä
//   review:     kertaustila (review.js), path: oppimispolun tila (path.js pathState)
import { isWhite } from './music.js';
import { addDays, daysBetween } from './review.js';

export const DEFAULT_GOAL = { days: 5, min: 15 };

/** Korjaa tallennetun viikkotavoitteen kelvolliseksi. */
export function normalizeGoal(g) {
  const days = Math.round(Number(g ? g.days : NaN));
  const min = Math.round(Number(g ? g.min : NaN));
  return {
    days: Number.isFinite(days) ? Math.max(1, Math.min(7, days)) : DEFAULT_GOAL.days,
    min: Number.isFinite(min) ? Math.max(1, Math.min(180, min)) : DEFAULT_GOAL.min,
  };
}

/** Viikon maanantai (VVVV-KK-PP). */
export function weekStart(d) {
  const [y, m, dd] = d.split('-').map(Number);
  const wd = (new Date(Date.UTC(y, m - 1, dd)).getUTCDay() + 6) % 7; // ma = 0
  return addDays(d, -wd);
}

/** Viikon tilanne: päivät, joina tavoiteminuutit täyttyivät, ja minuutit päivittäin. */
export function weekProgress(log, goal, today) {
  const g = normalizeGoal(goal);
  const start = weekStart(today);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    const min = Math.floor(((log && log[d]) || 0) / 60);
    days.push({ d, min, met: min >= g.min, future: d > today });
  }
  const met = days.filter((x) => x.met).length;
  return { days, met, goal: g, done: met >= g.days, total: days.reduce((a, x) => a + x.min, 0) };
}

/** Peräkkäiset päivät, joina on harjoiteltu vähintään minSec. Tämä päivä ei vielä katkaise putkea. */
export function streakDays(log, today, minSec = 60) {
  const ok = (d) => ((log && log[d]) || 0) >= minSec;
  let d = ok(today) ? today : addDays(today, -1);
  let n = 0;
  while (ok(d) && n < 3660) { n++; d = addDays(d, -1); }
  return n;
}

/** Pisin putki koko lokissa. */
export function longestStreak(log, minSec = 60) {
  const days = Object.keys(log || {}).filter((d) => log[d] >= minSec).sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Onko viikkotavoite täyttynyt jonain viikkona (myös kuluvana). */
export function anyWeekDone(log, goal) {
  const g = normalizeGoal(goal);
  const weeks = {};
  for (const d of Object.keys(log || {})) {
    if (Math.floor(log[d] / 60) < g.min) continue;
    const w = weekStart(d);
    weeks[w] = (weeks[w] || 0) + 1;
    if (weeks[w] >= g.days) return true;
  }
  return false;
}

/** Ovatko kaikki avaimen valkoiset nuotit välillä lo–hi tunnistettu keskimäärin alle maxSec sekunnissa. */
export function allFast(stats, clef, lo, hi, maxSec = 2) {
  for (let m = lo; m <= hi; m++) {
    if (!isWhite(m)) continue;
    const s = stats && stats[clef + m];
    if (!s || !s.t || !s.t.length) return false;
    if (s.t.reduce((a, b) => a + b, 0) / s.t.length >= maxSec) return false;
  }
  return true;
}

const fullRun = (r) => r && !r.part && (r.mode === 'wait' || r.mode === 'tempo');
const vals = (o) => Object.values(o || {});

/** Merkit. check(f) saa kaikki tilastot yhtenä oliona (ks. tiedoston alku). */
export const BADGES = [
  { id: 'eka-kappale', title: 'Ensimmäinen kappale', desc: 'Soita kappale kokonaan vähintään 90 %:n tarkkuudella.',
    check: (f) => (f.songLog || []).some((r) => fullRun(r) && r.acc >= 90) },
  { id: 'taydellinen', title: 'Puhdas suoritus', desc: 'Soita kappale kokonaan 100 %:n tarkkuudella.',
    check: (f) => (f.songLog || []).some((r) => fullRun(r) && r.acc >= 100) },
  { id: 'molemmat-kadet', title: 'Molemmin käsin', desc: 'Soita kappale kokonaan molemmin käsin vähintään 90 %:n tarkkuudella.',
    check: (f) => (f.songLog || []).some((r) => fullRun(r) && r.hands === 'B' && r.acc >= 90) },
  { id: 'ohjelmisto-5', title: 'Ohjelmisto kasvaa', desc: 'Viisi kappaletta ohjelmistossa.',
    check: (f) => Object.keys((f.review && f.review.songs) || {}).length >= 5 },
  { id: 'aikahaaste-30', title: 'Nopea lukija', desc: '30 oikein aikahaasteessa minuutissa.',
    check: (f) => vals(f.drillBest).some((b) => b >= 30) },
  { id: 'nuottiputki-100', title: 'Sata putkeen', desc: '100 oikeaa nuottia putkeen nuotinluvussa.',
    check: (f) => (Number(f.drillStreak) || 0) >= 100 },
  { id: 'g-avain-2s', title: 'G-avain hallussa', desc: 'Kaikki G-avaimen nuotit A3–C6 keskimäärin alle 2 sekunnissa.',
    check: (f) => allFast(f.stats, 'G', 57, 84) },
  { id: 'f-avain-2s', title: 'F-avain hallussa', desc: 'Kaikki F-avaimen nuotit E2–C4 keskimäärin alle 2 sekunnissa.',
    check: (f) => allFast(f.stats, 'F', 40, 60) },
  { id: 'rytmi-90', title: 'Tarkka rytmi', desc: 'Vähintään 90 pistettä rytmitreenissä.',
    check: (f) => vals(f.rhythmBest).some((b) => b && b.score >= 90) },
  { id: 'ohjelma', title: 'Ohjelma tehty', desc: 'Tee päivän ohjelma loppuun.',
    check: (f) => vals(f.planDone).some((n) => n > 0) },
  { id: 'polku-1', title: 'Polulla', desc: 'Suorita oppimispolun ensimmäinen oppitunti.',
    check: (f) => !!(f.path && f.path[0] && f.path[0].count === f.path[0].total) },
  { id: 'viikko', title: 'Viikkotavoite', desc: 'Saavuta viikkotavoite ensimmäisen kerran.',
    check: (f) => anyWeekDone(f.log, f.goal) },
  { id: 'putki-7', title: 'Viikon putki', desc: 'Harjoittele seitsemänä päivänä peräkkäin.',
    check: (f) => longestStreak(f.log) >= 7 },
  { id: 'putki-30', title: '30 päivän putki', desc: 'Harjoittele 30 päivää peräkkäin.',
    check: (f) => longestStreak(f.log) >= 30 },
  { id: 'tunnit-10', title: 'Kymmenen tuntia', desc: 'Yhteensä 10 tuntia harjoittelua.',
    check: (f) => vals(f.log).reduce((a, s) => a + s, 0) >= 36000 },
];

/** Tarkista merkit. earned: id -> päivä. Palauttaa päivitetyt ansaitut ja juuri avautuneet. */
export function evaluate(earned, facts, today) {
  const out = { ...(earned || {}) };
  const fresh = [];
  for (const b of BADGES) {
    if (out[b.id]) continue;
    let ok = false;
    try { ok = !!b.check(facts); } catch (e) { ok = false; }
    if (ok) { out[b.id] = today; fresh.push(b); }
  }
  return { earned: out, fresh };
}
