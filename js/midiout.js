// Sovelluksen omat äänet MIDI-ulostulon kautta kytketylle pianolle, jolloin ne kuuluvat
// pianon kaiuttimista tai pianoon kytketyistä kuulokkeista. Ei DOMia: portti, kello ja
// ajastimet annetaan sisään, joten logiikkaa voi testata Nodella.
//
// Kanavat (0-pohjaiset, MIDIssä +1):
//   0  = käyttäjän oma koskettimisto. Tälle ei lähetetä mitään, jotta sovelluksen nuotit
//        eivät katkaise käyttäjän painamia ääniä.
//   1  = sovelluksen pianoäänet (esimerkkisoitot, korvakuulo, ruudun koskettimet, säestys)
//   2  = kappaleen ohjausnuotit (oma voimakkuus taustasoiton rinnalla, CC7)
//   9  = rummut ja metronomi (GM-rumpukanava 10)
//   muut = bändi-MIDIn soittimet, yksi kanava ohjelmaa kohden
// Käyttäjän soittamia MIDI-nuotteja ei koskaan lähetetä takaisin pianolle (ei kaikua).

export const CH = { user: 0, app: 1, guide: 2, drums: 9 };
const BAND_CHANNELS = [3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
/** Metronomin naksaukset GM-rumpukartalta: korkea ja matala puupalikka. */
export const CLICK_NOTES = { accent: 76, beat: 77 };
/** Ajastin herää näin monta ms ennen nuottia ja lähettää sen aikaleimalla. */
export const LEAD_MS = 25;

export const OUT_MODES = { auto: 'Pianosta, kun MIDI-laite on kytketty', off: 'Aina puhelimesta' };

/** Ohjataanko äänet pianolle? */
export function outputActive({ pref = 'auto', hasPort = false } = {}) {
  return pref !== 'off' && !!hasPort;
}

/**
 * Valitsee ulostulon: mieluiten sama laite kuin sisääntulo (nimen mukaan), muuten ensimmäinen.
 * outputs = [{ name, ... }], inputNames = sisääntulojen nimet.
 */
export function chooseOutput(outputs, inputNames = []) {
  const list = [...(outputs || [])];
  if (!list.length) return null;
  const names = new Set(inputNames.map((n) => (n || '').trim().toLowerCase()));
  return list.find((o) => names.has((o.name || '').trim().toLowerCase())) || list[0];
}

const clamp7 = (v) => Math.max(0, Math.min(127, Math.round(v)));

/**
 * MIDI-ulostulon tila. now() = performance.now()-asteikon kello millisekunteina.
 * setTimer(fn, ms) / clearTimer(id) = ajastimet (oletus setTimeout/clearTimeout).
 */
export function createMidiOut({
  now = () => performance.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  let port = null;
  let pref = 'auto';
  let clicks = true;
  const progOf = new Map(); // bändin ohjelma -> kanava
  const volumes = new Map(); // kanava -> CC7
  const offs = new Map(); // `${ch}:${m}` -> ajastin nuotin lopetukselle
  const pending = new Set(); // odottavat nuotin aloitukset
  const used = new Set(); // kanavat, joille on lähetetty jotain
  const listeners = new Set();

  const active = () => outputActive({ pref, hasPort: !!port });

  function send(data, at) {
    if (!port) return;
    used.add(data[0] & 0x0f);
    try {
      if (at !== undefined && at > now()) port.send(data, at);
      else port.send(data);
    } catch (e) { /* portti irrotettu kesken */ }
  }

  function setup() {
    if (!port) return;
    send([0xc0 | CH.app, 0]);
    send([0xc0 | CH.guide, 0]);
    for (const [prog, ch] of progOf) send([0xc0 | ch, prog]);
    for (const [ch, v] of volumes) send([0xb0 | ch, 7, v]);
  }

  /** Suorittaa fn:n hetkellä at (now()-asteikolla). Palauttaa { stop() } peruutukseen. */
  function schedule(at, fn) {
    const wait = at === undefined ? 0 : at - now() - LEAD_MS;
    if (wait <= 0) { fn(); return { stop() {} }; }
    const h = { id: 0, stop() { clearTimer(h.id); pending.delete(h); } };
    h.id = setTimer(() => { pending.delete(h); fn(); }, wait);
    pending.add(h);
    return h;
  }

  function off(ch, m) {
    const key = ch + ':' + m;
    if (offs.has(key)) { clearTimer(offs.get(key)); offs.delete(key); }
    send([0x80 | ch, m, 0]);
  }

  /** Aloittaa nuotin; jos sama sävel soi jo samalla kanavalla, se lopetetaan ensin. */
  function on(ch, m, vel, at) {
    const key = ch + ':' + m;
    if (offs.has(key)) { clearTimer(offs.get(key)); offs.delete(key); send([0x80 | ch, m, 0], at); }
    send([0x90 | ch, m, Math.max(1, clamp7(vel))], at);
  }

  /** Nuotti, joka loppuu dur sekunnin päästä (alusta laskien). stop() peruu tai lopettaa sen. */
  function note(ch, m, vel, dur, at) {
    const key = ch + ':' + m;
    let started = false, offId = 0;
    const h = schedule(at, () => {
      started = true;
      on(ch, m, vel, at);
      const start = Math.max(now(), at ?? 0);
      offId = setTimer(() => { if (offs.get(key) === offId) offs.delete(key); send([0x80 | ch, m, 0]); }, start - now() + Math.max(0.05, dur) * 1000);
      offs.set(key, offId);
    });
    return {
      stop() {
        h.stop();
        if (started && offs.get(key) === offId) off(ch, m);
      },
    };
  }

  function bandChannel(prog) {
    if (progOf.has(prog)) return progOf.get(prog);
    const ch = BAND_CHANNELS[progOf.size % BAND_CHANNELS.length];
    for (const [p, c] of progOf) if (c === ch) progOf.delete(p);
    progOf.set(prog, ch);
    send([0xc0 | ch, prog]);
    return ch;
  }

  function notify() { for (const fn of listeners) fn(api.status()); }

  const api = {
    /** Asettaa MIDI-ulostuloportin (tai null). */
    setPort(p) {
      if (p === port) return;
      if (port) api.allOff();
      port = p || null;
      if (active()) setup();
      notify();
    },
    setPref(v) {
      const was = active();
      pref = OUT_MODES[v] ? v : 'auto';
      if (was && !active()) api.allOff();
      if (!was && active()) setup();
      notify();
    },
    setClicks(v) { clicks = !!v; },
    get active() { return active(); },
    get clicks() { return active() && clicks; },
    get portName() { return port ? port.name || 'MIDI-laite' : ''; },
    status() { return { active: active(), port: port ? port.name || 'MIDI-laite' : '', pref }; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** Onko saapuva viesti tällä kanavalla todennäköisesti oma kaikumme? */
    isOwnChannel(ch) { return active() && ch !== CH.user && used.has(ch); },

    noteOn(ch, m, vel = 90, at) { if (active()) schedule(at, () => on(ch, m, vel, at)); },
    noteOff(ch, m) { if (port) off(ch, m); },
    play(ch, m, dur, vel = 80, at) { return active() ? note(ch, m, vel, dur, at) : null; },
    /** Bändi-MIDIn nuotti { prog, drum, m, v (0–1) }; vol = bändin voimakkuus 0–1. */
    band(n, dur, at, vol = 1) {
      if (!active() || vol <= 0) return null;
      const ch = n.drum ? CH.drums : bandChannel(n.prog);
      return note(ch, n.m, 1 + 126 * n.v * Math.min(1, vol), n.drum ? 0.1 : dur, at);
    },
    click(accent, at) {
      if (!active()) return null;
      return note(CH.drums, accent ? CLICK_NOTES.accent : CLICK_NOTES.beat, accent ? 110 : 85, 0.08, at);
    },
    /** Kanavan voimakkuus 0–1 (CC7). */
    setVolume(ch, v) {
      const val = clamp7(Math.max(0, Math.min(1, v)) * 127);
      if (volumes.get(ch) === val) return;
      volumes.set(ch, val);
      if (active()) send([0xb0 | ch, 7, val]);
    },
    /** Hiljentää halutut kanavat (oletus kaikki omat): odottavat nuotit pois, All Notes Off. */
    allOff(chs) {
      const only = chs ? new Set(chs) : null;
      if (!only) { for (const h of pending) clearTimer(h.id); pending.clear(); }
      for (const [key, id] of offs) {
        const [ch, m] = key.split(':').map(Number);
        if (only && !only.has(ch)) continue;
        clearTimer(id);
        offs.delete(key);
        send([0x80 | ch, m, 0]);
      }
      for (const ch of used) {
        if (ch === CH.user || (only && !only.has(ch))) continue;
        send([0xb0 | ch, 64, 0]);
        send([0xb0 | ch, 123, 0]);
      }
    },
  };
  return api;
}

/** Sovelluksen yhteinen ulostulo. */
export const midiOut = createMidiOut();
