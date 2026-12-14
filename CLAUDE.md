# Ohjeet Claudelle

- Kieli: suomi (koodikommentit, issuet, PR:t, käyttöliittymä).
- `main` on suojattu: kaikki muutokset haarassa ja PR:n kautta, ei suoria pusheja mainiin. GitHub Pages julkaisee mainin (luukalindgren.github.io/Pianokoulu/).
- Kehitysideat ovat GitHub Issueissa. Uusi idea → issue labelilla **Ehdotus**. Luuka vaihtaa labelin:
  - **Hyväksytty** → saa toteuttaa (PR, joka sulkee issuen: `Closes #n`).
  - **Tutki lisää** → tutki/suunnittele ja kirjaa löydökset issueen, älä toteuta vielä.
  - Poistettu issue → ei tehdä.
- Ei build-vaihetta: pelkät ES-moduulit. Testaa paikallisesti `python3 -m http.server`. Yksitiedostoversio: `node tools/build-single.mjs` (päivitä `dist/` PR:ssä, jos JS/CSS muuttuu).
- Suomalaiset nuottinimet: H = englannin B, B = B♭, ylennykset Cis, Dis, Fis, Gis.
- Nuottiavaimet piirretään SVG-polkuina (`js/clefs.js`), ei Unicode-merkkeinä (iOS).
