import { PolicyBadge } from '../../components/PolicyBadge';
import { useState, type ReactNode } from 'react';
import { Icon } from '../../components/ui/Icon';
import { fmt } from '../../lib/format';
import { budgetUse, deg, packingTip, routeTitle, sky, skyWord, tripLine, weekday } from '../../lib/planView';
import type { BookingPart, Plan, PlanFact, PlanFlight, PlanPlace, PlanStay, PlanWeather } from '../../services/plan';
import { PlacePhotosModal } from '../../components/PlacePhotosModal';
import { cardClick } from '../../lib/cardClick';

/** Total, with the existing tick when it changes. */
export function Total({ value, className = 'pl-total' }: { value: number | null; className?: string }) {
  return <b className={className}><span key={value ?? 'none'} className="bk-tick">{fmt(value)}</span></b>;
}

export function BudgetLeft({ total, budget }: { total: number | null; budget: number | null }) {
  const use = budgetUse(total, budget);
  if (!use) return null;
  return use.left >= 0
    ? <span className="pl-left">{fmt(use.left)} under budget</span>
    : <span className="pl-left over">{fmt(-use.left)} over budget</span>;
}

/** The plan's main button: lock the plan, then check out its cart. */
export interface PlanAction { label: string; icon: 'lock' | 'arrowRight'; onClick: () => void; disabled: boolean }

interface SummaryProps {
  plan: Plan;
  action: PlanAction;
  onFact: (f: PlanFact) => void;
  /** Secondary actions (Save trip / Share), shown under the main button. */
  extra?: ReactNode;
}

export function SummaryCard({ plan, action, onFact, extra }: SummaryProps) {
  const use = budgetUse(plan.total, plan.budget);
  const assumed = plan.facts.some((f) => !f.said);
  return (
    <section className="bk-panel pl-summary" aria-labelledby="pl-route">
      <div className="pl-summary-top">
        <div className="pl-summary-title">
          <div className="bk-eyebrow">Your plan</div>
          <h1 id="pl-route">{routeTitle(plan)}</h1>
          {tripLine(plan) && <p className="bk-greet">{tripLine(plan)}</p>}
        </div>
        {plan.total != null && (
          <div className="pl-budget">
            <div className="pl-budget-row">
              <Total value={plan.total} />
              {plan.budget != null && <span className="pl-of">of {fmt(plan.budget)} budget</span>}
            </div>
            {use && (
              <div className="bk-bar" role="meter" aria-label="Budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(use.pct)}>
                <i className={use.left < 0 ? 'over' : ''} style={{ width: use.pct + '%' }} />
              </div>
            )}
            <BudgetLeft total={plan.total} budget={plan.budget} />
          </div>
        )}
        <div className="pl-actions">
          <button type="button" className="bk-primary pl-book" onClick={action.onClick} disabled={action.disabled}>
            {action.label}
            <Icon name={action.icon} size={16} />
          </button>
          {extra && <div className="pl-actions-more">{extra}</div>}
        </div>
      </div>
      {plan.booking && <BookingStatus plan={plan} />}
      {plan.errors.length > 0 && (
        <ul className="pl-errors" aria-label="Couldn’t get everything">
          {plan.errors.map((e) => <li key={e.step} className="bk-err">{e.message}</li>)}
        </ul>
      )}
      <HeadsUp lines={plan.headsUp} />
      {plan.layoutRequests.length > 0 && (
        <div className="pl-changes" aria-label="Your changes, kept in the plan">
          <span className="pl-facts-h">Your changes</span>
          {plan.layoutRequests.map((r) => <span key={r} className="bk-chip pl-fact said">{r}</span>)}
        </div>
      )}
      {plan.facts.length > 0 && (
        <div className="pl-facts" aria-label="What I understood">
          <span className="pl-facts-h">What I understood</span>
          {plan.facts.map((f) => (
            <button
              key={f.label + f.said}
              type="button"
              className={'bk-chip pl-fact ' + (f.said ? 'said' : 'assumed')}
              onClick={() => onFact(f)}
              title={f.said ? 'You said this' : 'I assumed this. Tap to change'}
            >
              {f.label}
              <span className="sr-only">{f.said ? ' (you said this)' : ' (assumed, tap to change)'}</span>
            </button>
          ))}
          <span className="pl-legend" aria-hidden="true">
            <span><i className="said" />You said</span>
            {assumed && <span><i className="assumed" />I assumed · tap to change</span>}
          </span>
        </div>
      )}
    </section>
  );
}

