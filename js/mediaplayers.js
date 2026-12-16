// Taustan mediasoittimet yhteisellä rajapinnalla (sama kuin bandplayer.js):
//   state(): 'idle' | 'starting' | 'running' | 'buffering' | 'blocked'
//   time(): lähteen aika (s), play(at, rate), pause(), setRate(r), setVolume(v), unlock(), destroy()
// MP3 soi <audio>-elementillä (sävelkorkeus säilyy hidastettaessa) Web Audion kautta,
// jotta voimakkuutta voi säätää myös iOS:llä. YouTube soi näkyvässä upotetussa soittimessa.
import * as audio from './audio.js';
import { smoothTime, snapRate } from './backing.js';

const now = () => performance.now();

/** MP3-soitin. data = ArrayBuffer. */
export function createMp3Player(data, { onStatus, onExternalPause } = {}) {
  const url = URL.createObjectURL(new Blob([data], { type: 'audio/mpeg' }));
  const el = document.createElement('audio');
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  el.src = url;
  setPitchLock(el);
  let gain = null;
  try {
    const ctx = audio.context();
    if (ctx && ctx.createMediaElementSource) {
      const node = ctx.createMediaElementSource(el);
      gain = ctx.createGain();
      node.connect(gain);
      gain.connect(audio.output());
    }
  } catch (e) { gain = null; }
  let want = false, blocked = false, buffering = false, unlocked = false;
  let ownPauses = 0; // omat pause()-kutsut: niiden 'pause'-tapahtumat eivät ole ulkoisia keskeytyksiä
  const doPause = () => { if (!el.paused) { ownPauses++; el.pause(); } };
  const sm = {};
  el.addEventListener('waiting', () => { buffering = true; });
  el.addEventListener('stalled', () => { if (!el.paused) buffering = true; });
  el.addEventListener('playing', () => { buffering = false; });
  el.addEventListener('canplay', () => { buffering = false; });
  el.addEventListener('ended', () => { want = false; });
  el.addEventListener('pause', () => {
    if (ownPauses > 0) { ownPauses--; return; }
    // keskeytys järjestelmältä (esim. puhelu tai kuulokkeiden irrotus)
    if (want && !el.ended && !blocked) { want = false; if (onExternalPause) onExternalPause(); }
  });
  const ready = new Promise((ok) => {
    if (el.readyState >= 1) ok();
    el.addEventListener('loadedmetadata', ok, { once: true });
    el.addEventListener('error', () => { if (onStatus) onStatus('MP3-tiedostoa ei voi soittaa tällä selaimella.'); ok(); }, { once: true });
  });

  function start() {
    const p = el.play();
    if (p && p.catch) p.then(() => { blocked = false; unlocked = true; }).catch((e) => {
      if (!want) return;
      if (e && e.name === 'NotAllowedError') { blocked = true; if (onStatus) onStatus('Selain esti äänen. Napauta Soita, niin tausta alkaa.'); }
    });
  }

  return {
    kind: 'mp3',
    el,
    ready,
    get duration() { return Number.isFinite(el.duration) ? el.duration : 0; },
    state() {
      if (!want) return 'idle';
      if (blocked) return 'blocked';
      if (el.paused || el.seeking) return 'starting';
      if (buffering || el.readyState < 3) return 'buffering';
      return 'running';
    },
    time() {
      if (this.state() !== 'running') return el.currentTime;
      return smoothTime(sm, el.currentTime, now(), el.playbackRate, 0.3);
    },
    play(at, rate = 1) {
      audio.context();
      el.playbackRate = rate;
      setPitchLock(el);
      if (Math.abs(el.currentTime - at) > 0.03) el.currentTime = Math.max(0, at);
      for (const k in sm) delete sm[k];
      want = true;
      blocked = false;
      start();
    },
    pause() { want = false; doPause(); },
    setRate(r) { el.playbackRate = r; setPitchLock(el); },
    setVolume(v) {
      const x = Math.max(0, Math.min(1, v));
      if (gain) gain.gain.value = x; else el.volume = x;
    },
    /** iOS: elementti pitää käynnistää kerran käyttäjän napautuksesta. */
    unlock() {
      audio.context();
      if (unlocked || want) return;
      el.muted = true;
      const p = el.play();
      const done = () => { if (!want) doPause(); el.muted = false; };
      if (p && p.then) p.then(() => { unlocked = true; done(); }).catch(() => { el.muted = false; });
      else { unlocked = true; done(); }
    },
    destroy() { want = false; doPause(); el.removeAttribute('src'); el.load(); URL.revokeObjectURL(url); if (gain) try { gain.disconnect(); } catch (e) { /* ohi */ } },
  };
}

