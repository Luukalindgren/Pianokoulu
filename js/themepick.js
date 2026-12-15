// Teemavalinnan tulkinta (ilman DOMia, testattavissa Nodella).
// Tallennettu 'theme' on ilme ('pehmo' / 'classic'); vanhoissa tallennuksissa ja
// varmuuskopioissa se voi olla klassisen teeman tila 'light' / 'dark' / 'auto'.
// 'themeMode' on tila 'light' / 'dark' / 'auto'.
const MODES = ['light', 'dark', 'auto'];

/**
 * @param {string|null} theme tallennettu ilme (tai vanha tila)
 * @param {string|null} mode tallennettu tila
 * @param {boolean} systemDark onko järjestelmä tummassa tilassa
 * @returns {{style: 'pehmo'|'classic', mode: string, dark: boolean, attr: string}}
 */
export function resolveTheme(theme, mode, systemDark) {
  let style = 'pehmo';
  let m = MODES.includes(mode) ? mode : null;
  if (theme === 'classic') { style = 'classic'; m = m || 'auto'; }
  else if (MODES.includes(theme)) { style = 'classic'; m = m || theme; }
  m = m || 'light';
  const dark = m === 'dark' || (m === 'auto' && !!systemDark);
  return { style, mode: m, dark, attr: style === 'pehmo' ? 'pehmo' : dark ? 'dark' : 'light' };
}
