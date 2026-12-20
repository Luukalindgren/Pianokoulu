// Sovelluksen runko: välilehdet, MIDI-tila, harjoitusaikaloki ja edistymisnäkymä.
import { initMidi, onStatus, onOctave, setSound } from './input.js';
import { midiOut, OUT_MODES } from './midiout.js';
import { play as playNote, click as playClick } from './audio.js';
import { keyboardHidden, KB_MODES } from './kbvisible.js';
import { Keyboard } from './keyboard.js';
import { createDrill, LEVELS } from './drill.js';
import { createPractice } from './practice.js';
import { createTrainers } from './trainers.js';
import * as songs from './songs.js';
import * as store from './storage.js';
import { getStyle, setStyle, getMode, setMode, onThemeChange } from './theme.js';
import { safeAreaFallback } from './safearea.js';
import { createPlanView } from './planview.js';
import { createPathView } from './pathview.js';
import * as review from './review.js';
import { renderReadingChart } from './sightview.js';
import * as ach from './achievements.js';
import { pathState } from './path.js';
import * as backup from './backup.js';
import { contextFor } from './theory.js';
import { createTheory } from './theoryview.js';

const $ = (id) => document.getElementById(id);

// ---------- Harjoitusaika ----------
// Aika lasketaan soittamisesta: jos edellisestä nuotista on alle 30 s, väli lisätään päivän aikaan.
let lastPlay = 0;
function onPractice() {
  const now = Date.now();
  if (lastPlay && now - lastPlay < 30000) {
    const log = store.load('log', {});
    const d = store.today();
    log[d] = (log[d] || 0) + (now - lastPlay) / 1000;
    store.save('log', log);
  }
  lastPlay = now;
  updateToday();
}

