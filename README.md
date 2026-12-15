# Pianokoulu

Selaimessa toimiva harjoitussivu pianonsoiton opetteluun: nuotinlukua ja kappaleiden harjoittelua digipianolla Web MIDI:n kautta. Tehty käytettäväksi iPadilla/iPhonella **MIDIWeb Browser** -sovelluksessa, mutta toimii myös tietokoneen Chromessa ja Edgessä.

## Mitä sivulla voi tehdä

**Harjoitusnäkymä**: Nuotinluvussa ja Rytmi & korva -välilehdellä valitaan ensin tapa, taso ja asetukset, ja *Aloita harjoitus* avaa harjoituksen omaan näkymäänsä. Siinä ei ole välilehtiä eikä sivupaneeleita, ja koskettimisto on ruudun alareunassa omalla rivillään. Kappaleen harjoittelu avautuu aina tähän näkymään. *Lopeta* palaa valikkoon.

**Nuotinluku**, kuusi tasoa (G-avain viisi nuottia → koko viivasto → apuviivat → F-avain → molemmat avaimet):

- **Soita**: viivastolla näkyy yksi nuotti, soita se. Väärä kosketin näytetään punaisena viivastolla, ja sivu jää odottamaan oikeaa.
- **Nimeä**: valitse nuotin nimi (C D E F G A H). Toimii ilman pianoa.
- **Aikahaaste**: montako nuottia ehdit soittaa 60 sekunnissa. Ennätys tallentuu tasoittain.
- **Soinnut**: intervallit (sekunnista oktaaviin) tai C-duurin perussoinnut viivastolla. Soita sävelet yhtä aikaa tai yksi kerrallaan, tai valitse nimi napeista.
- **Prima vista**: lyhyt satunnainen melodia tason nuottialueelta, joka soitetaan kerran läpi pysähtymättä. Lopuksi näet oikeiden määrän, keston ja pisimmän tauon.
- Hitaimmat nuotit -lista, ja hitaat nuotit tulevat vastaan useammin.

**Kappaleet**:

- Valmiina muutama harjoituskappale ja 15 **klassikkoa** (mm. Für Elise, Bachin C-duuripreludi, Petzoldin menuetit, Schumannin Melodia, Satien Gymnopédie, Mozartin Sonata facile). Klassikot on tehty Mutopia Projectin vapaista nuotinnoksista, lähteet ja lisenssit: [songs/klassikot/LÄHTEET.md](songs/klassikot/L%C3%84HTEET.md). Voit myös **tuoda omia MIDI-tiedostoja** (.mid) tai **MusicXML-nuotteja** (.musicxml, .mxl, esim. MuseScoresta). Ne tallentuvat selaimeen. MusicXML:stä tulevat oikeat nuottiarvot, tahdit ja tempo; toistomerkit soitetaan kertaalleen läpi.
- **Odota**: kappale etenee ja pysähtyy jokaiseen nuottiin tai sointuun, kunnes soitat sen.
- **Tempo**: kappale etenee valitulla tempolla (25–150 %), osumat ja ohitukset lasketaan. Alussa tahdin esilaskenta.
- **Kuuntele**: sivu soittaa kappaleen ja näyttää koskettimet.
- Näkymänä nuotit isolla nuottiviivastolla tai putoavat nuotit koskettimiston yllä. Nuottikuvassa on oikeat nuottiarvot, tauot, palkit ja etumerkit; sävellaji luetaan tiedostosta tai päätellään nuoteista.
- Oikea, vasen tai molemmat kädet, toinen käsi voi soida taustalla. Tahtivälin toisto (silmukka), metronomi.
- Raidat voi jakaa käsille itse, jos automaattinen jako menee väärin.

**Rytmi & korva**:

- **Rytmi**: valitse rytmikuvio ja tempo, kuuntele kuvio ja taputa se metronomia vastaan (mikä tahansa kosketin, välilyönti tai ruudun taputusalue). Jokaisesta iskusta näkyy, montako millisekuntia olit edellä tai jäljessä, ja lopuksi pisteet ja keskimääräinen heitto. Viiveen korjaus esim. Bluetooth-kuulokkeille.
- **Korvakuulo**: sivu soittaa nuotin tai kaksi nuottia peräkkäin (intervalli), ja soitat sen pianolla. Kuusi tasoa viidestä nuotista kaikkiin intervalleihin, heikoimmat nuotit ja välit tilastoituvat.

**Päivän ohjelma**: muokattava harjoitusohjelma (oletuksena 5 min nuotinlukua, 10 min kappaletta ja 2 min aikahaaste). Sivu vie vaiheet läpi ajastimen kanssa, ajastinpalkki kulkee mukana välilehdeltä toiselle ja soi, kun on aika siirtyä seuraavaan.

**Edistyminen**: harjoitusminuutit 14 päivältä, päiväputki, tasojen ennätykset ja viimeksi soitetut kappaleet. Varmuuskopio JSON-tiedostona (iOS:llä jakovalikon kautta esim. Tiedostot-sovellukseen) ja muistutus, jos edellisestä on yli kaksi viikkoa. Sivu pyytää selaimelta pysyvän tallennuksen.

