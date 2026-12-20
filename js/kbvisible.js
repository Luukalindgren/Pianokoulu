// Näytön koskettimiston näkyvyys. Ei DOMia.
// Asetus: 'auto' = piilossa aina kun MIDI-laite on kytketty, 'show' = aina näkyvissä, 'hide' = aina piilossa.
// Harjoitusnäkymän pikanappi antaa tilapäisen ohituksen (true = piilossa), joka unohtuu,
// kun MIDI-laite kytketään tai irrotetaan tai asetusta muutetaan.

export const KB_MODES = { auto: 'Piilota, kun MIDI-laite on kytketty', show: 'Aina näkyvissä', hide: 'Aina piilossa' };

/** Onko koskettimisto piilossa? */
export function keyboardHidden({ pref = 'auto', connected = false, override = null } = {}) {
  if (override === true || override === false) return override;
  if (pref === 'hide') return true;
  if (pref === 'show') return false;
  return !!connected;
}
