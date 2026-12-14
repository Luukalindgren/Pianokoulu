// Nuottikuvan piirto canvasille: nuotinpäät, varret, liput, palkit, pisteet, tauot,
// etumerkit ja sävellajin etumerkit. Asettelun tekee js/notation.js.
import * as G from './glyphs.js';
import { BOTTOM_DIA } from './music.js';
import { keySignatureLetters } from './notation.js';

const paths = new Map();
function path(g) {
  if (!paths.has(g)) paths.set(g, new Path2D(g.d));
  return paths.get(g);
}

/** Piirrä merkki: x,y pikseleinä, k = pikseliä per yksikkö (viivaväli = 10 yksikköä). */
function glyph(c, g, x, y, k, color) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = color;
  c.fill(path(g));
  c.restore();
}

const ACC = { 1: G.accidentalSharp, '-1': G.accidentalFlat, 0: G.accidentalNatural };
const REST = { 1: G.restWhole, 2: G.restHalf, 4: G.restQuarter, 8: G.rest8th, 16: G.rest16th };
const HEAD_W = G.noteheadBlack.w;
const STEM = 35; // varren pituus yksikköinä (3,5 viivaväliä)

// Sävellajin etumerkkien paikat G-avaimella (oktaavi, kirjain); F-avaimella kaksi oktaavia alempana.
const SHARP_OCT = { 3: 5, 0: 5, 4: 5, 1: 5, 5: 4, 2: 5, 6: 4 };
const FLAT_OCT = { 6: 4, 2: 5, 5: 4, 1: 5, 4: 4, 0: 5, 3: 4 };

/** Sävellajin etumerkkien leveys yksikköinä. */
export const keySigWidth = (sf) => Math.abs(sf) * 9 + (sf ? 4 : 0);

/** Piirrä sävellajin etumerkit avaimen perään. ctx: { Y, BOT, k, staves (oletus molemmat) } */
export function drawKeySignature(c, sf, x0, { Y, BOT, k, staves = ['G', 'F'] }, color) {
  const letters = keySignatureLetters(sf);
  const g = sf > 0 ? G.accidentalSharp : G.accidentalFlat;
  for (const staff of staves) {
    letters.forEach((letter, i) => {
      const oct = (sf > 0 ? SHARP_OCT : FLAT_OCT)[letter] - (staff === 'F' ? 2 : 0);
      const d = oct * 7 + letter - BOTTOM_DIA[staff];
      glyph(c, g, x0 + i * 9 * k, Y(BOT[staff] - d * 5), k, color);
    });
  }
}

/**
 * Piirrä yhden viivaston tapahtumat.
 * ctx: { Y, BOT, k, xOf, colorOf(note), ink, names, staff, xMin, xMax, fingers, fingerTop (sormitusten ylin sallittu y) }
 */
