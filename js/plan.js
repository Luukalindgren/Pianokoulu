// Päivän harjoitusohjelma: vaiheet ja ajastin (DOM-riippumaton, testattavissa Nodella).
// Ajastimen tila on tavallinen olio, jossa on vain lukuja, joten sen voi tallentaa
// localStorageen ja ohjelma jatkuu, vaikka sivu ladattaisiin välillä uudelleen.

/** Vaihetyypit: mihin näkymään ja tilaan vaihe vie. */
export const STEP_TYPES = {
  play: { title: 'Nuotinluku: soita', view: 'drill', mode: 'play' },
  name: { title: 'Nuotinluku: nimeä', view: 'drill', mode: 'name' },
  chord: { title: 'Nuotinluku: soinnut', view: 'drill', mode: 'chord' },
  sight: { title: 'Prima vista', view: 'drill', mode: 'sight' },
  sighttest: { title: 'Prima vista -testi', view: 'drill', mode: 'sight', event: 'pianokoulu:sighttest' },
  time: { title: 'Aikahaaste', view: 'drill', mode: 'time' },
  song: { title: 'Kappale', view: 'songs' },
  review: { title: 'Kertaa kappaleita', view: 'songs' },
  tech: { title: 'Tekniikka', view: 'train', kind: 'tech' },
};

export const DEFAULT_PLAN = [
  { type: 'play', min: 5 },
  { type: 'song', min: 10 },
  { type: 'time', min: 2 },
];

export const MAX_STEPS = 8;
export const MAX_MIN = 60;

/** Korjaa tallennetun tai muokatun ohjelman kelvolliseksi. */
export function normalizePlan(plan) {
  if (!Array.isArray(plan)) return DEFAULT_PLAN.map((s) => ({ ...s }));
  const out = [];
  for (const s of plan) {
    if (!s || !STEP_TYPES[s.type]) continue;
    const min = Math.round(Number(s.min));
    const step = { type: s.type, min: Number.isFinite(min) ? Math.max(1, Math.min(MAX_MIN, min)) : 5 };
    if (s.type === 'song' && typeof s.song === 'string' && s.song) step.song = s.song;
    out.push(step);
    if (out.length >= MAX_STEPS) break;
  }
  return out.length ? out : DEFAULT_PLAN.map((x) => ({ ...x }));
}

export const totalMinutes = (plan) => plan.reduce((a, s) => a + s.min, 0);

// ---------- Ajastin ----------
// run = { plan, i, before, since, done }
//   i:      menossa olevan vaiheen indeksi
//   before: vaiheessa jo kulunut aika ennen viimeisintä taukoa (ms)
//   since:  milloin ajastin viimeksi käynnistyi (ms), null = tauolla

export function startRun(plan, now) {
  return { plan: normalizePlan(plan), i: 0, before: 0, since: now, done: false };
}

export const stepMs = (run) => run.plan[run.i].min * 60000;
export const elapsed = (run, now) => run.before + (run.since === null ? 0 : Math.max(0, now - run.since));
/** Jäljellä oleva aika; negatiivinen, kun vaiheen aika on jo ylittynyt. */
export const remaining = (run, now) => stepMs(run) - elapsed(run, now);
export const isOver = (run, now) => !run.done && remaining(run, now) <= 0;
export const isPaused = (run) => run.since === null;

export function pause(run, now) {
  if (run.done || run.since === null) return run;
  return { ...run, before: elapsed(run, now), since: null };
}

export function resume(run, now) {
  if (run.done || run.since !== null) return run;
  return { ...run, since: now };
}

/** Siirry seuraavaan vaiheeseen; viimeisen jälkeen ohjelma on valmis. */
export function next(run, now) {
  if (run.done) return run;
  if (run.i + 1 >= run.plan.length) return { ...run, before: elapsed(run, now), since: null, done: true };
  return { ...run, i: run.i + 1, before: 0, since: now };
}

/** Koko ohjelman edistyminen 0–1 (palkkia varten). */
export function progress(run, now) {
  if (run.done) return 1;
  const total = totalMinutes(run.plan) * 60000;
  let done = 0;
  for (let k = 0; k < run.i; k++) done += run.plan[k].min * 60000;
  done += Math.min(stepMs(run), elapsed(run, now));
  return Math.min(1, done / total);
}

/** Aika muodossa m:ss; ylitys näytetään plus-merkillä. */
export function fmtClock(ms) {
  const over = ms < 0;
  const s = over ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000);
  return (over ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
