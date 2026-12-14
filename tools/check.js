// Tarkistaa, että kaikki moduulit kääntyvät yhteen (import-polut kunnossa)
// ja että dist/pianokoulu.html vastaa nykyistä koodia.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist/pianokoulu.html');
const before = readFileSync(dist, 'utf8');
execFileSync(process.execPath, [join(root, 'tools/build-single.mjs')], { stdio: 'inherit' });
const after = readFileSync(dist, 'utf8');
if (before !== after) {
  console.error('dist/pianokoulu.html oli vanhentunut. Aja "npm run build" ja lisää muutos PR:ään.');
  process.exit(1);
}
console.log('Tarkistus OK.');
