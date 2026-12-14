# Kehitysideat

Järjestetty sen mukaan, kuinka paljon uskon niiden auttavan oppimista suhteessa työmäärään.

## Seuraavaksi (suuri hyöty, kohtuullinen työ)

1. **Oikea rytmimerkintä kappaleisiin.** Nyt nuotit sijoittuvat viivastolle ajan mukaan ja kesto näkyy palkkina. Kun MIDI kvantisoidaan iskuihin, voidaan piirtää oikeat neljäsosat, kahdeksasosat ja tauot palkkeineen. Silloin harjoittelet täsmälleen sitä, mitä näet oikeasta nuottikirjasta.
2. **Etumerkit ja sävellaji.** Lue sävellaji MIDI:stä (meta 0x59) tai arvaa nuoteista, piirrä etumerkit avaimen viereen ja käytä alennusmerkkejä silloin kun ne ovat oikein (esim. F-duurissa B eikä Ais).
3. **Sormitusnumerot** valmiisiin kappaleisiin ja mahdollisuus kirjoittaa omia. Aloittelijalle sormitus on lähes yhtä tärkeää kuin oikeat nuotit.
4. **Virhekohtien harjoittelu.** Sivu muistaa tahdit, joissa tulee eniten virheitä, ja tarjoaa "Harjoittele vaikeimmat kohdat" -napin, joka laittaa silmukan niihin automaattisesti.
5. **Automaattinen tempon nosto.** Silmukassa tempo nousee 5 % aina kun kierros menee yli 90 % tarkkuudella. Tämä on klassinen tapa saada vaikea kohta sujuvaksi.
6. **Intervallien ja sointujen luku.** Uusi nuotinlukutapa, jossa viivastolla on kaksi tai kolme nuottia kerrallaan (terssi, kvintti, perussoinnut). Seuraava askel yksittäisten nuottien jälkeen.

## Myöhemmin

7. **Prima vista -harjoitus.** Satunnaisesti luotuja lyhyitä melodioita tasosi nuottialueelta, jotka soitetaan kerran ilman pysähtymistä. Treenaa juuri sitä taitoa, jota ilman uuden kappaleen opettelu on hidasta.
8. **Rytmitreeni.** Taputa tai soita rytmi yhdellä koskettimella metronomia vastaan, ja sivu näyttää kuinka paljon olit edellä tai jäljessä millisekunteina.
9. **Korvakuulotreeni.** Sivu soittaa nuotin tai intervallin, sinä soitat sen pianolla.
10. **Dynamiikka.** MIDI kertoo lyöntivoiman, joten kappaleissa voi näyttää, soititko hiljaa ja kovaa oikeissa kohdissa.
11. **Pedaalin tuki** (MIDI CC 64) kappaleharjoitteluun ja nuottiin.
12. **MusicXML-tuonti.** Monet ilmaiset nuotit (esim. MuseScore) saa MusicXML-muodossa, jossa on valmiina oikea rytmimerkintä, sormitukset ja sävellaji.
13. **Pilvisynkronointi** (esim. GitHub Gist tai pieni palvelu), jotta tilastot kulkevat iPadin ja tietokoneen välillä ilman varmuuskopiotiedostoa.
14. **Harjoitussuunnitelma.** Päivän ohjelma, esimerkiksi 5 min nuotinlukua, 10 min kappaletta ja 2 min aikahaaste, jota sivu vie läpi ajastimen kanssa.
15. **Äänitys ja vertailu.** Tallenna oma soitto MIDI:nä ja kuuntele se alkuperäisen rinnalla.

## Tekniset parannukset

- Paremman kuuloinen piano (näytteet ladattuna kerran ja välimuistiin) säestykseen ja ruudun koskettimille.
- Isot MIDI-tiedostot IndexedDB:hen localStoragen sijaan (raja noin 5 Mt).
- Automaattiset testit MIDI-lukijalle ja nuottien sijainnille viivastolla.
- Tumma teema iltaharjoitteluun.
