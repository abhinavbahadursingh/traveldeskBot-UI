import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import { dateRange, dayLabel, formatDate, formatStamp, ITEM_ICON, price } from '../lib/trips';
import { getUserSession } from '../services/book';
import { joinLink, previewLink, TripsError, type TripPreview as Preview } from '../services/trips';
import { SignInDialog } from './book/SignInDialog';
import { HotelDetailsModal } from '../components/HotelDetailsModal';
import { PlacePhotosModal } from '../components/PlacePhotosModal';
import { cardClick } from '../lib/cardClick';
import '../styles/book.css';
import '../styles/trips.css';

/** /t/:token: a shared trip's read-only preview (no sign-in), then "Sign in to join". */
export default function TripPreview() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [joining, setJoining] = useState(false);
  const [details, setDetails] = useState<{ id: string; name: string } | null>(null);
  const [photos, setPhotos] = useState<{ name: string; sub: string } | null>(null);
  const signedIn = !!getUserSession();

  useEffect(() => {
    const ctl = new AbortController();
    previewLink(token, ctl.signal).then(
      (d) => { setData(d); document.title = 'Wayvik — ' + d.trip.title; },
      (e: Error) => { if (e.name !== 'AbortError') setError(e.message); },
    );
    return () => ctl.abort();
  }, [token]);

  const join = async () => {
    setJoining(true);
    setError(null);
    try {
      const out = await joinLink(token);
      navigate('/trips/' + out.trip_id);
    } catch (e) {
      if (e instanceof TripsError && e.status === 401) setSigningIn(true);
      else setError((e as Error).message);
      setJoining(false);
    }
  };

  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap tr-preview">
          {details && <HotelDetailsModal hotelId={details.id} source={{ token }} name={details.name} onClose={() => setDetails(null)} />}
          {photos && <PlacePhotosModal name={photos.name} sub={photos.sub} onClose={() => setPhotos(null)} />}
          {signingIn && (
            <SignInDialog reason="Sign in to join this trip." onCancel={() => setSigningIn(false)}
              onSignedIn={() => { setSigningIn(false); void join(); }} />
          )}
          <a href="/" className="bk-brand tr-brand"><img className="bk-logo bk-logo-img" src="/watvik.png" alt="" aria-hidden="true" />Wayvik</a>
          {error && <div className="bk-panel tr-empty" role="alert"><p className="bk-err">{error}</p></div>}
          {!data && !error && <p className="tr-note" aria-busy="true">Loading the trip…</p>}
          {data && (
            <>
              <header className="tr-head">
                <div>
                  <div className="bk-eyebrow">A trip shared with you</div>
                  <h1>{data.trip.title}</h1>
                  <p>{[data.trip.destination, dateRange(data.trip.start_date, data.trip.end_date)].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="bk-panel tr-cta">
                  <button type="button" className="bk-primary tr-join" disabled={joining} onClick={() => (signedIn ? void join() : setSigningIn(true))}>
                    {joining ? 'Joining…' : signedIn ? 'Join this trip' : 'Sign in to join'}
                  </button>
                  <small>You’ll join as {data.role === 'editor' ? 'an editor (you can change the plan)' : 'a viewer (you can vote and comment)'}. Link valid until {formatDate(data.expires_at)}.</small>
                </div>
              </header>
              <p className="tr-asof"><Icon name="clock" size={14} aria-hidden="true" /> Prices as of {formatStamp(data.prices_as_of)}. They may have changed since.</p>
              <div className="tr-days">
                {data.days.map((d) => (
                  <section key={String(d.day)} className="bk-panel tr-day">
                    <h2>{dayLabel(d.day, data.trip.start_date)}<span className="tr-count">{d.items.length}</span></h2>
                    <ul>
                      {d.items.map((it, i) => {
                        const open = it.type === 'hotel' && it.hotel_id ? () => setDetails({ id: it.hotel_id as string, name: it.title })
                          : it.type === 'activity' && it.title ? () => setPhotos({ name: it.title, sub: it.sub }) : undefined;
                        return (
                        <li key={i} className={'tr-item t-' + it.type + (open ? ' hd-clickable' : '')} onClick={cardClick(open)}>
                          <span className="tr-ico" aria-hidden="true"><Icon name={ITEM_ICON[it.type]} size={17} /></span>
                          <div className="tr-item-main">
                            <b>{it.time && <span className="tr-time">{it.time}</span>}{it.title}</b>
                            {it.sub && <span>{it.sub}</span>}
                            {it.type === 'hotel' && it.hotel_id && (
                              <button type="button" className="hd-open" aria-haspopup="dialog"
                                onClick={() => setDetails({ id: it.hotel_id as string, name: it.title })}>
                                View details<span className="hd-sr"> of {it.title}</span>
                              </button>
                            )}
                            {it.type === 'activity' && it.title && (
                              <button type="button" className="hd-open" aria-haspopup="dialog" onClick={() => setPhotos({ name: it.title, sub: it.sub })}>
                                See photos<span className="hd-sr"> of {it.title}</span>
                              </button>
                            )}
                          </div>
                          {it.price != null && <span className="tr-price">{price(it.price, it.currency)}</span>}
                        </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
