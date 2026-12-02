// A flight's route as stops and legs, for the "View route" map and timeline.
// Pure: no React, no Leaflet, so a Slack "View route" message can reuse it.

/** One leg as the bot's card sends it. Times are the airport's local time ("2026-12-05T07:10"). */
export interface RouteSegment {
  origin: string;
  destination: string;
  airline?: string | null;
  flight_no?: string | null;
  departure?: string | null;
  arrival?: string | null;
  duration_seconds?: number | null;
}

/** public/airports.json: IATA code → [name, city, latitude, longitude, state/region, ISO country] (from OurAirports).
 *  Older builds have only the first four. */
export type AirportIndex = Record<string, [string, string, number, number, string?, string?]>;

export interface Airport { code: string; name: string; city: string; lat: number; lon: number; region: string; country: string }

export type StopRole = 'Departure' | 'Layover' | 'Arrival';

/** airport is null when the code isn't in the dataset: no marker, the code is shown as text. */
export interface RouteStop { code: string; role: StopRole; airport: Airport | null }

export interface RouteLeg {
  from: RouteStop;
  to: RouteStop;
  dep: string | null; // "07:10"
  arr: string | null;
  depDay: number; // days after the first departure (+1 shown next to the time)
  arrDay: number;
  flight: string | null; // "6E 2001", else the airline code
  duration: string | null; // "2h 05m"
}

export interface RouteLayover { stop: RouteStop; duration: string | null }

export interface FlightRoute {
  stops: RouteStop[];
  legs: RouteLeg[];
  layovers: RouteLayover[]; // layovers[i] sits between legs[i] and legs[i + 1]
  total: string | null;
  stopsLabel: string; // "Non-stop", "1 stop", "2 stops"
}

/** "2h 05m", like the card's duration. */
export function durationText(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const mins = Math.round(seconds / 60);
  return Math.floor(mins / 60) + 'h ' + String(mins % 60).padStart(2, '0') + 'm';
}

export function stopsText(n: number): string {
  return n <= 0 ? 'Non-stop' : n === 1 ? '1 stop' : n + ' stops';
}

/** Local wall-clock time as minutes since the epoch: only for differences at the same airport. */
const wallMinutes = (iso: string | null | undefined): number | null => {
  const m = iso && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : null;
};
const dayOf = (iso: string | null | undefined): number | null => {
  const t = wallMinutes(iso);
  return t == null ? null : Math.floor(t / 1440);
};
const hhmm = (iso: string | null | undefined) => (iso && /T(\d{2}:\d{2})/.exec(iso)?.[1]) || null;

function flightLabel(s: RouteSegment): string | null {
  const no = (s.flight_no || '').replace(/[\s-]/g, '').toUpperCase();
  const airline = (s.airline || '').toUpperCase();
  if (!no) return airline || null;
  const full = /^\d+[A-Z]?$/.test(no) ? airline + no : no; // "2001" + airline "6E"
  const m = /^([A-Z]{2}|\d[A-Z]|[A-Z]\d|[A-Z]{3})(\d{1,4}[A-Z]?)$/.exec(full);
  return m ? m[1] + ' ' + m[2] : full;
}

export function airportOf(code: string, airports: AirportIndex | null): Airport | null {
  const row = airports?.[code.toUpperCase()];
  if (!row) return null;
  const [name, city, lat, lon, region = '', country = ''] = row;
  return Number.isFinite(lat) && Number.isFinite(lon) ? { code: code.toUpperCase(), name, city, lat, lon, region, country } : null;
}

let countryNames: Intl.DisplayNames | null | undefined;
/** "IN" → "India" (the browser's own country names); the code itself if unknown. */
export function countryName(code: string): string {
  if (!code) return '';
  if (countryNames === undefined) {
    try { countryNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { countryNames = null; }
  }
  try { return countryNames?.of(code.toUpperCase()) || code; } catch { return code; }
}

/** "Mumbai, Maharashtra, India": city, state/region and country, skipping repeats and blanks. */
export function airportLocation(a: Pick<Airport, 'city' | 'region' | 'country'>): string {
  const parts: string[] = [];
  for (const p of [a.city, a.region, countryName(a.country)]) {
    const t = (p || '').trim();
    if (t && !parts.some((x) => x.toLowerCase() === t.toLowerCase())) parts.push(t);
  }
  return parts.join(', ');
}

/** Legs with no times, for a card saved before the bot sent segments: origin → stops → destination. */
export function segmentsFromStops(origin: string, stops: string[] | undefined, destination: string): RouteSegment[] {
  const codes = [origin, ...(stops || []), destination].filter(Boolean);
  return codes.slice(1).map((to, i) => ({ origin: codes[i], destination: to }));
}

/**
 * Stops are the first leg's origin plus every leg's destination. totalSeconds is the trip's
 * total from the card when known (time zones make local times unreliable for it).
 */
export function buildRoute(segments: RouteSegment[], airports: AirportIndex | null, totalSeconds?: number | null): FlightRoute {
  const legsIn = segments.filter((s) => s.origin && s.destination);
  const codes = legsIn.length ? [legsIn[0].origin, ...legsIn.map((s) => s.destination)] : [];
  const stops: RouteStop[] = codes.map((code, i) => ({
    code: code.toUpperCase(),
    role: i === 0 ? 'Departure' : i === codes.length - 1 ? 'Arrival' : 'Layover',
    airport: airportOf(code, airports),
  }));

  const day0 = dayOf(legsIn[0]?.departure);
  const offset = (iso: string | null | undefined) => {
    const d = dayOf(iso);
    return d == null || day0 == null ? 0 : Math.max(0, d - day0);
  };
  const legs: RouteLeg[] = legsIn.map((s, i) => ({
    from: stops[i],
    to: stops[i + 1],
    dep: hhmm(s.departure),
    arr: hhmm(s.arrival),
    depDay: offset(s.departure),
    arrDay: offset(s.arrival),
    flight: flightLabel(s),
    duration: durationText(s.duration_seconds),
  }));

  // Arrival and the next departure are both in the layover airport's local time.
  const layoverSeconds = legsIn.slice(1).map((s, i) => {
    const a = wallMinutes(legsIn[i].arrival), d = wallMinutes(s.departure);
    return a != null && d != null && d >= a ? (d - a) * 60 : null;
  });
  const layovers: RouteLayover[] = layoverSeconds.map((sec, i) => ({ stop: stops[i + 1], duration: durationText(sec) }));

  let total = durationText(totalSeconds);
  if (!total) {
    const parts = [...legsIn.map((s) => s.duration_seconds ?? null), ...layoverSeconds];
    if (parts.length && parts.every((p) => p != null)) total = durationText(parts.reduce((a, b) => a! + b!, 0));
  }

  return { stops, legs, layovers, total, stopsLabel: stopsText(Math.max(0, stops.length - 2)) };
}
