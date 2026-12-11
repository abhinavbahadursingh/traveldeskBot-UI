import { PolicyBadge } from './PolicyBadge';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './ui/Icon';
import { useDialogFocus } from '../lib/useDialogFocus';
import { copyText, formatDate, formatStamp, price } from '../lib/trips';
import { getHotelDetails, HotelDetailsError, type HotelDetails, type HotelRoom, type HotelSource } from '../services/hotels';
import '../styles/hotelDetails.css';

/** What the popup shows: loading, the details, or an error. */
export type DetailsState =
  | { kind: 'loading' }
  | { kind: 'ready'; details: HotelDetails }
  | { kind: 'error'; message: string; expired?: boolean };

interface Props {
  hotelId: string;
  source: HotelSource;
  /** Shown as the title while the details load. */
  name?: string;
  onClose: () => void;
  /** The /hotels page: a Book button on each room that has a `key`. */
  onBook?: (room: HotelRoom, details: HotelDetails) => void;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
const NA = 'Not available';

/** Keeps Tab and Shift+Tab inside the dialog. */
export function trapTab(e: KeyboardEvent<HTMLElement>, box: HTMLElement | null) {
  if (e.key !== 'Tab' || !box) return;
  const all = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('hidden'));
  if (!all.length) { e.preventDefault(); return; }
  const first = all[0], last = all[all.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !box.contains(active))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}

/** "View details" for one hotel: the planner's stay, a saved trip's hotel or a shared preview's. */
export function HotelDetailsModal({ hotelId, source, name, onClose, onBook }: Props) {
  const [state, setState] = useState<DetailsState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(source);

  useEffect(() => {
    const ctl = new AbortController();
    setState({ kind: 'loading' });
    getHotelDetails(hotelId, source, ctl.signal).then(
      (details) => setState({ kind: 'ready', details }),
      (e: Error) => {
        if (e.name === 'AbortError') return;
        const expired = e instanceof HotelDetailsError && e.code === 'search_expired';
        setState({ kind: 'error', message: e.message || 'Couldn’t load the hotel’s details.', expired });
      },
    );
    return () => ctl.abort();
  }, [hotelId, key, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(<HotelDetailsDialog state={state} name={name} onClose={onClose} onRetry={() => setAttempt((n) => n + 1)} onBook={onBook} />, document.body);
}

/** The dialog itself (no fetching): rendered by HotelDetailsModal, and directly in tests. */
export function HotelDetailsDialog({ state, name, onClose, onRetry, onBook }: { state: DetailsState; name?: string; onClose: () => void; onRetry?: () => void; onBook?: Props['onBook'] }) {
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  const title = state.kind === 'ready' ? state.details.name : name || 'Hotel details';

  return (
    <div className="bk-modal hd-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="bk-modal-box hd-box" role="dialog" aria-modal="true" aria-labelledby="hd-title"
        aria-busy={state.kind === 'loading'}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } else trapTab(e, box.current); }}>
        <div className="bk-modal-h hd-h">
          <div>
            <h2 id="hd-title">{title}</h2>
            {state.kind === 'ready' && <Stars stars={state.details.stars} chain={state.details.chain} />}
          </div>
          <button type="button" className="bk-ghost bk-modal-x" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
        <div className="hd-body">
          {state.kind === 'loading' && <Skeleton />}
          {state.kind === 'error' && (
            <div className="hd-error" role="alert">
              <Icon name="warn" size={18} aria-hidden="true" />
              <p>{state.expired ? 'This hotel search has expired. Please search again to see current rooms and prices.' : state.message}</p>
              {!state.expired && onRetry && <button type="button" className="bk-sec" onClick={onRetry}>Try again</button>}
            </div>
          )}
          {state.kind === 'ready' && <Details d={state.details} onBook={onBook} />}
        </div>
      </div>
    </div>
  );
}

function Stars({ stars, chain }: { stars: number | null; chain: string | null }) {
  const n = stars ? Math.round(stars) : 0;
  return (
    <p className="hd-stars">
      {n > 0
        ? <span aria-label={n + '-star hotel'}><span aria-hidden="true">{'★'.repeat(n)}</span></span>
        : <span className="hd-na">Star rating not available</span>}
      {chain && chain !== 'Independent' && <span> · {chain}</span>}
    </p>
  );
}

function Skeleton() {
  return (
    <div className="hd-skel" aria-label="Loading the hotel’s details" role="status">
      <div className="hd-skel-photo" />
      <div className="hd-skel-line w60" />
      <div className="hd-skel-line w40" />
      <div className="hd-skel-line w80" />
      <div className="hd-skel-line w70" />
    </div>
  );
}

const mapsUrl = (d: HotelDetails) =>
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(d.lat != null && d.lng != null ? d.lat + ',' + d.lng : [d.name, d.address].filter(Boolean).join(', '));

/** "+91 832 123 4567" → "+918321234567" for tel:. */
export const telHref = (phone: string) => 'tel:' + phone.replace(/[^\d+]/g, '');

