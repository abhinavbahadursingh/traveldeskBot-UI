import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as book from '../services/book';
import { ApiError } from '../services/book';
import type { Details, FlightSearch, GroupEntry, PassengerFormSpec, ReturnLegAction, Traveller } from '../services/book';
import { isSplit, pairView } from '../lib/legs';
import * as bookings from '../services/bookings';
import type { Booking } from '../services/bookings';
import { isActive } from '../lib/status';
import { SEARCH_POLL_MS } from '../lib/polling';
import { loadDraft, saveDraft } from '../lib/bookDraft';
import { EMPTY_TRIP, fromSearch, toPayload, withTextDepart } from '../lib/trip';
import type { TripState } from '../lib/trip';
import { tripData } from '../lib/tripData';
import type { ResultMode } from '../lib/results';
import { afterInputChange, offerGone } from '../lib/searchInputs';
import { BookNav } from './book/BookNav';
import { Hero } from './book/Hero';
import { SearchCard } from './book/SearchCard';
import { ResultsPanel } from './book/ResultsPanel';
import { ActivityPanel, WaitingPanel } from './book/WaitingPanel';
import { TripSummary } from './book/TripSummary';
import { SideSkeleton, TravellerCard, UpcomingCard } from './book/SideCards';
import { FRESH_SECONDS } from './book/HoldTimer';
import { Toast } from './dashboard/Toast';
import { SignInDialog } from './book/SignInDialog';
import { SaveTripButton } from './trips/SaveTripButton';
import { saveFromSearch } from '../services/trips';
import { policyGate, policyRefusal, type PolicyEvaluation } from '../lib/policy';
import { PolicyReasonDialog } from '../components/PolicyReasonDialog';

const NOTICE_MS = 10_000; // how long the multi-ticket warning toast stays up
import '../styles/book.css';

const STATUS_POLL_MS = 5000;
const USER_KEY = 'traveldesk.book.user';

const remember = (id: string) => { try { localStorage.setItem(USER_KEY, id); } catch { /* private mode */ } };
const remembered = () => { try { return localStorage.getItem(USER_KEY) || ''; } catch { return ''; } };

/** Seconds of price freshness left, counted from when the search finished. */
function freshLeft(s: FlightSearch | null): number {
  if (!s?.finished) return FRESH_SECONDS;
  return Math.max(0, FRESH_SECONDS - Math.floor(Date.now() / 1000 - s.finished));
}

