import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { GeodesicLine } from 'leaflet.geodesic';
import 'leaflet/dist/leaflet.css';
import type { FlightCard } from '../../services/book';
import { loadAirports } from '../../lib/airports';
import { buildRoute, segmentsFromStops, type AirportIndex, type FlightRoute, type RouteStop } from '../../lib/route';
import { useDialogFocus } from '../../lib/useDialogFocus';

interface Props { card: FlightCard; onClose: () => void }

const ROLE_CLASS: Record<RouteStop['role'], string> = { Departure: 'dep', Layover: 'via', Arrival: 'arr' };

/** Popup text built as DOM nodes: airport names come from a dataset, never as HTML. */
function popup(s: RouteStop): HTMLElement {
  const el = document.createElement('div');
  el.className = 'bk-route-pop';
  const b = document.createElement('b');
  b.textContent = s.code;
  const name = document.createElement('div');
  name.textContent = s.airport!.name + (s.airport!.city ? ', ' + s.airport!.city : '');
  const role = document.createElement('small');
  role.textContent = s.role;
  el.append(b, name, role);
  return el;
}

/** The map: a marker per known stop, a great-circle line per leg whose two ends are known. */
function RouteMap({ route }: { route: FlightRoute }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, { scrollWheelZoom: false, worldCopyJump: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const points: L.LatLngExpression[] = [];
    for (const s of route.stops) {
      if (!s.airport) continue;
      const at: L.LatLngTuple = [s.airport.lat, s.airport.lon];
      points.push(at);
      L.marker(at, {
        icon: L.divIcon({ className: 'bk-route-pin ' + ROLE_CLASS[s.role], html: '', iconSize: [16, 16], iconAnchor: [8, 8], popupAnchor: [0, -8] }),
        title: s.code + ' · ' + s.role,
        alt: s.code,
      }).bindPopup(popup(s)).addTo(map);
    }
    const lines: GeodesicLine[] = [];
    for (const leg of route.legs) {
      if (!leg.from.airport || !leg.to.airport) continue;
      lines.push(new GeodesicLine(
        [[leg.from.airport.lat, leg.from.airport.lon], [leg.to.airport.lat, leg.to.airport.lon]],
        { steps: 8, color: '#2563eb', weight: 3, opacity: 0.85 },
      ).addTo(map));
    }

    const fit = () => {
      map.invalidateSize();
      // The curved lines bulge past the airports, so fit to them when there are any.
      const bounds = lines.reduce((b, l) => b.extend(l.getBounds()), L.latLngBounds(points));
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 8 });
      else map.setView([20, 0], 1);
    };
    fit();
    // The modal animates in: size the map again once it has its final size.
    const raf = requestAnimationFrame(fit);
    const timer = window.setTimeout(fit, 320);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); map.remove(); };
  }, [route]);
  return <div ref={ref} className="bk-route-map" role="img" aria-label={'Map of the route ' + route.stops.map((s) => s.code).join(' to ')} />;
}

const Day = ({ n }: { n: number }) => (n > 0 ? <sup>+{n}</sup> : null);
const place = (s: RouteStop) => (s.airport ? s.airport.city || s.airport.name : 'Airport not in our list');

/** "View route": the flight's path on a map, then each leg and layover. */
export function RouteDialog({ card, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  const [airports, setAirports] = useState<AirportIndex | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadAirports().then((a) => { if (live) setAirports(a); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  const segments = useMemo(
    () => (card.segments?.length ? card.segments : segmentsFromStops(card.origin, card.stop_airports, card.destination)),
    [card],
  );
  // Without the dataset (still loading or failed) the timeline still shows, with codes only.
  const route = useMemo(() => buildRoute(segments, airports, card.duration_seconds), [segments, airports, card.duration_seconds]);
  const anyOnMap = route.stops.some((s) => s.airport);

  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href]')];
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const title = route.stops.map((s) => s.code).join(' → ') || card.origin + ' → ' + card.destination;
  return createPortal(
    <div className="bk-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="bk-modal-box bk-route-box" role="dialog" aria-modal="true" aria-labelledby="bk-route-title" onKeyDown={trap}>
        <div className="bk-modal-h">
          <div>
            <h2 id="bk-route-title">{title}</h2>
            <p>{card.airline_name} · {route.stopsLabel}{route.total ? ' · ' + route.total + ' total' : ''}</p>
          </div>
          <button className="bk-ghost bk-modal-x" onClick={onClose} aria-label="Close route">✕</button>
        </div>

        <div className="bk-route-body">
          {airports && anyOnMap ? <RouteMap route={route} />
            : <div className="bk-route-map bk-route-msg">{failed ? 'The map couldn’t load. The stops are listed below.' : airports ? 'No map: these airports aren’t in our list.' : 'Loading map…'}</div>}

          <ol className="bk-route-tl" aria-label="Legs and layovers">
            {route.legs.map((leg, i) => (
              <li key={i}>
                <div className="bk-route-leg">
                  <span className="pt" aria-hidden="true" />
                  <div>
                    <b>{leg.from.code} {leg.dep ?? ''}<Day n={leg.depDay} /> → {leg.to.code} {leg.arr ?? ''}<Day n={leg.arrDay} /></b>
                    <small>{[leg.flight, leg.duration].filter(Boolean).join(' · ') || 'Flight details not given'}</small>
                    <small className="nm">{place(leg.from)} → {place(leg.to)}</small>
                  </div>
                </div>
                {route.layovers[i] && (
                  <div className="bk-route-lay">
                    Layover in <b>{route.layovers[i].stop.code}</b>
                    {route.layovers[i].stop.airport && <> ({route.layovers[i].stop.airport!.city || route.layovers[i].stop.airport!.name})</>}
                    {route.layovers[i].duration ? ' · ' + route.layovers[i].duration : ''}
                  </div>
                )}
              </li>
            ))}
          </ol>
          <p className="bk-route-sum">
            <span>{route.stopsLabel}</span>
            <span>Total trip time: <b>{route.total ?? '—'}</b></span>
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
