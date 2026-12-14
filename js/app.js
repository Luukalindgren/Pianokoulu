// Sovelluksen runko: välilehdet, MIDI-tila, harjoitusaikaloki ja edistymisnäkymä.
import { initMidi, onStatus, onOctave, setSound } from './input.js';
import { Keyboard } from './keyboard.js';
import { createDrill, LEVELS } from './drill.js';
import { createPractice } from './practice.js';
import { createTrainers } from './trainers.js';
import * as songs from './songs.js';
import * as store from './storage.js';
import { getTheme, setTheme } from './theme.js';
import { createPlanView } from './planview.js';
import { createPathView } from './pathview.js';
import * as review from './review.js';
import { renderReadingChart } from './sightview.js';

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
}

// ---------- Koskettimisto ja näkymät ----------
const keyboard = new Keyboard($('kbdock'), $('kbinner'), $('kb'));
const drill = createDrill({ keyboard, onPractice });
const practice = createPractice({ keyboard, onPractice, showLibrary: () => showSongs() });
const trainers = createTrainers({ keyboard, onPractice, openExercise: (id) => { setView('songs'); openSong(id); } });

let view = 'drill';
function setView(v) {
  view = v;
  store.save('view', v);
  document.querySelectorAll('nav.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  document.querySelectorAll('.view').forEach((s) => s.classList.toggle('show', s.id === 'view-' + v));
  if (v === 'drill') { practice.pause(); drill.activate(); }
  else drill.deactivate();
  if (v === 'songs') { if (practiceOpenId) { showPractice(); practice.resume(); } else showSongs(); }
  else practice.pause();
  if (v === 'progress') { renderProgress(); }
  if (v === 'plan') plan.render();
  if (v === 'path') pathView.render();
  if (v === 'train') trainers.activate(); else trainers.deactivate();
  $('kbdock').style.display = v === 'drill' || (v === 'songs' && practiceOpenId) || (v === 'train' && trainers.wantsKeyboard()) ? '' : 'none';
}
document.querySelectorAll('nav.tabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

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
  renderLibrary();
}
function showPractice() {
  $('sLibrary').style.display = 'none';
  $('sPractice').style.display = '';
  $('kbdock').style.display = '';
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

function renderProgress() {
  const log = store.load('log', {});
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

$('pExport').addEventListener('click', async () => {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith('pianokoulu.')) data[k] = localStorage.getItem(k);
  }
  data.files = await songs.exportFiles();
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pianokoulu-varmuuskopio-${store.today()}.json`;
  a.click();
});
$('pImport').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    for (const k in data) if (k.startsWith('pianokoulu.')) localStorage.setItem(k, data[k]);
    if (data.files) await songs.importBackupFiles(data.files);
    location.reload();
  } catch (err) { alert('Varmuuskopion lukeminen epäonnistui.'); }
});

// ---------- Yleiset ----------
onStatus((s) => {
  $('midiDot').className = 'dot' + (s.connected ? ' on' : '');
  $('midiText').textContent = s.text;
});
onOctave((o) => { $('octNow').textContent = o; });
const soundEl = $('soundToggle');
soundEl.checked = store.load('sound', true);
setSound(soundEl.checked);
soundEl.addEventListener('change', () => { setSound(soundEl.checked); store.save('sound', soundEl.checked); });

const themeEl = $('themeSel');
themeEl.value = getTheme();
themeEl.addEventListener('change', () => setTheme(themeEl.value));

songs.migrate().then(() => { if (view === 'songs' && !practiceOpenId) renderLibrary(); });
const pathView = createPathView({ setView, openSong });
const plan = createPlanView({ setView, openSong, nextReview: () => (dueToday()[0] || {}).id || null });

initMidi();
updateToday();
setInterval(updateToday, 30000);
setView(store.load('view', 'drill'));

// Rekisteröi service worker, jotta sivu toimii myös ilman verkkoa (vain https:llä)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