export function drawEvents(c, events, ctx) {
  const { Y, BOT, k, xOf, staff, ink } = ctx;
  const bot = BOT[staff];
  const yOfDia = (dia) => Y(bot - (dia - BOTTOM_DIA[staff]) * 5);
  const beams = new Map();

  for (const e of events) {
    const x = e.wholeBar ? (xOf(e.t) + xOf(e.tEnd)) / 2 - (G.restWhole.w * k) / 2 : xOf(e.t);
    if (x < ctx.xMin - 40 * k || x > ctx.xMax + 20 * k) { if (e.beam) collect(beams, e, null); continue; }

    if (e.type === 'rest') {
      const yy = e.value === 1 ? Y(bot - 30) : Y(bot - 20);
      glyph(c, REST[e.value], x - 2 * k, yy, k, ctx.restColor);
      continue;
    }

    const head = e.value === 1 ? G.noteheadWhole : e.value === 2 ? G.noteheadHalf : G.noteheadBlack;
    const hw = head.w * k;
    const dias = e.notes.map((n) => n.dia).sort((a, b) => a - b);
    const lo = dias[0], hi = dias[dias.length - 1];

    // apuviivat
    c.strokeStyle = ink;
    c.lineWidth = Math.max(1, 1.1 * k);
    const bd = BOTTOM_DIA[staff];
    for (let s = bd - 2; s >= lo; s -= 2) line(c, x - 4 * k, Y(bot - (s - bd) * 5), x + hw + 4 * k, Y(bot - (s - bd) * 5));
    for (let s = bd + 10; s <= hi; s += 2) line(c, x - 4 * k, Y(bot - (s - bd) * 5), x + hw + 4 * k, Y(bot - (s - bd) * 5));

    // nuotinpäät; vierekkäiset askeleet (sekunti) siirretään varren toiselle puolelle
    const sorted = e.notes.slice().sort((a, b) => a.dia - b.dia);
    let prev = null, accShift = 0;
    for (const n of (e.stemUp ? sorted : sorted.slice().reverse())) {
      let hx = x;
      if (prev && Math.abs(prev.dia - n.dia) === 1 && !prev._shifted && e.value !== 1) {
        hx = e.stemUp ? x + hw - 1 * k : x - hw + 1 * k;
        n._shifted = true;
      }
      prev = n;
      const y = yOfDia(n.dia);
      const col = ctx.colorOf(n);
      glyph(c, head, hx, y, k, col);
      if (n.showAcc) {
        const g = ACC[n.acc];
        glyph(c, g, x - (g.w + 3) * k - accShift, y, k, col);
        accShift = accShift ? 0 : (g.w + 2) * k; // porrastus päällekkäisille merkeille
      }
      if (e.dots) {
        const onLine = (n.dia - BOTTOM_DIA[staff]) % 2 === 0;
        c.fillStyle = col;
        c.beginPath();
        c.arc(x + hw + 4 * k, y - (onLine ? 5 * k : 0), 1.6 * k, 0, Math.PI * 2);
        c.fill();
      }
      if (ctx.names) {
        c.fillStyle = col;
        c.font = `600 ${8 * k}px -apple-system, sans-serif`;
        c.textAlign = 'center';
        c.fillText(n.name, hx + hw / 2, e.stemUp ? y + 14 * k : y - 9 * k);
        c.textAlign = 'left';
      }
      delete n._shifted;
    }

    const yLo = yOfDia(lo), yHi = yOfDia(hi);
    if (ctx.fingers) drawFingers(c, e, x + hw / 2, yLo, yHi, ctx);
    if (e.value === 1) continue;
    const stemX = e.stemUp ? x + hw - 0.6 * k : x + 0.6 * k;
    const stem = { x: stemX, from: e.stemUp ? yLo : yHi, tip: e.stemUp ? yHi - STEM * k : yLo + STEM * k, up: e.stemUp, value: e.value, color: ctx.colorOf(e.notes[0]) };
    if (e.beam) { collect(beams, e, stem); continue; }
    c.strokeStyle = stem.color;
    c.lineWidth = Math.max(1, 1.2 * k);
    line(c, stem.x, stem.from, stem.x, stem.tip);
    if (e.value >= 8) {
      const g = e.value === 8 ? (e.stemUp ? G.flag8thUp : G.flag8thDown) : (e.stemUp ? G.flag16thUp : G.flag16thDown);
      glyph(c, g, stem.x - 0.6 * k, stem.tip, k, stem.color);
    }
  }

  // palkit
  for (const group of beams.values()) {
    const stems = group.filter(Boolean);
    if (stems.length < 2) {
      for (const s of stems) { c.strokeStyle = s.color; c.lineWidth = Math.max(1, 1.2 * k); line(c, s.x, s.from, s.x, s.tip); }
      continue;
    }
    const up = stems[0].up;
    const tip = up ? Math.min(...stems.map((s) => s.tip)) : Math.max(...stems.map((s) => s.tip));
    c.lineWidth = Math.max(1, 1.2 * k);
    for (const s of stems) { c.strokeStyle = s.color; line(c, s.x, s.from, s.x, tip); }
    c.fillStyle = stems[0].color;
    const bh = 4.5 * k, dir = up ? 1 : -1;
    const x0 = stems[0].x - 0.6 * k, x1 = stems[stems.length - 1].x + 0.6 * k;
    c.fillRect(x0, up ? tip : tip - bh, x1 - x0, bh);
    // toinen palkki kuudestoistaosille
    for (let i = 0; i < stems.length; i++) {
      if (stems[i].value < 16) continue;
      const y2 = tip + dir * 7.5 * k;
      const yTop = up ? y2 : y2 - bh;
      if (i + 1 < stems.length && stems[i + 1].value >= 16) c.fillRect(stems[i].x - 0.6 * k, yTop, stems[i + 1].x - stems[i].x + 1.2 * k, bh);
      else if (!(i > 0 && stems[i - 1].value >= 16)) {
        const len = 8 * k;
        const xa = i + 1 < stems.length ? stems[i].x : stems[i].x - len;
        c.fillRect(xa - 0.6 * k, yTop, len + 1.2 * k, bh);
      }
    }
  }
}

/** Sormitusnumerot: G-avaimella nuottien yläpuolelle, F-avaimella alapuolelle. */
function drawFingers(c, e, cx, yLo, yHi, { k, staff, Y, BOT, colorOf, fingerTop = -Infinity }) {
  const fs = e.notes.filter((n) => n.ref && n.ref.finger).sort((a, b) => b.dia - a.dia);
  if (!fs.length) return;
  const above = staff === 'G';
  const stemOut = e.value !== 1 && (above ? e.stemUp : !e.stemUp);
  let y = above
    ? Math.min(yHi - (stemOut ? 38 : 10) * k, Y(BOT[staff] - 47))
    : Math.max(yLo + (stemOut ? 44 : 16) * k, Y(BOT[staff] + 12));
  // sointumerkkirivi yläpuolella: ylin numero ei saa nousta sen päälle
  if (above) y = Math.max(y, fingerTop + (fs.length - 1) * 10 * k);
  c.font = `700 ${9 * k}px -apple-system, sans-serif`;
  c.textAlign = 'center';
  const list = above ? fs.slice().reverse() : fs; // ylin numero ylimmälle nuotille
  for (const n of list) {
    c.fillStyle = colorOf(n);
    c.fillText(String(n.ref.finger), cx, y);
    y += (above ? -10 : 10) * k;
  }
  c.textAlign = 'left';
}

function collect(beams, e, stem) {
  if (!beams.has(e.beam)) beams.set(e.beam, []);
  beams.get(e.beam).push(stem);
}

function line(c, x1, y1, x2, y2) {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}
