// MIDIWeb Browserin koko näytön tilassa iOS ei kerro turva-alueita (env(safe-area-inset-*) = 0),
// vaikka Dynamic Island / lovi peittää yläreunan ja kotipalkki alareunan. Arvataan ne silloin.
export function safeAreaFallback(win = window) {
  const nav = win.navigator;
  const iphone = /iPhone|iPod/.test(nav.userAgent);
  const doc = win.document.documentElement;
  const probe = win.document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  win.document.body.appendChild(probe);
  const cs = win.getComputedStyle(probe);
  const envTop = parseFloat(cs.paddingTop) || 0;
  const envBottom = parseFloat(cs.paddingBottom) || 0;
  probe.remove();
  const { top, bottom } = fallbackInsets({
    iphone, envTop, envBottom,
    innerHeight: win.innerHeight, innerWidth: win.innerWidth,
    screenHeight: win.screen.height, screenWidth: win.screen.width,
  });
  doc.style.setProperty('--top-fallback', top + 'px');
  doc.style.setProperty('--bottom-fallback', bottom + 'px');
}

/** Puhdas laskenta (testattavissa Nodella). */
export function fallbackInsets({ iphone, envTop, envBottom, innerHeight, innerWidth, screenHeight, screenWidth }) {
  const portrait = innerHeight >= innerWidth;
  const long = Math.max(screenHeight, screenWidth);
  // Koko näytön tila: sivu on yhtä korkea kuin ruutu. Lovelliset iPhonet ovat vähintään 812 pt korkeita.
  const fullscreen = portrait && innerHeight >= long - 4;
  if (!iphone || !fullscreen || long < 812) return { top: 0, bottom: 0 };
  return { top: envTop > 0 ? 0 : 54, bottom: envBottom > 0 ? 0 : 20 };
}
