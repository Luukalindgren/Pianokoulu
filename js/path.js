// Oppimispolku (DOM-riippumaton): oppitunnit, niiden tehtävät ja suoritusehdot.
// Tehtävät viittaavat olemassa oleviin harjoituksiin: nuotinluvun tasoihin (aikahaaste),
// rytmikuvioihin ja kappaleisiin. Suoritus luetaan tallennetuista ennätyksistä:
//   drillBest:  taso -> paras aikahaasteen tulos (oikeita 60 sekunnissa)
//   rhythmBest: kuvio -> { score 0–100, bpm }
//   songBest:   "id:wait" / "id:tempo" -> { acc, tempo }

/**
 * Tehtävä: { kind: 'level', level, goal } | { kind: 'rhythm', pattern, goal } | { kind: 'song', id, goal }
 * Tasot ja kuviot ovat indeksejä drill.js:n LEVELS- ja rhythm.js:n PATTERNS-taulukoihin.
 */
export const LESSONS = [
  {
    id: 'keski-c',
    title: 'Keski-C ja viisi ensimmäistä säveltä',
    text: 'Keski-C (C4) on pianon keskellä ja G-avaimen viivaston alapuolella omalla apuviivallaan. Oikean käden peukalo on C:llä ja muut sormet seuraavilla valkoisilla koskettimilla: C, D, E, F, G. Viivoilla ja väleillä vuorottelevat nuotit nousevat aina yhden sävelaskeleen kerrallaan.',
    tasks: [
      { kind: 'level', level: 0, goal: 15 },
      { kind: 'rhythm', pattern: 0, goal: 70 },
      { kind: 'song', id: 'b-viisi', goal: 90 },
    ],
  },
  {
    id: 'g-viivasto',
    title: 'G-avaimen viivasto',
    text: 'G-avaimen viivojen nuotit alhaalta ylös ovat E, G, H, D ja F, välien nuotit F, A, C ja E. Suomessa sävel H on se, jota englanniksi kutsutaan B:ksi. Puolinuotti kestää kaksi iskua: laske ääneen "1 2 3 4".',
    tasks: [
      { kind: 'level', level: 1, goal: 15 },
      { kind: 'rhythm', pattern: 1, goal: 70 },
      { kind: 'song', id: 'b-tuiki', goal: 90 },
    ],
  },
  {
    id: 'apuviivat',
    title: 'Apuviivat ylös ja alas',
    text: 'Kun nuotti ei mahdu viivastolle, sille piirretään lyhyt apuviiva. Keski-C on G-avaimen ensimmäinen apuviiva alhaalla, A5 ensimmäinen ylhäällä. Laske apuviivoja kuin viivaston jatkoa: viiva, väli, viiva.',
    tasks: [
      { kind: 'level', level: 2, goal: 15 },
      { kind: 'song', id: 'b-oodi', goal: 90 },
    ],
  },
  {
    id: 'vasen-kasi',
    title: 'Vasen käsi mukaan: F-avain',
    text: 'Vasen käsi luetaan yleensä F-avaimelta. Avaimen kaksi pistettä ympäröivät F3:n viivaa. Vasemman käden viisi säveltä C3–G3 ovat F-avaimen alimmasta välistä ylöspäin. Asteikossa vaihdetaan sormia: peukalo alittaa kolmannen sormen.',
    tasks: [
      { kind: 'level', level: 3, goal: 15 },
      { kind: 'song', id: 'b-asteikko', goal: 90 },
    ],
  },
  {
    id: 'kahdeksasosat',
    title: 'Kahdeksasosat',
    text: 'Kahdeksasosa on puolet neljäsosasta. Laske "1 ja 2 ja 3 ja 4 ja": numerot osuvat iskuille ja "ja" niiden väliin. Kahdeksasosat yhdistetään usein palkilla parin ryhmiksi.',
    tasks: [
      { kind: 'rhythm', pattern: 2, goal: 70 },
      { kind: 'rhythm', pattern: 3, goal: 70 },
      { kind: 'song', id: 'b-jaakko', goal: 90 },
    ],
  },
  {
    id: 'f-viivasto',
    title: 'F-avaimen viivasto ja apuviivat',
    text: 'F-avaimen viivojen nuotit alhaalta ylös ovat G, H, D, F ja A, välien A, C, E ja G. Keski-C on F-avaimen ensimmäinen apuviiva ylhäällä, joten molemmat avaimet kohtaavat siinä. Isolla nuottiviivastolla G- ja F-avain luetaan yhtä aikaa.',
    tasks: [
      { kind: 'level', level: 4, goal: 15 },
      { kind: 'level', level: 5, goal: 15 },
      { kind: 'rhythm', pattern: 4, goal: 70 },
    ],
  },
  {
    id: 'g-duuri',
    title: 'G-duuri ja Fis',
    text: 'G-duurissa on yksi ylennys: kaikki F-sävelet soitetaan mustalta koskettimelta Fis. Ylennysmerkki ♯ näkyy etumerkkinä viivaston alussa F-viivalla, jolloin sitä ei tarvitse toistaa nuottien kohdalla. Menuetti on kolmijakoinen tanssi: laske "1 2 3".',
    tasks: [
      { kind: 'level', level: 6, goal: 15 },
      { kind: 'rhythm', pattern: 5, goal: 70 },
      { kind: 'song', id: 'k-bach-menuetti-g', goal: 90 },
    ],
  },
  {
    id: 'f-duuri',
    title: 'F-duuri ja B',
    text: 'F-duurissa on yksi alennus: H soitetaan mustalta koskettimelta B (englanniksi B♭). Alennusmerkki ♭ on etumerkkinä H-viivalla. Synkoopissa painotus osuu iskujen väliin: pidä laskeminen tasaisena, vaikka nuotti alkaa "ja"-kohdalla.',
    tasks: [
      { kind: 'level', level: 7, goal: 15 },
      { kind: 'rhythm', pattern: 6, goal: 70 },
      { kind: 'song', id: 'k-mozart-menuetti-k2', goal: 90 },
    ],
  },
  {
    id: 'molli',
    title: 'Molli ja kaksi kättä yhdessä',
    text: 'Molli kuulostaa duuria tummemmalta. G-mollissa on kaksi alennusta, B ja Es. Etumerkit kertovat sävellajin: harjoittele lukemaan nuotit niin, että etumerkki muistetaan koko kappaleen ajan. Kun soitat molemmilla käsillä, harjoittele ensin kumpikin käsi erikseen hitaasti ja yhdistä sitten lyhyt kohta kerrallaan.',
    tasks: [
      { kind: 'level', level: 9, goal: 15 },
      { kind: 'song', id: 'k-bach-menuetti-gm', goal: 90 },
      { kind: 'song', id: 'k-schumann-melodia', goal: 90 },
    ],
  },
];