const hhmm = (iso: string | null | undefined) => (iso ? (/T(\d{2}:\d{2})/.exec(iso)?.[1] ?? iso) : '');

function partLine(label: string, b: BookingPart | null) {
  if (!b) return null;
  const extra = [b.pnr && 'PNR ' + b.pnr, b.confirmation && 'Confirmation ' + b.confirmation].filter(Boolean).join(' · ');
  return (
    <li>
      <b>{label}</b>
      <span>{b.message}{extra ? ' · ' + extra : ''}</span>
      {b.payUrl && <a className="bk-link" href={b.payUrl} target="_blank" rel="noreferrer">Approve payment</a>}
      {b.ticketUrl && <a className="bk-link" href={b.ticketUrl} target="_blank" rel="noreferrer">Ticket</a>}
    </li>
  );
}

/** Flight first (through the normal booking flow), then the stay once LetsFG allows it. */
function BookingStatus({ plan }: { plan: Plan }) {
  const b = plan.booking!;
  return (
    <ul className="pl-booking" role="status" aria-label="Booking progress">
      {partLine('Flight', b.flight)}
      {partLine('Stay', b.stay)}
    </ul>
  );
}

interface FlightsProps {
  plan: Plan;
  busy: boolean;
  onPick: (f: PlanFlight) => void;
  onDrop: (accept: boolean) => void;
  /** Re-check the fare now and watch its price (LetsFG can't hold flight fares). */
  onHold?: () => void;
}

