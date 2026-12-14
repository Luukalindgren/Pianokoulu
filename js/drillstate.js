// Nuotinlukutreenin säännöt ilman DOMia.

/** Oikeiden vastausten putki: kasvaa vain ensimmäisellä yrityksellä oikein menneistä, muuten nollautuu. */
export function nextStreak(streak, firstTry) {
  return firstTry ? (streak || 0) + 1 : 0;
}
