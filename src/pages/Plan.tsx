import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as bookings from '../services/bookings';
import { getUserSession, setSignInHandler, type UserSession } from '../services/book';
import { PlanError, understandTrip, type InputMode, type Plan as PlanData, type PlanFact, type PlanFlight } from '../services/plan';
import { answersFromHeard } from '../lib/tripQuestions';
import { tripData, type UpcomingTrip } from '../lib/tripData';
import { bookRequest, refineChips } from '../lib/planView';
import { loadDraft, saveDraft } from '../lib/bookDraft';
import { EMPTY_TRIP } from '../lib/trip';
import { useSpeech } from '../lib/useSpeech';
import { usePlan } from '../lib/usePlan';
import { VOICE_ERROR_TEXT, type VoiceErrorCode } from '../voice/voiceInput';
import * as voiceOut from '../voice/voiceOutput';
import { loadVoiceSettings, saveVoiceSettings, type VoiceSettings } from '../voice/settings';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { initials } from './book/people';
import { Clarify, Idle, Planning, type VoiceUi } from './plan/VoiceStage';
import type { HeardStart } from './plan/TripQuestions';
import type { MicState } from './plan/Composer';
import { ConfirmBooking } from './plan/ConfirmBooking';
import { DayByDay } from './plan/DayByDay';
import { CostCard, FlightsCard, PlacesCard, StayCard, SummaryCard, TipsCard, WeatherCard } from './plan/PlanCards';
import { RefineBar } from './plan/RefineBar';
import { MobilePlan } from './plan/MobilePlan';
import '../styles/book.css';
import '../styles/plan.css';

type Stage = 'idle' | 'clarify' | 'planning' | 'plan';

const READY = 'Here’s your plan. Say what to change, or tap a suggestion.';
const PHONE = '(max-width: 767px)';

function usePhone(): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(PHONE);
    if (!mq) return;
    const fn = () => setOn(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return on;
}