function dayKey(offset) {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function streak(log) {
  let n = 0;
  let i = (log[dayKey(0)] || 0) >= 60 ? 0 : 1; // tämä päivä ei vielä katkaise putkea
  for (; i < 400; i++) { if ((log[dayKey(i)] || 0) >= 60) n++; else break; }
  return n;
}

let lastToday = '';
function updateToday() {
  const log = store.load('log', {});
  const min = Math.floor((log[store.today()] || 0) / 60);
  const s = streak(log);
  const txt = `Tänään ${min} min` + (s > 1 ? ` · ${s} päivän putki` : '');
  if (txt !== lastToday) { $('today').textContent = txt; lastToday = txt; }
  const w = ach.weekProgress(log, store.load('weekGoal', null), store.today());
  const wt = `Viikko ${w.met}/${w.goal.days}`;
  if ($('wgText').textContent !== wt) {
    $('wgText').textContent = wt;
    $('wgFill').style.width = Math.min(100, (w.met / w.goal.days) * 100) + '%';
    $('weekGoal').classList.toggle('done', w.done);
  }
}
$('weekGoal').addEventListener('click', () => setView('progress'));

// ---------- Saavutukset ----------
function badgeFacts() {
  return {
    log: store.load('log', {}),
    songLog: store.load('songLog', []),
    drillBest: store.load('drillBest', {}),
    drillStreak: store.load('drillStreak', 0),
    stats: store.load('stats', {}),
    rhythmBest: store.load('rhythmBest', {}),
    planDone: store.load('planDone', {}),
    review: reviewState(),
    path: pathState({ drillBest: store.load('drillBest', {}), rhythmBest: store.load('rhythmBest', {}), songBest: store.load('songBest', {}) }),
    goal: store.load('weekGoal', null),
  };
}

let toastTimer = null;
function toast(text) {
  const el = $('badgeToast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 5000);
}

/** Tarkista, onko uusia merkkejä avautunut, ja näytä ilmoitus. */
function checkBadges() {
  const { earned, fresh } = ach.evaluate(store.load('badges', {}), badgeFacts(), store.today());
  if (!fresh.length) return;
  store.save('badges', earned);
  toast(fresh.length === 1 ? `🏅 Uusi merkki: ${fresh[0].title}` : `🏅 ${fresh.length} uutta merkkiä: ${fresh.map((b) => b.title).join(', ')}`);
}

// ---------- Koskettimisto ja näkymät ----------
const keyboard = new Keyboard($('kbdock'), $('kbinner'), $('kb'));
const drill = createDrill({ keyboard, onPractice });
const practice = createPractice({ keyboard, onPractice, showLibrary: () => showSongs() });
// Testejä ja vianetsintää varten (selaimen konsolista)
window.pianokoulu = { practice };
const trainers = createTrainers({ keyboard, onPractice, openExercise: (id) => { setView('songs'); openSong(id); } });

let view = 'drill';
// Harjoitusnäkymä: harjoitus täyttää ruudun, eikä yläpalkkia, välilehtiä tai sivupaneeleita näy.
// Nuotinluvussa ja Rytmi & korva -välilehdellä siihen siirrytään Aloita harjoitus -napista,
// ja kappaleen harjoittelu on aina harjoitusnäkymässä.
let focus = false;
const inFocus = () => (focus && (view === 'drill' || view === 'train')) || (view === 'songs' && !!practiceOpenId);
function focusTitle() {
  const act = (sel) => { const b = document.querySelector(sel + ' button.active'); return b ? b.textContent.trim() : ''; };
  if (view === 'drill') return [act('#dModes'), $('dLevelName').textContent].filter(Boolean).join(' · ');
  if (view === 'train') return act('#tKind');
  return '';
}
function applyFocus() {
  const on = inFocus();
  document.body.classList.toggle('focus', on);
  document.body.classList.toggle('focus-songs', on && view === 'songs');
  $('focusTitle').textContent = on ? focusTitle() : '';
}
new MutationObserver(applyFocus).observe($('dLevelName'), { childList: true, characterData: true, subtree: true });

/** Vaihda välilehteä. focus: true avaa suoraan harjoitusnäkymän (polku, päivän ohjelma). */
function setView(v, opts = {}) {
  view = v;
  focus = !!opts.focus;
  store.save('view', v);
  document.querySelectorAll('nav.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  document.querySelectorAll('.view').forEach((s) => s.classList.toggle('show', s.id === 'view-' + v));
  if (v === 'drill') { practice.pause(); if (focus) drill.activate(); else drill.deactivate(); }
  else drill.deactivate();
  if (v === 'songs') { if (practiceOpenId) { showPractice(); practice.resume(); } else showSongs(); }
  else practice.pause();
  if (v === 'progress') { checkBadges(); renderProgress(); }
  else checkBadges();
  if (v === 'plan') plan.render();
  if (v === 'path') pathView.render();
  if (v === 'train' && focus) trainers.activate(); else trainers.deactivate();
  $('kbdock').style.display = (v === 'drill' && focus) || (v === 'songs' && practiceOpenId) || (v === 'train' && focus && trainers.wantsKeyboard()) ? '' : 'none';
  applyFocus();
  window.scrollTo(0, 0);
}
$('dGo').addEventListener('click', () => setView('drill', { focus: true }));
$('tGo').addEventListener('click', () => setView('train', { focus: true }));
$('focusExit').addEventListener('click', () => {
  if (view === 'songs' && practiceOpenId) $('sBack').click();
  else setView(view);
});
document.querySelectorAll('#dModes button, #tKind button').forEach((b) => b.addEventListener('click', applyFocus));
document.querySelectorAll('nav.tabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

// ---------- Teoria ----------
// ?-napit avaavat teoriasivun niin, että ylimpänä ovat nykyisen harjoituksen termit.
const theory = createTheory();
function theoryContext() {
  if (view === 'drill') return contextFor({ view, mode: drill.state.mode, chordKind: drill.state.chordKind });
  if (view === 'train') return contextFor({ view, ...trainers.context() });
  if (view === 'songs' && practiceOpenId) return contextFor({ view });
  return null;
}
const openTheory = () => theory.open(theoryContext());
$('theoryBtn').addEventListener('click', openTheory);
$('focusHelp').addEventListener('click', openTheory);
$('sHelp').addEventListener('click', openTheory);
$('paTheory').addEventListener('click', () => theory.open());

// ---------- Kertaus ----------
// Kertaustila päivitetään kappalelokista aina, kun sitä tarvitaan.
function reviewState() {
  const st = review.sync(store.load('review', null), store.load('songLog', []));
  store.save('review', st);
  return st;
}
const songExists = () => { const ids = new Set(songs.listSongs().map((s) => s.id)); return (id) => ids.has(id); };
const dueToday = () => review.dueSongs(reviewState(), store.today(), songExists());

// ---------- Kappalekirjasto ----------
let practiceOpenId = null;

function showSongs() {
  practiceOpenId = null;
  $('sLibrary').style.display = '';
  $('sPractice').style.display = 'none';
  $('kbdock').style.display = 'none';
  applyFocus();
  renderLibrary();
}
function showPractice() {
  $('sLibrary').style.display = 'none';
  $('sPractice').style.display = '';
  $('kbdock').style.display = '';
  applyFocus();
  window.scrollTo(0, 0);
}

function renderLibrary() {
  const box = $('sList');
  box.innerHTML = '';
  const best = store.load('songBest', {});
  const due = dueToday();
  const dueIds = new Set(due.map((d) => d.id));
  $('sDue').textContent = due.length ? `Kertaa tänään: ${due.map((d) => d.title).join(', ')}` : '';
  for (const s of songs.listSongs()) {
    const card = document.createElement('div');
    card.className = 'songcard';
    const main = document.createElement('button');
    main.className = 'songmain';
    const t = document.createElement('b');
    t.textContent = s.title;
    const sub = document.createElement('small');
    const bw = best[s.id + ':wait'], bt = best[s.id + ':tempo'];
    let extra = '';
    if (bt) extra = ` · tempo ${bt.acc} % (${Math.round(bt.tempo * 100)} %)`;
    else if (bw) extra = ` · odota ${bw.acc} %`;
    sub.textContent = s.sub + extra;
    if (dueIds.has(s.id)) {
      const badge = document.createElement('span');
      badge.className = 'duebadge';
      badge.textContent = 'Kertaa tänään';
      t.appendChild(badge);
    }
    main.append(t, sub);
    main.addEventListener('click', () => openSong(s.id));
    card.appendChild(main);
    if (s.own) {
      const ren = document.createElement('button');
      ren.className = 'iconbtn';
      ren.title = 'Nimeä uudelleen';
      ren.textContent = 'Nimeä';
      ren.addEventListener('click', () => {
        const n = prompt('Kappaleen nimi', s.title);
        if (n && n.trim()) { songs.renameSong(s.id, n.trim()); renderLibrary(); }
      });
      const del = document.createElement('button');
      del.className = 'iconbtn';
      del.title = 'Poista';
      del.textContent = 'Poista';
      del.addEventListener('click', () => {
        if (confirm(`Poistetaanko "${s.title}"?`)) songs.deleteSong(s.id).then(renderLibrary);
      });
      card.append(ren, del);
    }
    box.appendChild(card);
  }
}

async function openSong(id) {
  try {
    practiceOpenId = id;
    showPractice();
    await practice.open(id);
    store.save('lastSong', id);
  } catch (e) {
    practiceOpenId = null;
    showSongs();
    showError(e.message);
  }
}

function showError(msg) {
  const el = $('sErr');
  el.textContent = msg;
  el.classList.toggle('show', !!msg);
}

async function importFiles(files) {
  showError('');
  let lastId = null;
  for (const f of files) {
    try { lastId = await songs.importFile(f); }
    catch (e) { showError(`${f.name}: ${e.message}`); }
  }
  renderLibrary();
  if (lastId && files.length === 1) openSong(lastId);
}

$('sFile').addEventListener('change', (e) => { importFiles([...e.target.files]); e.target.value = ''; });
$('sImportBtn').addEventListener('click', () => $('sFile').click());
const drop = $('view-songs');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  drop.classList.remove('drag');
  if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]);
});

