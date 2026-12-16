# Pianokoulun tallennusmuoto

Tämä dokumentti kuvaa, mitä Pianokoulu tallentaa laitteelle ja missä muodossa
varmuuskopio on. Tavoite on, että tiedot voi siirtää myöhemmin toiseen
toteutukseen (esim. Swift-sovellukseen) ilman, että harjoitushistoria katoaa.

Tiedot ovat kahdessa paikassa:

1. **localStorage**: asetukset, tilastot ja lokit. Kaikki avaimet alkavat
   `pianokoulu.`, ja arvo on aina JSON-merkkijono (`js/storage.js`).
2. **IndexedDB**: tietokanta `pianokoulu`, versio 1, säiliö `files`. Avain on
   oman kappaleen tunniste (`m-…`), arvo tuodun tiedoston sisältö
   `ArrayBuffer`ina (MIDI- tai MusicXML/MXL-tiedosto sellaisenaan, `js/db.js`).
   Samassa säiliössä ovat kappaleiden taustat (`js/backingview.js`, avaimet
   `js/backing.js`: `keys`), mille tahansa kappaletunnisteelle `<id>`:
   - `bk:<id>`: asetukset `{ source, offsets, backingVol, guideVol, guideMute,
     mutes, youtubeId, mp3Name, bandName }`. `source` = `mp3` / `band` /
     `youtube` / `none` tai `null` (valitaan automaattisesti: MP3, sitten bändi).
     `offsets` = `{ mp3?, band?, youtube? }` millisekunteina, lähteen aika =
     MIDI-aika + siirto / 1000; puuttuva siirto otetaan MIDIn metatiedosta.
     Voimakkuudet 0–1. `mutes` = `{ [bändi-MIDIn raita]: true }` (`null` =
     oletus, pianoraidat mykistetty).
   - `bk:<id>:mp3`: MP3-tiedosto `ArrayBuffer`ina.
   - `bk:<id>:band`: bändi-MIDI `ArrayBuffer`ina.

   Taustat eivät ole varmuuskopiossa (MP3:t ovat isoja). Kappaleen poisto
   poistaa myös sen taustat.

Päivämäärät ovat paikallista aikaa muodossa `YYYY-MM-DD` (`storage.today()`),
ellei toisin mainita.

## Varmuuskopio (JSON)

Varmuuskopio on yksi JSON-tiedosto, `pianokoulu-varmuuskopio-YYYY-MM-DD.json`.
Muodon tuottaa ja lukee `js/backup.js`.

### Versio 1 (nykyinen)

```json
{
  "format": "pianokoulu-varmuuskopio",
  "version": 1,
  "created": "2026-12-14T10:00:00.000Z",
  "storage": {
    "pianokoulu.level": "2",
    "pianokoulu.songs": "[{\"id\":\"m-abc\",\"title\":\"Oma\",\"added\":\"2026-12-01\"}]"
  },
  "files": {
    "m-abc": "TVRoZAAAAAYAAAABAeA…"
  }
}
```

| Kenttä | Tyyppi | Merkitys |
|---|---|---|
| `format` | merkkijono | Aina `pianokoulu-varmuuskopio`. |
| `version` | kokonaisluku | Muodon versio. |
| `created` | ISO 8601 -aikaleima (UTC) | Milloin varmuuskopio tehtiin. |
| `storage` | olio: avain → merkkijono | localStoragen avaimet etuliitteineen. Arvo on sama JSON-merkkijono kuin localStoragessa (ei jäsennetty). |
| `files` | olio: tunniste → base64 | Omat kappaletiedostot (IndexedDB) base64-koodattuina. |

### Versio 0 (vanha, ennen joulukuuta 2026)

Ei `version`-kenttää. localStorage-avaimet ovat suoraan juuressa ja
`files` on niiden rinnalla:

```json
{ "pianokoulu.level": "2", "files": { "m-abc": "TVRoZA…" } }
```

### Tuonti

- Puuttuva `version` tulkitaan versioksi 0.
- Uudempi versio kuin sovellus tuntee hylätään viestillä "tehty uudemmalla
  versiolla".
- Vain `pianokoulu.`-alkuiset avaimet palautetaan. Palautus kirjoittaa
  varmuuskopion avaimet olemassa olevien päälle eikä poista muita avaimia.
- Kun muotoa muutetaan, kasvata `BACKUP_VERSION`ia ja lisää muunnos
  `parseBackup`iin, jotta vanhat varmuuskopiot toimivat edelleen. Lisää
  esimerkkitiedosto `tests/fixtures/varmuuskopio-vN.json`.

## Kappaletunnisteet

