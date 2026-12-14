// Nuotinlukutreenin säännöt ilman DOMia.

/** Oikeiden vastausten putki: kasvaa vain ensimmäisellä yrityksellä oikein menneistä, muuten nollautuu. */
export function nextStreak(streak, firstTry) {
  return firstTry ? (streak || 0) + 1 : 0;
}

/** Nuotin keskimääräinen tunnistusaika (s) tai null. stats: "G60" -> { t: [viimeiset ajat], e: virheet }. */
export function avgTime(stats, k) {
  const s = stats[k];
  if (!s || !s.t || !s.t.length) return null;
  return s.t.reduce((a, b) => a + b, 0) / s.t.length;
}

/** Kirjaa oikean vastauksen ajan (5 viimeistä säilyy). */
export function recordTime(stats, k, secs) {
  const s = stats[k] || (stats[k] = { t: [], e: 0 });
  s.t.push(Math.round(secs * 100) / 100);
  if (s.t.length > 5) s.t.shift();
}

/** Kirjaa virheen nuotille. */
export function recordError(stats, k) {
  const s = stats[k] || (stats[k] = { t: [], e: 0 });
  s.e++;
}

/** Arvontapaino: hitaat ja virheherkät nuotit useammin, juuri näytetty ei heti uudelleen. */
export function pickWeight(stats, n, k, prev) {
  if (prev && prev.clef === n.clef && prev.midi === n.midi && prev.step === n.step) return 0;
  const a = avgTime(stats, k), s = stats[k];
  let x = a === null ? 1.5 : 0.6 + Math.min(a, 6) * 0.6;
  if (s && s.e) x += Math.min(s.e, 5) * 0.15;
  return x;
}

/** Arvo seuraava nuotti. keyOf(n) antaa tilastoavaimen, rnd on 0..1. */
export function pickNote(cands, stats, prev, keyOf, rnd = Math.random()) {
  const w = cands.map((n) => pickWeight(stats, n, keyOf(n), prev));
  let r = rnd * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cands.length; i++) { r -= w[i]; if (r <= 0 && w[i] > 0) return cands[i]; }
  for (let i = cands.length - 1; i >= 0; i--) if (w[i] > 0) return cands[i];
  return cands[cands.length - 1] || null;
}

/** Lisää vastaus viimeisten 20 joukkoon. */
export function pushRecent(recent, first, t) {
  recent.push({ first, t });
  if (recent.length > 20) recent.shift();
  return recent;
}

/** Tason nosto: 20 viimeisestä vähintään 18 ensimmäisellä yrityksellä ja mediaaniaika alle 2,5 s. */
export function promotion(recent) {
  if (recent.length < 20) return { ready: false, first: 0 };
  const first = recent.filter((x) => x.first).length;
  const times = recent.map((x) => x.t).sort((a, c) => a - c);
  return { ready: first >= 18 && times[10] < 2.5, first };
}

/** Väärä soitettu nuotti m kun oikea on target: vihje suunnasta tai oktaavista. sameName = sama nuottinimi. */
export function wrongHint(m, target, sameName) {
  if (sameName) return ' Oikea nimi, väärä oktaavi.';
  return m < target ? ' Etsi ylempää.' : ' Etsi alempaa.';
}

/** Aikahaasteen tulos: päivitetty ennätystaulu ja oliko uusi ennätys. */
export function challengeResult(best, level, score) {
  const prev = best[level] || 0;
  const record = score > prev;
  return { best: record ? { ...best, [level]: score } : best, record, prev };
}