function Details({ d, onBook }: { d: HotelDetails; onBook?: Props['onBook'] }) {
  const [copied, setCopied] = useState(false);
  const hasPlace = !!d.address || (d.lat != null && d.lng != null);
  return (
    <>
      <Carousel photos={d.photos} name={d.name} />

      <section className="hd-sec" aria-labelledby="hd-where">
        <h3 id="hd-where">Address</h3>
        <p>{d.address || <span className="hd-na">{NA}</span>}</p>
        {hasPlace && <a className="bk-link" href={mapsUrl(d)} target="_blank" rel="noopener noreferrer">Open in Maps</a>}
      </section>

      <section className="hd-sec" aria-labelledby="hd-phone">
        <h3 id="hd-phone">Phone</h3>
        {d.phone ? (
          <p className="hd-phone">
            <a href={telHref(d.phone)}>{d.phone}</a>
            <button type="button" className="bk-sec hd-copy" onClick={async () => setCopied(await copyText(d.phone || ''))}
              aria-label={'Copy phone number ' + d.phone}>{copied ? 'Copied' : 'Copy'}</button>
            <span className="hd-sr" role="status">{copied ? 'Phone number copied' : ''}</span>
          </p>
        ) : <p className="hd-na">{NA}</p>}
      </section>

      <section className="hd-sec hd-two" aria-label="Check-in and check-out">
        <div>
          <h3>Check-in</h3>
          <p>{d.check_in_date ? formatDate(d.check_in_date) : ''}{d.check_in_date ? ' · ' : ''}{d.check_in_time ? 'from ' + d.check_in_time : <span className="hd-na">time {NA.toLowerCase()}</span>}</p>
        </div>
        <div>
          <h3>Check-out</h3>
          <p>{d.check_out_date ? formatDate(d.check_out_date) : ''}{d.check_out_date ? ' · ' : ''}{d.check_out_time ? 'until ' + d.check_out_time : <span className="hd-na">time {NA.toLowerCase()}</span>}</p>
        </div>
      </section>

      <section className="hd-sec" aria-labelledby="hd-reviews">
        <h3 id="hd-reviews">Reviews</h3>
        {d.reviews.score != null ? (
          <p><b className="hd-score">{d.reviews.score.toFixed(1)}</b> / {d.reviews.scale}
            {d.reviews.count != null && <> from {d.reviews.count.toLocaleString('en-IN')} reviews</>}
            {d.reviews.source && <> on {d.reviews.source}</>}</p>
        ) : <p className="hd-na">Review score {NA.toLowerCase()}</p>}
        {d.reviews.highlights.length > 0
          ? <ul className="hd-highlights">{d.reviews.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>
          : <p className="hd-na">Review highlights {NA.toLowerCase()}</p>}
      </section>

      <section className="hd-sec" aria-labelledby="hd-amen">
        <h3 id="hd-amen">Amenities</h3>
        {d.amenities.length
          ? <ul className="hd-amen">{d.amenities.map((a) => <li key={a.id}><Icon name="check" size={14} aria-hidden="true" />{a.label}</li>)}</ul>
          : <p className="hd-na">{NA}</p>}
      </section>

      <section className="hd-sec" aria-labelledby="hd-rooms">
        <h3 id="hd-rooms">Rooms{d.nights ? <small> · total for {d.nights} {d.nights === 1 ? 'night' : 'nights'}</small> : null}</h3>
        {d.rooms.length ? <ul className="hd-rooms">{d.rooms.map((r, i) => <Room key={i} r={r} onBook={onBook && r.key != null ? () => onBook(r, d) : undefined} />)}</ul> : <p className="hd-na">{NA}</p>}
      </section>

      <p className="hd-asof"><Icon name="clock" size={14} aria-hidden="true" />{' '}
        {d.price_as_of ? 'Prices as of ' + formatStamp(d.price_as_of) + '. They may have changed since.' : 'Price time not available.'}</p>
    </>
  );
}

function Room({ r, onBook }: { r: HotelRoom; onBook?: () => void }) {
  const facts = [r.board, r.beds, r.view, r.size_m2 ? r.size_m2 + ' m²' : null, r.max_occupancy ? 'Sleeps ' + r.max_occupancy : null].filter(Boolean);
  return (
    <li className="hd-room">
      <div>
        <b>{r.name}</b>
        <small>{facts.length ? facts.join(' · ') : 'Beds and board not available'}</small>
        <small className={r.refundable ? 'hd-ok' : r.refundable === false ? 'hd-warn' : 'hd-na'}>
          {r.cancellation_terms || (r.refundable == null ? 'Cancellation terms not available' : r.refundable ? 'Refundable' : 'Non-refundable')}
        </small>
        {r.policy && <PolicyBadge policy={r.policy} />}
      </div>
      <div className="hd-room-end">
        <b className="hd-price">{r.price_total != null ? price(r.price_total, r.currency) : <span className="hd-na">Price n/a</span>}</b>
        {onBook && <button type="button" className="bk-primary hd-book" onClick={onBook} aria-label={'Book ' + r.name}>Book</button>}
      </div>
    </li>
  );
}

function Carousel({ photos, name }: { photos: string[]; name: string }) {
  const [i, setI] = useState(0);
  if (!photos.length) {
    return <div className="hd-photo hd-nophoto"><Icon name="image" size={28} aria-hidden="true" /><span>Photos not available</span></div>;
  }
  const n = photos.length;
  const go = (d: number) => setI((x) => (x + d + n) % n);
  return (
    <div className="hd-carousel" role="group" aria-roledescription="carousel" aria-label={'Photos of ' + name}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }}>
      <img className="hd-photo" src={photos[i]} alt={name + ', photo ' + (i + 1) + ' of ' + n} loading="lazy" />
      {n > 1 && (
        <>
          <button type="button" className="hd-nav prev" aria-label="Previous photo" onClick={() => go(-1)}><Icon name="chevron" size={18} aria-hidden="true" /></button>
          <button type="button" className="hd-nav next" aria-label="Next photo" onClick={() => go(1)}><Icon name="chevron" size={18} aria-hidden="true" /></button>
          <span className="hd-count" aria-live="polite">{i + 1} / {n}</span>
        </>
      )}
    </div>
  );
}
