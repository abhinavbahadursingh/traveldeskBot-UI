import { useCallback, useEffect, useRef, useState } from 'react';
import { HotelDetailsModal } from '../components/HotelDetailsModal';
import { Icon } from '../components/ui/Icon';
import { localToday } from '../lib/idExpiry';
import { policyRefusal } from '../lib/policy';
import { getTravellers, getUserSession, setSignInHandler, type Traveller, type UserSession } from '../services/book';
import {
  bookStay, getHotelSearch, getStay, listStays, searchHotels,
  type HotelCard, type HotelFilters, type HotelQuery, type HotelSearch, type StayBooking,
} from '../services/hotelSearch';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { BookStayDialog, type StayPick } from './hotels/BookStayDialog';
import { HotelResults } from './hotels/HotelResults';
import { HotelSearchForm } from './hotels/HotelSearchForm';
import { StayList, StayStatusCard } from './hotels/StayList';
import '../styles/book.css';
import '../styles/hotels.css';

const POLL_MS = 4000;
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Hotels: search a city for dates, compare stays, look at the rooms, book one. The search lives
 *  on the server (?s=<id> brings it back); a booking names a hotel and a room in it, never a price. */
export default function Hotels() {
  const today = localToday();
  const [session, setSession] = useState<UserSession | null>(getUserSession);
  const [signingIn, setSigningIn] = useState<string | null>(() => (getUserSession() ? null : 'Sign in to search and book hotels.'));
  const [switching, setSwitching] = useState<string | null>(null);
  const [travellers, setTravellers] = useState<Traveller[]>([]);
  const [search, setSearch] = useState<HotelSearch | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<HotelFilters>({ sort: 'price', freeCancel: false, minStars: 0, inPolicy: false });
  const [details, setDetails] = useState<HotelCard | null>(null);
  const [pick, setPick] = useState<StayPick | null>(null);
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);
  const [needReason, setNeedReason] = useState(false);
  const [current, setCurrent] = useState<StayBooking | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [stays, setStays] = useState<StayBooking[]>([]);
  const [formKey, setFormKey] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const initialQuery = useRef<HotelQuery>({ city: '', near: '', check_in: addDays(today, 7), check_out: addDays(today, 9), adults: 1, rooms: 1 });

  useEffect(() => { document.title = 'Wayvik — Hotels'; }, []);

  useEffect(() => {
    setSignInHandler(() => {
      setSession(null);
      setSigningIn((r) => r ?? 'Your sign-in has expired. Sign in again to search hotels.');
    });
    return () => setSignInHandler(null);
  }, []);

  const loadStays = useCallback(() => {
    listStays().then((r) => setStays(r.bookings), () => undefined);
  }, []);

  // Signed in: the travellers for the nav, my stays, and the search on the URL (?s=) if any.
  useEffect(() => {
    if (!session) return;
    let alive = true;
    getTravellers().then((all) => { if (alive) setTravellers(all); }, () => undefined);
    loadStays();
    const sid = new URLSearchParams(window.location.search).get('s');
    if (sid && !search) {
      setSearching(true);
      getHotelSearch(sid).then(
        (s) => {
          if (!alive) return;
          setSearch(s);
          initialQuery.current = { ...s.query };
          setFormKey((k) => k + 1);
        },
        () => { if (alive) window.history.replaceState(null, '', window.location.pathname); },
      ).finally(() => { if (alive) setSearching(false); });
    }
    return () => { alive = false; };
  }, [session?.user]); // eslint-disable-line react-hooks/exhaustive-deps

  // While the stay is booking, ask again every few seconds.
  useEffect(() => {
    if (!current || current.final) return;
    const t = setTimeout(() => {
      getStay(current.id).then((b) => { setCurrent(b); if (b.final) loadStays(); }, () => undefined);
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [current, loadStays]);

  const run = async (q: HotelQuery) => {
    setSearching(true);
    setError(null);
    try {
      const s = await searchHotels(q);
      setSearch(s);
      setFilters((f) => ({ ...f, freeCancel: false, minStars: 0 }));
      window.history.replaceState(null, '', '?s=' + encodeURIComponent(s.id));
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
      setError((e as Error).message);
    }
    setSearching(false);
  };

  const fromCard = (h: HotelCard): StayPick => ({
    hotelId: h.hotel_id, hotelName: h.name, photo: h.photo, roomKey: 0, roomName: h.room || 'Room', board: h.board,
    total: h.price, currency: h.currency, refundable: h.refundable,
    terms: h.refundable && h.free_cancellation_until ? 'Free cancellation until ' + h.free_cancellation_until.slice(0, 10) : null,
    policy: h.policy,
  });

  const openBook = (p: StayPick) => {
    setBookError(null);
    setNeedReason(false);
    setDetails(null);
    setPick(p);
  };

  const book = async (reason: string | null) => {
    if (!search || !pick) return;
    setBooking(true);
    setBookError(null);
    try {
      const r = await bookStay(search.id, pick.hotelId, pick.roomKey, reason);
      setPick(null);
      setCurrent(r.booking);
      setWarning(r.warning);
      loadStays();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      const refusal = policyRefusal(e);
      if (refusal?.code === 'policy_reason_required') setNeedReason(true);
      if (refusal?.policy) setPick((p) => (p ? { ...p, policy: refusal.policy } : p));
      setBookError((e as Error).message);
    }
    setBooking(false);
  };

  const me = travellers.find((t) => t.id === session?.user);
  const switchTo = switching ? travellers.find((t) => t.id === switching) : undefined;

  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap">
          {signingIn && <SignInDialog reason={signingIn} onSignedIn={(s) => { setSession(s); setSigningIn(null); }} />}
          {switchTo && (
            <SignInDialog
              key={switchTo.id}
              traveller={switchTo}
              travellers={travellers}
              reason={'To book a stay for ' + switchTo.name + ', sign in with their name and password.'}
              onCancel={() => setSwitching(null)}
              onSignedIn={(s) => { setSwitching(null); setSession(s); setSearch(null); setCurrent(null); }}
            />
          )}
          <BookNav
            active="hotels"
            travellers={travellers.length ? travellers : session ? [{ id: session.user, name: session.username, ready: true, problems: '' }] : []}
            user={session?.user ?? ''}
            onUser={(id) => { if (session && id !== session.user) setSwitching(id); }}
          />

          <div className="ht-page">
            <header className="ht-hero">
              <div className="bk-eyebrow">Hotels{me ? ' · ' + me.name : ''}</div>
              <h1>Find a place to stay</h1>
              <p>Live rates for the whole stay, with taxes. Compare rooms and cancellation terms, then book in your name. Your company’s travel policy is checked for every room.</p>
            </header>

            {current && <StayStatusCard b={current} onClose={() => { setCurrent(null); setWarning(null); }} />}
            {warning && <p className="ht-note warn" role="status"><Icon name="warn" size={16} aria-hidden="true" /><span>{warning}</span></p>}

            <div ref={formRef}>
              <HotelSearchForm key={formKey} initial={initialQuery.current} today={today} busy={searching || !session} onSearch={run} />
            </div>
            {error && <p className="bk-err" role="alert">{error}</p>}

            <div className="ht-layout" ref={resultsRef}>
              <div className="ht-main">
                {searching && (
                  <div className="ht-grid" aria-busy="true" aria-label="Searching hotels">
                    {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="bk-panel ht-card ht-skel"><div /><i /><i /><i /></div>)}
                  </div>
                )}
                {!searching && search && (
                  <HotelResults
                    search={search}
                    filters={filters}
                    onFilters={setFilters}
                    onDetails={setDetails}
                    onBook={(h) => openBook(fromCard(h))}
                    onSearchAgain={() => run({ ...search.query })}
                  />
                )}
                {!searching && !search && (
                  <div className="bk-panel ht-start">
                    <Icon name="bed" size={34} aria-hidden="true" />
                    <h2>Where are you headed?</h2>
                    <p>Search a city to see hotels with live prices for your dates.</p>
                  </div>
                )}
              </div>
              {stays.length > 0 && <aside className="ht-side" aria-label="Your stays"><StayList stays={stays} /></aside>}
            </div>
          </div>
        </div>
      </div>

      {details && search && (
        <HotelDetailsModal
          hotelId={details.hotel_id}
          source={{ search: search.id }}
          name={details.name}
          onClose={() => setDetails(null)}
          onBook={search.can_book && !search.expired ? (room) => openBook({
            ...fromCard(details), roomKey: room.key ?? 0, roomName: room.name, board: room.board, total: room.price_total,
            currency: room.currency, refundable: room.refundable, terms: room.cancellation_terms, policy: room.policy ?? null,
          }) : undefined}
        />
      )}
      {pick && search && (
        <BookStayDialog
          pick={pick}
          guest={me?.name || session?.username || 'You'}
          checkIn={search.query.check_in}
          checkOut={search.query.check_out}
          nights={search.query.nights}
          rooms={search.query.rooms}
          busy={booking}
          error={bookError}
          needReason={needReason}
          onBook={book}
          onCancel={() => setPick(null)}
        />
      )}
    </div>
  );
}