| Muoto | Merkitys |
|---|---|
| `b-…` | Sisäänrakennettu harjoituskappale (`js/songs.js`). |
| `k-…` | Klassikko (`js/classics-data.js`). |
| `m-…` | Käyttäjän tuoma MIDI- tai MusicXML-tiedosto. |
| `t:…` | Generoitu tekniikkaharjoitus (`js/technique.js`). |
| `c:…` | Generoitu sointuharjoitus (`js/accomp.js`). |

## localStorage-avaimet

Taulukossa avaimet ilman `pianokoulu.`-etuliitettä. "Oletus" on arvo, jota
käytetään, kun avainta ei ole.

### Kappaleet

| Avain | Tyyppi | Merkitys |
|---|---|---|
| `songs` | `[{ id, title, added, kind?, hands?, data? }]` | Omat kappaleet uusin ensin. `kind: "xml"` = MusicXML. `hands`: osien kädet (`"R"`, `"L"`, `"S"` = molemmat, `"-"` = ei soiteta). `data`: vanha base64-tiedosto, siirretään IndexedDB:hen käynnistyksessä. |
| `classicHands` | `{ [id]: string[] }` | Klassikoiden osien käsivalinnat. |
| `fingers` | `{ [id]: { [nuotin indeksi]: 1–5 } }` | Omat sormitukset. Indeksi viittaa kappaleen nuottilistaan. |
| `songVersion` | `{ [id]: 1–3 }` | Valittu helpotettu versio (`js/simplify.js`), 0 = alkuperäinen (ei tallenneta). |
| `trouble` | `{ [id]: { bars: { [tahti]: { e, p } } } }` | Vaikeat kohdat: virheet `e` ja soittokerrat `p` tahdeittain, tahdit nollasta. |
| `songBest` | `{ ["id:tila"]: { acc, tempo, d } }` | Paras tulos kappaleelle tilassa `wait`/`tempo`. `acc` 0–100, `tempo` kerroin (1 = alkuperäinen). |
| `songLog` | `[{ id, title, mode, hands?, acc, tempo, d, part }]` | Läpisoitot, enintään 300 uusinta. `hands` = soitetut kädet `R`/`L`/`B` (puuttuu vanhoista). `part` = silmukan tahdit (`"3–6"`) tai `""`. |
| `review` | `{ songs: { [id]: { title, stage, due, last, learned } }, cursor: { d, n } }` | Ohjelmiston kertausaikataulu (`js/review.js`), `stage` indeksi väleihin 1, 3, 7, 14, 30, 60 pv. `cursor` kertoo, mihin asti `songLog` on käsitelty. |
| `lastSong` | merkkijono | Viimeksi avattu kappale. |

### Nuotinluku

| Avain | Tyyppi | Merkitys |
|---|---|---|
| `level` | kokonaisluku | Valittu taso (indeksi, viimeinen = oma taso). |
| `customLevel` | `{ clef, lo, hi, ledger, acc, sf }` | Oma taso, oletus `{ clef: "G", lo: 57, hi: 84, ledger: 2, acc: "none", sf: 0 }`. |
| `drillMode` | `play` / `name` / `time` / `chord` / `sight` | Nuotinluvun harjoitustapa. |
| `hintMode` | `off` / `landmark` / `auto` / `name` | Vihjeet. Vanha `hints` (totuusarvo) tulkitaan `name`/`off`. |
| `stats` | `{ [avain]: { t: number[], e } }` | Nuottikohtaiset tilastot. Avain esim. `G60`, `F43`, etumerkillisille `G61Cis`. `t` = viisi viimeisintä vastausaikaa sekunteina, `e` = virheet. |
| `drillBest` | `{ [taso]: pisteet }` | Paras 60 sekunnin aikahaaste tasoittain. |
| `drillStreak` | kokonaisluku | Pisin oikeiden nuottien putki ensimmäisellä yrityksellä. |
| `challengeLog` | `[{ d, level, score }]` | Aikahaasteet, enintään 200. |
| `chordKind` | `int` / `tri` | Intervallit vai kolmisoinnut. |

### Prima vista

| Avain | Tyyppi | Merkitys |
|---|---|---|
| `readLevel` | kokonaisluku | Valittu lukutaso. |
| `readOver` | `{ meter?, sf?, hands? }` | Käyttäjän ohitukset tason oletuksiin. |
| `readTempo` | kokonaisluku | Tempo prosentteina tason tempoista. |
| `readClick` | totuusarvo | Metronomi. |
| `sightLog` | `[{ d, lv, ok, len, score, test }]` | Tehtävät, enintään 200. |
| `readTests` | `[{ d, rating, level }]` | Lukutasotestit, enintään 100 (`js/readlevel.js`). |