// ---------- Edistyminen ----------
const fmtDate = (d) => d.slice(5).split('-').reverse().map(Number).join('.') + '.';

function renderWeek(log) {
  const goal = ach.normalizeGoal(store.load('weekGoal', null));
  $('pGoalDays').value = goal.days;
  $('pGoalMin').value = goal.min;
  if (!$('pGoalMin').value) $('pGoalMin').add(new Option(goal.min, goal.min, true, true));
  const w = ach.weekProgress(log, goal, store.today());
  const box = $('pWeek');
  box.innerHTML = '';
  w.days.forEach((d, i) => {
    const c = document.createElement('div');
    c.className = 'wkday' + (d.met ? ' met' : '') + (d.d === store.today() ? ' today' : '') + (d.future ? ' future' : '');
    const b = document.createElement('b');
    b.textContent = d.future ? '' : d.met ? '✓' : d.min;
    c.append(b, ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'][i]);
    box.appendChild(c);
  });
  const left = goal.days - w.met;
  $('pWeekText').textContent = w.done
    ? `Viikkotavoite saavutettu: ${w.met} päivää vähintään ${goal.min} min. Yhteensä ${w.total} min tällä viikolla.`
    : `${w.met}/${goal.days} päivää tehty (vähintään ${goal.min} min). Vielä ${left} ${left === 1 ? 'päivä' : 'päivää'}. Yhteensä ${w.total} min tällä viikolla.`;

  const earned = store.load('badges', {});
  const bx = $('pBadges');
  bx.innerHTML = '';
  const sorted = [...ach.BADGES].sort((a, b) => (earned[b.id] ? 1 : 0) - (earned[a.id] ? 1 : 0));
  for (const B of sorted) {
    const el = document.createElement('div');
    el.className = 'badge ' + (earned[B.id] ? 'earned' : 'locked');
    const icon = document.createElement('span');
    icon.className = 'bicon';
    icon.textContent = earned[B.id] ? '🏅' : '🔒';
    const t = document.createElement('b');
    t.textContent = B.title;
    const s = document.createElement('small');
    s.textContent = B.desc + (earned[B.id] ? ` Saavutettu ${fmtDate(earned[B.id])}` : '');
    el.append(icon, t, s);
    bx.appendChild(el);
  }
}

function saveGoal() {
  store.save('weekGoal', ach.normalizeGoal({ days: $('pGoalDays').value, min: $('pGoalMin').value }));
  lastToday = '';
  $('wgText').textContent = '';
  updateToday();
  checkBadges();
  renderProgress();
}
$('pGoalDays').addEventListener('change', saveGoal);
$('pGoalMin').addEventListener('change', saveGoal);

function renderProgress() {
  renderBackup();
  const log = store.load('log', {});
  renderWeek(log);
  const bars = $('pDays');
  bars.innerHTML = '';
  let max = 10 * 60;
  for (let i = 13; i >= 0; i--) max = Math.max(max, log[dayKey(i)] || 0);
  let total = 0;
  for (let i = 13; i >= 0; i--) {
    const sec = log[dayKey(i)] || 0;
    total += sec;
    const col = document.createElement('div');
    col.className = 'daycol';
    const bar = document.createElement('div');
    bar.className = 'daybar';
    bar.style.height = Math.round((sec / max) * 100) + '%';
    bar.title = Math.round(sec / 60) + ' min';
    const val = document.createElement('span');
    val.className = 'dayval';
    val.textContent = sec >= 60 ? Math.round(sec / 60) : '';
    const lab = document.createElement('span');
    lab.className = 'daylab';
    const d = new Date(); d.setDate(d.getDate() - i);
    lab.textContent = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'][d.getDay()];
    col.append(val, bar, lab);
    bars.appendChild(col);
  }
  $('pSummary').textContent = `Kahden viikon aikana ${Math.round(total / 60)} min harjoittelua. Putki: ${streak(log)} päivää (vähintään 1 min päivässä).`;

  const best = store.load('drillBest', {});
  const stats = store.load('stats', {});
  const lv = $('pLevels');
  lv.innerHTML = '';
  LEVELS.forEach((L, i) => {
    let sum = 0, n = 0;
    for (const [clef, lo, hi] of L.pools) for (let m = lo; m <= hi; m++) {
      const s = stats[clef + m];
      if (s && s.t.length) { sum += s.t.reduce((a, b) => a + b, 0) / s.t.length; n++; }
    }
    const tr = document.createElement('tr');
    const cells = [L.title, best[i] ? best[i] + ' / 60 s' : '–', n ? (sum / n).toFixed(1).replace('.', ',') + ' s' : '–'];
    for (const c of cells) { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }
    lv.appendChild(tr);
  });

  const rep = review.repertoire(reviewState(), songExists());
  const rp = $('pRep');
  rp.innerHTML = '';
  if (!rep.length) rp.innerHTML = '<tr><td colspan="3" class="empty">Ohjelmisto on vielä tyhjä.</td></tr>';
  for (const r of rep) {
    const tr = document.createElement('tr');
    if (r.due <= store.today()) tr.className = 'due';
    const cells = [r.title, fmtDate(r.learned || r.last), review.dueText(r.due, store.today())];
    for (const c of cells) { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }
    rp.appendChild(tr);
  }

  renderReadingChart($('pRead'), $('pReadInfo'));

  const slog = store.load('songLog', []).slice(-12).reverse();
  const sl = $('pSongs');
  sl.innerHTML = '';
  if (!slog.length) sl.innerHTML = '<tr><td colspan="4" class="empty">Ei vielä soitettuja kappaleita.</td></tr>';
  for (const r of slog) {
    const tr = document.createElement('tr');
    const cells = [fmtDate(r.d), r.title + (r.part ? ` (tahdit ${r.part})` : ''), r.mode === 'wait' ? 'Odota' : 'Tempo ' + Math.round(r.tempo * 100) + ' %', r.acc + ' %'];
    for (const c of cells) { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }
    sl.appendChild(tr);
  }
}

// ---------- Varmuuskopio ----------
/** Ensimmäinen päivä, jolta on harjoitustietoja (muistutuksen lähtöpäivä), tai null. */
function firstPracticeDay() {
  const days = Object.keys(store.load('log', {}));
  const sl = store.load('songLog', []);
  if (sl.length && sl[0].d) days.push(sl[0].d);
  return days.length ? days.sort()[0] : null;
}

function renderBackup() {
  const st = backup.backupStatus({
    last: store.load('backupLast', null),
    snooze: store.load('backupSnooze', null),
    since: firstPracticeDay(),
    today: store.today(),
  });
  $('pBackupInfo').textContent = st.text;
  $('pBackupBanner').classList.toggle('show', st.remind);
}

async function makeBackupBlob() {
  store.save('backupLast', store.today());
  const storage = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(backup.PREFIX)) storage[k] = localStorage.getItem(k);
  }
  const data = backup.buildBackup(storage, await songs.exportFiles(), new Date().toISOString());
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

