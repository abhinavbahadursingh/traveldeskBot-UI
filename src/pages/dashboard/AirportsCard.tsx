import { useEffect, useMemo, useState } from 'react';
import { loadAirports } from '../../lib/airports';
import { airportLocation, airportOf, type AirportIndex } from '../../lib/route';

type Role = 'Departure' | 'Stop' | 'Arrival';

/** Airport codes of a booking in travel order, from bookings.details (the bot's pick):
 *  each leg in `signature`, else `airports`, else origin → destination. Repeats (a return leg) are shown once. */
export function bookingAirports(details: string | null): { code: string; role: Role }[] {
  let d: Record<string, unknown> = {};
  try {
    const p = details ? JSON.parse(details) : null;
    if (p && typeof p === 'object' && !Array.isArray(p)) d = p;
  } catch {
    return [];
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase() : '');
  let codes: string[] = [];
  if (Array.isArray(d.signature) && d.signature.length) {
    for (const leg of d.signature) if (Array.isArray(leg)) codes.push(str(leg[2]), str(leg[3]));
  }
  if (!codes.filter(Boolean).length && Array.isArray(d.airports)) codes = d.airports.map(str);
  if (!codes.filter(Boolean).length) codes = [str(d.origin), str(d.destination)];
  const origin = str(d.origin) || codes.find(Boolean) || '';
  const destination = str(d.destination) || codes.filter(Boolean).pop() || '';
  const seen = new Set<string>();
  const out: { code: string; role: Role }[] = [];
  for (const c of codes) {
    if (!/^[A-Z]{3}$/.test(c) || seen.has(c)) continue;
    seen.add(c);
    out.push({ code: c, role: c === origin ? 'Departure' : c === destination ? 'Arrival' : 'Stop' });
  }
  // Keep departure first and arrival last even if the legs came in another order.
  const rank: Record<Role, number> = { Departure: 0, Stop: 1, Arrival: 2 };
  return out.sort((a, b) => rank[a.role] - rank[b.role]);
}

/** Full name and location (city, state, country) of every airport on the booking. */
export function AirportsCard({ details }: { details: string | null }) {
  const stops = useMemo(() => bookingAirports(details), [details]);
  const [index, setIndex] = useState<AirportIndex | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!stops.length) return;
    let alive = true;
    loadAirports().then((a) => alive && setIndex(a), () => alive && setFailed(true));
    return () => { alive = false; };
  }, [stops.length]);

  if (!stops.length) return null;
  return (
    <section className="panel airports" aria-labelledby="ap-h">
      <h3 id="ap-h" className="ap-h">Airports</h3>
      <ol className="ap-list">
        {stops.map(({ code, role }) => {
          const a = airportOf(code, index);
          return (
            <li key={code} className="ap-item">
              <span className={'ap-role ap-' + role.toLowerCase()}>{role}</span>
              <div className="ap-main">
                <div className="ap-name"><span className="mono ap-code">{code}</span>{a ? a.name : !index && !failed ? 'Loading…' : 'Airport not in the list'}</div>
                {a && <div className="ap-loc">{airportLocation(a)}</div>}
              </div>
            </li>
          );
        })}
      </ol>
      {failed && <p className="muted-t" style={{ margin: 0, fontSize: '12.5px' }}>Couldn’t load airport names — showing codes only.</p>}
    </section>
  );
}
