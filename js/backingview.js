// Kappaleen taustasoiton paneeli: Tausta-valitsin, tiedostojen liittäminen, tahdistuksen siirto,
// voimakkuudet ja bändi-MIDIn raitojen mykistys. Asetukset ja tiedostot ovat IndexedDB:ssä
// kappalekohtaisesti (js/backing.js: keys). Kellon tahdistus on practice.js:ssä.
import * as db from './db.js';
import * as audio from './audio.js';
import * as bk from './backing.js';
import { createBandPlayer } from './bandplayer.js';
import { createMp3Player, createYouTubePlayer } from './mediaplayers.js';

const $ = (id) => document.getElementById(id);

export function createBacking({ onExternalPause, onSourceChange }) {
  const B = {
    id: null,
    meta: null,
    settings: bk.defaultSettings(),
    has: { mp3: false, band: false, youtube: false },
    source: 'none',
    players: {}, // mp3, band, youtube
    band: null, // jäsennetty bändi-MIDI
    status: '',
  };
  let saveTimer = 0, dirty = false;
  let openSeq = 0;

  function flush() {
    clearTimeout(saveTimer);
    if (!dirty || !B.id) return;
    dirty = false;
    db.put(bk.keys(B.id).settings, { ...B.settings }).catch(() => {});
  }
  function save() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 300);
  }

  function setStatus(text) {
    B.status = text || '';
    const el = $('sBkState');
    if (el) el.textContent = B.status;
  }

  function destroyPlayers() {
    for (const k in B.players) { try { B.players[k].destroy(); } catch (e) { /* ohi */ } }
    B.players = {};
    $('sYtBox').hidden = true;
  }

  /** Avaa kappaleen taustat. song = kappale (meta = PIANOKOULU:1-tieto, jos MIDIssä oli). */
  async function open(song) {
    const seq = ++openSeq;
    flush();
    destroyPlayers();
    B.id = song.id;
    B.meta = song.meta || null;
    B.band = null;
    setStatus('');
    const k = bk.keys(song.id);
    let saved = null, mp3 = null, band = null;
    try { [saved, mp3, band] = await Promise.all([db.get(k.settings), db.get(k.mp3), db.get(k.band)]); } catch (e) { /* ei taustoja */ }
    if (seq !== openSeq) return;
    B.settings = bk.mergeSettings(saved);
    if (!B.settings.youtubeId && B.meta && B.meta.youtubeId) B.settings.youtubeId = B.meta.youtubeId;
    if (mp3) B.players.mp3 = makeMp3(mp3);
    if (band) loadBand(band);
    B.has = { mp3: !!B.players.mp3, band: !!B.band, youtube: !!B.settings.youtubeId };
    B.source = bk.pickSource(B.settings.source, B.has);
    render();
    applyVolumes();
    if (B.source === 'youtube') ensureYouTube();
  }

  function makeMp3(data) {
    const p = createMp3Player(data, { onStatus: setStatus, onExternalPause });
    p.ready.then(() => {
      const w = bk.durationWarning(B.meta, p.duration);
      if (w) setStatus(w);
    });
    return p;
  }

  function loadBand(data) {
    try {
      B.band = bk.parseBandMidi(data);
    } catch (e) { B.band = null; setStatus('Bändi-MIDIä ei voitu lukea: ' + e.message); return; }
    if (!B.settings.mutes) B.settings.mutes = bk.defaultMutes(B.band.tracks);
    const p = createBandPlayer(B.band, { onStatus: (t) => { if (B.source === 'band') setStatus(t); } });
    B.players.band = p;
    p.setMutes(B.settings.mutes); // käynnistää myös soitinten latauksen
  }

  function ensureYouTube() {
    const id = B.settings.youtubeId;
    if (!id) return null;
    $('sYtBox').hidden = false;
    if (!B.players.youtube || B.players.youtube.videoId !== id) {
      if (B.players.youtube) B.players.youtube.destroy();
      const p = createYouTubePlayer($('sYt'), id, { onStatus: (t) => { if (B.source === 'youtube') setStatus(t); }, onExternalPause });
      p.videoId = id;
      B.players.youtube = p;
      p.ready.then(applyVolumes);
    }
    return B.players.youtube;
  }

  function applyVolumes() {
    const s = B.settings;
    audio.setGuideVolume(s.guideMute ? 0 : s.guideVol);
    for (const k in B.players) B.players[k].setVolume(s.backingVol);
  }

  function setSource(v) {
    for (const k in B.players) B.players[k].pause();
    B.source = v;
    B.settings.source = v;
    save();
    $('sYtBox').hidden = v !== 'youtube';
    if (v === 'youtube') ensureYouTube();
    setStatus('');
    render();
    if (onSourceChange) onSourceChange();
  }

  // ---------- Paneeli ----------
  function render() {
    const s = B.settings;
    const seg = $('sBacking');
    seg.querySelectorAll('button').forEach((b) => {
      const v = b.dataset.v;
      b.classList.toggle('active', v === B.source);
      b.classList.toggle('missing', v !== 'none' && !B.has[v]);
      if (v === 'youtube') b.hidden = !B.has.youtube;
    });
    $('sBkMp3Name').textContent = B.has.mp3 ? (s.mp3Name || 'liitetty') : 'ei liitetty';
    $('sBkMp3Del').hidden = !B.has.mp3;
    $('sBkBandName').textContent = B.has.band ? (s.bandName || 'liitetty') : 'ei liitetty';
    $('sBkBandDel').hidden = !B.has.band;
    $('sBkYt').value = s.youtubeId || '';
    const src = B.source;
    $('sBkSync').hidden = src === 'none';
    $('sBkSrcName').textContent = bk.SOURCE_LABEL[src];
    $('sBkOffset').value = offsetMs();
    $('sBkVol').value = Math.round(s.backingVol * 100);
    $('sBkGuideVol').value = Math.round(s.guideVol * 100);
    $('sBkGuideMute').checked = s.guideMute;
    renderTracks();
    const meta = B.meta;
    $('sBkMeta').textContent = meta ? [meta.artist, meta.title].filter(Boolean).join(' – ') + (meta.rightTrack !== undefined || meta.leftTrack !== undefined ? ` · ohjaus raidoilta ${[meta.rightTrack, meta.leftTrack].filter((x) => x !== undefined).join(' ja ')}` : '') : '';
  }

  function renderTracks() {
    const box = $('sBkTracks');
    box.innerHTML = '';
    if (!B.band) return;
    const head = document.createElement('div');
    head.className = 'muted';
    head.textContent = 'Bändin raidat (rasti = soi):';
    box.appendChild(head);
    for (const tr of B.band.tracks) {
      const row = document.createElement('label');
      row.className = 'check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !B.settings.mutes[tr.index];
      cb.addEventListener('change', () => {
        const m = { ...B.settings.mutes };
        if (cb.checked) delete m[tr.index]; else m[tr.index] = true;
        B.settings.mutes = m;
        B.players.band.setMutes(m);
        save();
      });
      row.append(cb, ' ' + tr.label + ` · ${tr.notes.length} nuottia`);
      box.appendChild(row);
    }
  }

  async function attach(kind, file) {
    if (!file || !B.id) return;
    const data = await file.arrayBuffer();
    const k = bk.keys(B.id);
    if (kind === 'band') {
      try { bk.parseBandMidi(data); } catch (e) { setStatus('Tiedosto ei ole MIDI-tiedosto.'); return; }
    }
    try { await db.put(kind === 'mp3' ? k.mp3 : k.band, data); }
    catch (e) { setStatus('Tallennustila on täynnä. Poista jokin vanha tausta tai kappale.'); return; }
    if (B.players[kind]) { B.players[kind].destroy(); delete B.players[kind]; }
    if (kind === 'mp3') { B.settings.mp3Name = file.name; B.players.mp3 = makeMp3(data); }
    else { B.settings.bandName = file.name; B.settings.mutes = null; loadBand(data); }
    B.has[kind] = !!B.players[kind];
    applyVolumes();
    setSource(kind);
  }

  async function remove(kind) {
    const k = bk.keys(B.id);
    try { await db.del(kind === 'mp3' ? k.mp3 : k.band); } catch (e) { /* ohi */ }
    if (B.players[kind]) { B.players[kind].destroy(); delete B.players[kind]; }
    if (kind === 'band') { B.band = null; B.settings.mutes = null; B.settings.bandName = null; } else B.settings.mp3Name = null;
    B.has[kind] = false;
    setSource(bk.pickSource(B.source === kind ? null : B.source, B.has));
  }

  function offsetMs() { return bk.offsetFor(B.settings, B.meta, B.source); }
  function setOffset(ms) {
    if (B.source === 'none') return;
    B.settings.offsets = { ...B.settings.offsets, [B.source]: bk.clampOffset(ms) };
    $('sBkOffset').value = offsetMs();
    save();
    if (onSourceChange) onSourceChange();
  }

  // Tapahtumat
  $('sBacking').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.v;
    if (v !== 'none' && !B.has[v]) {
      // puuttuva tiedosto: avataan tiedostovalinta suoraan (napautus kelpaa iOS:lle)
      $('sBkBox').open = true;
      if (v === 'mp3') $('sBkMp3File').click();
      else if (v === 'band') $('sBkBandFile').click();
      return;
    }
    setSource(v);
  }));
  $('sBkMp3Btn').addEventListener('click', () => $('sBkMp3File').click());
  $('sBkBandBtn').addEventListener('click', () => $('sBkBandFile').click());
  $('sBkMp3File').addEventListener('change', (e) => { attach('mp3', e.target.files[0]); e.target.value = ''; });
  $('sBkBandFile').addEventListener('change', (e) => { attach('band', e.target.files[0]); e.target.value = ''; });
  $('sBkMp3Del').addEventListener('click', () => remove('mp3'));
  $('sBkBandDel').addEventListener('click', () => remove('band'));
  $('sBkYt').addEventListener('change', () => {
    const raw = $('sBkYt').value.trim();
    const id = raw ? bk.parseYouTubeId(raw) : null;
    if (raw && !id) { setStatus('YouTube-osoitteesta ei löytynyt videon tunnistetta.'); return; }
    B.settings.youtubeId = id;
    B.has.youtube = !!id;
    save();
    if (id) setSource('youtube');
    else { if (B.players.youtube) { B.players.youtube.destroy(); delete B.players.youtube; } setSource(bk.pickSource(B.source === 'youtube' ? null : B.source, B.has)); }
  });
  $('sBkOffset').addEventListener('change', () => setOffset(+$('sBkOffset').value));
  document.querySelectorAll('#sBkSync button[data-d]').forEach((b) => b.addEventListener('click', () => setOffset(offsetMs() + +b.dataset.d)));
  $('sBkVol').addEventListener('input', () => { B.settings.backingVol = $('sBkVol').value / 100; applyVolumes(); save(); });
  $('sBkGuideVol').addEventListener('input', () => { B.settings.guideVol = $('sBkGuideVol').value / 100; applyVolumes(); save(); });
  $('sBkGuideMute').addEventListener('change', () => { B.settings.guideMute = $('sBkGuideMute').checked; applyVolumes(); save(); });

  return {
    open,
    /** Valitun lähteen soitin, tai null (ei taustaa tai lähde ei ole valmis). */
    player() {
      if (B.source === 'none') return null;
      return B.players[B.source] || null;
    },
    get source() { return B.source; },
    offsetMs,
    unlock() { for (const k in B.players) B.players[k].unlock(); },
    stopAll() { for (const k in B.players) B.players[k].pause(); },
    close() { flush(); this.stopAll(); audio.setGuideVolume(1); },
    refresh: applyVolumes,
    setStatus,
    _state: B,
  };
}
