// Copies the game client into dist/ so it can be served next to the backend.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const f of ['index.html', 'css', 'js']) cpSync(join(ROOT, f), join(OUT, f), { recursive: true });
console.log('Built client into dist/');
