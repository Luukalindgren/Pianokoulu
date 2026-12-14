# Ohjeet Claudelle

- Kieli: suomi (koodikommentit, issuet, PR:t, käyttöliittymä).
- `main` on suojattu: kaikki muutokset haarassa ja PR:n kautta, ei suoria pusheja mainiin. GitHub Pages julkaisee mainin (luukalindgren.github.io/Pianokoulu/).
- Clauden PR:t saa yhdistää mainiin heti kun ne ovat valmiita ja CI on vihreä.
- Kehitysideat ovat GitHub Issueissa. Uusi idea → issue labelilla **Ehdotus**, ja kuvaukseen lyhyt selitys mitä idea tarkoittaa ja mitä muutoksia se vaatii. Luuka vaihtaa labelin:
  - **Hyväksytty** → saa toteuttaa (PR, joka sulkee issuen: `Closes #n`).
  - **Tutki lisää** → tutki/suunnittele ja kirjaa löydökset issueen, älä toteuta vielä.
  - Poistettu issue → ei tehdä.
- Ei build-vaihetta: pelkät ES-moduulit. Testaa paikallisesti `python3 -m http.server`.
- Ennen PR:ää: `npm test`, `npm run check` (päivittää `dist/pianokoulu.html`, lisää se PR:ään) ja `npm run test:browser`. Lisää testit uudelle logiikalle; DOM-riippumaton logiikka omiin moduuleihin, jotta sitä voi testata Nodella.
- Suomalaiset nuottinimet: H = englannin B, B = B♭, ylennykset Cis, Dis, Fis, Gis.
- Nuottiavaimet piirretään SVG-polkuina (`js/clefs.js`), ei Unicode-merkkeinä (iOS).