function setPitchLock(el) {
  el.preservesPitch = true;
  el.webkitPreservesPitch = true;
  el.mozPreservesPitch = true;
}

// ---------- YouTube ----------
let apiPromise = null;
function loadYouTubeApi() {
  if (typeof window !== 'undefined' && window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((ok, fail) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); ok(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiPromise = null; fail(new Error('YouTube ei vastaa.')); };
    document.head.appendChild(s);
    setTimeout(() => { if (!(window.YT && window.YT.Player)) { apiPromise = null; fail(new Error('YouTube ei vastaa.')); } }, 15000);
  });
  return apiPromise;
}

/** Näkyvä YouTube-soitin elementtiin box. */
export function createYouTubePlayer(box, videoId, { onStatus, onExternalPause } = {}) {
  box.innerHTML = '';
  const holder = document.createElement('div');
  box.appendChild(holder);
  let player = null, ytState = -1, want = false, volume = 80, rate = 1, startedAt = 0, wasRunning = false;
  const sm = {};
  const ready = loadYouTubeApi().then((YT) => new Promise((ok) => {
    player = new YT.Player(holder, {
      videoId,
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1, disablekb: 1, fs: 0, origin: location.origin },
      events: {
        onReady: () => { player.setVolume(volume); ok(); },
        onStateChange: (e) => {
          ytState = e.data;
          if (ytState === 1) { wasRunning = true; if (onStatus) onStatus(''); }
          // käyttäjä pysäytti videon sen omasta napista
          if (ytState === 2 && want && wasRunning) { want = false; wasRunning = false; if (onExternalPause) onExternalPause(); }
          if (ytState === 0) want = false;
        },
        onError: (e) => {
          const msg = e.data === 101 || e.data === 150 || e.data === 153
            ? 'Videon omistaja ei salli upotusta tai sivu on avattu tiedostona. Käytä MP3:a.'
            : 'YouTube-video ei toimi (virhe ' + e.data + ').';
          if (onStatus) onStatus(msg);
          ok();
        },
      },
    });
  })).catch((e) => { if (onStatus) onStatus(e.message + ' Tarkista verkkoyhteys.'); });

  return {
    kind: 'youtube',
    ready,
    get duration() { return player && player.getDuration ? player.getDuration() || 0 : 0; },
    get rate() { return rate; },
    state() {
      if (!want || !player) return 'idle';
      if (ytState === 1) return 'running';
      if (ytState === 3) return 'buffering';
      if (now() - startedAt > 3000 && onStatus) onStatus('Jos video ei käynnisty, napauta videota kerran.');
      return 'starting';
    },
    time() {
      if (!player || !player.getCurrentTime) return 0;
      const t = player.getCurrentTime() || 0;
      return ytState === 1 ? smoothTime(sm, t, now(), rate, 0.5) : t;
    },
    play(at, r = 1) {
      if (!player || !player.seekTo) return;
      this.setRate(r);
      for (const k in sm) delete sm[k];
      if (Math.abs((player.getCurrentTime() || 0) - at) > 0.05) player.seekTo(Math.max(0, at), true);
      want = true;
      wasRunning = false;
      startedAt = now();
      player.playVideo();
    },
    pause() { want = false; wasRunning = false; if (player && player.pauseVideo) player.pauseVideo(); },
    setRate(r) {
      const rates = player && player.getAvailablePlaybackRates ? player.getAvailablePlaybackRates() : undefined;
      rate = snapRate(r, rates && rates.length ? rates : undefined);
      if (player && player.setPlaybackRate) player.setPlaybackRate(rate);
    },
    setVolume(v) { volume = Math.round(Math.max(0, Math.min(1, v)) * 100); if (player && player.setVolume) player.setVolume(volume); },
    unlock() {},
    destroy() { want = false; try { if (player && player.destroy) player.destroy(); } catch (e) { /* ohi */ } box.innerHTML = ''; },
  };
}
