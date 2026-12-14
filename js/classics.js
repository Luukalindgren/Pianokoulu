// Klassikot: Mutopia Projectin vapaasti jaettavista nuottilähteistä tehdyt MIDI-tiedostot.
// Data on tiedostossa classics-data.js (generoitu, ks. tools/classics.mjs).
// Lähteet ja lisenssit tarkemmin: songs/klassikot/LÄHTEET.md
import { CLASSICS_DATA } from './classics-data.js';

const MUTOPIA = 'https://github.com/MutopiaProject/MutopiaProject/tree/master/ftp/';

// Järjestys karkeasti helpoimmasta vaikeimpaan. Taso 1 = helppo, 3 = vaativa.
export const CLASSICS = [
  { id: 'bach-menuetti-g', title: 'Menuetti G-duuri', composer: 'C. Petzold', level: 1, src: 'BachJS/BWVAnh114/anna-magdalena-04', typesetter: 'Allen Garvin', license: 'CC0-1.0' },
  { id: 'bach-menuetti-gm', title: 'Menuetti g-molli', composer: 'C. Petzold', level: 1, src: 'BachJS/BWVAnh115/anna-magdalena-05', typesetter: 'Allen Garvin', license: 'CC0-1.0' },
  { id: 'mozart-menuetti-k2', title: 'Menuetti F-duuri, KV 2', composer: 'W. A. Mozart', level: 1, src: 'MozartWA/KV2/menuet_k2', typesetter: 'Nicolas Morant', license: 'CC0-1.0' },
  { id: 'schumann-melodia', title: 'Melodia, op. 68/1', composer: 'R. Schumann', level: 1, src: 'SchumannR/O68/schumann-op68-01-melodie', typesetter: 'Philippe Hézaine', license: 'CC-BY-SA-4.0' },
  { id: 'schumann-talonpoika', title: 'Iloinen talonpoika, op. 68/10', composer: 'R. Schumann', level: 2, src: 'SchumannR/O68/schumann-op68-10-gai-laboureur', typesetter: 'Philippe Hézaine', license: 'CC-BY-SA-4.0' },
  { id: 'burgmuller-candeur', title: 'Viattomuus (La Candeur), op. 100/1', composer: 'F. Burgmüller', level: 2, src: 'BurgmullerJFF/O100/25EF-01', typesetter: 'Bas Wassink', license: 'CC0-1.0' },
  { id: 'burgmuller-arabeski', title: 'Arabeski, op. 100/2', composer: 'F. Burgmüller', level: 2, src: 'BurgmullerJFF/O100/25EF-02', typesetter: 'Bas Wassink', license: 'CC0-1.0' },
  { id: 'tsaikovski-ranskalainen', title: 'Vanha ranskalainen laulu, op. 39/16', composer: 'P. I. Tšaikovski', level: 2, src: 'TchaikovskyPI/O39/16OldFrenchSong', typesetter: 'David McNamara', license: 'CC0-1.0' },
  { id: 'clementi-sonatiini', title: 'Sonatiini C-duuri op. 36/1, 1. osa', composer: 'M. Clementi', level: 2, src: 'ClementiM/O36/sonatina-1', typesetter: 'Brian D. Rude', license: 'CC0-1.0' },
  { id: 'beethoven-elise', title: 'Für Elise', composer: 'L. van Beethoven', level: 2, src: 'BeethovenLv/WoO59/fur_Elise_WoO59', typesetter: 'Stelios Samelis', license: 'CC0-1.0' },
  { id: 'bach-preludi-c', title: 'Preludi C-duuri, BWV 846', composer: 'J. S. Bach', level: 2, src: 'BachJS/BWV846/wtk1-prelude1', typesetter: 'Tobias Erbsland', license: 'CC0-1.0' },
  { id: 'chopin-preludi-em', title: 'Preludi e-molli, op. 28/4', composer: 'F. Chopin', level: 2, src: 'ChopinFF/O28/Chop-28-4', typesetter: 'Magnus Lewis-Smith', license: 'CC0-1.0' },
  { id: 'satie-gymnopedie', title: 'Gymnopédie nro 1', composer: 'E. Satie', level: 2, src: 'SatieE/gymnopedie_1', typesetter: 'Evin Robertson', license: 'CC0-1.0' },
  { id: 'schumann-traumerei', title: 'Unelmia (Träumerei), op. 15/7', composer: 'R. Schumann', level: 3, src: 'SchumannR/O15/SchumannOp15No07', typesetter: 'Ying-Chun Liu', license: 'CC0-1.0' },
  { id: 'mozart-k545', title: 'Sonaatti C-duuri KV 545, 1. osa', composer: 'W. A. Mozart', level: 3, src: 'MozartWA/KV545/K545-1', typesetter: 'Alejandro Sierra', license: 'CC-BY-SA-4.0' },
].filter((c) => CLASSICS_DATA[c.id]).map((c) => ({ ...c, url: MUTOPIA + c.src }));

const LEVEL = ['', 'helppo', 'keskitaso', 'vaativa'];

export function classicSub(c) {
  return `Klassikko · ${c.composer} · ${LEVEL[c.level]}`;
}

/** Klassikon MIDI-data ArrayBufferina, tai null jos id ei ole klassikko. */
export function classicMidi(id) {
  const b64 = CLASSICS_DATA[id.replace(/^k-/, '')];
  if (!b64 || !id.startsWith('k-')) return null;
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}
