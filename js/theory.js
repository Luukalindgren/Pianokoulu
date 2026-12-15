// Teoriasivun sisältö (ei DOM:ia): termit ja symbolit aloittelijalle, havainnekuvien kuvaukset
// ja tieto siitä, mitkä termit liittyvät mihinkin harjoitukseen. Piirto: js/theoryview.js.
//
// Kuvat (fig) ovat olioita:
//   { staff: 'merkkijono', clef: 'G'|'F', sf, time: '3/4', labels: [...], names: true }
//     Merkkijono on tilalla erotettuja tapahtumia: "C4+E4+G4:1" (sointu, kokonuotti),
//     "D4:4." (pisteellinen neljäsosa), "r:2" (puolitauko), "|" (tahtiviiva),
//     "[C4:8 G4:8]" (palkki). Nuottinimet suomalaisittain C D E F G A H, etumerkki # (ylennys),
//     b (alennus) tai n (palautus): "F#4" = Fis4, "Hb4" = B4. Kesto 1, 2, 4, 8 tai 16, oletus 1.
//   { keys: [alin, ylin], marks: [midi...], names: true, markNames: true }
//     Koskettimisto MIDI-numeroilla (C4 = 60); marks merkitään väreillä.
//   sym: lyhyt merkintä (esim. 'mf' tai 'C7'), joka näytetään termin vieressä isolla.

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11 };

