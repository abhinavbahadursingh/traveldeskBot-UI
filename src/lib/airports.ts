import type { AirportIndex } from './route';

let cached: Promise<AirportIndex> | null = null;

/** public/airports.json (scripts/build-airports.mjs), fetched once per page load and shared.
 *  A failed fetch isn't cached, so the next "View route" tries again. */
export function loadAirports(): Promise<AirportIndex> {
  cached ??= fetch(import.meta.env.BASE_URL + 'airports.json')
    .then((r) => {
      if (!r.ok) throw new Error('airports.json: HTTP ' + r.status);
      return r.json() as Promise<AirportIndex>;
    })
    .catch((e) => {
      cached = null;
      throw e;
    });
  return cached;
}
