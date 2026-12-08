import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import { dateRange, formatDate } from '../lib/trips';
import { listTrips, type TripCard } from '../services/trips';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { useSignedIn } from './trips/useSignedIn';
import '../styles/book.css';
import '../styles/trips.css';

type Tab = 'mine' | 'shared';

/** My Trips: trips I saved (Mine) and trips others shared with me. */
export default function Trips() {
  const { session, signingIn, signedIn } = useSignedIn('Sign in to see your saved trips.');
  const [tab, setTab] = useState<Tab>('mine');
  const [data, setData] = useState<{ mine: TripCard[]; shared: TripCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { document.title = 'Wayvik — My Trips'; }, []);
  useEffect(() => {
    if (!session) return;
    const ctl = new AbortController();
    setData(null);
    listTrips(ctl.signal).then(
      (d) => { setData(d); setError(null); },
      (e: Error) => { if (e.name !== 'AbortError') setError(e.message); },
    );
    return () => ctl.abort();
  }, [session?.user]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = data ? data[tab] : [];
  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap">
          {signingIn && <SignInDialog reason={signingIn} onSignedIn={signedIn} />}
          <BookNav active="trips" right={session ? <span className="bk-user">{session.username}</span> : <span />} />
          <div className="tr-page">
            <header className="tr-head">
              <div>
                <div className="bk-eyebrow">Saved & shared</div>
                <h1>My Trips</h1>
                <p>Save a plan from Plan a trip or Book a trip, then share it so your companions can vote and comment.</p>
              </div>
            </header>
            <div className="bk-seg tr-tabs" role="tablist" aria-label="Trips">
              {(['mine', 'shared'] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} className={'bk-seg-opt' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>
                  {t === 'mine' ? 'Mine' : 'Shared with me'}{data ? ' (' + data[t].length + ')' : ''}
                </button>
              ))}
            </div>
            {error && <p className="bk-err" role="alert">{error}</p>}
            {session && !data && !error && (
              <ul className="tr-grid" aria-busy="true" aria-label="Loading trips">
                {[0, 1, 2].map((i) => <li key={i} className="bk-panel tr-card tr-skel" />)}
              </ul>
            )}
            {data && list.length === 0 && (
              <div className="bk-panel tr-empty tr-empty-c">
                <span className="tr-empty-ico" aria-hidden="true"><Icon name={tab === 'mine' ? 'pin' : 'share'} size={22} /></span>
                {tab === 'mine' ? (
                  <>
                    <b>No saved trips yet</b>
                    <span>Plan or book a trip, then press <b>Save trip</b> to keep it here.</span>
                    <span className="tr-empty-acts">
                      <Link className="bk-primary" to="/plan">Plan a trip</Link>
                      <Link className="bk-chip" to="/book">Book a trip</Link>
                    </span>
                  </>
                ) : (
                  <>
                    <b>Nothing shared with you yet</b>
                    <span>When a companion sends you a trip link, open it to join and it shows up here.</span>
                  </>
                )}
              </div>
            )}
            <ul className="tr-grid">
              {list.map((t) => (
                <li key={t.id}>
                  <Link to={'/trips/' + t.id} className="bk-panel tr-card">
                    <span className="tr-card-top">
                      <span className={'tr-status s-' + t.status}>{t.status}</span>
                      {t.owner && <span className="tr-by">by {t.owner} · {t.role === 'editor' ? 'editor' : 'viewer'}</span>}
                    </span>
                    <h2>{t.title}</h2>
                    <p className="tr-where">
                      {t.destination && <span><Icon name="pin" size={14} aria-hidden="true" /> {t.destination}</span>}
                      <span><Icon name="calendar" size={14} aria-hidden="true" /> {dateRange(t.start_date, t.end_date) || 'Dates not set'}</span>
                    </p>
                    <span className="tr-card-foot">
                      <span>{t.items} {t.items === 1 ? 'item' : 'items'} · {t.members} {t.members === 1 ? 'member' : 'members'}</span>
                      <span>Updated {formatDate(t.updated_at)}</span>
                      <Icon name="arrowRight" size={16} aria-hidden="true" className="tr-go" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