/** Jäsennä nuotti, esim. "C4", "F#4", "Hb3". Palauttaa { letter, acc, oct, midi, dia }. */
export function parseNote(s) {
  const m = /^([CDEFGAH])(#|b|n)?(-?\d)$/.exec(s);
  if (!m) throw new Error('Tuntematon nuotti: ' + s);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : m[2] === 'n' ? 0 : null; // null = ei merkkiä
  const oct = parseInt(m[3], 10);
  return { letter: m[1], acc, oct, midi: (oct + 1) * 12 + BASE[m[1]] + (acc || 0), dia: oct * 7 + LETTERS.indexOf(m[1]) };
}

/** Nuotin suomalainen nimi kirjoitusasun mukaan: Fis, Es, As, B (= H alennettuna). */
export function finnishName({ letter, acc }) {
  if (acc === 1) return letter + 'is';
  if (acc === -1) return letter === 'H' ? 'B' : letter === 'E' || letter === 'A' ? letter + 's' : letter + 'es';
  return letter;
}

/** Jäsennä kuvan nuottimerkkijono tapahtumiksi. */
export function parseStaff(str) {
  const out = [];
  let beam = 0, inBeam = false;
  for (let tok of str.trim().split(/\s+/)) {
    if (tok === '|') { out.push({ type: 'bar' }); continue; }
    let start = false, end = false;
    if (tok.startsWith('[')) { start = true; tok = tok.slice(1); }
    if (tok.endsWith(']')) { end = true; tok = tok.slice(0, -1); }
    if (start) { beam++; inBeam = true; }
    const [head, durRaw = '1'] = tok.split(':');
    const dot = durRaw.endsWith('.');
    const value = parseInt(durRaw, 10);
    if (![1, 2, 4, 8, 16].includes(value)) throw new Error('Tuntematon kesto: ' + tok);
    if (head === 'r') out.push({ type: 'rest', value, dot });
    else out.push({ type: 'note', notes: head.split('+').map(parseNote), value, dot, beam: inBeam ? beam : 0 });
    if (end) inBeam = false;
  }
  return out;
}

/** Tapahtuman kesto neljäsosina (pisteellinen = 1,5-kertainen). */
export const beatsOf = (ev) => (4 / ev.value) * (ev.dot ? 1.5 : 1);

// ---------------------------------------------------------------------------
// Sisältö
// ---------------------------------------------------------------------------

export const SECTIONS = [
  {
    id: 'koskettimet',
    title: 'Koskettimet ja sävelten nimet',
    items: [
      {
        id: 'savelnimet', term: 'Sävelten nimet',
        short: 'Valkoiset koskettimet ovat C, D, E, F, G, A ja H, ja sama sarja toistuu koko koskettimiston matkalta.',
        text: 'C on aina kahden mustan koskettimen ryhmän vasemmalla puolella, ja siitä eteenpäin nimet kulkevat aakkosjärjestyksessä A:han asti, jonka jälkeen tulee H. Suomessa H on se sävel, jota englanniksi kutsutaan B:ksi. Kun H:sta jatketaan, alkaa taas C.',
        fig: [{ keys: [60, 72], names: true }],
      },
      {
        id: 'mustat', term: 'Mustat koskettimet',
        short: 'Musta kosketin saa nimensä viereisestä valkoisesta: ylöspäin lisätään -is (Cis), alaspäin -es tai -s (Des, Es).',
        text: 'Mustat koskettimet ovat kahden ja kolmen ryhminä. Sama musta kosketin voi olla nimeltään Cis (C:stä ylöspäin) tai Des (D:stä alaspäin): kumpaa nimeä käytetään, riippuu sävellajista. Poikkeuksia: E:n alennus on Es, A:n As ja H:n alennus on B.',
        fig: [{ keys: [60, 72], marks: [61, 63, 66, 68, 70], markNames: ['Cis', 'Dis', 'Fis', 'Gis', 'Ais'] }],
      },
      {
        id: 'puolisavel', term: 'Puolisävelaskel ja kokosävelaskel',
        short: 'Puolisävelaskel on matka viereiseen koskettimeen (mustat mukaan lukien). Kokosävelaskel on kaksi puolisävelaskelta.',
        text: 'Puolisävelaskel on pienin askel pianossa. Useimpien valkoisten koskettimien välissä on musta, joten valkoiselta seuraavalle valkoiselle on yleensä kokosävelaskel (esimerkiksi C–D). E–F ja H–C ovat puolisävelaskelia, koska niiden välissä ei ole mustaa kosketinta. Intervallien ja sointujen koko lasketaan usein puolisävelaskelina.',
        fig: [{ keys: [60, 72], marks: [64, 65], markNames: ['E', 'F'] }],
      },
      {
        id: 'oktaavi-kc', term: 'Oktaavialat ja keski-C',
        short: 'Keski-C (C4) on suunnilleen pianon keskellä. Numero kertoo oktaavialan: C4:n yläpuolella on C5, alapuolella C3.',
        text: 'Samannimiset sävelet toistuvat 12 puolisävelaskeleen välein. Oktaavialat numeroidaan C:stä alkaen, joten C4, D4, E4 … H4 ovat samassa alassa ja seuraava C on C5. Keski-C on G-avaimen alapuolella ja F-avaimen yläpuolella omalla apuviivallaan, ja sovelluksessa sen tunnistaa nimestä keski-C (C4).',
        fig: [{ keys: [48, 84], marks: [48, 60, 72, 84], markNames: ['C3', 'C4', 'C5', 'C6'] }],
      },
    ],
  },
  {
    id: 'viivasto',
    title: 'Nuottiviivasto ja avaimet',
    items: [
      {
        id: 'viivasto', term: 'Viivasto',
        short: 'Viisi vaakaviivaa, joiden viivoille ja väleihin nuotit kirjoitetaan. Mitä ylempänä nuotti on, sitä korkeampi sävel.',
        text: 'Viivat lasketaan alhaalta ylöspäin: alin viiva on 1. viiva. Viivalta viereiseen väliin on aina yksi sävelaskel (esimerkiksi E:stä F:ään), ja viivalta seuraavalle viivalle kaksi askelta. Kun opit muutaman tukikohdan, muut nuotit voi laskea niistä.',
        fig: [{ staff: 'E4:4 F4:4 G4:4 A4:4 H4:4 C5:4 D5:4 E5:4 F5:4', names: true }],
      },
      {
        id: 'g-avain', term: 'G-avain', sym: 'G',
        short: 'Viivaston alun kiemura, joka kiertää 2. viivaa alhaalta: se viiva on G4. Yleensä oikean käden nuotit.',
        text: 'G-avaimen viivoilla ovat alhaalta ylös E, G, H, D ja F, ja väleissä F, A, C ja E. Muistisääntö välien nuoteille: F-A-C-E. Keski-C on G-avaimen alapuolella ensimmäisellä apuviivalla.',
        fig: [{ staff: 'E4 G4 H4 D5 F5', names: true }],
      },
      {
        id: 'f-avain', term: 'F-avain eli bassoavain', sym: 'F',
        short: 'Avain, jonka kaksi pistettä ympäröivät 4. viivaa alhaalta: se viiva on F3. Yleensä vasemman käden nuotit.',
        text: 'F-avaimen viivoilla ovat alhaalta ylös G, H, D, F ja A, ja väleissä A, C, E ja G. Keski-C on F-avaimen yläpuolella ensimmäisellä apuviivalla, joten molemmat avaimet kohtaavat siinä.',
        fig: [{ staff: 'G2 H2 D3 F3 A3', clef: 'F', names: true }],
      },
      {
        id: 'apuviiva', term: 'Apuviiva',
        short: 'Lyhyt viiva nuotille, joka on viivaston ylä- tai alapuolella. Keski-C on G-avaimen ensimmäisellä apuviivalla alhaalla.',
        text: 'Apuviivoja luetaan kuin viivaston jatkoa: viiva, väli, viiva. G-avaimella ensimmäinen apuviiva alhaalla on C4 (keski-C) ja ylhäällä A5. F-avaimella ensimmäinen apuviiva ylhäällä on myös C4.',
        fig: [{ staff: 'C4:4 D4:4 G5:4 A5:4 C6:4', names: true }],
      },
      {
        id: 'nuottiparit', term: 'Pianon kaksi viivastoa',
        short: 'Pianonuotissa on kaksi viivastoa päällekkäin: ylhäällä G-avain (oikea käsi), alhaalla F-avain (vasen käsi).',
        text: 'Viivastot yhdistetään alussa aaltosulkeella, ja ne luetaan yhtä aikaa: päällekkäin olevat nuotit soitetaan samaan aikaan. Käsijako ei ole ehdoton: joskus vasen käsi soittaa G-avaimen nuotteja tai päinvastoin.',
      },
    ],
  },
  {
    id: 'etumerkit',
    title: 'Etumerkit ja sävellaji',
    items: [
      {
        id: 'ylennys', term: 'Ylennysmerkki', sym: '♯',
        short: 'Nostaa nuottia puolisävelaskeleen: soita viereinen kosketin oikealta. F♯ on Fis.',
        text: 'Ylennysmerkki kirjoitetaan nuotin eteen samalle viivalle tai väliin. Nimeen lisätään -is: Cis, Dis, Fis, Gis, Ais. Yleensä ylennetty sävel on musta kosketin, mutta esimerkiksi E♯ (Eis) soitetaan valkoisella F:llä.',
        fig: [{ staff: 'F4:2 F#4:2 C5:2 C#5:2', names: true }, { keys: [60, 72], marks: [65, 66, 72], markNames: ['F', 'Fis', ''] }],
      },
      {
        id: 'alennus', term: 'Alennusmerkki', sym: '♭',
        short: 'Laskee nuottia puolisävelaskeleen: soita viereinen kosketin vasemmalta. E♭ on Es ja H♭ on B.',
        text: 'Alennettuun nimeen lisätään -es (Des, Ges) tai pelkkä -s (Es, As). H:n alennus on poikkeus: se on B. Englanninkielisissä nuoteissa B tarkoittaa H:ta ja B♭ suomalaista B:tä, mikä hämää helposti.',
        fig: [{ staff: 'E4:2 Eb4:2 H4:2 Hb4:2', names: true }],
      },
      {
        id: 'palautus', term: 'Palautusmerkki', sym: '♮',
        short: 'Peruu ylennyksen tai alennuksen: nuotti soitetaan taas sellaisenaan.',
        text: 'Nuotin eteen kirjoitettu etumerkki (satunnainen etumerkki) on voimassa tahdin loppuun saakka saman korkuisille nuoteille. Palautusmerkillä se perutaan jo aiemmin, ja sillä perutaan myös sävellajin etumerkki yksittäiseltä nuotilta.',
        fig: [{ staff: 'F#4:4 F4:4 Fn4:2', labels: ['Fis', 'Fis', 'F'] }],
      },
      {
        id: 'savellaji', term: 'Sävellaji ja etumerkintä',
        short: 'Avaimen perässä olevat etumerkit koskevat koko kappaletta. Esimerkiksi yksi ♯ tarkoittaa, että kaikki F:t ovat Fis.',
        text: 'Etumerkintä kertoo sävellajin: ilman etumerkkejä kappale on yleensä C-duurissa tai a-mollissa, yhdellä ylennyksellä G-duurissa tai e-mollissa ja yhdellä alennuksella F-duurissa tai d-mollissa. Ylennykset tulevat aina järjestyksessä F, C, G, D, A, E, H ja alennukset H, E, A, D, G, C, F. Etumerkki koskee kaikkia sen nimisiä nuotteja kaikissa oktaavialoissa.',
        fig: [{ staff: 'G4:4 A4:4 H4:4 C5:4 D5:4 E5:4 F5:4 G5:4', sf: 1, labels: ['G', 'A', 'H', 'C', 'D', 'E', 'Fis', 'G'] }],
      },
      {
        id: 'duuri-molli', term: 'Duuri ja molli',
        short: 'Duuri kuulostaa yleensä valoisalta ja molli tummemmalta. Ero on terssissä: duurissa suuri terssi, mollissa pieni.',
        text: 'Sävellajin nimessä duuri kirjoitetaan isolla (C-duuri) ja molli pienellä (a-molli). Samoilla etumerkeillä on aina yksi duuri ja yksi molli, rinnakkaissävellajit: C-duuri ja a-molli käyttävät molemmat pelkkiä valkoisia koskettimia, mutta a-mollin keskus on A.',
        fig: [{ staff: 'C4+E4+G4 C4+Eb4+G4', labels: ['C-duuri', 'c-molli'] }],
      },
    ],
  },
  {
    id: 'arvot',
    title: 'Nuottiarvot ja tauot',
    items: [
      {
        id: 'nuottiarvot', term: 'Nuottiarvot',
        short: 'Nuotin muoto kertoo, kuinka kauan se kestää. 4/4-tahdissa kokonuotti kestää 4 iskua, puolinuotti 2, neljäsosa 1 ja kahdeksasosa puoli iskua.',
        text: 'Ontto nuotti ilman vartta on kokonuotti, ontto varrellinen puolinuotti ja täytetty varrellinen neljäsosanuotti. Jokainen lippu varressa puolittaa keston: yksi lippu on kahdeksasosa, kaksi lippua kuudestoistaosa. Varsi voi osoittaa ylös tai alas, se ei muuta kestoa.',
        fig: [{ staff: 'H4:1 H4:2 H4:4 H4:8 H4:16', labels: ['koko (4)', 'puoli (2)', 'neljäsosa (1)', '8-osa (½)', '16-osa (¼)'] }],
      },
      {
        id: 'tauot', term: 'Tauot',
        short: 'Tauko on hiljaisuus, joka kestää yhtä kauan kuin vastaava nuotti. Iskuja lasketaan tauon aikana normaalisti.',
        text: 'Kokotauko roikkuu 4. viivan alla ja puolitauko istuu keskiviivan päällä, joten ne näyttävät melkein samalta: muistisääntö on, että kokotauko on painavampi ja roikkuu. Kokotaukoa käytetään myös koko tahdin tauolle tahtilajista riippumatta.',
        fig: [{ staff: 'r:1 r:2 r:4 r:8 r:16', labels: ['koko', 'puoli', 'neljäsosa', '8-osa', '16-osa'] }],
      },
      {
        id: 'piste', term: 'Pisteellinen nuotti',
        short: 'Piste nuotin perässä pidentää sitä puolella: pisteellinen puolinuotti kestää 3 iskua, pisteellinen neljäsosa 1½.',
        text: 'Pisteellinen neljäsosa ja kahdeksasosa yhdessä täyttävät kaksi iskua: laske "1 (ja) 2 ja", jolloin toinen nuotti tulee kakkosen ja-tavulle.',
        fig: [{ staff: 'C5:2. C5:4 | C5:4. C5:8 C5:2', time: '4/4', labels: ['3 iskua', '1', '1½', '½', '2'] }],
      },
      {
        id: 'palkki', term: 'Palkki',
        short: 'Kahdeksasosat ja lyhyemmät yhdistetään usein palkilla ryhmiksi. Palkki tekee saman kuin lippu: kesto ei muutu.',
        text: 'Palkki ryhmittelee nuotit iskuittain, jotta rytmin näkee helpommin. Yksi palkki tarkoittaa kahdeksasosia, kaksi palkkia kuudestoistaosia.',
        fig: [{ staff: 'C5:8 C5:8 [C5:8 C5:8] [C5:16 C5:16 C5:16 C5:16]', labels: ['lippu', 'lippu', 'palkki', '', '16-osat', '', '', ''] }],
      },
      {
        id: 'sidekaari', term: 'Sidekaari ja legatokaari',
        short: 'Kaari kahden saman korkuisen nuotin välillä on sidekaari: soita vain ensimmäinen ja pidä sitä molempien yhteisen keston ajan.',
        text: 'Jos kaari yhdistää eri korkuisia nuotteja, se on legatokaari: soita nuotit sidotusti, niin että edellinen kosketin nousee vasta, kun seuraava painetaan. Sidekaarella saadaan nuotti jatkumaan tahtiviivan yli.',
      },
    ],
  },
  {
    id: 'rytmi',
    title: 'Rytmi, tahti ja tempo',
    items: [
      {
        id: 'isku', term: 'Isku eli syke',
        short: 'Musiikin tasainen pulssi, jota taputetaan jalalla tai jonka metronomi naksuttaa. Neljäsosanuotti kestää yleensä yhden iskun.',
        text: 'Rytmi on eri mittaisten nuottien ja taukojen kuvio iskujen päällä. Harjoitellessa iskuja kannattaa laskea ääneen: "1 2 3 4", ja kahdeksasosille "1 ja 2 ja 3 ja 4 ja".',
      },
      {
        id: 'tahti', term: 'Tahti ja tahtiviiva',
        short: 'Iskut ryhmitellään tahteihin. Pystysuora tahtiviiva erottaa tahdit, ja tahdin ensimmäinen isku on painokkain.',
        text: 'Jokaisessa tahdissa on yhtä monta iskua. Kappaleen lopussa on kaksoisviiva, jonka jälkimmäinen viiva on paksu. Tahteja numeroidaan alusta alkaen, ja sovelluksessa voit toistaa valitsemiasi tahteja.',
        fig: [{ staff: 'C5:4 D5:4 E5:4 C5:4 | E5:2 G5:2 |', time: '4/4', labels: ['1', '2', '3', '4', '1', '3'] }],
      },
      {
        id: 'tahtiosoitus', term: 'Tahtiosoitus', sym: '4/4',
        short: 'Kaksi numeroa avaimen perässä: ylempi kertoo iskujen määrän tahdissa, alempi iskun nuottiarvon (4 = neljäsosa, 8 = kahdeksasosa).',
        text: '4/4 on yleisin tahtilaji: neljä neljäsosaa tahdissa, ja sitä merkitään joskus C-kirjaimella. 3/4 on valssin tahti: yksi painokas ja kaksi kevyttä iskua. 6/8:ssa on kuusi kahdeksasosaa, jotka tuntuvat kahtena kolmen ryhmänä: "1 2 3 4 5 6".',
        fig: [{ staff: 'G4:4 H4:4 D5:4 | G4:2. |', time: '3/4', labels: ['1', '2', '3', '1 2 3'] }],
      },
      {
        id: 'tempo', term: 'Tempo ja BPM',
        short: 'Tempo on soiton nopeus, ja se ilmoitetaan iskuina minuutissa (BPM, lyöntiä/min). 60 tarkoittaa yhtä iskua sekunnissa.',
        text: 'Uutta kappaletta kannattaa harjoitella hitaasti ja nostaa tempoa vasta, kun soitto menee virheittä. Vanhoissa nuoteissa tempo on usein italiaksi: Largo ja Adagio ovat hitaita, Andante käyvä, Moderato kohtuullinen, Allegro nopea ja Presto hyvin nopea.',
      },
      {
        id: 'metronomi', term: 'Metronomi ja esisyke',
        short: 'Metronomi naksuttaa iskut tasaisesti valitussa tempossa. Esisyke eli esilasku on tahti naksutusta ennen kuin soitto alkaa.',
        text: 'Tahdin ensimmäinen isku naksuu yleensä korkeammalta. Esisykkeen aikana ehdit valmistautua ja kuulla tempon ennen ensimmäistä nuottia.',
      },
    ],
  },
  {
    id: 'intervallit',
    title: 'Intervallit',
    items: [
      {
        id: 'intervalli', term: 'Intervalli',
        short: 'Kahden sävelen välinen etäisyys. Nimi kertoo, montako sävelnimeä matkalle mahtuu, kun molemmat päät lasketaan: C–E on C, D, E eli kolme, terssi.',
        text: 'Viivastolta intervallin näkee suoraan: viivalta viereiseen väliin on sekunti, viivalta seuraavalle viivalle terssi, ja jokainen askel lisää yhden. Nimet tulevat latinan järjestysluvuista: 1 priimi, 2 sekunti, 3 terssi, 4 kvartti, 5 kvintti, 6 seksti, 7 septimi ja 8 oktaavi. Yhtä aikaa soivat sävelet muodostavat harmonisen intervallin, peräkkäin soivat melodisen. Nuotinluvun intervallitehtävissä riittää tämä perusnimi.',
        fig: [{ staff: 'C4+D4 C4+E4 C4+F4 C4+G4 C4+A4 C4+H4 C4+C5', labels: ['2', '3', '4', '5', '6', '7', '8'] }],
      },
      {
        id: 'sekunti', term: 'Sekunti', sym: '2', semis: 2,
        short: 'Viereinen sävelnimi, esimerkiksi C–D. Viivastolla viivalta viereiseen väliin (tai välistä viivalle).',
        text: 'Sekunnin nuotit ovat niin lähekkäin, että soinnussa ne piirretään vierekkäin. Suuri sekunti on kokosävelaskel (2 puolisävelaskelta, C–D), pieni sekunti puolisävelaskel (E–F).',
        fig: [{ staff: 'C4+D4 E4+F4', labels: ['C–D', 'E–F'] }, { keys: [60, 67], marks: [60, 62] }],
      },
      {
        id: 'terssi', term: 'Terssi', sym: '3', semis: 4,
        short: 'Kolme sävelnimeä, esimerkiksi C–E. Viivastolla viivalta seuraavalle viivalle tai välistä seuraavaan väliin.',
        text: 'Terssi hyppää yhden sävelnimen yli. Suuri terssi on 4 puolisävelaskelta (C–E) ja pieni terssi 3 (D–F, A–C). Soinnut rakennetaan pinoamalla terssejä päällekkäin.',
        fig: [{ staff: 'C4+E4 D4+F4', labels: ['C–E', 'D–F'] }, { keys: [60, 67], marks: [60, 64] }],
      },
      {
        id: 'kvartti', term: 'Kvartti', sym: '4', semis: 5,
        short: 'Neljä sävelnimeä, esimerkiksi C–F (5 puolisävelaskelta). Viivalta väliin, väliin jää yksi viiva ja yksi väli.',
        text: 'Puhdas kvartti on 5 puolisävelaskelta. Kvartin nuoteista toinen on viivalla ja toinen välissä.',
        fig: [{ staff: 'C4+F4 D4+G4', labels: ['C–F', 'D–G'] }, { keys: [60, 67], marks: [60, 65] }],
      },
      {
        id: 'kvintti', term: 'Kvintti', sym: '5', semis: 7,
        short: 'Viisi sävelnimeä, esimerkiksi C–G (7 puolisävelaskelta). Viivalta viivalle yhden viivan yli, tai välistä väliin.',
        text: 'Puhdas kvintti on 7 puolisävelaskelta. Se on duuri- ja mollisoinnun alin ja ylin sävel, ja kädessä se on peukalo ja pikkusormi viiden sormen asennossa.',
        fig: [{ staff: 'C4+G4 E4+H4', labels: ['C–G', 'E–H'] }, { keys: [60, 67], marks: [60, 67] }],
      },
      {
        id: 'seksti', term: 'Seksti', sym: '6', semis: 9,
        short: 'Kuusi sävelnimeä, esimerkiksi C–A. Viivalta väliin, väliin jää kaksi viivaa.',
        text: 'Suuri seksti on 9 puolisävelaskelta (C–A), pieni seksti 8 (E–C).',
        fig: [{ staff: 'C4+A4 E4+C5', labels: ['C–A', 'E–C'] }, { keys: [60, 72], marks: [60, 69] }],
      },
      {
        id: 'septimi', term: 'Septimi', sym: '7', semis: 11,
        short: 'Seitsemän sävelnimeä, esimerkiksi C–H. Yhtä vaille oktaavi.',
        text: 'Suuri septimi on 11 puolisävelaskelta (C–H) ja kuulostaa jännittyneeltä, pieni septimi 10 (D–C). Septimisoinnuissa (esimerkiksi G7) on pieni septimi.',
        fig: [{ staff: 'C4+H4 D4+C5', labels: ['C–H', 'D–C'] }, { keys: [60, 72], marks: [60, 71] }],
      },
      {
        id: 'oktaavi', term: 'Oktaavi', sym: '8', semis: 12,
        short: 'Kahdeksan sävelnimeä: sama sävelnimi seuraavassa oktaavialassa, esimerkiksi C4–C5 (12 puolisävelaskelta).',
        text: 'Oktaavin sävelet kuulostavat melkein samalta, ja niillä on sama nimi. Viivastolla toinen on viivalla ja toinen välissä.',
        fig: [{ staff: 'C4+C5 E4+E5', labels: ['C–C', 'E–E'] }, { keys: [60, 72], marks: [60, 72] }],
      },
      {
        id: 'priimi', term: 'Priimi', sym: '1', semis: 0,
        short: 'Sama sävel kahdesti: välimatka on nolla.',
        text: 'Priimi tulee vastaan lähinnä melodioissa, kun sama nuotti toistuu.',
      },
      {
        id: 'pieni-suuri', term: 'Pieni, suuri, puhdas ja tritonus',
        short: 'Sekunti, terssi, seksti ja septimi ovat joko pieniä tai suuria; pieni on puolisävelaskeleen suurta pienempi. Kvartti, kvintti ja oktaavi ovat puhtaita.',
        text: 'Korvakuulotreenissä intervallit nimetään tarkasti puolisävelaskelten mukaan:',
        list: [
          '1 pieni sekunti (C–Des)', '2 suuri sekunti (C–D)', '3 pieni terssi (C–Es)', '4 suuri terssi (C–E)',
          '5 kvartti (C–F)', '6 tritonus (C–Fis), jännitteinen ja "keskeneräinen"', '7 kvintti (C–G)', '8 pieni seksti (C–As)',
          '9 suuri seksti (C–A)', '10 pieni septimi (C–B)', '11 suuri septimi (C–H)', '12 oktaavi (C–C)',
        ],
      },
    ],
  },
  {
    id: 'soinnut',
    title: 'Soinnut',
    items: [
      {
        id: 'kolmisointu', term: 'Kolmisointu',
        short: 'Kolme säveltä terssin välein: pohjasävel, terssi ja kvintti. Viivastolla kaikki kolme ovat viivoilla tai kaikki väleissä.',
        text: 'Sointu on kolme tai useampia yhtä aikaa soivia säveliä. Kolmisointu rakennetaan pohjasävelestä ottamalla joka toinen valkoinen kosketin: C, E, G. Pohjasävel antaa soinnulle nimen. Sointu voi olla myös käännetty, jolloin alimpana on jokin muu kuin pohjasävel (esimerkiksi E G C), mutta nimi pysyy samana.',
        fig: [{ staff: 'C4+E4+G4 D4+F4+A4 E4+G4+H4 F4+A4+C5 G4+H4+D5 A4+C5+E5', labels: ['C', 'Dm', 'Em', 'F', 'G', 'Am'] }],
      },
      {
        id: 'duurisointu', term: 'Duurisointu', sym: 'C', semis: [0, 4, 7],
        short: 'Pohjasävelestä suuri terssi (4 puolisävelaskelta) ja sen päälle pieni terssi (3). C-duuri on C E G. Merkitään pelkällä kirjaimella: C.',
        text: 'Duurisointu kuulostaa valoisalta ja vakaalta. Kädessä sen saa sormilla 1, 3 ja 5.',
        fig: [{ staff: 'C4+E4+G4', names: true }, { keys: [60, 67], marks: [60, 64, 67] }],
      },
      {
        id: 'mollisointu', term: 'Mollisointu', sym: 'Am', semis: [0, 3, 7],
        short: 'Pohjasävelestä pieni terssi (3) ja sen päälle suuri terssi (4). A-molli on A C E. Merkitään m-kirjaimella: Am.',
        text: 'Mollisointu kuulostaa tummemmalta kuin duuri. Duurisoinnusta saa mollin laskemalla keskimmäistä säveltä puolisävelaskeleen: C E G → C Es G (Cm).',
        fig: [{ staff: 'A4+C5+E5', names: true }, { keys: [69, 76], marks: [69, 72, 76] }],
      },
      {
        id: 'vahennetty', term: 'Vähennetty sointu', sym: 'H°', semis: [0, 3, 6],
        short: 'Kaksi pientä terssiä päällekkäin, esimerkiksi H D F. Merkitään °- tai dim-päätteellä: H°, Hdim.',
        text: 'Vähennetty sointu kuulostaa kireältä ja jännittyneeltä, ja se haluaa ratketa eteenpäin.',
        fig: [{ staff: 'H3+D4+F4', names: true }, { keys: [59, 67], marks: [59, 62, 65] }],
      },
      {
        id: 'ylinouseva', term: 'Ylinouseva sointu', sym: 'C+', semis: [0, 4, 8],
        short: 'Kaksi suurta terssiä päällekkäin, esimerkiksi C E Gis. Merkitään +- tai aug-päätteellä: C+, Caug.',
        text: 'Ylinouseva sointu kuulostaa leijuvalta ja ratkaisemattomalta.',
        fig: [{ staff: 'C4+E4+G#4', names: true }, { keys: [60, 72], marks: [60, 64, 68] }],
      },
      {
        id: 'dominanttiseptimi', term: 'Dominanttiseptimisointu', sym: 'G7', semis: [0, 4, 7, 10],
        short: 'Duurisointu, jonka päälle lisätään pieni septimi: G H D F. Merkitään 7:llä: G7.',
        text: 'Dominanttiseptimisointu rakentuu sävellajin viidennelle asteelle (C-duurissa G7), ja se vetää voimakkaasti kohti sävellajin perussointua: G7 → C.',
        fig: [{ staff: 'G4+H4+D5+F5', names: true }, { keys: [67, 77], marks: [67, 71, 74, 77] }],
      },
      {
        id: 'sointumerkit', term: 'Sointumerkit',
        short: 'Kirjain kertoo pohjasävelen ja pääte laadun: C duuri, Cm molli, C7 septimi, C° vähennetty, C+ ylinouseva. C/E: C-sointu, jonka bassossa on E.',
        text: 'Sointumerkit kirjoitetaan melodian yläpuolelle, ja säestäjä valitsee itse, miten sointu soitetaan. Muita päätteitä: maj7 (suuri septimi, Cmaj7 = C E G H), m7 (mollisointu ja pieni septimi), 6 (lisätty seksti), sus2 ja sus4 (terssin tilalla sekunti tai kvartti). Sovellus hyväksyy myös englantilaiset nimet, kuten Bb ja F#.',
        list: ['C = C E G', 'Cm = C Es G', 'C7 = C E G B', 'Cmaj7 = C E G H', 'C° = C Es Ges', 'C+ = C E Gis', 'Csus4 = C F G'],
      },
      {
        id: 'murtosointu', term: 'Murtosointu',
        short: 'Soinnun sävelet soitetaan yksi kerrallaan eikä yhtä aikaa, esimerkiksi C E G C.',
        text: 'Murtosointu eli arpeggio on tavallinen säestyskuvio ja hyvä sormiharjoitus. Pitkässä murtosoinnussa peukalo alittaa muut sormet, jotta käsi pääsee seuraavaan oktaavialaan.',
        fig: [{ staff: 'C4:4 E4:4 G4:4 C5:4', names: true }],
      },
      {
        id: 'alberti', term: 'Alberti-basso',
        short: 'Murtosointukuvio, jossa soinnun sävelet soitetaan järjestyksessä alin, ylin, keskimmäinen, ylin: C G E G.',
        text: 'Kuvio on saanut nimensä italialaiselta Domenico Albertilta, ja sitä käytettiin paljon klassismin ajan pianomusiikissa vasemman käden säestyksenä.',
        fig: [{ staff: '[C4:8 G4:8 E4:8 G4:8] [C4:8 G4:8 E4:8 G4:8]', names: true }],
      },
      {
        id: 'sointukierto', term: 'Sointukierto ja astenumerot',
        short: 'Sointujen sarja, joka toistuu kappaleessa, esimerkiksi C G Am F. Roomalainen numero kertoo, monennelle asteikon sävelelle sointu rakentuu.',
        text: 'C-duurissa I on C, ii Dm, iii Em, IV F, V G ja vi Am. Isoilla numeroilla merkitään duurisoinnut, pienillä mollisoinnut. Kun astenumerot tietää, saman kierron voi soittaa missä sävellajissa tahansa: I–V–vi–IV on G-duurissa G D Em C.',
      },
      {
        id: 'kadenssi', term: 'Kadenssi',
        short: 'Sointujen loppuke, joka päättää lauseen. Tavallisin on IV–V–I, C-duurissa F G C.',
        text: 'I on perussointu eli toonika (lepo), IV subdominantti ja V dominantti (jännite, joka purkautuu I:een). Tekniikkaharjoituksen kadenssi soitetaan sävellajeittain vakiosormituksella.',
        fig: [{ staff: 'C4+E4+G4 C4+F4+A4 H3+D4+G4 C4+E4+G4', labels: ['I', 'IV', 'V', 'I'] }],
      },
    ],
  },
  {
    id: 'asteikot',
    title: 'Asteikot ja sormitus',
    items: [
      {
        id: 'asteikko', term: 'Asteikko',
        short: 'Sävellajin sävelet järjestyksessä pohjasävelestä seuraavaan samannimiseen säveleen, esimerkiksi C D E F G A H C.',
        text: 'Asteikon ensimmäinen sävel on sävellajin keskus eli toonika. Asteikkoja soitetaan tekniikkaharjoituksena, koska melodiat koostuvat pitkälti niiden paloista.',
      },
      {
        id: 'duuriasteikko', term: 'Duuriasteikko',
        short: 'Askeleet koko, koko, puoli, koko, koko, koko, puoli. C-duuriasteikko on pelkät valkoiset koskettimet C:stä C:hen.',
        text: 'Kun sama askelkuvio aloitetaan muualta, tarvitaan mustia koskettimia: G-duurissa F:n tilalla soitetaan Fis, jotta seitsemännen ja kahdeksannen sävelen väli olisi puolisävelaskel.',
        fig: [{ staff: 'C4:4 D4:4 E4:4 F4:4 G4:4 A4:4 H4:4 C5:4', names: true }],
      },
      {
        id: 'molliasteikko', term: 'Molliasteikko',
        short: 'Luonnollinen molli: koko, puoli, koko, koko, puoli, koko, koko. A-molli on valkoiset koskettimet A:sta A:han.',
        text: 'Harmonisessa mollissa seitsemäs sävel ylennetään, jotta se johtaa vahvemmin takaisin pohjasäveleen: a-mollissa G:n tilalla on Gis. Tekniikkaharjoituksen molliasteikot ovat harmonisia.',
        fig: [{ staff: 'A3:4 H3:4 C4:4 D4:4 E4:4 F4:4 G#4:4 A4:4', names: true }],
      },
      {
        id: 'sormitus', term: 'Sormitus',
        short: 'Numerot nuottien yllä tai alla kertovat, millä sormella soitetaan: 1 on peukalo, 2 etusormi, 3 keskisormi, 4 nimetön ja 5 pikkusormi.',
        text: 'Numerointi on sama molemmissa käsissä, eli peukalo on aina 1. Hyvä sormitus säästää liikkeitä, joten valmiita sormituksia kannattaa noudattaa, kunnes kappale on hallussa. Sovelluksessa voit kirjoittaa kappaleisiin omia sormituksia.',
      },
      {
        id: 'peukalo', term: 'Peukalon alitus',
        short: 'Kun sormet loppuvat kesken asteikon, peukalo viedään kämmenen alta seuraavalle koskettimelle. C-duurissa oikea käsi: 1 2 3, peukalo alle, 1 2 3 4 5.',
        text: 'Alaspäin mennessä sama tehdään toisin päin: kolmas (tai neljäs) sormi ylittää peukalon. Pidä ranne rentona ja liike pienenä, niin asteikko soi tasaisesti.',
      },
    ],
  },
  {
    id: 'esitys',
    title: 'Dynamiikka ja esitysmerkit',
    items: [
      {
        id: 'dynamiikka', term: 'Dynamiikka', sym: 'mf',
        short: 'Voimakkuusmerkit tulevat italiasta: p (piano) on hiljaa ja f (forte) voimakkaasti. Pianossa voimakkuus tulee siitä, kuinka nopeasti painat koskettimen.',
        text: 'Merkit hiljaisimmasta voimakkaimpaan:',
        list: ['pp pianissimo, hyvin hiljaa', 'p piano, hiljaa', 'mp mezzopiano, melko hiljaa', 'mf mezzoforte, melko voimakkaasti', 'f forte, voimakkaasti', 'ff fortissimo, hyvin voimakkaasti'],
      },
      {
        id: 'crescendo', term: 'Crescendo ja diminuendo', sym: '< >',
        short: 'Avautuva kiila (<, cresc.) tarkoittaa voimistuen, sulkeutuva kiila (>, dim.) hiljentyen.',
        text: 'Muutos tehdään vähitellen koko kiilan matkalla. Diminuendon sijaan voi lukea myös decresc. (decrescendo), joka tarkoittaa samaa.',
      },
      {
        id: 'legato-staccato', term: 'Legato ja staccato',
        short: 'Legato on sidottu soitto: nuotit soivat toisiinsa ilman katkoa. Staccato (piste nuotin päällä tai alla) on lyhyt, irrallinen soitto.',
        text: 'Legato merkitään kaarella nuottien yli. Staccatonuotti kestää noin puolet merkitystä arvostaan, ja loppuaika on hiljaisuutta.',
      },
      {
        id: 'fermaatti', term: 'Fermaatti',
        short: 'Kaari ja piste nuotin yllä: pidä nuottia tai taukoa tavallista pidempään ennen kuin jatkat.',
        text: 'Fermaatin pituus on soittajan päätettävissä. Kappaleen viimeisellä nuotilla se tarkoittaa usein rauhallista lopetusta.',
      },
      {
        id: 'kertaus', term: 'Kertausmerkki',
        short: 'Kaksoisviiva ja kaksi pistettä: soita jakso uudelleen alusta tai edelliseltä aloittavalta kertausmerkiltä.',
        text: 'Jos kertauksessa on numeroidut maalit (1. ja 2.), ensimmäisellä kerralla soitetaan 1. maali ja toisella hypätään suoraan 2. maaliin.',
      },
    ],
  },
  {
    id: 'harjoitukset',
    title: 'Sovelluksen harjoitukset',
    items: [
      {
        id: 'prima-vista', term: 'Prima vista',
        short: 'Nuottien lukeminen ja soittaminen suoraan ensikertaa näkemästä, ilman harjoittelua. Italiaa, tarkoittaa "ensi näkemältä".',
        text: 'Prima vistassa tärkeintä on pysyä tempossa: väärä nuotti on pienempi virhe kuin pysähtyminen. Katso hieman eteenpäin ennen kuin soitat.',
      },
      {
        id: 'aikahaaste', term: 'Aikahaaste',
        short: 'Soita niin monta nuottia oikein kuin ehdit 60 sekunnissa. Ennätys tallentuu tasoittain, ja Oppimispolku käyttää sitä tehtävissä.',
        text: 'Tasaisuus kannattaa: virhe hidastaa enemmän kuin hetken miettiminen.',
      },
      {
        id: 'korvakuulo', term: 'Korvakuulo',
        short: 'Sävelten, intervallien ja sointujen tunnistamista pelkästään kuulemalla, ilman nuotteja.',
        text: 'Hyvä korva auttaa huomaamaan omat virheet ja soittamaan tuttuja melodioita ilman nuotteja.',
      },
      {
        id: 'melodiasanelu', term: 'Melodiasanelu',
        short: 'Kuuntele lyhyt melodia ja soita se perässä. Melodiat ovat C-duurista, ja ensimmäinen nuotti näytetään.',
        text: 'Kuuntele, nouseeko vai laskeeko melodia ja kuinka isoja hyppyjä siinä on: pienet askeleet ovat yleensä sekunteja, hypyt terssejä tai isompia.',
      },
    ],
  },
];

const ITEMS = new Map();
for (const s of SECTIONS) for (const it of s.items) ITEMS.set(it.id, { ...it, section: s.id });

/** Hae termi tunnisteella. */
export const findItem = (id) => ITEMS.get(id) || null;
export const allItems = () => [...ITEMS.values()];

const NOTE_READING = ['viivasto', 'g-avain', 'f-avain', 'apuviiva', 'savelnimet', 'mustat', 'ylennys', 'alennus', 'savellaji'];
const INTERVALS = ['intervalli', 'sekunti', 'terssi', 'kvartti', 'kvintti', 'seksti', 'septimi', 'oktaavi'];

/**
 * Harjoituksen termit ?-nappia varten.
 * ctx: { view, mode, chordKind } nuotinluvussa, { view: 'train', kind, ear } Rytmi & korva -välilehdellä
 * (ear = korvakuulotason laji), { view: 'songs' } kappaleessa. Palauttaa { title, ids } tai null.
 */
export function contextFor(ctx = {}) {
  const { view } = ctx;
  if (view === 'drill') {
    if (ctx.mode === 'chord') {
      return ctx.chordKind === 'tri'
        ? { title: 'Soinnut', ids: ['kolmisointu', 'duurisointu', 'mollisointu', 'sointumerkit'] }
        : { title: 'Intervallit', ids: INTERVALS };
    }
    if (ctx.mode === 'sight') return { title: 'Prima vista', ids: ['prima-vista', 'tahtiosoitus', 'nuottiarvot', 'tauot', 'piste', 'tempo', 'metronomi', 'savellaji'] };
    if (ctx.mode === 'time') return { title: 'Aikahaaste', ids: ['aikahaaste', ...NOTE_READING] };
    return { title: 'Nuotinluku', ids: NOTE_READING };
  }
  if (view === 'train') {
    if (ctx.kind === 'rhythm') return { title: 'Rytmi', ids: ['isku', 'nuottiarvot', 'tauot', 'piste', 'palkki', 'tahti', 'tahtiosoitus', 'tempo', 'metronomi'] };
    if (ctx.kind === 'tech') return { title: 'Tekniikka', ids: ['asteikko', 'duuriasteikko', 'molliasteikko', 'murtosointu', 'kadenssi', 'sormitus', 'peukalo'] };
    if (ctx.kind === 'chords') return { title: 'Sointumerkit', ids: ['sointumerkit', 'sointukierto', 'duurisointu', 'mollisointu', 'dominanttiseptimi', 'murtosointu', 'alberti'] };
    if (ctx.kind === 'ear') {
      if (ctx.ear === 'interval') return { title: 'Intervallit korvalla', ids: ['intervalli', 'pieni-suuri', ...INTERVALS.slice(1)] };
      if (ctx.ear === 'chord') return { title: 'Sointujen laadut', ids: ['duurisointu', 'mollisointu', 'vahennetty', 'ylinouseva', 'dominanttiseptimi'] };
      if (ctx.ear === 'melody') return { title: 'Melodiasanelu', ids: ['melodiasanelu', 'duuriasteikko', 'intervalli'] };
      return { title: 'Korvakuulo', ids: ['korvakuulo', 'savelnimet', 'mustat', 'oktaavi-kc'] };
    }
  }
  if (view === 'songs') return { title: 'Kappaleen merkinnät', ids: ['nuottiarvot', 'tauot', 'tahtiosoitus', 'savellaji', 'sormitus', 'dynamiikka', 'crescendo', 'sidekaari', 'sointumerkit'] };
  return null;
}
