// Vaikeimmat kohdat: tahtikohtaiset virheet ja soittokerrat kappaleittain.
// Tilasto: { bars: { [tahti]: { e: virheitä, p: soittokertoja } } }. Tahdit numeroidaan nollasta.

/** Lisää virhe tahtiin. */
export function addError(stat, bar) {
  const b = stat.bars[bar] || (stat.bars[bar] = { e: 0, p: 0 });
  b.e++;
}

/** Merkitse tahdit soitetuiksi (kun soittokohta ohittaa ne). */
export function addPass(stat, bar) {
  const b = stat.bars[bar] || (stat.bars[bar] = { e: 0, p: 0 });
  b.p++;
}

/** Tahdin vaikeus: virheet soittokertaa kohden, vanhat kerrat painavat vähemmän. */
export function difficulty(stat, bar) {
  const b = stat.bars[bar];
  if (!b || !b.e) return 0;
  return b.e / Math.max(1, b.p);
}

/**
 * Vaikeimmat kohdat: enintään `count` ei-päällekkäistä aluetta, kukin 1–`span` tahtia.
 * Palauttaa [{ from, to, score }] (tahdit nollasta, to mukaan luettuna) vaikeimmasta alkaen.
 */
export function hardestRanges(stat, nBars, count = 3, span = 2) {
  const d = [];
  for (let i = 0; i < nBars; i++) d.push(difficulty(stat, i));
  const used = new Array(nBars).fill(false);
  const out = [];
  while (out.length < count) {
    let best = null;
    for (let i = 0; i < nBars; i++) {
      for (let len = 1; len <= span && i + len <= nBars; len++) {
        let s = 0, free = true;
        for (let j = i; j < i + len; j++) { s += d[j]; if (used[j]) free = false; }
        if (!free || d[i] === 0 || d[i + len - 1] === 0) continue;
        // pidempi alue vain jos se tuo lisää vaikeutta
        const score = s / Math.sqrt(len);
        if (!best || score > best.score + 1e-9) best = { from: i, to: i + len - 1, score };
      }
    }
    if (!best) break;
    for (let j = best.from; j <= best.to; j++) used[j] = true;
    out.push(best);
  }
  return out;
}

/** Vanhenna tilastoa, jotta korjaantuneet kohdat eivät jää listalle ikuisesti. */
export function decay(stat, factor = 0.8) {
  for (const k in stat.bars) {
    const b = stat.bars[k];
    b.e *= factor;
    b.p *= factor;
    if (b.e < 0.05 && b.p < 0.5) delete stat.bars[k];
  }
}
