// Teema: ilme ('pehmo' tai 'classic') ja tila ('light', 'dark' tai 'auto' = järjestelmän mukaan).
// Asettaa <html data-theme="..." data-mode="..."> ja antaa piirtokoodille värit CSS-muuttujista.
// data-theme on 'pehmo', tai klassisessa ilmeessä 'light' / 'dark' kuten ennenkin.
import * as store from './storage.js';
import { resolveTheme } from './themepick.js';

export { resolveTheme };

const listeners = new Set();
let saved = { theme: store.load('theme', null), mode: store.load('themeMode', null) };
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let cache = null;

function current() { return resolveTheme(saved.theme, saved.mode, !!(media && media.matches)); }

function apply() {
  const r = current();
  document.documentElement.dataset.theme = r.attr;
  document.documentElement.dataset.mode = r.dark ? 'dark' : 'light';
  cache = null;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = colors().bg;
  for (const fn of listeners) fn();
}

/** Valittu ilme: 'pehmo' tai 'classic'. */
export function getStyle() { return current().style; }
/** Valittu tila: 'light', 'dark' tai 'auto'. */
export function getMode() { return current().mode; }
export function setStyle(s) { const m = getMode(); saved = { theme: s, mode: m }; store.save('theme', s); store.save('themeMode', m); apply(); }
export function setMode(m) { const s = getStyle(); saved = { theme: s, mode: m }; store.save('theme', s); store.save('themeMode', m); apply(); }
export function onThemeChange(fn) { listeners.add(fn); }

/** Värit piirtämiseen (canvas ja SVG). */
export function colors() {
  if (cache) return cache;
  const s = getComputedStyle(document.documentElement);
  const v = (n) => s.getPropertyValue(n).trim();
  cache = {
    ink: v('--ink'), paper: v('--paper'), bg: v('--bg'), grey: v('--grey'), bar: v('--bar'),
    ok: v('--ok'), bad: v('--bad'), early: v('--early'), late: v('--late'), short: v('--short'), accent: v('--accent'), fallBg: v('--fall-bg'),
    R: v('--hand-r'), L: v('--hand-l'),
  };
  return cache;
}

if (media) {
  const onChange = () => { if (getMode() === 'auto') apply(); };
  if (media.addEventListener) media.addEventListener('change', onChange);
  else if (media.addListener) media.addListener(onChange);
}
apply();
