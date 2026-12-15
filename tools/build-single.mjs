// Kokoaa koko sivun yhdeksi HTML-tiedostoksi (dist/pianokoulu.html), joka toimii
// ilman palvelinta: esim. avattuna suoraan tiedostona tai ladattuna mihin tahansa.
// Käyttö:  npx esbuild --version  (asentuu tarvittaessa)  ja  node tools/build-single.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = await build({
  entryPoints: [join(root, 'js/app.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  target: ['safari14'],
});
const js = res.outputFiles[0].text;
// Fontit upotetaan data-URI:ina, jotta yksitiedostoversiokin saa Pehmo-teeman fontit.
const css = readFileSync(join(root, 'css/style.css'), 'utf8')
  .replace(/url\(\.\.\/fonts\/([\w.-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(root, 'fonts', f)).toString('base64')})`);
const icon = readFileSync(join(root, 'icon.svg'), 'utf8');
let html = readFileSync(join(root, 'index.html'), 'utf8');
html = html
  .replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
  .replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', () => `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">`)
  .replace('<script type="module" src="js/app.js"></script>', () => `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/pianokoulu.html'), html);
console.log('dist/pianokoulu.html', Math.round(html.length / 1024), 'kt');