### Rytmi, korva, tekniikka ja soinnut

| Avain | Tyyppi | Merkitys |
|---|---|---|
| `trainKind` | merkkijono | Valittu harjoitus (`rhythm`, `ear`, `tech`, `chords`). |
| `rhythmPattern`, `rhythmBpm`, `rhythmLatency` | luku | Rytmikuvio (indeksi), tempo, viiveen korjaus ms. |
| `rhythmBest` | `{ [kuvio]: { score, bpm } }` | Paras tulos kuvioittain. |
| `earLevel`, `earAnyOctave` | luku, totuusarvo | Korvakuulon taso ja oktaavin vapaus. |
| `earStats` | `{ [avain]: { ok, n } }` | Oikeat / kaikki. Avain on nuotin nimi, intervallin nimi, soinnun laatu tai `melodia, N nuottia`. |
| `techSel` | `{ type, mode, key, hands, octaves }` | Tekniikkaharjoituksen valinnat. |
| `chordProg`, `chordKey`, `chordCustom`, `chordBpm`, `chordPlay`, `chordPattern`, `chordHands` | | Sointumerkit-harjoituksen valinnat. |

### Harjoitusaika, suunnitelma ja saavutukset

| Avain | Tyyppi | Merkitys |
|---|---|---|
| `log` | `{ [päivä]: sekunteja }` | Harjoitusaika päivittäin. |
| `weekGoal` | `{ days, min }` | Viikkotavoite. |
| `badges` | `{ [merkki]: päivä }` | Ansaitut saavutukset (`js/achievements.js`). |
| `plan` | `[{ type, min, song? }]` | Harjoitussuunnitelma (`js/plan.js`). |
| `planRun` | `{ plan, i, before, since, done }` | Käynnissä oleva suunnitelma, ajat millisekunteina (`since` = `Date.now()` tai `null` tauolla). |
| `planDone` | `{ [päivä]: kertoja }` | Valmiit suunnitelmat. |
| `pathSkip` | `{ [oppitunti]: true }` | Ohitetut oppipolun tunnit. |

### Varmuuskopio

| Avain | Tyyppi | Merkitys |
|---|---|---|
| `backupLast` | päivä tai `null` | Viimeisin varmuuskopio. |
| `backupSnooze` | päivä tai `null` | Milloin muistutus kuitattiin "Myöhemmin". Muistutus näytetään, kun viimeisimmästä varmuuskopiosta, kuittauksesta tai ensimmäisestä harjoituspäivästä on 14 päivää. |

### Näkymä ja käyttöliittymä

| Avain | Tyyppi | Merkitys |
|---|---|---|
| `view` | merkkijono | Avoin välilehti. |
| `theme` | `auto` / `light` / `dark` | Teema. |
| `sound` | totuusarvo | Äänet päällä. |
| `songMode`, `songHands`, `songView`, `songZoom` | | Kappaleharjoittelun tila (`wait`/`tempo`/`listen`), kädet (`R`/`L`/`B`), näkymä (`staff`/`fall`) ja zoomaus (kerroin). |
| `songAccomp`, `songKeysHint`, `songNames`, `songMetro`, `songCountIn`, `songRhythm`, `songFingers`, `songDynamics`, `songAutoTempo`, `songChordSyms` | totuusarvo | Kappaleharjoittelun valinnat. |

## Testitapaukset datana

`tests/fixtures/*.json` sisältää DOM-vapaiden moduulien testitapauksia
muodossa syöte → odotettu tulos, jotta samat tapaukset voi ajaa myöhemmin
toisessa toteutuksessa. Node ajaa ne tiedostolla `tests/fixtures.test.js`.

```json
{
  "module": "js/music.js",
  "cases": [
    { "name": "H on englannin B", "fn": "name", "args": [71], "expect": "H" }
  ]
}
```

- `fn`: moduulin viety funktio, `args`: argumentit JSON-arvoina.
- Argumentti `{ "$bytes": "4d546864…" }` on heksana annettu tavujono
  (`ArrayBuffer`).
- Argumentti `{ "$call": "parseMidi", "args": […] }` on toisen saman moduulin
  funktion tulos.
- `expect`: odotettu tulos. Luvut verrataan toleranssilla 1e-6.
- `"match": "subset"`: vain `expect`issä mainitut kentät tarkistetaan
  (taulukoista kaikki alkiot, olioista vain mainitut avaimet).
- `"throws": "osa viestistä"` odotetun tuloksen sijaan: funktion pitää heittää
  virhe, jonka viesti sisältää tekstin.