/** Tallenna varmuuskopio: jakovalikko (esim. Tiedostot-sovellukseen), jos selain tukee, muuten lataus. */
async function saveBackup() {
  const prev = store.load('backupLast', null);
  const blob = await makeBackupBlob();
  const name = backup.backupFileName(store.today());
  let file = null;
  try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { /* vanha selain */ }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Pianokoulun varmuuskopio' });
      store.save('backupSnooze', null);
      renderBackup();
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') { store.save('backupLast', prev); renderBackup(); return; }
      // muu virhe: kokeillaan tavallista latausta
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  store.save('backupSnooze', null);
  renderBackup();
}

$('pExport').addEventListener('click', saveBackup);
$('pBackupNow').addEventListener('click', saveBackup);
$('pBackupLater').addEventListener('click', () => { store.save('backupSnooze', store.today()); renderBackup(); });
$('pImport').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let data;
  try { data = backup.parseBackup(JSON.parse(await f.text())); }
  catch (err) { alert(err instanceof SyntaxError ? 'Varmuuskopion lukeminen epäonnistui.' : err.message); return; }
  try {
    for (const k in data.storage) localStorage.setItem(k, data.storage[k]);
    await songs.importBackupFiles(data.files);
    location.reload();
  } catch (err) { alert('Varmuuskopion palautus epäonnistui: ' + (err.message || err)); }
});

