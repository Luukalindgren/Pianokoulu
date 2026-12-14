// Päivän harjoitusohjelman näkymä ja ajastinpalkki. Logiikka on moduulissa plan.js.
import * as P from './plan.js';
import * as store from './storage.js';
import { listSongs } from './songs.js';
import { play } from './audio.js';

const $ = (id) => document.getElementById(id);

/**
 * setView(v): vaihtaa välilehden. openSong(id): avaa kappaleen harjoitteluun.
 * nextReview(): seuraavaksi kerrattavan kappaleen id tai null.
 * Nuotinluvun tila valitaan painamalla sen omaa tilapainiketta, jotta drill.js pysyy ennallaan.
 */
export function createPlanView({ setView, openSong, nextReview = () => null }) {
  let plan = P.normalizePlan(store.load('plan', null));
  let run = store.load('planRun', null);
  if (run && (!run.plan || !run.plan.length || run.done)) run = null;
  let timer = null;
  let chimed = false;

  const savePlan = () => store.save('plan', plan);
  const saveRun = () => store.save('planRun', run);

  // ---------- Muokkaus ----------
  function render() {
    const box = $('plSteps');
    box.innerHTML = '';
    const songs = listSongs();
    plan.forEach((s, i) => {
      const row = document.createElement('div');
      row.className = 'plstep';
      const num = document.createElement('span');
      num.className = 'plnum';
      num.textContent = i + 1;
      const type = document.createElement('select');
      for (const [k, t] of Object.entries(P.STEP_TYPES)) type.add(new Option(t.title, k, false, k === s.type));
      type.addEventListener('change', () => { plan[i] = { type: type.value, min: s.min }; changed(); });
      row.append(num, type);
      if (s.type === 'song') {
        const song = document.createElement('select');
        song.className = 'plsong';
        song.add(new Option('Viimeksi soitettu', ''));
        for (const x of songs) song.add(new Option(x.title, x.id, false, x.id === s.song));
        song.addEventListener('change', () => { if (song.value) s.song = song.value; else delete s.song; changed(); });
        row.appendChild(song);
      }
      const min = document.createElement('input');
      min.type = 'number';
      min.min = 1;
      min.max = P.MAX_MIN;
      min.inputMode = 'numeric';
      min.value = s.min;
      min.addEventListener('change', () => { s.min = Number(min.value); changed(); });
      const unit = document.createElement('span');
      unit.className = 'muted';
      unit.textContent = 'min';
      const up = document.createElement('button');
      up.className = 'iconbtn';
      up.title = 'Siirrä ylemmäs';
      up.textContent = '↑';
      up.disabled = i === 0;
      up.addEventListener('click', () => { [plan[i - 1], plan[i]] = [plan[i], plan[i - 1]]; changed(); });
      const del = document.createElement('button');
      del.className = 'iconbtn';
      del.title = 'Poista vaihe';
      del.textContent = 'Poista';
      del.disabled = plan.length <= 1;
      del.addEventListener('click', () => { plan.splice(i, 1); changed(); });
      row.append(min, unit, up, del);
      box.appendChild(row);
    });
    $('plAdd').disabled = plan.length >= P.MAX_STEPS;
    $('plTotal').textContent = `Yhteensä ${P.totalMinutes(plan)} min`;
    const done = store.load('planDone', {})[store.today()];
    $('plStatus').textContent = run
      ? 'Ohjelma on käynnissä. Ajastin näkyy sivun yläreunassa kaikilla välilehdillä.'
      : done ? `Tämän päivän ohjelma on tehty (${done}×). Hienoa!` : 'Sivu vie vaiheet läpi järjestyksessä ja kertoo, kun on aika siirtyä seuraavaan.';
    $('plStart').textContent = run ? 'Aloita alusta' : 'Aloita ohjelma';
  }

  function changed() {
    plan = P.normalizePlan(plan);
    savePlan();
    render();
  }

  $('plAdd').addEventListener('click', () => { plan.push({ type: 'play', min: 5 }); changed(); });
  $('plReset').addEventListener('click', () => { plan = P.normalizePlan(null); changed(); });
  $('plStart').addEventListener('click', () => start());

  // ---------- Ajastin ----------
  function start() {
    run = P.startRun(plan, Date.now());
    saveRun();
    enterStep();
  }

  function enterStep() {
    chimed = false;
    const s = run.plan[run.i];
    const t = P.STEP_TYPES[s.type];
    setView(t.view);
    if (t.mode) {
      const b = document.querySelector(`#dModes button[data-mode=${t.mode}]`);
      if (b) b.click();
      if (t.event) document.dispatchEvent(new Event(t.event));
    } else if (t.kind) {
      const b = document.querySelector(`#tKind button[data-kind=${t.kind}]`);
      if (b) b.click();
    } else if (s.type === 'song') {
      const id = s.song || store.load('lastSong', null);
      if (id && listSongs().some((x) => x.id === id)) openSong(id);
    } else if (s.type === 'review') {
      // Avaa myöhäisin kerrattava kappale; jos mitään ei ole erääntynyt, näytä kirjasto.
      const id = nextReview();
      if (id) openSong(id);
    }
    tick();
  }

  function chime(final) {
    const notes = final ? [72, 76, 79, 84] : [76, 79];
    notes.forEach((m, k) => setTimeout(() => play(m, 0.5, 70), k * 160));
  }

  function tick() {
    const bar = $('planBar');
    if (!run) {
      bar.classList.remove('show');
      clearInterval(timer);
      timer = null;
      return;
    }
    if (!timer) timer = setInterval(tick, 500);
    const now = Date.now();
    const s = run.plan[run.i];
    const over = P.isOver(run, now);
    if (over && !chimed) { chimed = true; chime(false); }
    bar.classList.add('show');
    bar.classList.toggle('over', over);
    bar.classList.toggle('paused', P.isPaused(run));
    $('pbFill').style.width = (P.progress(run, now) * 100).toFixed(1) + '%';
    $('pbStep').textContent = `${run.i + 1}/${run.plan.length} · ${P.STEP_TYPES[s.type].title}`;
    $('pbClock').textContent = P.fmtClock(P.remaining(run, now));
    const last = run.i + 1 >= run.plan.length;
    $('pbMsg').textContent = over ? (last ? 'Aika! Viimeinen vaihe tehty.' : `Aika! Seuraavaksi: ${P.STEP_TYPES[run.plan[run.i + 1].type].title}`) : '';
    $('pbPause').textContent = P.isPaused(run) ? 'Jatka' : 'Tauko';
    $('pbNext').textContent = last ? 'Valmis' : 'Seuraava';
  }

  function finish() {
    const log = store.load('planDone', {});
    log[store.today()] = (log[store.today()] || 0) + 1;
    store.save('planDone', log);
    chime(true);
    run = null;
    saveRun();
    tick();
    setView('plan');
  }

  $('pbPause').addEventListener('click', () => {
    const now = Date.now();
    run = P.isPaused(run) ? P.resume(run, now) : P.pause(run, now);
    saveRun();
    tick();
  });
  $('pbNext').addEventListener('click', () => {
    run = P.next(run, Date.now());
    if (run.done) { finish(); return; }
    saveRun();
    enterStep();
  });
  $('pbStop').addEventListener('click', () => {
    if (!confirm('Lopetetaanko päivän ohjelma kesken?')) return;
    run = null;
    saveRun();
    tick();
    render();
  });

  // Jatka keskeneräistä ohjelmaa, jos sivu ladattiin uudelleen.
  if (run) tick();

  return { render };
}
