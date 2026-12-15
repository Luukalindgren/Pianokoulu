// Teema: 'pehmo' (oletus), tai klassinen 'auto' (järjestelmän mukaan), 'light' tai 'dark'.
// Asettaa <html data-theme="..."> ja antaa piirtokoodille värit CSS-muuttujista.
import * as store from './storage.js';

export const DEFAULT_THEME = 'pehmo';
const listeners = new Set();
let choice = store.load('theme', DEFAULT_THEME);
let cache = null;
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

function effective() {
  if (choice === 'auto') return media && media.matches ? 'dark' : 'light';
  return choice;
}

function apply() {
  document.documentElement.dataset.theme = effective();
  cache = null;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = colors().bg;
  for (const fn of listeners) fn();
}

export function getTheme() { return choice; }
export function setTheme(t) { choice = t; store.save('theme', t); apply(); }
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
  const onChange = () => { if (choice === 'auto') apply(); };
  if (media.addEventListener) media.addEventListener('change', onChange);
  else if (media.addListener) media.addListener(onChange);
}
apply();