## Käyttö MIDIWeb Browserissa

1. Kytke piano iPadiin (USB-kaapeli ja sovitin tai Bluetooth MIDI).
2. Avaa MIDIWeb Browser ja kirjoita osoitteeksi sivun GitHub Pages -osoite, esim. `https://<käyttäjä>.github.io/pianokoulu/`.
3. Yläkulman pallo muuttuu vihreäksi, kun piano löytyy.

## Julkaisu GitHub Pagesiin

1. Repon asetukset → **Pages** → Source: *Deploy from a branch*, Branch: `main`, kansio `/ (root)`.
2. Sivu on muutaman minuutin päästä osoitteessa `https://<käyttäjä>.github.io/<repo>/`.

Ilmaisella GitHub-tilillä Pages toimii vain julkisessa repossa.

## Kehitys

Ei build-vaihetta: pelkkää HTML:ää, CSS:ää ja JavaScript-moduuleja. Paikallisesti testaus vaatii palvelimen, koska moduulit eivät lataudu `file://`-osoitteesta:

```
python3 -m http.server 8000
# avaa http://localhost:8000
```

Tietokoneella näppäimet `A S D F G H J K` soittavat valkoiset koskettimet ja `W E T Y U` mustat. `Z`/`X` vaihtaa oktaavia.

### Testit

```
npm install
npm test              # yksikkötestit (Node)
npm run check         # moduulit kääntyvät ja dist/ on ajan tasalla
npm run test:browser  # savutesti Chromella
```

GitHub Actions ajaa kaikki kolme jokaisessa PR:ssä.

`tests/fixtures/*.json` sisältää testitapauksia datana (syöte → odotettu tulos), jotta ne voi ajaa myöhemmin myös muussa toteutuksessa. Tallennettujen tietojen ja varmuuskopion muoto on kuvattu tiedostossa `docs/tallennusmuoto.md`.

### Yhden tiedoston versio

`npm run build` tekee tiedoston `dist/pianokoulu.html`, joka toimii ilman palvelinta.

### Tiedostot

| Tiedosto | Sisältö |
| --- | --- |
| `index.html` | Sivun rakenne |
| `css/style.css` | Tyylit |
| `js/app.js` | Välilehdet, harjoitusaika, edistymisnäkymä |
| `js/plan.js` | Päivän ohjelman vaiheet ja ajastin |
| `js/planview.js` | Ohjelma-välilehti ja ajastinpalkki |
| `js/drill.js` | Nuotinlukutreeni |
| `js/trainers.js` | Rytmi- ja korvakuulotreenin näkymä |
| `js/rhythm.js` | Rytmikuviot ja iskujen ajoituksen vertailu |
| `js/ear.js` | Korvakuulotreenin tasot ja kysymykset |
| `js/practice.js` | Kappaleharjoittelu ja sen piirto |
| `js/notation.js` | Sävellaji, nuottien kirjoitusasu ja rytmin asettelu |
| `js/notedraw.js` | Nuottikuvan piirto |
| `js/glyphs.js` | Nuottimerkit (Bravura) |
| `js/theme.js`, `js/themepick.js` | Ilme (Pehmo tai klassinen) ja vaalea/tumma tila; Pehmon tumma tila on Ilta |
| `fonts/` | Pehmo-teeman fontit Baloo 2 ja Nunito (SIL OFL, lisenssit samassa kansiossa) |
| `js/db.js` | IndexedDB-tallennus MIDI-tiedostoille |
| `js/backup.js` | Varmuuskopion muoto, versiot ja muistutus |
| `js/songs.js` | Valmiit kappaleet ja kirjasto |
| `js/midifile.js` | MIDI-tiedostojen lukija |
| `js/musicxml.js` | MusicXML-lukija (.musicxml, .xml, .mxl) |
| `js/input.js` | Web MIDI, tietokoneen näppäimet |
| `js/keyboard.js` | Ruudun koskettimisto |
| `js/audio.js` | Pianoääni ruudun koskettimille ja säestykselle (näytteet, varalla syntetisaattori) |
| `js/samples.js` | Pianonäytteiden valinta ja toistonopeus |
| `audio/piano/` | Pianonäytteet (ladataan kerran selaimen välimuistiin) |
| `js/music.js` | Nuottiapurit (suomalaiset nimet: H = englannin B, B = B♭) |
| `js/clefs.js` | Nuottiavaimet SVG-polkuina |
| `CLAUDE.md` | Työtavat (PR:t, issuet ja labelit) |

Nuottiavainten muodot ovat Bravura-fontista (Steinberg, SIL Open Font License 1.1).

Pianoääni on Salamander Grand Piano -näytteistä (Alexander Holm, CC BY 3.0), katso `audio/piano/LUEMINUT.md`.

## Lisenssi

MIT, katso `LICENSE`.