export default function Plan() {
  const navigate = useNavigate();
  const { tripId: routeTrip } = useParams();
  const phone = usePhone();
  const [session, setSession] = useState<UserSession | null>(getUserSession);
  // Nobody signed in: the sign-in window opens by itself (the planner works for a signed-in traveller).
  const [signingIn, setSigningIn] = useState<string | null>(() => (getUserSession() ? null : 'Sign in to plan and book a trip.'));
  const [draft, setDraft] = useState('');
  const [request, setRequest] = useState(''); // what's being planned, as said or typed
  const [voiceNote, setVoiceNote] = useState<string | null>(null); // idle/clarify: a voice problem
  const [day, setDay] = useState(0);
  const [sel, setSel] = useState(0);
  const [next, setNext] = useState<UpcomingTrip | null>(null);
  const [settings, setSettings] = useState<VoiceSettings>(loadVoiceSettings);
  const [sentMode, setSentMode] = useState<InputMode>('text'); // how the request in flight was made
  const [planByVoice, setPlanByVoice] = useState(false); // the plan's last change was spoken
  const [confirming, setConfirming] = useState(false);
  const spoken = useRef(false); // the words in the box came from the mic (maybe corrected by hand)
  const previous = useRef(''); // the box before the mic cleared it: back if nothing is heard
  const lastMode = useRef<InputMode>('text');
  const startInput = useRef<HTMLInputElement>(null);
  const answerInput = useRef<HTMLInputElement>(null);
  const changeInput = useRef<HTMLInputElement>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  /** A finished plan: spoken requests hear the planner's reply, when replies are on. */
  const onPlan = useCallback((p: PlanData) => {
    const mode = lastMode.current;
    setPlanByVoice(mode === 'voice');
    setDay((d) => Math.min(d, Math.max(0, p.days.length - 1)));
    setSel(0);
    if (mode === 'voice' && settingsRef.current.speak && p.reply) voiceOut.speak(p.reply, settingsRef.current.lang);
  }, []);
  const planner = usePlan(onPlan);
  const { plan, busy, question } = planner;
  const stage: Stage = planner.phase === 'question' ? 'clarify' : planner.phase;
  const note = voiceNote ?? planner.error;
  const reply = planner.reply || READY;
  const setReply = planner.setReply;

  useEffect(() => { document.title = 'Wayvik — Plan a trip'; }, []);
  useEffect(() => () => voiceOut.cancel(), []);

  // The trip's own address (/plan/<id>): a reload or a shared link opens the same plan.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (routeTrip && routeTrip !== planner.tripId && opened.current !== routeTrip) {
      opened.current = routeTrip;
      void planner.load(routeTrip);
    }
  }, [routeTrip]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (planner.tripId && planner.tripId !== routeTrip) {
      opened.current = planner.tripId;
      navigate('/plan/' + planner.tripId);
    }
  }, [planner.tripId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The service says the session is gone (expired, or the web service restarted): sign in again.
  useEffect(() => {
    setSignInHandler(() => {
      setSession(null);
      setSigningIn((r) => r ?? 'Your sign-in has expired. Sign in again to carry on.');
    });
    return () => setSignInHandler(null);
  }, []);

  // "Next up": the signed-in traveller's soonest trip from the bookings DB.
  useEffect(() => {
    if (!session) return;
    let alive = true;
    bookings.getAll().then(
      (all) => { if (alive) setNext(tripData(all, session.user).upcoming[0] ?? null); },
      () => undefined, // the card just stays away
    );
    return () => { alive = false; };
  }, [session?.user]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSettings = useCallback((s: VoiceSettings) => {
    if (!s.speak) voiceOut.cancel();
    setSettings(s);
    saveVoiceSettings(s);
  }, []);

  const boxFor = (st: Stage) => (st === 'plan' ? changeInput : st === 'clarify' ? answerInput : startInput);

  const typed = useCallback((v: string) => {
    setDraft(v);
    if (!v.trim()) spoken.current = false; // cleared: whatever comes next is typed
  }, []);

  /** Takes the box's origin for one request, then forgets it. */
  const takeMode = (): InputMode => {
    const m: InputMode = spoken.current ? 'voice' : 'text';
    spoken.current = false;
    lastMode.current = m;
    setSentMode(m);
    return m;
  };

  /* ---- planning: one path for typed and spoken text; the planner only gets text ---- */

  // A spoken or typed request is read first (nothing searched), shown to confirm, and
  // only the questions it didn't answer are asked; then the whole trip is planned.
  const [heardStart, setHeardStart] = useState<HeardStart | null>(null);
  const [reading, setReading] = useState(false);
  const readJob = useRef<AbortController | null>(null);

  const understandFirst = useCallback(async (text: string) => {
    const mode = takeMode();
    readJob.current?.abort();
    const ctl = new AbortController();
    readJob.current = ctl;
    setReading(true);
    setVoiceNote(null);
    try {
      const h = await understandTrip(text, ctl.signal);
      if (ctl.signal.aborted) return;
      setHeardStart({ said: text, ...answersFromHeard(h.heard, h.said) });
      setDraft('');
    } catch (e) {
      if (ctl.signal.aborted || (e as Error).name === 'AbortError') return;
      setVoiceNote(e instanceof PlanError ? e.message : 'Couldn’t read that. Try again, or answer the questions instead.');
      setDraft(text); // nothing lost
      spoken.current = mode === 'voice';
    } finally {
      if (!ctl.signal.aborted) setReading(false);
    }
  }, []);  

  /** Plan the trip: the sentence the questions made (with what was heard folded in). */
  const start = useCallback((text: string) => {
    if (!heardStart) { lastMode.current = 'text'; setSentMode('text'); } // answered by taps only
    setHeardStart(null);
    setRequest(text);
    setDraft('');
    setVoiceNote(null);
    setConfirming(false);
    setDay(0);
    void planner.start(text);
  }, [planner.start, heardStart]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The clarifying answer resumes the same trip, like a reply in a Slack thread. */
  const answer = useCallback((text: string) => {
    takeMode();
    setRequest((r) => (r ? r + ' — ' + text : text));
    setDraft('');
    setVoiceNote(null);
    void planner.answer(text);
  }, [planner.answer]); // eslint-disable-line react-hooks/exhaustive-deps

  const refine = useCallback((text: string) => {
    if (!plan) return;
    takeMode();
    setDraft('');
    setConfirming(false);
    void planner.refine(text);
  }, [plan, planner.refine]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitFor = (st: Stage) => (st === 'plan' ? refine : st === 'clarify' ? answer : understandFirst);

  /* ---- voice: words go into the box; the traveller checks them and sends ---- */

  const problem = useCallback((code: VoiceErrorCode) => {
    setDraft(previous.current); // nothing usable heard: the box is as it was
    const text = VOICE_ERROR_TEXT[code];
    if (!text) return;
    if (stage === 'plan') setReply(text); else setVoiceNote(text);
    setTimeout(() => boxFor(stage).current?.focus(), 0); // fall back to typing
  }, [stage, setReply]);

  const heardAll = useCallback((text: string) => {
    const full = text.trim();
    if (!full) { setDraft(previous.current); return; }
    setDraft(full);
    spoken.current = true;
    if (settingsRef.current.autoSubmit) { submitFor(stage)(full); return; }
    setTimeout(() => {
      const box = boxFor(stage).current;
      box?.focus();
      box?.setSelectionRange(full.length, full.length);
    }, 0);
  }, [stage, start, answer, refine]); // eslint-disable-line react-hooks/exhaustive-deps

  const speech = useSpeech({
    lang: settings.lang,
    onInterim: setDraft,
    onDone: heardAll,
    onProblem: problem,
  });
  const voiceOff = speech.unsupported ? VOICE_ERROR_TEXT[speech.unsupported] : null;

  /** The mic button: starts listening, or finishes it. */
  const toggleMic = useCallback(() => {
    if (speech.listening) { speech.stop(); return; }
    if (stage === 'planning' || busy) return;
    voiceOut.cancel(); // never talk over the traveller
    setVoiceNote(null);
    setConfirming(false);
    previous.current = draft;
    setDraft(''); // a fresh box for what's said
    speech.start();
  }, [speech, stage, busy, draft]);

  const cancelVoice = useCallback(() => { speech.cancel(); setDraft(previous.current); }, [speech]);

  // Ctrl+M toggles the mic anywhere on the page (⌘M too where the browser lets it through); Esc drops what's being heard.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'm') {
        if (voiceOff) return;
        e.preventDefault();
        toggleMic();
      } else if (e.key === 'Escape' && speech.listening) {
        cancelVoice();
      }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [toggleMic, cancelVoice, speech.listening, voiceOff]);

  const mic: MicState = speech.listening ? 'listening' : reading || ((busy || stage === 'planning') && sentMode === 'voice') ? 'processing' : 'idle';
  const voice: VoiceUi = { mic, off: voiceOff, settings, onSettings, canSpeak: voiceOut.speechOutputSupported() };

  /* ---- plan actions ---- */

  const reset = () => {
    speech.cancel();
    voiceOut.cancel();
    spoken.current = false;
    planner.reset();
    readJob.current?.abort();
    setReading(false);
    setHeardStart(null);
    opened.current = null;
    setVoiceNote(null); setDraft(''); setConfirming(false); setRequest('');
    navigate('/plan');
    setTimeout(() => startInput.current?.focus(), 0);
  };

  const askToChange = (prefill: string, text: string) => {
    setConfirming(false);
    setReply(text);
    setDraft(prefill);
    spoken.current = false;
    setTimeout(() => changeInput.current?.focus(), 0);
  };

  const onFact = (f: PlanFact) => (f.said
    ? askToChange('', 'You asked for ' + f.label + '. Say it differently to change it.')
    : askToChange('Instead of ' + f.label + ', ', 'I assumed ' + f.label + '. Tell me what you’d prefer.'));

  const onPick = (f: PlanFlight) => { lastMode.current = 'text'; void planner.choose(f.id); };
  const onDrop = (accept: boolean) => {
    lastMode.current = 'text';
    if (accept && plan?.priceDrop) void planner.choose(plan.priceDrop.flightId);
    else void planner.keep();
  };
  const onChip = (c: string) => { spoken.current = false; refine(c); };
  const onHold = () => { lastMode.current = 'text'; void planner.hold(); };

  // Book everything: the flight is booked through the normal flow (checks, approvals, payment);
  // the stay follows once LetsFG allows it (24 hours after the ticket).
  const canBook = !!plan && !!session && plan.owner && plan.status === 'planned' && plan.flights.length > 0 && !busy && !plan.booking;
  /** Missing passenger details: Book a trip has the form, so the flight request goes there. */
  const handOff = () => {
    const handoff = plan ? bookRequest(plan) : '';
    if (!session || !handoff) return;
    const existing = loadDraft(session.user);
    if (existing?.sentId != null || existing?.search?.status === 'running') {
      setReply('Passenger details are needed. Finish the booking already open in Book a trip first, then book this plan.');
      return;
    }
    saveDraft(session.user, { ask: handoff, search: null, pick: null, showAll: false, sentId: null, trip: EMPTY_TRIP });
    navigate('/book');
  };
  const bookNow = async () => {
    if (!canBook) return;
    setConfirming(false);
    voiceOut.cancel();
    if ((await planner.book()) === 'needs') handOff();
  };
  // A plan made or last changed by voice is confirmed on a card first: a misheard city or date shows there.
  const book = () => {
    if (!canBook) return;
    if (planByVoice) setConfirming(true); else void bookNow();
  };
  const confirmCard = confirming && plan && canBook && (
    <ConfirmBooking
      plan={plan}
      onConfirm={() => void bookNow()}
      onEdit={() => askToChange('', 'What should I change before booking?')}
    />
  );

  const chips = useMemo(() => (plan ? refineChips(plan) : []), [plan]);
  const pickDay = (i: number) => { setDay(i); setSel(0); };
  const selectedDate = plan?.days[day]?.date ?? '';

  const right = (
    <>
      {stage !== 'idle' && <button type="button" className="bk-chip" onClick={reset}>New trip</button>}
      {session && (
        <span className="bk-user" title={'Signed in as ' + session.username}>
          <span className="bk-avatar" aria-hidden="true">{initials(session.username).charAt(0)}</span>
          {session.username}
        </span>
      )}
    </>
  );

  return (
    <div className="bk-page pl-page" id="top">
      <div className="bk-wrap">
        {signingIn && (
          <SignInDialog
            reason={signingIn}
            onSignedIn={(s) => { setSession(s); setSigningIn(null); }}
          />
        )}
        {/* phone plan view: the compact header card (with its back button) stands in for the nav */}
        {!(phone && stage === 'plan') && <BookNav active="plan" right={right} />}

        {stage === 'idle' && (
          <Idle
            ref={startInput}
            draft={draft}
            onDraft={typed}
            onSend={(t) => void understandFirst(t)}
            onPlan={start}
            heard={heardStart}
            reading={reading}
            onStartOver={() => { setDraft(heardStart?.said ?? ''); setHeardStart(null); }}
            onMic={toggleMic}
            note={note}
            next={next}
            voice={voice}
          />
        )}
        {stage === 'clarify' && question && (
          <>
            <Clarify ref={answerInput} q={question} onAnswer={answer} onMic={toggleMic} draft={draft} onDraft={typed} voice={voice} />
            {note && <p className="bk-err pl-note" role="alert">{note}</p>}
          </>
        )}
        {stage === 'planning' && <Planning request={request || 'Your trip'} steps={planner.steps} />}

        {stage === 'plan' && plan && (phone ? (
          <>
            {confirmCard}
            <MobilePlan
              ref={changeInput}
              plan={plan}
              day={day}
              onDay={pickDay}
              reply={reply}
              chips={chips}
              busy={busy}
              draft={draft}
              onDraft={typed}
              onSend={(t) => refine(t)}
              onChip={onChip}
              onMic={toggleMic}
              onBook={book}
              canBook={canBook}
              onNew={reset}
              onPick={onPick}
              onDrop={onDrop}
              onChangeStay={() => askToChange('Change the stay: ', 'What kind of stay would you like instead?')}
              onHold={onHold}
              voice={voice}
            />
          </>
        ) : (
          <div className="pl-plan fade">
            {confirmCard}
            <SummaryCard plan={plan} onBook={book} canBook={canBook} onFact={onFact} />
            <div className="bk-grid pl-grid">
              <main className="bk-col">
                <DayByDay days={plan.days} day={day} onDay={pickDay} sel={sel} onSel={setSel} />
                <div className="pl-pair" aria-label="Bookings">
                  <FlightsCard plan={plan} busy={busy} onPick={onPick} onDrop={onDrop} onHold={onHold} />
                  <StayCard stay={plan.stay} held={!!plan.hold} onChange={() => askToChange('Change the stay: ', 'What kind of stay would you like instead?')} />
                </div>
              </main>
              <aside className="bk-col" aria-label="Trip notes">
                <CostCard plan={plan} />
                <WeatherCard weather={plan.weather} place={plan.trip.destination} tip="" note={plan.weatherNote} selectedDate={selectedDate} />
                <PlacesCard places={plan.places} />
                <TipsCard tips={plan.tips} />
              </aside>
            </div>
            {plan.owner && <RefineBar
              ref={changeInput}
              reply={reply}
              chips={chips}
              busy={busy}
              draft={draft}
              onDraft={typed}
              onSend={(t) => refine(t)}
              onChip={onChip}
              onMic={toggleMic}
              voice={voice}
            />}
          </div>
        ))}
      </div>
    </div>
  );
}