/** Pyydä selaimelta pysyvä tallennus, jottei se tyhjennä tietoja tilan vähetessä. */
async function requestPersist() {
  const sm = navigator.storage;
  if (!sm || !sm.persist) { $('pPersist').textContent = ''; return; }
  let ok = false;
  try { ok = (sm.persisted && (await sm.persisted())) || (await sm.persist()); } catch (e) { ok = false; }
  $('pPersist').textContent = ok
    ? 'Selain on luvannut säilyttää tiedot pysyvästi.'
    : 'Selain ei luvannut säilyttää tietoja pysyvästi, joten varmuuskopio on tärkeä.';
}

// ---------- Yleiset ----------
onStatus((s) => {
  $('midiDot').className = 'dot' + (s.connected ? ' on' : '');
  $('midiText').textContent = s.text;
});
onOctave((o) => { $('octNow').textContent = o; });

// Näytön koskettimisto piiloon, kun oikea MIDI-koskettimisto on kytketty (asetus + pikanappi).
// Piilotettuna koskettimet painuvat nollakorkuisiksi, joten putoavat nuotit pysyvät kohdallaan.
const kbState = { pref: store.load('kbPref', 'auto'), connected: false, override: null };
function applyKb() {
  const hidden = keyboardHidden(kbState);
  document.body.classList.toggle('kb-hidden', hidden);
  for (const id of ['focusKb', 'sKb']) $(id).setAttribute('aria-pressed', String(!hidden));
}
const kbPrefEl = $('kbPref');
for (const [v, t] of Object.entries(KB_MODES)) { const o = document.createElement('option'); o.value = v; o.textContent = t; kbPrefEl.appendChild(o); }
kbPrefEl.value = KB_MODES[kbState.pref] ? kbState.pref : 'auto';
kbPrefEl.addEventListener('change', () => { kbState.pref = kbPrefEl.value; kbState.override = null; store.save('kbPref', kbState.pref); applyKb(); });
for (const id of ['focusKb', 'sKb']) $(id).addEventListener('click', () => { kbState.override = !keyboardHidden(kbState); applyKb(); });
onStatus((s) => {
  if (s.connected !== kbState.connected) kbState.override = null;
  kbState.connected = s.connected;
  applyKb();
});
const soundEl = $('soundToggle');
soundEl.checked = store.load('sound', true);
setSound(soundEl.checked);
soundEl.addEventListener('change', () => { setSound(soundEl.checked); store.save('sound', soundEl.checked); });

