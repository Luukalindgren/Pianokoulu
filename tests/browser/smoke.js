// Savutesti oikeassa selaimessa: sivu latautuu ilman virheitä ja päätoiminnot toimivat.
// Käyttö: npm run test:browser   (Chrome polusta CHROME_PATH tai /usr/bin/google-chrome)
import http from 'node:http';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { track, midiFile, tempo, on, off } from '../helpers.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };

const server = http.createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(root, path.endsWith('/') ? path + 'index.html' : path);
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  // GM-soundfontit (bändi-MIDI) tarjoillaan paikallisesti: oikea MP3 jokaiselle nuotille, ei verkkoa
  const mp3b64 = (await readFile(join(root, 'tests/fixtures/tausta.mp3'))).toString('base64');
  const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const fakeFont = 'MIDI.Soundfont.x = {\n' + Array.from({ length: 88 }, (_, i) => `"${NAMES[(i + 21) % 12]}${Math.floor((i + 21) / 12) - 1}": "data:audio/mp3;base64,${mp3b64}",`).join('\n') + '\n};';
  const fontRequests = [];
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    if (r.url().includes('midi-js-soundfonts')) {
      fontRequests.push(r.url());
      r.respond({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fakeFont });
    } else r.continue();
  });
  const samples = [];
  page.on('response', (r) => { if (r.url().includes('/audio/piano/')) samples.push(r.status()); });
  await page.setViewport({ width: 1200, height: 860 });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });

  const step = async (name, fn) => { await fn(); console.log('ok -', name); };
  // Asetusnapit ja välilehdet ovat piilossa harjoitusnäkymässä, joten niitä painetaan ohjelmallisesti.
  const tap = (sel) => page.$eval(sel, (e) => e.click());
  const inFocus = () => page.$eval('body', (b) => b.classList.contains('focus'));

  await step('Pehmo-teema oletuksena, fontit latautuvat, tumma tila ja klassinen ilme valittavissa', async () => {
    const attrs = () => page.$eval('html', (e) => e.dataset.theme + '/' + e.dataset.mode);
    assert.equal(await attrs(), 'pehmo/light');
    await page.evaluate(() => document.fonts.ready);
    const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')));
    assert.ok(fonts.includes('Baloo 2') && fonts.includes('Nunito'), 'fontit eivät latautuneet: ' + fonts);
    await page.click('#modeBtn');
    assert.equal(await attrs(), 'pehmo/dark');
    assert.equal(await page.$eval('#themeMode button.active', (b) => b.dataset.v), 'dark');
    assert.equal(await page.$eval('html', (e) => getComputedStyle(e).getPropertyValue('--bg').trim()), '#231d33');
    await page.select('#themeSel', 'classic');
    assert.equal(await attrs(), 'dark/dark');
    await page.$eval('#themeMode button[data-v=light]', (b) => b.click());
    assert.equal(await attrs(), 'light/light');
    await page.select('#themeSel', 'pehmo');
    assert.equal(await attrs(), 'pehmo/light');
  });

  await step('nuotinluku: harjoitusnäkymä piilottaa välilehdet ja asetukset', async () => {
    assert.equal(await inFocus(), false);
    assert.equal(await page.$eval('#dStaff', (e) => e.getBoundingClientRect().height), 0, 'nuottikuva näkyy jo valikossa');
    await page.click('#dGo');
    assert.equal(await inFocus(), true);
    assert.equal(await page.$eval('nav.tabs', (e) => getComputedStyle(e).display), 'none');
    assert.match(await page.$eval('#focusTitle', (e) => e.textContent), /^Soita · /);
    const kb = await page.$eval('#kbdock', (e) => getComputedStyle(e).position);
    assert.equal(kb, 'relative', 'koskettimisto ei saa leijua harjoitusnäkymässä');
    await page.click('#focusExit');
    assert.equal(await inFocus(), false);
    await page.click('#dGo');
  });

  await step('näytön koskettimiston voi piilottaa pikanapista ja asetuksesta', async () => {
    const kbH = () => page.$eval('#kb', (e) => e.getBoundingClientRect().height);
    assert.equal(await page.$eval('body', (b) => b.classList.contains('kb-hidden')), false, 'ilman MIDIä koskettimisto näkyy');
    assert.ok(await kbH() > 50);
    await page.click('#focusKb');
    assert.equal(await kbH(), 0, 'pikanappi ei piilottanut');
    assert.equal(await page.$eval('#focusKb', (e) => e.getAttribute('aria-pressed')), 'false');
    await page.click('#focusKb');
    assert.ok(await kbH() > 50, 'pikanappi ei tuonut takaisin');
    await page.$eval('#kbPref', (e) => { e.value = 'hide'; e.dispatchEvent(new Event('change')); });
    assert.equal(await kbH(), 0, 'asetus Aina piilossa ei toiminut');
    assert.equal(await page.evaluate(() => localStorage.getItem('pianokoulu.kbPref')), '"hide"');
    await page.$eval('#kbPref', (e) => { e.value = 'auto'; e.dispatchEvent(new Event('change')); });
    assert.ok(await kbH() > 50);
  });

  await step('nuotinluku: soitto antaa palautteen', async () => {
    await page.keyboard.press('a');
    await sleep(100);
    const fb = await page.$eval('#dFeedback', (e) => e.textContent.trim());
    assert.ok(fb.length > 1, 'palaute puuttuu');
    assert.ok(await page.$eval('#dStaff', (e) => e.querySelectorAll('ellipse').length >= 2), 'nuotti puuttuu');
  });

  await step('pianonäytteet latautuvat', async () => {
    for (let i = 0; i < 50 && samples.length < 30; i++) await sleep(100);
    assert.equal(samples.length, 30, 'näytteitä ei ladattu');
    assert.ok(samples.every((s) => s === 200), 'näytteen lataus epäonnistui');
    let ready = 0;
    for (let i = 0; i < 50 && ready < 30; i++) {
      ready = await page.evaluate(() => import('./js/audio.js').then((m) => m.samplesReady()));
      if (ready < 30) await sleep(100);
    }
    assert.equal(ready, 30, 'näytteiden purku epäonnistui');
  });

  await step('nuotinluku: kaikki tavat ja tasot', async () => {
    for (const m of ['name', 'time', 'play']) { await tap(`#dModes button[data-mode=${m}]`); await sleep(50); }
    const n = await page.$$eval('#dLevels button', (e) => e.length);
    assert.equal(n, 13);
    for (let i = n; i >= 1; i--) { await tap(`#dLevels button:nth-child(${i})`); await sleep(50); }
  });

  await step('nuotinluku: oma taso etumerkeillä ja sävellajilla', async () => {
    await page.$eval('#dLevels button:last-child', (b) => b.click());
    await sleep(50);
    assert.ok(await page.$eval('#dCustom', (e) => getComputedStyle(e).display !== 'none'), 'oman tason asetukset puuttuvat');
    await tap('#dModes button[data-mode=name]');
    await page.select('#dcAcc', 'both');
    await page.select('#dcKey', '2');
    await sleep(50);
    assert.ok((await page.$$('#dNames button')).length > 7, 'etumerkkinimet puuttuvat');
    assert.ok(await page.$eval('#dStaff', (e) => e.querySelectorAll('path').length >= 3), 'sävellajin etumerkit puuttuvat');
    await page.click('#dNames button');
    await sleep(50);
    assert.ok((await page.$eval('#dFeedback', (e) => e.textContent.trim())).length > 1, 'palaute puuttuu');
    await page.select('#dcKey', '0');
    await page.select('#dcAcc', 'none');
    await tap('#dLevels button:nth-child(1)');
    await tap('#dModes button[data-mode=play]');
    await sleep(50);
    assert.ok(await page.$eval('#dCustom', (e) => getComputedStyle(e).display === 'none'));
  });

  await step('nuotinluku: maamerkkivihje', async () => {
    await page.select('#dHints', 'landmark');
    await sleep(50);
    assert.match(await page.$eval('#dFeedback', (e) => e.textContent), /Maamerkki/);
    assert.ok(await page.$eval('#dStaff', (e) => e.querySelectorAll('g[opacity]').length <= 1), 'haalea maamerkki puuttuu');
    await page.select('#dHints', 'name');
    await sleep(50);
    assert.ok(await page.$eval('#dStaff', (e) => e.querySelectorAll('text').length >= 1), 'nimivihje puuttuu');
    await page.select('#dHints', 'off');
  });

  await step('nuotinluku: soinnut', async () => {
    await tap('#dModes button[data-mode=chord]');
    await sleep(50);
    for (const k of ['int', 'tri']) {
      await tap(`#dChordKind button[data-k=${k}]`);
      await sleep(50);
      const heads = await page.$eval('#dStaff', (e) => e.querySelectorAll('ellipse').length);
      assert.ok(heads >= (k === 'int' ? 4 : 6), 'sointu puuttuu viivastolta');
      assert.ok((await page.$$('#dChordNames button')).length >= 6, 'nimivalinnat puuttuvat');
    }
    await page.click('#dChordNames button');
    await page.keyboard.press('a');
    await sleep(100);
    assert.ok((await page.$eval('#dFeedback', (e) => e.textContent.trim())).length > 1, 'palaute puuttuu');
  });

  await step('nuotinluku: prima vista', async () => {
    await tap('#dModes button[data-mode=sight]');
    await sleep(100);
    assert.ok(await page.$eval('#svStaff', (e) => e.height > 50), 'nuottikuva puuttuu');
    assert.equal(await page.$$eval('#svLevel option', (e) => e.length), 18);
    assert.ok(await page.$eval('.drillonly', (e) => getComputedStyle(e).display === 'none'), 'nuotinluvun paneelit näkyvät');
    await page.select('#svHands', 'B');
    await page.select('#svKey', '2');
    await page.select('#svMeter', '3/4');
    await page.$eval('#svTempo', (e) => { e.value = 150; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); });
    await sleep(100);
    assert.match(await page.$eval('#svFeedback', (e) => e.textContent), /D-duuri · 3\/4/);
    const h2 = await page.$eval('#svStaff', (e) => e.height);
    await page.select('#svHands', 'R');
    await sleep(100);
    assert.ok(await page.$eval('#svStaff', (e) => e.height) < h2, 'yhden viivaston pitäisi olla matalampi');
    await page.click('#svStart');
    await sleep(200);
    assert.equal(await page.$eval('#svStart', (e) => e.textContent), 'Keskeytä');
    await page.click('#svStart');
    assert.match(await page.$eval('#svFeedback', (e) => e.textContent), /Keskeytetty/);
    await page.keyboard.press('d'); // mikä tahansa kosketin aloittaa
    for (let i = 0; i < 160; i++) {
      if (/säveltä/.test(await page.$eval('#svFeedback', (e) => e.textContent))) break;
      if (i % 10 === 5) await page.keyboard.press('f');
      await sleep(100);
    }
    assert.match(await page.$eval('#svFeedback', (e) => e.textContent), /\d+\/\d+ säveltä · ajoitus/);
    assert.equal(await page.$eval('#svStart', (e) => e.textContent), 'Soita uudelleen');
    await page.select('#svMeter', '');
    await page.select('#svHands', '');
    await page.select('#svKey', '');
    await page.click('#svNew');
    // prima vista -testi: asetukset lukittuvat, lopetus palauttaa ne
    await page.click('#svTest');
    assert.match(await page.$eval('#svFeedback', (e) => e.textContent), /^Testi 1\/8 · taso 1/);
    assert.ok(await page.$eval('#svLevel', (e) => e.disabled), 'asetukset eivät lukittuneet testiin');
    assert.equal(await page.$eval('#svTest', (e) => e.textContent), 'Lopeta testi');
    await page.click('#svTest');
    assert.ok(await page.$eval('#svLevel', (e) => !e.disabled));
    await tap('#dModes button[data-mode=play]');
    assert.ok(await page.$eval('.drillonly', (e) => getComputedStyle(e).display !== 'none'), 'paneelit eivät palanneet');
  });

  await step('kappaleet: MIDI-tuonti ja Odota-tila', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pk-'));
    const file = join(dir, 'testikappale.mid');
    const buf = midiFile(1, 480, [track([tempo(0, 120)]), track([on(0, 0, 60), off(480, 0, 60), on(480, 0, 62), off(960, 0, 62)])]);
    await writeFile(file, new Uint8Array(buf));
    await tap('nav.tabs button[data-view=songs]');
    const input = await page.$('#sFile');
    await input.uploadFile(file);
    await sleep(400);
    assert.equal(await page.$eval('#sTitle', (e) => e.textContent), 'testikappale');
    await page.keyboard.press('a'); // C4
    await sleep(300);
    const info = await page.$eval('#sInfo', (e) => e.textContent);
    assert.match(info, /oikein 1/);
    await page.keyboard.press('k'); // väärä nuotti kirjautuu vaikeaksi kohdaksi
    await sleep(100);
    assert.match(await page.$eval('#sInfo', (e) => e.textContent), /väärät 1/);
  });

  await step('kappaleet: tuotu kappale säilyy uudelleenlatauksen yli', async () => {
    await page.reload({ waitUntil: 'networkidle0' });
    await tap('nav.tabs button[data-view=songs]');
    if (await page.$eval('#sPractice', (e) => e.style.display !== 'none')) await page.click('#sBack');
    await sleep(300);
    const titles = await page.$$eval('.songmain b', (e) => e.map((x) => x.textContent));
    assert.ok(titles.includes('testikappale'), 'tuotu kappale puuttuu');
    await page.click('.songmain');
    assert.ok(await inFocus(), 'kappaleen harjoittelu avautuu harjoitusnäkymään');
    await sleep(300);
    assert.equal(await page.$eval('#sTitle', (e) => e.textContent), 'testikappale');
  });

  await step('kappaleet: näkymät ja tilat', async () => {
    await page.click('#sRhythm'); // yksinkertainen nuottikuva
    await sleep(150);
    await page.click('#sRhythm');
    await sleep(150);
    await page.$eval('#sEditFingers', (e) => e.click());
    await page.keyboard.press('3');
    assert.match(await page.$eval('#sFingerNote', (e) => e.textContent), /^2\//);
    await page.$eval('#sFingerDone', (e) => e.click());
    await page.click('#sView button[data-v=fall]');
    await sleep(200);
    await page.click('#sMode button[data-v=listen]');
    await page.click('#sPlay');
    await sleep(500);
    await page.click('#sMode button[data-v=tempo]');
    await page.click('#sView button[data-v=staff]');
    // Helpotettu versio
    await page.$eval('#sVersion button[data-v="3"]', (e) => e.click());
    await sleep(150);
    assert.match(await page.$eval('#sMeta', (e) => e.textContent), /Vain melodia/);
    await page.$eval('#sVersion button[data-v="0"]', (e) => e.click());
    await sleep(150);
    assert.doesNotMatch(await page.$eval('#sMeta', (e) => e.textContent), /Vain melodia/);
    // Esisyke: tempotilassa ensin laskenta 1-2-3-4
    assert.equal(await page.$eval('#sCountIn', (e) => e.checked), true);
    await page.click('#sPlay');
    await sleep(250);
    assert.equal(await page.$eval('#sView', (e) => e.dataset.count), '1');
    await page.click('#sPlay');
    await page.$eval('#sCountIn', (e) => e.click());
    await page.click('#sMode button[data-v=wait]');
    await page.click('#sMode button[data-v=tempo]');
    await page.click('#sPlay');
    await sleep(250);
    assert.equal(await page.$eval('#sView', (e) => e.dataset.count), '0');
    await page.click('#sPlay');
    await page.$eval('#sCountIn', (e) => e.click());
    await page.click('#sBack');
    const cards = await page.$$('.songmain');
    assert.ok(cards.length >= 20, 'kirjasto tai klassikot puuttuvat');
    await cards[cards.length - 1].click(); // viimeisenä klassikko (MIDI-data moduulista)
    await sleep(300);
    assert.match(await page.$eval('#sTitle', (e) => e.textContent), /KV 545/);
  });

  await step('kappaleet: MusicXML-tuonti', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pk-'));
    const file = join(dir, 'nuotti.musicxml');
    const n = (step, oct) => `<note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>1</duration></note>`;
    await writeFile(file, `<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>XML-testi</work-title></work>
      <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
      <part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      ${n('C', 4)}${n('D', 4)}${n('E', 4)}${n('F', 4)}</measure></part></score-partwise>`);
    await page.click('#sBack');
    await (await page.$('#sFile')).uploadFile(file);
    await sleep(400);
    assert.equal(await page.$eval('#sTitle', (e) => e.textContent), 'XML-testi');
    await page.click('#sMode button[data-v=wait]');
    await sleep(100);
    await page.keyboard.press('a'); // C4
    await sleep(300);
    assert.match(await page.$eval('#sInfo', (e) => e.textContent), /oikein 1/);
    await page.click('#sBack');
    assert.match(await page.$eval('#sList', (e) => e.textContent), /Oma MusicXML-tiedosto/);
  });

  await step('kappaleet: vaikeimmat kohdat', async () => {
    await tap('nav.tabs button[data-view=songs]');
    if (await page.$eval('#sPractice', (e) => e.style.display !== 'none')) await page.click('#sBack');
    await page.$$eval('.songmain', (els) => els.find((e) => e.querySelector('b').textContent === 'testikappale').click());
    await sleep(300);
    const btns = await page.$$eval('#sTrouble button.small', (e) => e.map((x) => x.textContent));
    assert.ok(btns.length >= 1, 'vaikeita kohtia ei näy');
    await page.$eval('#sTrouble button.small', (e) => e.click());
    assert.equal(await page.$eval('#sLoop', (e) => e.checked), true);
  });

  await step('rytmitreeni: kuuntelu ja taputus', async () => {
    await tap('nav.tabs button[data-view=train]');
    await tap('#tKind button[data-kind=rhythm]');
    await page.click('#tGo');
    assert.equal(await page.$eval('#kbdock', (e) => e.style.display), 'none');
    assert.ok(await page.$$eval('#rPatterns button', (e) => e.length) >= 6);
    await tap('#rPatterns button:nth-child(2)');
    assert.ok(await page.$eval('#rStaff', (e) => e.querySelectorAll('circle').length) === 2, 'kuvio puuttuu');
    await page.click('#rListen');
    await sleep(300);
    await page.$eval('#rBpm', (e) => { e.value = 160; e.dispatchEvent(new Event('input')); });
    await page.click('#rStart');
    await sleep(1600); // esilasku 1,5 s
    for (let i = 0; i < 4; i++) { await page.keyboard.press(' '); await sleep(180); }
    await page.click('#rStart'); // lopeta heti
    await sleep(100);
    const sum = await page.$eval('#rSummary', (e) => e.textContent);
    assert.match(sum, /pistettä/);
  });

  await step('korvakuulotreeni: nuotti ja intervalli', async () => {
    await tap('#tKind button[data-kind=ear]');
    await sleep(100);
    assert.notEqual(await page.$eval('#kbdock', (e) => e.style.display), 'none');
    assert.equal(await page.$eval('#ePrompt', (e) => e.firstChild.textContent), '?');
    await page.click('#eSkip');
    await sleep(50);
    assert.match(await page.$eval('#ePrompt', (e) => e.firstChild.textContent), /^[A-H]/);
    await page.$eval('#eLevels button:nth-child(4)', (b) => b.click()); // voi jäädä koskettimiston alle
    await sleep(50);
    assert.match(await page.$eval('#ePrompt', (e) => e.firstChild.textContent), /→ \?/);
    const marked = await page.$$eval('#kb .key.mark', (e) => e.map((k) => +k.dataset.m));
    assert.equal(marked.length, 1, 'alkunuotti merkitty');
    await page.keyboard.press(marked[0] === 60 ? 's' : 'a'); // alkunuotin soitto ei anna palautetta
    await sleep(50);
    const fb = await page.$eval('#eFeedback', (e) => e.textContent.trim());
    assert.ok(fb.length > 1, 'palaute puuttuu');
    // Sointujen laatu: napit ja soittaminen
    await page.$eval('#eLevels button:nth-child(8)', (b) => b.click()); // voi jäädä koskettimiston alle
    await sleep(50);
    assert.match(await page.$eval('#ePrompt', (e) => e.firstChild.textContent), /^[A-H][a-z]* \+ \?$/);
    assert.equal(await page.$$eval('#eChoices button', (e) => e.length), 5);
    await page.click('#eChoices button');
    await sleep(50);
    assert.ok((await page.$eval('#eFeedback', (e) => e.textContent.trim())).length > 1, 'sointupalaute puuttuu');
    // Melodiasanelu
    await page.$eval('#eLevels button:nth-child(9)', (b) => b.click()); // voi jäädä koskettimiston alle
    await sleep(50);
    assert.equal(await page.$eval('#eChoices', (e) => getComputedStyle(e).display), 'none');
    const mel = await page.$eval('#ePrompt', (e) => e.firstChild.textContent);
    assert.match(mel, /^[A-H]\d( · \?){2,5}$/);
    await page.click('#eSkip');
    await sleep(50);
    assert.doesNotMatch(await page.$eval('#ePrompt', (e) => e.firstChild.textContent), /\?/);
    await page.$eval('#eLevels button:nth-child(1)', (b) => b.click()); // voi jäädä koskettimiston alle
  });

  await step('tekniikkatreeni: asteikko kappalenäkymään', async () => {
    await tap('nav.tabs button[data-view=train]');
    await tap('#tKind button[data-kind=tech]');
    assert.equal(await page.$eval('#kbdock', (e) => e.style.display), 'none');
    assert.equal(await page.$$eval('#tKeys button', (e) => e.length), 12);
    await page.click('#tType button[data-v=scale]');
    await page.click('#tMode button[data-v=maj]');
    await page.click('#tHands button[data-v=RL]');
    await page.click('#tOct button[data-v="2"]');
    await page.click('#tKeys button:nth-child(8)'); // G
    assert.match(await page.$eval('#tStart', (e) => e.textContent), /G-duuri asteikko · 2 okt\. · molemmat kädet/);
    await page.click('#tType button[data-v=cad]');
    assert.equal(await page.$eval('#tOct', (e) => e.style.display), 'none');
    await page.click('#tType button[data-v=scale]');
    await page.click('#tStart');
    await sleep(400);
    assert.match(await page.$eval('#sTitle', (e) => e.textContent), /^G-duuri asteikko/);
    assert.match(await page.$eval('#sMeta', (e) => e.textContent), /^G-duuri/);
    assert.ok(await page.$eval('#view-songs', (e) => e.classList.contains('show')));
    await page.click('#sMode button[data-v=wait]');
    await page.keyboard.press('z'); // oktaavi alas
    await page.keyboard.press('g'); // G3 (oikean käden aloitus)
    await page.keyboard.press('x');
    await sleep(200);
    assert.match(await page.$eval('#sInfo', (e) => e.textContent), /oikein 1/);
    await page.click('#sBack');
  });

  await step('sointumerkit: kierto, arviointi ja säestyskuvio', async () => {
    await tap('nav.tabs button[data-view=train]');
    await tap('#tKind button[data-kind=chords]');
    await page.click('#tGo');
    assert.notEqual(await page.$eval('#kbdock', (e) => e.style.display), 'none');
    assert.equal(await page.$$eval('#cChart .cbar', (e) => e.map((x) => x.firstChild.textContent).join(' ')), 'C G Am F');
    await page.select('#cKey', '7');
    assert.equal(await page.$$eval('#cChart .cbar', (e) => e.map((x) => x.firstChild.textContent).join(' ')), 'G D Em C');
    await page.select('#cProg', 'oma');
    await page.$eval('#cCustom', (e) => { e.value = 'C F'; e.dispatchEvent(new Event('input')); });
    assert.equal(await page.$$eval('#cChart .cbar', (e) => e.length), 2);
    await page.$eval('#cBpm', (e) => { e.value = 140; e.dispatchEvent(new Event('input')); });
    await page.click('#cStart');
    await sleep(1950); // esilasku 4 × 0,43 s
    for (const k of 'adg') await page.keyboard.press(k); // C-duuri ensimmäiseen tahtiin
    for (let i = 0; i < 40 && !(await page.$eval('#cSummary', (e) => e.textContent)); i++) await sleep(100);
    assert.match(await page.$eval('#cSummary', (e) => e.textContent), /1\/2 tahtia oikein/);
    assert.equal(await page.$$eval('#cChart .cbar.ok', (e) => e.length), 1);
    await tap('#cPattern button[data-v=alberti]');
    await tap('#cHands button[data-v=L]');
    await tap('#cOpen');
    await sleep(400);
    assert.match(await page.$eval('#sTitle', (e) => e.textContent), /^C – F · Alberti-basso · vasen käsi/);
    assert.ok(await page.$eval('#sChordSyms', (e) => e.checked)); // sointumerkit oletuksena näkyvissä
    await page.click('#sBack');
    await tap('nav.tabs button[data-view=train]');
    await page.select('#cProg', 'pop');
  });

  await step('puhelinkoko: mikään ei levene ruutua leveämmäksi ja koskettimisto on alareunassa', async () => {
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await tap('nav.tabs button[data-view=drill]');
    await page.click('#dGo');
    await tap('#dModes button[data-mode=sight]');
    await sleep(200);
    const m = await page.evaluate(() => ({
      card: document.querySelector('#svBox').getBoundingClientRect().right,
      main: document.querySelector('main').getBoundingClientRect().right,
      kbBottom: document.querySelector('#kbdock').getBoundingClientRect().bottom,
      h: innerHeight,
    }));
    assert.ok(m.card <= m.main + 1, `Prima vista -kortti levenee yli ruudun (${m.card} > ${m.main})`);
    assert.ok(m.h - m.kbBottom < 30, `koskettimiston alle jää tyhjää (${m.h - m.kbBottom} px)`);
    await tap('#dModes button[data-mode=play]');
    await page.click('#focusExit');
    await page.setViewport({ width: 1200, height: 860 });
  });

  await step('tumma teema', async () => {
    await tap('nav.tabs button[data-view=drill]');
    await page.$eval('#themeMode button[data-v=dark]', (b) => b.click());
    await sleep(100);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.mode), 'dark');
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    assert.equal(bg, 'rgb(35, 29, 51)'); // Pehmo · Ilta
    await page.screenshot({ path: join(tmpdir(), 'pk-dark.png') });
    await page.$eval('#themeMode button[data-v=light]', (b) => b.click());
  });

  await step('päivän ohjelma', async () => {
    await tap('nav.tabs button[data-view=plan]');
    await sleep(100);
    assert.equal(await page.$$eval('#plSteps .plstep', (e) => e.length), 3);
    await page.click('#plAdd');
    assert.equal(await page.$$eval('#plSteps .plstep', (e) => e.length), 4);
    await page.click('#plSteps .plstep:last-child .iconbtn:last-child'); // poista lisätty
    assert.equal(await page.$$eval('#plSteps .plstep', (e) => e.length), 3);
    await page.click('#plStart');
    await sleep(100);
    const visible = (sel) => page.$eval(sel, (e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
    assert.ok(await visible('#planBar'), 'ajastinpalkki puuttuu');
    assert.ok(await visible('#view-drill'));
    assert.equal(await page.$eval('#dModes button.active', (e) => e.dataset.mode), 'play');
    assert.match(await page.$eval('#pbClock', (e) => e.textContent), /^[45]:\d\d$/);
    await page.click('#pbPause');
    assert.equal(await page.$eval('#pbPause', (e) => e.textContent), 'Jatka');
    await page.click('#pbPause');
    await page.click('#pbNext');
    await sleep(200);
    assert.ok(await visible('#view-songs'));
    await page.click('#pbNext');
    await sleep(100);
    assert.equal(await page.$eval('#dModes button.active', (e) => e.dataset.mode), 'time');
    assert.equal(await page.$eval('#pbNext', (e) => e.textContent), 'Valmis');
    await page.click('#pbNext');
    await sleep(100);
    assert.ok(!(await visible('#planBar')), 'palkki jäi näkyviin');
    assert.ok(await visible('#view-plan'));
    assert.match(await page.$eval('#plStatus', (e) => e.textContent), /tehty/);
    await page.click('#plStart');
    await sleep(100);
    await page.click('#pbStop');
    await sleep(100);
    assert.ok(!(await visible('#planBar')));
  });

  await step('kertaus: erääntynyt kappale näkyy kirjastossa, ohjelmistossa ja ohjelmassa', async () => {
    await page.evaluate(() => {
      const d = new Date(); d.setDate(d.getDate() - 3);
      const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      localStorage.setItem('pianokoulu.songLog', JSON.stringify([{ id: 'b-tuiki', title: 'Tuiki tuiki tähtönen', mode: 'wait', acc: 96, tempo: 1, d: day, part: '' }]));
      localStorage.setItem('pianokoulu.plan', JSON.stringify([{ type: 'review', min: 1 }]));
      localStorage.setItem('pianokoulu.view', '"songs"');
    });
    await page.reload({ waitUntil: 'networkidle0' });
    if (await page.$eval('#sPractice', (e) => e.style.display !== 'none')) await page.click('#sBack');
    await sleep(200);
    assert.match(await page.$eval('#sDue', (e) => e.textContent), /Tuiki/);
    assert.equal(await page.$$eval('.duebadge', (e) => e.length), 1);
    await tap('nav.tabs button[data-view=progress]');
    await sleep(100);
    assert.match(await page.$eval('#pRep', (e) => e.textContent), /Tuiki.*myöhässä/);
    await tap('nav.tabs button[data-view=plan]');
    await page.click('#plStart');
    await sleep(400);
    assert.equal(await page.$eval('#sTitle', (e) => e.textContent), 'Tuiki tuiki tähtönen');
    await page.click('#pbStop');
    await sleep(100);
  });

  await step('teoria: ?-nappi näyttää harjoituksen termit, Teoria-nappi koko sivun', async () => {
    await tap('nav.tabs button[data-view=drill]');
    await tap('#dModes button[data-mode=chord]');
    await tap('#dChordKind button[data-k=int]');
    await page.click('#dGo');
    assert.equal(await inFocus(), true);
    await page.click('#focusHelp');
    await sleep(50);
    assert.equal(await page.$eval('#theory', (e) => e.hidden), false);
    const ctx = await page.$eval('.thctx', (e) => e.textContent);
    assert.match(ctx, /Intervallit/);
    for (const w of ['Sekunti', 'Terssi', 'Kvartti', 'Kvintti', 'Seksti', 'Septimi', 'Oktaavi']) assert.ok(ctx.includes(w), w);
    await page.$eval('.thctxrow:nth-child(3) .linkbtn', (b) => b.click());
    assert.ok(await page.$eval('#th-terssi', (e) => e.querySelectorAll('svg').length >= 2), 'terssin kuvat puuttuvat');
    await page.$eval('#th-terssi .thplay', (b) => b.click());
    await page.click('#thClose');
    assert.equal(await page.$eval('#theory', (e) => e.hidden), true);
    assert.equal(await inFocus(), true, 'harjoitusnäkymä ei saa sulkeutua');
    await tap('#dModes button[data-mode=play]');
    await page.click('#focusExit');
    await tap('nav.tabs button[data-view=progress]');
    await page.click('#theoryBtn');
    await sleep(50);
    assert.equal(await page.$eval('.thctx', (e) => getComputedStyle(e).display), 'none');
    assert.ok(await page.$$eval('.thsec', (e) => e.length) >= 8);
    assert.ok(await page.$$eval('.thstaff', (e) => e.length) >= 20, 'nuottikuvia puuttuu');
    await page.keyboard.press('Escape');
    assert.equal(await page.$eval('#theory', (e) => e.hidden), true);
  });

  await step('oppimispolku: oppitunnit, suositus ja tehtävän avaus', async () => {
    await tap('nav.tabs button[data-view=path]');
    await sleep(100);
    const n = await page.$$eval('#paLessons .lesson', (e) => e.length);
    assert.ok(n >= 5, 'oppitunnit puuttuvat');
    assert.equal(await page.$$eval('#paLessons .lesson.locked', (e) => e.length), n - 1);
    assert.match(await page.$eval('#paNext', (e) => e.textContent), /Nuotinluku/);
    await page.click('#paNext button');
    await sleep(150);
    assert.ok(await page.$eval('#view-drill', (e) => e.classList.contains('show')));
    assert.equal(await page.$eval('#dModes button.active', (e) => e.dataset.mode), 'time');
    // Rytmitehtävä vie rytmitreeniin oikeaan kuvioon
    await tap('nav.tabs button[data-view=path]');
    await page.click('#paLessons .lesson:first-child .ltasks li:nth-child(2) button');
    await sleep(150);
    assert.ok(await page.$eval('#view-train', (e) => e.classList.contains('show')));
    assert.equal(await page.$eval('#rPatterns button.active', (e) => e.textContent.startsWith('Neljäsosat')), true);
    // Kappaletehtävä avaa kappaleen; ohitus avaa seuraavan oppitunnin
    await tap('nav.tabs button[data-view=path]');
    await page.click('#paLessons .lesson:first-child .ltasks li:nth-child(3) button');
    await sleep(400);
    assert.equal(await page.$eval('#sTitle', (e) => e.textContent), 'Viiden sormen harjoitus');
    await tap('nav.tabs button[data-view=path]');
    await page.click('#paLessons .lesson:first-child .linkbtn');
    await sleep(100);
    assert.equal(await page.$$eval('#paLessons .lesson.locked', (e) => e.length), n - 2);
    await page.click('#paLessons .lesson:first-child .linkbtn'); // peru ohitus
  });

  await step('saavutukset ja viikkotavoite', async () => {
    await page.evaluate(() => {
      const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      localStorage.setItem('pianokoulu.log', JSON.stringify({ [key(new Date())]: 20 * 60 }));
      localStorage.removeItem('pianokoulu.badges');
      localStorage.setItem('pianokoulu.weekGoal', JSON.stringify({ days: 1, min: 15 }));
      localStorage.setItem('pianokoulu.view', '"drill"');
    });
    await page.reload({ waitUntil: 'networkidle0' });
    await sleep(100);
    assert.equal(await page.$eval('#wgText', (e) => e.textContent), 'Viikko 1/1');
    assert.ok(await page.$eval('#badgeToast', (e) => e.classList.contains('show')), 'ilmoitus uusista merkeistä puuttuu');
    assert.match(await page.$eval('#badgeToast', (e) => e.textContent), /Viikkotavoite/);
    await page.click('#weekGoal');
    await sleep(100);
    assert.ok(await page.$eval('#view-progress', (e) => e.classList.contains('show')));
    assert.equal(await page.$$eval('#pWeek .wkday', (e) => e.length), 7);
    assert.equal(await page.$$eval('#pWeek .wkday.met', (e) => e.length), 1);
    assert.ok(await page.$$eval('#pBadges .badge.earned', (e) => e.length) >= 2);
    await page.select('#pGoalDays', '3');
    await sleep(50);
    assert.equal(await page.$eval('#wgText', (e) => e.textContent), 'Viikko 1/3');
    assert.match(await page.$eval('#pWeekText', (e) => e.textContent), /Vielä 2 päivää/);
  });

  await step('edistyminen', async () => {
    await tap('nav.tabs button[data-view=progress]');
    await sleep(100);
    assert.equal(await page.$$eval('#pDays .daycol', (e) => e.length), 14);
    assert.match(await page.$eval('#pReadInfo', (e) => e.textContent), /Ei vielä testejä/);
    await page.evaluate(() => localStorage.setItem('pianokoulu.readTests', JSON.stringify([{ d: '2026-12-01', rating: 310, level: 5 }, { d: '2026-12-08', rating: 365, level: 6 }])));
    await tap('nav.tabs button[data-view=drill]');
    await tap('nav.tabs button[data-view=progress]');
    await sleep(100);
    assert.equal(await page.$$eval('#pRead circle', (e) => e.length), 2);
    assert.match(await page.$eval('#pReadInfo', (e) => e.textContent), /Viimeisin 365 .*\+55/);
  });

  await step('kappaleet: taustasoitto (MP3, bändi-MIDI, metatieto, tahdistus)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pk-'));
    const META = { artist: 'Testibändi', title: 'Taustalaulu', youtubeId: 'dQw4w9WgXcQ', offsetMs: 1000, rightTrack: 1, leftTrack: 2 };
    const metaText = 'PIANOKOULU:1:' + JSON.stringify(META);
    const len = metaText.length;
    const textEv = [0, 0xff, 0x01, ...(len > 127 ? [0x80 | (len >> 7), len & 0x7f] : [len]), ...[...metaText].map((c) => c.charCodeAt(0))];
    const rh = [], lh = [];
    for (let b = 0; b < 14; b++) { rh.push(on(b * 480, 0, 60 + (b % 3) * 2), off(b * 480 + 400, 0, 60 + (b % 3) * 2)); }
    for (let b = 0; b < 14; b += 2) { lh.push(on(b * 480, 1, 48), off(b * 480 + 900, 1, 48)); }
    const guide = midiFile(1, 480, [track([textEv, tempo(0, 120)]), track(rh), track(lh), track([on(0, 2, 79), off(900, 2, 79)])]);
    const drums = [], bass = [];
    for (let b = 0; b < 16; b++) { drums.push(on(b * 480, 9, b % 2 ? 38 : 36), off(b * 480 + 100, 9, b % 2 ? 38 : 36)); bass.push(on(b * 480, 1, 40), off(b * 480 + 400, 1, 40)); }
    const band = midiFile(1, 480, [track([tempo(0, 120)]), track(drums), track([[0, 0xc1, 33], ...bass]), track([[0, 0xc2, 0], on(0, 2, 60), off(480, 2, 60)])]);
    await writeFile(join(dir, 'ohjaus.mid'), new Uint8Array(guide));
    await writeFile(join(dir, 'bandi.mid'), new Uint8Array(band));
    await tap('nav.tabs button[data-view=songs]');
    if (await page.$eval('#sPractice', (e) => e.style.display !== 'none')) await page.click('#sBack');
    await (await page.$('#sFile')).uploadFile(join(dir, 'ohjaus.mid'));
    await sleep(500);
    assert.equal(await page.$eval('#sTitle', (e) => e.textContent), 'Testibändi – Taustalaulu');
    // metatiedon YouTube-tunniste tuo YouTube-valinnan näkyviin, mutta oletus on "Ei" ilman tiedostoja
    assert.equal(await page.$eval('#sBacking button[data-v=youtube]', (e) => e.hidden), false);
    assert.equal(await page.$eval('#sBacking button.active', (e) => e.dataset.v), 'none');
    await (await page.$('#sBkBandFile')).uploadFile(join(dir, 'bandi.mid'));
    await sleep(400);
    assert.equal(await page.$eval('#sBacking button.active', (e) => e.dataset.v), 'band');
    // bändin pianoraita on oletuksena mykistetty (ei tuplaa harjoiteltavaa osaa)
    const tracks = await page.$$eval('#sBkTracks label', (ls) => ls.map((l) => [l.textContent.trim(), l.querySelector('input').checked]));
    assert.equal(tracks.length, 3);
    assert.ok(tracks[0][0].includes('Rummut') && tracks[0][1]);
    assert.ok(tracks[1][0].includes('Basso') && tracks[1][1]);
    assert.equal(tracks[2][1], false);
    await (await page.$('#sBkMp3File')).uploadFile(join(root, 'tests/fixtures/tausta.mp3'));
    await sleep(500);
    assert.equal(await page.$eval('#sBacking button.active', (e) => e.dataset.v), 'mp3');

    // Tempo-tila, oikea käsi: vain ohjausraidan 1 nuotit ovat aktiivisia; rummut, basso ja kitara eivät ole nuotteina
    await tap('#sMode button[data-v=tempo]');
    await tap('#sHand button[data-v=R]');
    if (await page.$eval('#sCountIn', (e) => e.checked)) await page.click('#sCountIn');
    const notes = await page.evaluate(() => {
      const S = window.pianokoulu.practice._state;
      return { active: [...new Set(S.notes.filter((n) => n.active).map((n) => n.hand + n.m))].sort(), all: [...new Set(S.notes.map((n) => n.m))].sort() };
    });
    assert.deepEqual(notes.active, ['R60', 'R62', 'R64']);
    assert.deepEqual(notes.all, [48, 60, 62, 64]);
    const drift = () => page.evaluate(() => {
      const P = window.pianokoulu.practice, S = P._state, B = P._backing;
      const p = B.player();
      return { st: p.state(), src: p.time(), midi: S.time, off: B.offsetMs(), d: S.time - (p.time() - B.offsetMs() / 1000), rate: p.el ? p.el.playbackRate : null, pitch: p.el ? p.el.preservesPitch : null, paused: p.el ? p.el.paused : null };
    });
    await page.click('#sPlay');
    await sleep(1500);
    let d = await drift();
    assert.equal(d.st, 'running', 'MP3 soi');
    assert.equal(d.off, 1000, 'siirto metatiedosta');
    assert.ok(Math.abs(d.d) < 0.12, 'MP3 ja ohjaus tahdissa: ' + JSON.stringify(d));
    // nopeus 50 %: sävelkorkeus säilyy ja tahdistus pysyy
    await page.$eval('#sTempo', (e) => { e.value = 50; e.dispatchEvent(new Event('input')); });
    await sleep(1200);
    d = await drift();
    assert.equal(d.rate, 0.5);
    assert.equal(d.pitch, true);
    assert.ok(Math.abs(d.d) < 0.12, 'tahdissa hidastettuna: ' + JSON.stringify(d));
    // Kelaus edistymispalkista: napautus siirtää tahdin alkuun ja MP3 seuraa uuteen kohtaan
    const seekBox = await (await page.$('#sSeek')).boundingBox();
    const seekState = () => page.evaluate(() => { const S = window.pianokoulu.practice._state; return { seekT: S.seekT, time: S.time, bars: S.song.bars, dur: S.song.duration, scrub: S.scrubbing }; });
    await page.mouse.click(seekBox.x + seekBox.width * 0.6, seekBox.y + seekBox.height / 2);
    let sk = await seekState();
    const want = sk.bars.filter((b) => b <= sk.dur * 0.6 + 1e-6 && b < sk.dur - 0.01).pop();
    assert.equal(sk.seekT, want, 'kelattiin tahdin alkuun: ' + JSON.stringify(sk));
    assert.ok(want > 2, 'kelaus eteenpäin');
    assert.equal(sk.scrub, false);
    await sleep(1200);
    d = await drift();
    assert.equal(d.st, 'running', 'MP3 jatkuu kelauksen jälkeen');
    assert.ok(d.midi >= want - 0.6, 'aika uudessa kohdassa: ' + JSON.stringify(d));
    assert.ok(Math.abs(d.d) < 0.12, 'tahdissa kelauksen jälkeen: ' + JSON.stringify(d));
    // veto taaksepäin kosketuksella: vedon ajan tausta odottaa, irrotus jatkaa uudesta kohdasta
    const cdp = await page.createCDPSession();
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: seekBox.y + seekBox.height / 2 }] });
    await touch('touchStart', seekBox.x + seekBox.width * 0.9);
    await touch('touchMove', seekBox.x + seekBox.width * 0.5);
    await touch('touchMove', seekBox.x + seekBox.width * 0.05);
    await sleep(300);
    sk = await seekState();
    assert.equal(sk.scrub, true, 'veto käynnissä');
    assert.equal(sk.seekT, 0);
    d = await drift();
    assert.equal(d.st, 'idle', 'tausta odottaa vedon ajan');
    await touch('touchEnd');
    await sleep(1200);
    d = await drift();
    assert.equal(d.st, 'running', 'MP3 jatkuu vedon jälkeen');
    assert.ok(d.midi < want, 'palattiin alkuun: ' + JSON.stringify(d));
    assert.ok(Math.abs(d.d) < 0.12, 'tahdissa vedon jälkeen: ' + JSON.stringify(d));
    // A–B-silmukka tahti 2 (2–4 s): haku silmukan alkuun, lähde seuraa
    await page.$eval('#sFrom', (e) => { e.value = 2; });
    await page.$eval('#sTo', (e) => { e.value = 2; });
    await page.click('#sLoop');
    await page.$eval('#sTempo', (e) => { e.value = 100; e.dispatchEvent(new Event('input')); });
    await page.click('#sPlay');
    await sleep(1500);
    d = await drift();
    assert.equal(d.st, 'running');
    assert.ok(d.midi >= 1 && d.midi < 4.4, 'silmukassa: ' + d.midi);
    assert.ok(Math.abs(d.d) < 0.12, 'tahdissa silmukassa: ' + JSON.stringify(d));
    // silmukan kierros: ohjaus palaa alkuun ja lähde seuraa
    let wrapped = false, prev = d.midi;
    for (let i = 0; i < 30 && !wrapped; i++) { await sleep(100); const x = await drift(); if (x.midi < prev - 1) wrapped = true; prev = x.midi; }
    assert.ok(wrapped, 'silmukka kiersi');
    await sleep(800);
    d = await drift();
    assert.equal(d.st, 'running');
    assert.ok(Math.abs(d.d) < 0.12, 'tahdissa kierroksen jälkeen: ' + JSON.stringify(d));
    await page.click('#sPlay'); // tauko
    await sleep(200);
    d = await drift();
    assert.equal(d.paused, true, 'tauko pysäyttää MP3:n');
    assert.equal(d.st, 'idle');

    // Bändi-MIDI: tahdistus AudioContextin kelloon, rummut ja basso vain taustassa
    await tap('#sBacking button[data-v=band]');
    await page.click('#sLoop');
    await page.click('#sPlay');
    await sleep(1200);
    d = await drift();
    assert.equal(d.st, 'running', 'bändi soi');
    assert.equal(d.off, 0);
    assert.ok(Math.abs(d.d) < 0.12, 'bändi tahdissa: ' + JSON.stringify(d));
    const bandInfo = await page.evaluate(() => {
      const B = window.pianokoulu.practice._backing._state;
      return { drums: B.band.events.filter((e) => e.drum).length, bass: B.band.events.filter((e) => e.prog === 33).length };
    });
    assert.ok(bandInfo.drums > 0 && bandInfo.bass > 0);
    // bassoraidan soitin (GM 33) ladattiin soundfontista; mykistetyn pianon soitinta ei tarvita, rummut syntetisoidaan
    assert.ok(fontRequests.some((u) => u.endsWith('/electric_bass_finger-mp3.js')), 'basso: ' + fontRequests);
    assert.ok(await page.evaluate(() => window.pianokoulu.practice._backing._state.players.band.samples) > 0, 'näytteitä ei dekoodattu');
    // poistuminen hiljentää kaiken
    await page.click('#sBack');
    await sleep(200);
    const after = await page.evaluate(() => {
      const B = window.pianokoulu.practice._backing._state;
      return { band: B.players.band.state(), mp3: B.players.mp3.el.paused };
    });
    assert.deepEqual(after, { band: 'idle', mp3: true });

    // Valinnat muistetaan: avataan kappale uudelleen
    await page.click('.songmain');
    await sleep(600);
    assert.equal(await page.$eval('#sBacking button.active', (e) => e.dataset.v), 'band');
    // Odota-tila: tausta pysähtyy soittamattomaan askeleeseen ja jatkuu, kun nuotti soitetaan
    await tap('#sMode button[data-v=wait]');
    await page.click('#sPlay');
    await sleep(1200);
    let w = await page.evaluate(() => { const P = window.pianokoulu.practice; return { held: P._state.held, st: P._backing.player().state(), t: P._state.time }; });
    assert.equal(w.held, true, 'odottaa ensimmäistä nuottia');
    assert.equal(w.st, 'idle', 'tausta tauolla odottaessa');
    await page.keyboard.press('a'); // C4 = ensimmäinen nuotti
    await sleep(150);
    w = await page.evaluate(() => { const P = window.pianokoulu.practice; return { st: P._backing.player().state(), stats: P._state.stats }; });
    assert.equal(w.stats.hit, 1);
    await page.click('#sBack');
  });

  await step('varmuuskopio: muistutus, tallennus ja palautus', async () => {
    await page.evaluate(() => {
      localStorage.setItem('pianokoulu.log', JSON.stringify({ '2026-01-01': 600 }));
      localStorage.setItem('pianokoulu.backupLast', '"2026-01-02"');
      localStorage.setItem('pianokoulu.view', '"progress"');
    });
    await page.reload({ waitUntil: 'networkidle0' });
    await sleep(100);
    assert.ok(await page.$eval('#pBackupBanner', (e) => e.classList.contains('show')), 'muistutus puuttuu');
    assert.match(await page.$eval('#pBackupInfo', (e) => e.textContent), /Viimeisin varmuuskopio \d+ pv sitten/);
    await page.click('#pBackupLater');
    assert.ok(!(await page.$eval('#pBackupBanner', (e) => e.classList.contains('show'))), 'muistutus ei kuittautunut');
    // tallennus: otetaan ladattava tiedosto talteen (jakovalikkoa ei ole testiselaimessa)
    await page.evaluate(() => {
      navigator.canShare = undefined;
      window.__saved = null;
      HTMLAnchorElement.prototype.click = function () { window.__saved = { name: this.download, href: this.href }; };
    });
    await page.click('#pExport');
    await sleep(200);
    const saved = await page.evaluate(async () => ({ name: window.__saved.name, data: await (await fetch(window.__saved.href)).json() }));
    assert.match(saved.name, /^pianokoulu-varmuuskopio-\d{4}-\d\d-\d\d\.json$/);
    assert.equal(saved.data.format, 'pianokoulu-varmuuskopio');
    assert.equal(saved.data.version, 1);
    assert.equal(saved.data.storage['pianokoulu.log'], JSON.stringify({ '2026-01-01': 600 }));
    assert.match(await page.$eval('#pBackupInfo', (e) => e.textContent), /tänään/);
    // palautus vanhasta (versio 0) varmuuskopiosta
    const input = await page.$('#pImport');
    await input.uploadFile(join(root, 'tests/fixtures/varmuuskopio-v0.json'));
    await page.waitForNavigation({ waitUntil: 'networkidle0' });
    assert.equal(await page.evaluate(() => localStorage.getItem('pianokoulu.weekGoal')), JSON.stringify({ days: 4, min: 15 }));
    await tap('nav.tabs button[data-view=songs]');
    await sleep(300);
    assert.match(await page.$eval('#view-songs', (e) => e.textContent), /Oma kappale/);
  });

  await step('MIDI-ulostulo: sovelluksen äänet pianolle, ei kaikua', async () => {
    const p2 = await browser.newPage();
    p2.on('pageerror', (e) => errors.push(e.message));
    // Vale-Web MIDI: yksi sisääntulo ja yksi ulostulo, lähetetyt viestit talteen
    await p2.evaluateOnNewDocument(() => {
      window.__sent = [];
      const input = { name: 'Vale-piano', onmidimessage: null };
      const output = { name: 'Vale-piano', send: (d, at) => window.__sent.push({ d: [...d], at }) };
      window.__midiIn = input;
      const access = { inputs: new Map([['i', input]]), outputs: new Map([['o', output]]), onstatechange: null };
      navigator.requestMIDIAccess = () => Promise.resolve(access);
    });
    await p2.setViewport({ width: 1200, height: 860 });
    await p2.goto(url, { waitUntil: 'networkidle0' });
    await p2.evaluate(() => localStorage.clear());
    await p2.reload({ waitUntil: 'networkidle0' });
    await sleep(200);
    assert.match(await p2.$eval('#midiOutText', (e) => e.textContent), /pianosta \(Vale-piano\)/);
    const notesOn = () => p2.evaluate(() => window.__sent.filter((x) => (x.d[0] & 0xf0) === 0x90 && x.d[2] > 0).map((x) => x.d));
    await p2.$eval('#midiOutTest', (e) => e.click());
    await sleep(1100);
    const ons = await notesOn();
    assert.deepEqual(ons.filter((d) => d[0] === 0x91).map((d) => d[1]), [60, 64, 67, 72], 'testisoitto pianolle kanavalla 2');
    assert.ok(ons.some((d) => d[0] === 0x99), 'metronomin naksaus rumpukanavalle');
    // nuotinluku: käyttäjän soitto kanavalla 1 kelpaa, mutta sitä ei lähetetä takaisin
    await p2.$eval('nav.tabs button[data-view=drill]', (e) => e.click());
    await p2.$eval('#dGo', (e) => e.click());
    const fb = () => p2.$eval('#dFeedback', (e) => e.textContent.trim());
    const n0 = (await notesOn()).length;
    const fb0 = await fb();
    await p2.evaluate(() => window.__midiIn.onmidimessage({ data: [0x91, 60, 90] }));
    await sleep(100);
    assert.equal(await fb(), fb0, 'oman kanavan kaiku tulkittiin soitoksi');
    await p2.evaluate(() => { window.__midiIn.onmidimessage({ data: [0x90, 60, 90] }); window.__midiIn.onmidimessage({ data: [0x80, 60, 0] }); });
    await sleep(100);
    assert.notEqual(await fb(), fb0, 'käyttäjän soitto ei antanut palautetta');
    assert.ok(!(await p2.evaluate(() => window.__sent.some((x) => (x.d[0] & 0x0f) === 0))), 'kanavalle 1 lähetettiin');
    assert.equal((await notesOn()).length, n0, 'käyttäjän soitto kaikui pianolle');
    // asetus pois: äänet takaisin puhelimeen, pianolle hiljaisuus
    await p2.$eval('#midiOutPref', (e) => { e.value = 'off'; e.dispatchEvent(new Event('change')); });
    assert.match(await p2.$eval('#midiOutText', (e) => e.textContent), /puhelimesta/);
    const n1 = (await notesOn()).length;
    await p2.$eval('#midiOutTest', (e) => e.click());
    await sleep(1100);
    assert.equal((await notesOn()).length, n1);
    await p2.close();
  });

  assert.deepEqual(errors, [], 'selaimen virheitä');
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