/** The best option; the others open inline. */
export function FlightsCard({ plan, busy, onPick, onDrop, onHold }: FlightsProps) {
  const [open, setOpen] = useState(false);
  const [best, ...alts] = plan.flights;
  const drop = plan.priceDrop;
  const dropped = drop ? plan.flights.find((f) => f.id === drop.flightId) : null;
  if (!best) {
    return (
      <section className="bk-panel pl-card" aria-label="Flights">
        <span className="pl-label">Flights</span>
        <p className="bk-quiet">No flights in this plan.</p>
      </section>
    );
  }
  const watching = !!plan.hold?.watching;
  const canHold = !!onHold && plan.owner && plan.status === 'planned' && !watching && !plan.booking;
  return (
    <section className="bk-panel pl-card" aria-label="Flights">
      <div className="pl-card-h">
        <span className="pl-label">{plan.trip.end && plan.trip.end !== plan.trip.start ? 'Flights · round trip' : 'Flight'}</span>
        {alts.length > 0 && (
          <button type="button" className="bk-link" aria-expanded={open} aria-controls="pl-alts" onClick={() => setOpen(!open)}>
            {open ? 'Hide' : alts.length + (alts.length === 1 ? ' more option' : ' more options')}
          </button>
        )}
      </div>
      <div className="pl-line"><b>{best.name}</b>{best.price != null && <b className="pl-price">{fmt(best.price)}</b>}</div>
      {best.sub && <small className="pl-sub">{best.sub}</small>}
      {best.policy && <div className="pl-policy"><PolicyBadge policy={best.policy} /></div>}
      {watching && (
        <div className="bk-comparing pl-hold">
          <Icon name="eye" size={16} />
          <span><b>Watching price</b><small>Fares can’t be held, so I re-check this one. If it drops, I’ll ask before switching.</small></span>
        </div>
      )}
      {canHold && (
        <button type="button" className="bk-chip pl-hold-btn" onClick={onHold} disabled={busy}>
          <Icon name="eye" size={15} aria-hidden="true" />Hold &amp; watch price
        </button>
      )}
      {drop && (
        <div className="bk-trip-note pl-drop" role="status">
          <span>
            Price dropped{dropped ? ' on ' + dropped.name : ''}: now {fmt(drop.price)}{drop.was != null ? ' (was ' + fmt(drop.was) + ')' : ''}. Switch?
          </span>
          <span className="pl-drop-acts">
            <button type="button" className="bk-ghost" onClick={() => onDrop(true)} disabled={busy}>Switch</button>
            <button type="button" className="bk-ghost" onClick={() => onDrop(false)} disabled={busy}>Keep this fare</button>
          </span>
        </div>
      )}
      {open && (
        <div id="pl-alts" className="pl-alts fade">
          {alts.map((f) => (
            <button key={f.id} type="button" className="pl-alt" onClick={() => { setOpen(false); onPick(f); }} disabled={busy}>
              <span><b>{f.name}</b>{f.sub && <small>{f.sub}</small>}{f.policy && <PolicyBadge policy={f.policy} compact />}</span>
              {f.price != null && <b className="pl-price">{fmt(f.price)}</b>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function StayCard({ stay, onChange, held, onDetails, alternatives = [] }: { stay: PlanStay | null; onChange: () => void; held?: boolean; onDetails?: () => void; alternatives?: PlanStay[] }) {
  return (
    <section className={'bk-panel pl-card' + (stay && onDetails ? ' hd-clickable' : '')} aria-label="Stay" onClick={stay ? cardClick(onDetails) : undefined}>
      <div className="pl-card-h">
        <span className="pl-label">Stay{stay?.nights ? ' · ' + stay.nights + (stay.nights === 1 ? ' night' : ' nights') : ''}</span>
        <button type="button" className="bk-link" onClick={onChange}>Change</button>
      </div>
      {stay ? (
        <>
          <div className="pl-line"><b>{stay.name}</b>{stay.price != null && <b className="pl-price">{fmt(stay.price)}</b>}</div>
          {stay.sub && <small className="pl-sub">{stay.sub}</small>}
          {(stay.stars || stay.rating) && (
            <small className="pl-sub">{[stay.stars && stay.stars + '★', stay.rating && stay.rating + ' guest rating'].filter(Boolean).join(' · ')}</small>
          )}
          {held && stay.rateHeldUntil && <small className="pl-sub">Rate held until {hhmm(stay.rateHeldUntil)}</small>}
          {stay.policy && <div className="pl-policy" onClick={(e) => e.stopPropagation()}><PolicyBadge policy={stay.policy} /></div>}
          {alternatives.map((a) => (
            // The best stay overall, out of the travel policy: shown after the in-policy one chosen.
            <div key={a.name} className="pl-alt pl-stay-alt" onClick={(e) => e.stopPropagation()}>
              <span><small>Best overall, outside the policy</small><b>{a.name}</b>{a.sub && <small>{a.sub}</small>}<PolicyBadge policy={a.policy} /></span>
              {a.price != null && <b className="pl-price">{fmt(a.price)}</b>}
            </div>
          ))}
          {onDetails && <button type="button" className="hd-open" onClick={onDetails} aria-haspopup="dialog">View details<span className="hd-sr"> of {stay.name}</span></button>}
        </>
      ) : <p className="bk-quiet">No stay in this plan.</p>}
    </section>
  );
}

export function SkyIcon({ code, size = 26 }: { code: number | null; size?: number }) {
  return <Icon name={sky(code)} size={size} className="pl-sky" aria-label={skyWord(code)} role="img" />;
}

export function WeatherCard({ weather, place, tip, note, selectedDate }: { weather: PlanWeather[]; place: string; tip: string; note?: string; selectedDate: string }) {
  const shown = weather.slice(0, 3);
  const line = tip || packingTip(shown);
  return (
    <section className="bk-panel pl-card" aria-labelledby="pl-wx">
      <div className="pl-card-h"><h2 id="pl-wx">Weather{place ? ' in ' + place : ''}</h2><small className="pl-sub">Forecast</small></div>
      {shown.length ? (
        <div className="pl-wx">
          {shown.map((w) => (
            <div key={w.date} className={'pl-wx-day' + (w.date === selectedDate ? ' on' : '')} aria-current={w.date === selectedDate ? 'date' : undefined}>
              <small>{weekday(w.date)}</small>
              <SkyIcon code={w.code} size={20} />
              <b>{deg(w.hi)}<span> / {deg(w.lo)}</span></b>
            </div>
          ))}
        </div>
      ) : <p className="bk-quiet">{note || 'No forecast for these dates yet.'}</p>}
      {line && <p className="pl-tip">{line}</p>}
    </section>
  );
}

export function PlacesCard({ places }: { places: Plan['places'] }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<PlanPlace | null>(null);
  const shown = all ? places : places.slice(0, 3);
  const more = places.length - 3;
  return (
    <section className="bk-panel pl-card" aria-labelledby="pl-see">
      <div className="pl-card-h">
        <h2 id="pl-see">Worth seeing</h2>
        {more > 0 && <button type="button" className="bk-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'See ' + more + ' more'}</button>}
      </div>
      {shown.length ? (
        <ul className="pl-places">
          {shown.map((p) => (
            <li key={p.name} className="pl-place fade">
              <button type="button" className="pl-place-btn" aria-haspopup="dialog" onClick={() => setOpen(p)}>
                {p.photo
                  ? <img src={p.photo} alt="" loading="lazy" />
                  : <span className="pl-photo" aria-hidden="true"><Icon name="image" size={20} /></span>}
                <span className="pl-what"><b>{p.name}</b>{p.sub && <small>{p.sub}</small>}<span className="hd-sr">, see photos</span></span>
                <Icon name="chevron" size={16} className="pp-more" aria-hidden="true" />
              </button>
              {p.inPlan && <span className="bk-tag g">In plan</span>}
            </li>
          ))}
        </ul>
      ) : <p className="bk-quiet">No places suggested.</p>}
      {open && <PlacePhotosModal name={open.name} sub={open.sub} photo={open.photo} lat={open.lat} lng={open.lng} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function TipsCard({ tips }: { tips: string[] }) {
  if (!tips.length) return null;
  return (
    <section className="bk-panel pl-card" aria-labelledby="pl-tips">
      <h2 id="pl-tips">Good to know</h2>
      <ul className="pl-tips">{tips.slice(0, 3).map((t) => <li key={t}>{t}</li>)}</ul>
    </section>
  );
}

/** What to know or confirm before booking (overrun and fixes, assumptions, visas, failed checks). */
export function HeadsUp({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <div className="pl-heads" role="note" aria-label="Heads-up">
      <span className="pl-facts-h">Heads-up</span>
      <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}

/** The whole trip: live prices and labelled estimates, each with where it came from. */
export function CostCard({ plan }: { plan: Plan }) {
  const c = plan.costs;
  if (!c) return null;
  const many = (plan.trip.travellers ?? 1) > 1;
  return (
    <section className="bk-panel pl-card" aria-labelledby="pl-costs">
      <h2 id="pl-costs">Trip cost</h2>
      <table className="pl-costs">
        <thead>
          <tr><th scope="col">Item</th>{many && <th scope="col">Each</th>}<th scope="col">{many ? 'All' : 'Cost'}</th></tr>
        </thead>
        <tbody>
          {c.lines.map((l) => (
            <tr key={l.item}>
              <th scope="row">
                {l.item}
                <small title={l.source}>{l.estimate ? 'Estimate' : 'Live price'}{l.note ? ' · ' + l.note : ''}</small>
              </th>
              {many && <td>{l.estimate ? '~' : ''}{fmt(l.perPerson)}</td>}
              <td>{l.estimate ? '~' : ''}{fmt(l.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th scope="row">Total</th>{many && <td>{fmt(c.perPerson)}</td>}<td><b>{fmt(c.total)}</b></td></tr>
        </tfoot>
      </table>
      {c.covers !== 'all' && <p className="bk-quiet">Your budget covers flights and hotel: {fmt(c.compared)} of it is used.</p>}
      {c.fixes.length > 0 && (
        <>
          <p className="pl-left over">{fmt(c.overBy)} over budget. Cheapest changes:</p>
          <ul className="pl-tips">{c.fixes.map((f) => <li key={f.text}>{f.text}: saves {fmt(f.saves)}</li>)}</ul>
        </>
      )}
      <details className="pl-sources">
        <summary>Where the estimates come from</summary>
        <ul>{[...new Set(c.lines.filter((l) => l.estimate).map((l) => l.source))].map((s) => <li key={s}>{s}</li>)}</ul>
      </details>
    </section>
  );
}