export default function Book() {
  const [travellers, setTravellers] = useState<Traveller[]>([]);
  const [user, setUser] = useState('');
  const [ask, setAsk] = useState('');
  const [trip, setTrip] = useState<TripState>(EMPTY_TRIP); // One-way / Round trip options
  const [list, setList] = useState<Booking[] | null>(null); // the bookings DB; null while loading
  const [mode, setMode] = useState<ResultMode>('best');
  const [search, setSearch] = useState<FlightSearch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [showBreak, setShowBreak] = useState(false);
  const [left, setLeft] = useState(FRESH_SECONDS);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState<Booking | null>(null);
  const [ret, setRet] = useState<Booking | null>(null); // two separate tickets: the return's booking
  const [pairBusy, setPairBusy] = useState(false);
  const [pairNote, setPairNote] = useState<string | null>(null);
  const [pairError, setPairError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [policyOnly, setPolicyOnly] = useState(false);
  // Asking before an out-of-policy booking: a reason (require_reason) or a confirmation (warn).
  const [policyAsk, setPolicyAsk] = useState<{ kind: 'reason' | 'warn'; policy: PolicyEvaluation | null; details?: Details } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [needs, setNeeds] = useState<PassengerFormSpec | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loadedFor, setLoadedFor] = useState(''); // whose draft the state holds
  const searchSeq = useRef(0); // ignores answers for a search that was replaced
  const pendingSent = useRef<number | null>(null); // restored request id while it loads
  const [notice, setNotice] = useState<string | null>(null); // the multi-ticket warning toast
  const noticeShownFor = useRef(''); // search id the toast already appeared for
  const [members, setMembers] = useState<string[]>([]); // travel admins: who gets a ticket ([] = just me)
  const [groupResult, setGroupResult] = useState<GroupEntry[] | null>(null);
  // Sign-in for the traveller the page is about to act as (switching, or the session ran out).
  const [signingIn, setSigningIn] = useState<{ id: string; reason?: string } | null>(null);
  const userRef = useRef('');
  userRef.current = user;
  const isAdmin = !!travellers.find((t) => t.id === user)?.admin;
  useEffect(() => { setMembers(user ? [user] : []); setGroupResult(null); }, [user]); // a new booker starts with just themselves

  useEffect(() => {
    document.title = 'Wayvik — Book a trip';
    book.getTravellers().then(
      (list) => {
        setTravellers(list);
        const session = book.getUserSession();
        if (session && list.some((t) => t.id === session.user)) { setUser(session.user); return; }
        const saved = remembered();
        const first = list.some((t) => t.id === saved) ? saved : list[0]?.id || '';
        if (first) setSigningIn({ id: first });
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  // The service says the session is gone (expired, or the web service restarted): sign in again.
  useEffect(() => {
    book.setSignInHandler(() => {
      if (userRef.current) setSigningIn((s) => s ?? { id: userRef.current, reason: 'Your sign-in has expired. Sign in again to carry on.' });
    });
    return () => book.setSignInHandler(null);
  }, []);

  // Restore this traveller's search from the browser: no new agent call on reload.
  useEffect(() => {
    if (!user) return;
    const d = loadDraft(user);
    searchSeq.current++;
    pendingSent.current = d?.sentId ?? null;
    setAsk(d?.ask ?? '');
    setTrip(d?.trip ?? EMPTY_TRIP);
    setSearch(d?.search ?? null); // a running search resumes polling by its id
    setPick(d?.pick ?? null);
    setLeft(freshLeft(d?.search ?? null));
    setShowBreak(false); setError(null); setSendError(null); setSent(null);
    setLoadedFor(user);
    if (d?.sentId != null) {
      const seq = searchSeq.current;
      bookings.get(d.sentId).then(
        (b) => { if (seq === searchSeq.current) { pendingSent.current = null; setSent(b); } },
        () => undefined,
      );
    }
  }, [user]);

  // Keep the browser copy current.
  useEffect(() => {
    if (!user || loadedFor !== user) return; // not yet restored: would save the previous traveller's state
    saveDraft(user, { ask, search: search?.id ? search : null, pick, showAll: false, sentId: sent?.id ?? pendingSent.current, trip });
  }, [user, loadedFor, ask, search, pick, sent, trip]);

  // A departure the traveller didn't type follows the request as it is typed.
  useEffect(() => { setTrip((t) => withTextDepart(t, ask)); }, [ask]);

  // Until the traveller uses the trip options, they show what the last search read from the text.
  useEffect(() => { if (search?.trip) setTrip((t) => fromSearch(t, search.trip)); }, [search?.trip]);

  // This traveller's bookings: stats, waiting items, recent routes, upcoming trips.
  useEffect(() => {
    let alive = true;
    bookings.getAll().then(
      (all) => { if (alive) setList(all); },
      (e: Error) => { console.error('Failed to load bookings', e); if (alive) setList([]); },
    );
    return () => { alive = false; };
  }, [user, sent?.id, sent?.status]);
  const data = useMemo(() => (list ? tripData(list, user) : null), [list, user]);

  // Follow a running search until it finishes. Round trips show their fares while the
  // separate one-way fares are still compared (comparing), and keep polling until that's done.
  useEffect(() => {
    if ((search?.status !== 'running' && !search?.comparing) || !search.id) return; // id arrives with the first answer
    const seq = searchSeq.current;
    const t = window.setTimeout(() => {
      book.getSearch(search.id).then(
        (s) => {
          if (seq !== searchSeq.current) return;
          setSearch(s);
          if (s.status === 'ok') {
            // Keep the traveller's choice when more fares arrive; else the first pick.
            setPick((p) => (p && s.all?.some((c) => c.id === p) ? p : s.picks?.[0]?.id ?? null));
            setLeft(freshLeft(s));
          }
        },
        (e: Error) => {
          if (seq !== searchSeq.current) return;
          if (search.status === 'ok') setSearch({ ...search, comparing: false }); // keep the fares shown
          else { setSearch(null); setError(e.message); }
        },
      );
    }, SEARCH_POLL_MS);
    return () => clearTimeout(t);
  }, [search]);

  // Price freshness countdown.
  const fresh = search?.status === 'ok' && !sent;
  useEffect(() => {
    if (!fresh) return;
    // Recomputed from the finish time each tick, so a throttled background tab never drifts.
    const tick = () => setLeft(freshLeft(search));
    tick();
    const iv = window.setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [fresh, search?.id, search?.finished]); // eslint-disable-line react-hooks/exhaustive-deps

  // More tickets asked for than this traveller may book: pop the warning up once per search.
  const warning = search?.status === 'ok' ? search.ticket_warning || null : null;
  useEffect(() => {
    if (!warning || !search?.id || noticeShownFor.current === search.id) return;
    noticeShownFor.current = search.id;
    setNotice(warning);
    const t = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [warning, search?.id]);

  // Two separate tickets: both legs as one view (the return's booking appears once the outbound is ticketed).
  const split = isSplit(sent?.raw);
  const pair = useMemo(() => (sent && split ? pairView(sent.raw, ret?.raw) : null), [sent, split, ret]);
  useEffect(() => {
    const id = sent?.raw.pair_id;
    if (!split || !id || ret?.id === id) return;
    bookings.get(id).then(setRet, () => undefined);
  }, [split, sent?.raw.pair_id, ret?.id]);

  // Follow a request until it stops moving (both tickets, for two separate tickets).
  useEffect(() => {
    if (!sent || !(pair ? pair.keepPolling : isActive(sent.status))) return;
    const t = window.setTimeout(() => {
      bookings.get(sent.id).then(setSent, () => setSent({ ...sent }));
      if (ret) bookings.get(ret.id).then(setRet, () => undefined);
    }, STATUS_POLL_MS);
    return () => clearTimeout(t);
  }, [sent]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => {
    searchSeq.current++;
    pendingSent.current = null;
    setSearch(null); setError(null); setPick(null); setShowBreak(false); setMode('best');
    setSent(null); setSendError(null); setActionError(null); setNeeds(null); setFieldErrors({});
    setRet(null); setPairNote(null); setPairError(null);
    setMembers([]); setGroupResult(null);
  }, []);

  // Switching traveller needs their sign-in; the picker stays on the current one until then.
  const chooseUser = (id: string) => {
    if (id === user) return;
    const who = travellers.find((t) => t.id === id);
    setSigningIn({ id, reason: 'To book as ' + (who?.name || 'this traveller') + ', sign in with their name and password.' });
  };
  const signedIn = (s: book.UserSession) => {
    setSigningIn(null);
    setUser(s.user); remember(s.user); // their draft loads above
  };

  const runSearch = (raw: string, options: TripState = trip) => {
    const text = raw.trim();
    if (!text || !user) return;
    reset();
    const seq = searchSeq.current;
    setSearch({ id: '', status: 'running', message: '', text, route: {}, started: Date.now() / 1000, finished: null, max_price: null, currency: 'INR' });
    const { trip: tripFields, hotel } = toPayload(options);
    book.startSearch(user, text, tripFields, hotel).then(
      (s) => { if (seq === searchSeq.current) setSearch(s); },
      (e: Error) => { if (seq === searchSeq.current) { setSearch(null); setError(e.message); } },
    );
  };
  const find = (text?: string) => runSearch(text ?? ask);
  // Same trip as the last search, even if the request box was edited since.
  const reload = () => { if (search?.text) runSearch(search.text); };

  const submit = async () => {
    if (!search || !pick) return;
    setSending(true); setSendError(null);
    try {
      const { booking_id } = await book.sendToSlack(user, search.id, pick);
      setSent(await bookings.get(booking_id));
    } catch (e) {
      setSendError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  // Confirm & book on the page: a new booking from the picks, or one already sent to Slack.
  // The bot books it within seconds. Missing passenger details come back as a form.
  // `ack`: what the policy dialog gave (a reason, or null for a confirmed warning). Without it an
  // out-of-policy flight asks first; the service checks again and its 409/403 has the last word.
  const confirm = async (details?: Details, ack?: { reason: string | null }) => {
    if (!sent && (!search || !pick)) return;
    const docs = sent?.status === 'need_documents';
    if (!ack && !docs) {
      const gate = policyGate(sel?.policy);
      if (gate === 'reason' || gate === 'warn') {
        setPolicyAsk({ kind: gate, policy: sel?.policy ?? null, details });
        return;
      }
    }
    const reason = ack?.reason ?? null;
    setConfirming(true); setActionError(null); setFieldErrors({});
    try {
      // A travel admin booking for other people: one booking per traveller.
      if (!sent && isAdmin && members.length && !(members.length === 1 && members[0] === user)) {
        setGroupResult((await book.bookGroup(user, search!.id, pick!, members, reason)).bookings);
        setPolicyAsk(null);
        return;
      }
      const id = docs
        ? (await book.submitDocuments(user, sent!.id, details)).booking_id // LetsFG asked for more details
        : sent
          ? (await book.confirmOnWeb(user, sent.id, details, reason)).booking_id
          : (await book.bookHere(user, search!.id, pick!, details, reason)).booking_id;
      setNeeds(null);
      setPolicyAsk(null);
      setSent(await bookings.get(id));
    } catch (e) {
      const refusal = policyRefusal(e);
      if (refusal?.code === 'policy_reason_required') {
        // The policy changed, or the page never saw a badge: ask now with what the service checked.
        setPolicyAsk({ kind: 'reason', policy: refusal.policy, details });
        if (ack) setActionError(refusal.message);
      } else {
        setPolicyAsk(null);
        if (e instanceof ApiError && e.needs) setNeeds(e.needs);
        if (e instanceof ApiError && e.fieldErrors) setFieldErrors(e.fieldErrors);
        else setActionError((e as Error).message);
      }
      if (sent) setSent(await bookings.get(sent.id).catch(() => sent));
    } finally {
      setConfirming(false);
    }
  };

  // Before confirming in Slack: drop that request (the bot clears the card) and pick again.
  const changeFlight = async () => {
    if (!sent) return;
    try {
      await bookings.cancel(sent.id, { reason: 'change_flight' });
      setSent(null);
    } catch (e) {
      setSent(await bookings.get(sent.id).catch(() => sent));
      setSendError('Couldn’t change it: ' + (e as Error).message);
    }
  };

  const anotherTrip = () => { reset(); setAsk(''); };

  // The traveller changed what to search for (not the page filling in what a search read):
  // the old results, their error and the picked offer go (lib/searchInputs).
  const inputsChanged = () => {
    const next = afterInputChange({ search, pick, error }, !!sent);
    if (next.dropped) searchSeq.current++; // a two-ticket comparison still polling: ignore it
    setSearch(next.search); setPick(next.pick); setError(next.error);
    if (sent) return;
    setShowBreak(false); setSendError(null); setActionError(null); setNeeds(null); setFieldErrors({});
  };
  const onAsk = (v: string) => { setAsk(v); inputsChanged(); };
  const onTrip = (t: TripState) => { setTrip(t); inputsChanged(); };

  // The flight was gone when the bot tried to book it (web only): search the same trip again.
  const researched = useRef<number | null>(null);
  useEffect(() => {
    if (!sent || !offerGone(sent) || researched.current === sent.id) return;
    researched.current = sent.id;
    const text = search?.text || sent.raw.request || '';
    if (!text) return;
    setNotice('The flight you picked is no longer available. Searching again…');
    window.setTimeout(() => setNotice(null), NOTICE_MS);
    runSearch(text);
  }, [sent?.id, sent?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // The return of two separate tickets failed: the same three choices as in Slack.
  const returnAction = async (action: ReturnLegAction) => {
    const retId = pair?.legs[1].id;
    if (retId == null) return;
    setPairBusy(true); setPairError(null); setPairNote(null);
    try {
      const res = await book.returnLegAction(user, retId, action);
      if (action === 'alternative' && res.search_text) {
        // The outbound stays booked; the new return is its own one-way trip.
        const oneWay: TripState = { ...trip, type: 'one_way', chosen: true, depart: '', departAuto: false };
        setAsk(res.search_text); setTrip(oneWay);
        runSearch(res.search_text, oneWay);
        return;
      }
      setPairNote(action === 'retry'
        ? 'Retrying the return flight. This takes a few seconds.'
        : res.ops_told
          ? 'The travel desk has been told to cancel your outbound ticket. It is not cancelled yet: they will confirm with you.'
          : 'Recorded, but the ops channel couldn’t be reached. Tell the travel desk to cancel your outbound ticket.');
      setRet(await bookings.get(retId));
      if (sent) setSent(await bookings.get(sent.id));
    } catch (e) {
      setPairError((e as Error).message);
    } finally {
      setPairBusy(false);
    }
  };

  const traveller = travellers.find((t) => t.id === user);
  const cards = search?.status === 'ok' ? search.all || [] : [];
  const sel = cards.find((c) => c.id === pick) || null;

  return (
    <div className="bk-page" id="top">
      <div className="bk-wrap">
        {signingIn && travellers.some((t) => t.id === signingIn.id) && (
          <SignInDialog
            key={signingIn.id}
            traveller={travellers.find((t) => t.id === signingIn.id)!}
            travellers={travellers}
            reason={signingIn.reason}
            onCancel={user && user !== signingIn.id ? () => setSigningIn(null) : undefined}
            onSignedIn={signedIn}
          />
        )}
        <BookNav active="book" travellers={travellers} user={user} onUser={chooseUser} waiting={data ? data.waiting.length : null} />
        <Hero name={traveller?.name} data={data} />
        <SearchCard
          ask={ask}
          onAsk={onAsk}
          onFind={find}
          trip={trip}
          onTrip={onTrip}
          busy={search?.status === 'running'}
          traveller={traveller}
          search={search}
          recent={data?.recentRoutes ?? []}
        />

        <div className="bk-grid">
          <main className="bk-col">
            <ResultsPanel
              search={search}
              error={error}
              pick={pick}
              locked={!!sent}
              onPick={(id) => { if (!sent) { setPick(id); setNeeds(null); setActionError(null); } }}
              left={left}
              onReload={sent ? undefined : reload}
              mode={mode}
              onMode={setMode}
              roundTrip={trip.chosen && trip.type === 'round_trip'}
              policyOnly={policyOnly}
              onPolicyOnly={setPolicyOnly}
            />
            <div className="bk-split">
              <WaitingPanel items={data ? data.waiting : null} />
              <ActivityPanel />
            </div>
          </main>
          <aside className="bk-side" aria-label="Your trip">
            {!user && !error ? <SideSkeleton /> : (
              <TripSummary
                search={search}
                sel={sel}
                sending={sending}
                sendError={sendError}
                sent={sent}
                showBreak={showBreak}
                onToggleBreak={() => setShowBreak(!showBreak)}
                onSubmit={submit}
                onChange={changeFlight}
                onAnother={anotherTrip}
                user={user}
                confirming={confirming}
                actionError={actionError}
                needs={needs}
                fieldErrors={fieldErrors}
                onConfirm={confirm}
                onCancelDetails={() => { setNeeds(null); setFieldErrors({}); }}
                isAdmin={isAdmin}
                travellers={travellers}
                members={members}
                onMembers={setMembers}
                groupResult={groupResult}
                pair={pair}
                pairBusy={pairBusy}
                pairNote={pairNote}
                pairError={pairError}
                onReturnAction={returnAction}
              />
            )}
            {search?.status === 'ok' && search.id && sel && (
              // A snapshot of the picked flight. Once the search has expired the service says so (410).
              <div className="bk-save-row">
                <SaveTripButton key={search.id + ':' + sel.id} title="this flight" save={() => saveFromSearch(search.id!, sel.id)} />
              </div>
            )}
            <TravellerCard traveller={traveller} />
            <UpcomingCard trips={data ? data.upcoming : null} />
          </aside>
        </div>
      </div>
      {policyAsk && (
        <PolicyReasonDialog
          kind={policyAsk.kind}
          items={[{ label: sel ? sel.airline_name + ' ' + sel.dep + ' → ' + sel.arr : 'This flight', policy: policyAsk.policy }]}
          busy={confirming}
          error={actionError}
          onSubmit={(reason) => confirm(policyAsk.details, { reason })}
          onCancel={() => { setPolicyAsk(null); setActionError(null); }}
        />
      )}
      {notice && <Toast text={notice} onClose={() => setNotice(null)} />}
    </div>
  );
}