// Sovelluksen äänet pianon kautta (MIDI-ulostulo): kuuluvat pianon kuulokkeista.
const outPrefEl = $('midiOutPref');
for (const [v, t] of Object.entries(OUT_MODES)) { const o = document.createElement('option'); o.value = v; o.textContent = t; outPrefEl.appendChild(o); }
outPrefEl.value = OUT_MODES[store.load('midiOutPref', 'auto')] ? store.load('midiOutPref', 'auto') : 'auto';
midiOut.setPref(outPrefEl.value);
outPrefEl.addEventListener('change', () => { midiOut.setPref(outPrefEl.value); store.save('midiOutPref', outPrefEl.value); });
const outClickEl = $('midiOutClick');
outClickEl.checked = store.load('midiOutClick', true);
midiOut.setClicks(outClickEl.checked);
outClickEl.addEventListener('change', () => { midiOut.setClicks(outClickEl.checked); store.save('midiOutClick', outClickEl.checked); });
function showMidiOut(st) {
  $('midiOutText').textContent = st.active ? `Äänet soivat pianosta (${st.port}).`
    : st.port ? `Äänet soivat puhelimesta. MIDI-ulostulo: ${st.port}.` : 'Äänet soivat puhelimesta (ei MIDI-ulostuloa).';
}
midiOut.onChange(showMidiOut);
showMidiOut(midiOut.status());
$('midiOutTest').addEventListener('click', () => {
  [60, 64, 67, 72].forEach((m, i) => setTimeout(() => playNote(m, 0.5, 80), i * 180));
  setTimeout(() => playClick(true), 900);
});

const themeEl = $('themeSel');
themeEl.addEventListener('change', () => setStyle(themeEl.value));
document.querySelectorAll('#themeMode button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.v)));
// Yläpalkin pikavalinta: vaihtaa vaalean ja tumman välillä (Auto-tilasta näkyvän vastakohtaan)
$('modeBtn').addEventListener('click', () => setMode(document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark'));
function showThemeChoice() {
  themeEl.value = getStyle();
  document.querySelectorAll('#themeMode button').forEach((b) => b.classList.toggle('active', b.dataset.v === getMode()));
  $('modeBtn').title = document.documentElement.dataset.mode === 'dark' ? 'Vaihda vaaleaan' : 'Vaihda tummaan';
}
onThemeChange(showThemeChoice);
showThemeChoice();

songs.migrate().then(() => { if (view === 'songs' && !practiceOpenId) renderLibrary(); });
const pathView = createPathView({ setView: (v) => setView(v, { focus: true }), openSong });
const plan = createPlanView({ setView: (v) => setView(v, { focus: v !== 'plan' }), openSong, nextReview: () => (dueToday()[0] || {}).id || null });

safeAreaFallback();
window.addEventListener('resize', () => safeAreaFallback());
initMidi();
requestPersist();
updateToday();
setInterval(() => { updateToday(); checkBadges(); }, 30000);
setView(store.load('view', 'drill'));

// Rekisteröi service worker, jotta sivu toimii myös ilman verkkoa (vain https:llä)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
