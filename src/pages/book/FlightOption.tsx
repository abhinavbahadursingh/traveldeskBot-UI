import { lazy, Suspense, useState } from 'react';
import type { FlightCard } from '../../services/book';
import { fmt } from '../../lib/format';
import { stopsOf } from '../../lib/results';
import { airlineCode, airlineColour, badgeClass, factsFor, missingLine, selClass, stopsLabel } from './flightFacts';

// Leaflet and the map load only when someone opens a route.
const RouteDialog = lazy(() => import('./RouteDialog').then((m) => ({ default: m.RouteDialog })));

interface Props {
  o: FlightCard;
  tag: string | null;
  on: boolean;
  focusable: boolean; // roving tab stop: the selected card, else the first
  onPick: () => void;
  disabled?: boolean;
}

/** One flight in the picks grid: a radio in the "Flight options" group, plus its own
 *  "View route" button (a sibling: a button can't sit inside the card's button). */
export function FlightOption({ o, tag, on, focusable, onPick, disabled }: Props) {
  const { facts, missing } = factsFor(o);
  const unk = missingLine(missing);
  const code = airlineCode(o);
  const back = o.return_leg;
  const label = o.airline_name + ', ' + o.dep + ' to ' + o.arr + ', ' + stopsLabel(o)
    + (back ? ', return ' + back.dep + ' to ' + back.arr : '') + ', ' + fmt(o.price) + (back ? ' round trip' : '') + (tag ? ', ' + tag : '');
  const [routeOpen, setRouteOpen] = useState(false);
  return (
    <div className="bk-fl-wrap">
    <button
      className={'bk-fl' + (on ? ' sel' + selClass(tag) : '')}
      role="radio"
      aria-checked={on}
      aria-label={label}
      tabIndex={focusable ? 0 : -1}
      data-id={o.id}
      onClick={onPick}
      disabled={disabled}
    >
      <div className="bk-fl-top">
        <span className="bk-air"><span className="bk-al" style={{ background: airlineColour(code) }} aria-hidden="true">{code}</span><span>{o.airline_name}</span></span>
        <span className="bk-radio" aria-hidden="true">{on ? '✓' : ''}</span>
      </div>
      <div className="bk-times">
        <b>{o.dep}</b>
        <div className="bk-route">{o.duration}<div className={'ln' + (stopsOf(o) > 0 ? ' stop' : '')}></div>{stopsLabel(o)}</div>
        <b>{o.arr}{o.arr_day_offset > 0 && <sup>+{o.arr_day_offset}</sup>}</b>
      </div>
      <div className="bk-codes"><span>{o.origin}</span><span>{o.destination}</span></div>
      {back && (
        <div className="bk-back">
          <small>Return</small>
          <b>{back.dep}</b> {back.origin} → <b>{back.arr}{back.arr_day_offset > 0 && <sup>+{back.arr_day_offset}</sup>}</b> {back.destination}
          <span className="bk-back-stops">{back.stops === 0 ? 'Nonstop' : back.stops + ' stop' + (back.stops > 1 ? 's' : '')}</span>
        </div>
      )}
      <div className="bk-facts">
        {facts.map((f) => <span key={f.text} className={'bk-tag' + (f.tone === 'good' ? ' g' : f.tone === 'bad' ? ' r' : '')}>{f.text}</span>)}
      </div>
      {unk ? <div className="bk-unk">{unk}</div> : <div className="bk-unk" aria-hidden="true">{'\u00a0'}</div>}
      <div className="bk-price">
        <div><b>{fmt(o.price)}</b>{o.seller && <div className="bk-sold">Sold by {o.seller}</div>}</div>
        {tag && <span className={'bk-badge ' + badgeClass(tag)}>{tag}</span>}
      </div>
    </button>
    <div className="bk-fl-acts">
      <button type="button" className="bk-ghost bk-route-btn" aria-haspopup="dialog" aria-expanded={routeOpen}
        aria-label={'View route, ' + o.origin + ' to ' + o.destination + ', ' + o.airline_name + ' ' + o.dep}
        onClick={() => setRouteOpen((v) => !v)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5" /></svg>
        View route
      </button>
    </div>
    {routeOpen && (
      <Suspense fallback={null}>
        <RouteDialog card={o} onClose={() => setRouteOpen(false)} />
      </Suspense>
    )}
    </div>
  );
}

export function FlightOptionSkeleton() {
  return (
    <div className="bk-fl sk" aria-hidden="true">
      <span style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <span className="bk-sk" style={{ width: '26px', height: '26px', borderRadius: '7px' }}></span>
        <span className="bk-sk" style={{ width: '45%', height: '14px' }}></span>
      </span>
      <span className="bk-sk" style={{ width: '100%', height: '28px', marginTop: '6px' }}></span>
      <span className="bk-sk" style={{ width: '100%', height: '10px' }}></span>
      <span style={{ display: 'flex', gap: '6px' }}>
        <span className="bk-sk" style={{ width: '30%', height: '22px' }}></span>
        <span className="bk-sk" style={{ width: '30%', height: '22px' }}></span>
      </span>
      <span className="bk-sk" style={{ width: '100%', height: '1px', marginTop: '6px' }}></span>
      <span style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span className="bk-sk" style={{ width: '40%', height: '26px' }}></span>
        <span className="bk-sk" style={{ width: '25%', height: '22px', borderRadius: '99px' }}></span>
      </span>
    </div>
  );
}
