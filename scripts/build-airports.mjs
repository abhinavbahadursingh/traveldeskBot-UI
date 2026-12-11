// Builds public/airports.json from OurAirports' airports.csv, for the "View route" map.
//
//   curl -LO https://davidmegginson.github.io/ourairports-data/airports.csv
//   curl -LO https://davidmegginson.github.io/ourairports-data/regions.csv
//   node scripts/build-airports.mjs airports.csv regions.csv
//
// Output: { "DEL": ["Indira Gandhi International Airport", "New Delhi", 28.5665, 77.1031, "Delhi", "IN"], ... }
// = [name, city, lat, lon, state/region, ISO country code]. regions.csv is optional (region left "").
// Only rows with an IATA code; when two share a code, the one with scheduled service and the
// bigger airport type wins. Coordinates are rounded to 4 places (~11 m).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
const regionsSrc = process.argv[3];
if (!src) {
  console.error('usage: node scripts/build-airports.mjs <airports.csv> [regions.csv]');
  process.exit(1);
}

/** RFC 4180 rows: quoted fields may hold commas, doubled quotes and newlines. */
function* rows(text) {
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      yield row; row = [];
    } else field += c;
  }
  if (field || row.length) { row.push(field); yield row; }
}

const RANK = { large_airport: 4, medium_airport: 3, small_airport: 2, seaplane_base: 1 };
const score = (r) => (r.scheduled_service === 'yes' ? 10 : 0) + (RANK[r.type] || 0);
const round = (n) => Math.round(Number(n) * 1e4) / 1e4;

const it = rows(readFileSync(src, 'utf8'));
const head = it.next().value;
const best = new Map();
for (const cells of it) {
  const r = Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']));
  const code = r.iata_code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || r.type === 'closed') continue;
  if (!Number.isFinite(Number(r.latitude_deg)) || !Number.isFinite(Number(r.longitude_deg))) continue;
  const prev = best.get(code);
  if (!prev || score(r) > score(prev)) best.set(code, r);
}

// ISO 3166-2 code ("IN-MH") → name ("Maharashtra"); OurAirports' placeholder regions are dropped.
const regions = new Map();
if (regionsSrc) {
  const rit = rows(readFileSync(regionsSrc, 'utf8'));
  const rhead = rit.next().value;
  for (const cells of rit) {
    const g = Object.fromEntries(rhead.map((h, i) => [h, cells[i] ?? '']));
    if (g.code && g.name && !/unassigned/i.test(g.name)) regions.set(g.code, g.name);
  }
}

const out = {};
for (const code of [...best.keys()].sort()) {
  const r = best.get(code);
  out[code] = [r.name, r.municipality || '', round(r.latitude_deg), round(r.longitude_deg), regions.get(r.iso_region) || '', r.iso_country || ''];
}
const dest = fileURLToPath(new URL('../public/airports.json', import.meta.url));
writeFileSync(dest, JSON.stringify(out) + '\n');
console.log(Object.keys(out).length + ' airports → ' + dest);