/** Tehtävän nykyinen tulos samassa yksikössä kuin tavoite, tai null jos ei vielä yritetty. */
export function taskScore(task, data) {
  if (task.kind === 'level') {
    const b = (data.drillBest || {})[task.level];
    return typeof b === 'number' ? b : null;
  }
  if (task.kind === 'rhythm') {
    const b = (data.rhythmBest || {})[task.pattern];
    return b && typeof b.score === 'number' ? b.score : null;
  }
  if (task.kind === 'song') {
    const best = data.songBest || {};
    const accs = [best[task.id + ':wait'], best[task.id + ':tempo']].filter((b) => b && typeof b.acc === 'number').map((b) => b.acc);
    return accs.length ? Math.max(...accs) : null;
  }
  return null;
}

export const taskDone = (task, data) => (taskScore(task, data) ?? -1) >= task.goal;

/**
 * Polun tila: jokaiselle oppitunnille tehtyjen määrä, onko suoritettu ja onko auki.
 * Oppitunti avautuu, kun edellinen on suoritettu tai merkitty osatuksi (skip).
 */
export function pathState(data, skip = {}, lessons = LESSONS) {
  let open = true;
  return lessons.map((L) => {
    const done = L.tasks.map((t) => taskDone(t, data));
    const count = done.filter(Boolean).length;
    const complete = count === L.tasks.length || !!skip[L.id];
    const st = { id: L.id, done, count, total: L.tasks.length, complete, skipped: !!skip[L.id] && count < L.tasks.length, open };
    open = open && complete;
    return st;
  });
}

/** Seuraava suositus: ensimmäinen tekemätön tehtävä ensimmäisessä keskeneräisessä oppitunnissa. */
export function nextTask(state, lessons = LESSONS) {
  const i = state.findIndex((s) => !s.complete);
  if (i < 0) return null;
  const t = state[i].done.findIndex((d) => !d);
  return { lesson: i, task: t < 0 ? 0 : t };
}

/** Koko polun edistyminen 0–1. */
export function pathProgress(state) {
  const total = state.reduce((a, s) => a + s.total, 0);
  const done = state.reduce((a, s) => a + (s.complete ? s.total : s.count), 0);
  return total ? done / total : 0;
}

/** Tehtävän kuvaus käyttäjälle. names: { level: [], pattern: [], song: {id: nimi} } */
export function taskLabel(task, names = {}) {
  if (task.kind === 'level') return `Nuotinluku: ${(names.level || [])[task.level] || 'taso ' + (task.level + 1)}`;
  if (task.kind === 'rhythm') return `Rytmi: ${(names.pattern || [])[task.pattern] || 'kuvio ' + (task.pattern + 1)}`;
  if (task.kind === 'song') return `Kappale: ${(names.song || {})[task.id] || task.id}`;
  return '';
}

/** Tavoite tekstinä. */
export function goalLabel(task) {
  if (task.kind === 'level') return `aikahaaste ${task.goal} oikein`;
  if (task.kind === 'rhythm') return `${task.goal} pistettä`;
  return `tarkkuus ${task.goal} %`;
}
