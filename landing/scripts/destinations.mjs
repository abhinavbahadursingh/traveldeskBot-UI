// Writes the destination pages: landing/destinations/<slug>/index.html, one per entry in
// destinations/content.mjs (page layout: destination-page.mjs). Run: npm run destinations;
// the landing build runs it first. The pages are committed; edit content.mjs, not the HTML.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESTINATIONS } from '../destinations/content.mjs';
import { page } from './destination-page.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

for (const d of DESTINATIONS) {
  const file = join(ROOT, 'destinations', d.slug, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, page(d, DESTINATIONS));
  console.log('wrote', file.slice(ROOT.length + 1));
}
