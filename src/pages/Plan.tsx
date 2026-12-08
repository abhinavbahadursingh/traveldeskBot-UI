import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as bookings from '../services/bookings';
import { getTravellers, getUserSession, setSignInHandler, type Traveller, type UserSession } from '../services/book';
import { getPackage } from '../services/packages';
import { PlanError, understandTrip, type InputMode, type Plan as PlanData, type PlanFact, type PlanFlight } from '../services/plan';
import { answersFromHeard } from '../lib/tripQuestions';
import { tripData, type UpcomingTrip } from '../lib/tripData';
import { bookRequest, refineChips } from '../lib/planView';
import { detailsTarget, pickHotel, planCommand, shareTarget, type DetailsTarget, type PlanCommand } from '../lib/planCommands';
import { HotelDetailsModal } from '../components/HotelDetailsModal';
import { absoluteUrl, copyText, planFingerprint, rememberSaved, savedTripFor } from '../lib/trips';
import { createLink, saveFromPlan } from '../services/trips';
import { SaveTripButton } from './trips/SaveTripButton';
import { fmt } from '../lib/format';
import { loadDraft, saveDraft } from '../lib/bookDraft';
import { EMPTY_TRIP } from '../lib/trip';
import { useSpeech } from '../lib/useSpeech';
import { usePlan } from '../lib/usePlan';
import { VOICE_ERROR_TEXT, type VoiceErrorCode } from '../voice/voiceInput';
import { loadVoiceSettings, saveVoiceSettings, type VoiceSettings } from '../voice/settings';
import { Icon } from '../components/ui/Icon';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { Clarify, Idle, Planning, type VoiceUi } from './plan/VoiceStage';
import { forgetQuestionProgress, type HeardStart } from './plan/TripQuestions';
import type { MicState } from './plan/Composer';
import { ConfirmBooking } from './plan/ConfirmBooking';
import { policyGate, strictest, type PolicyEvaluation } from '../lib/policy';
import { PolicyReasonDialog } from '../components/PolicyReasonDialog';
import { CartCard, LockedChange } from './plan/CartCard';
import { DayByDay } from './plan/DayByDay';
import { PlanMap } from './plan/PlanMap';
import { CostCard, FlightsCard, PlacesCard, StayCard, SummaryCard, TipsCard, WeatherCard, type PlanAction } from './plan/PlanCards';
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

/** The trip on the Plan page, kept for this browser (localStorage) for LAST_TRIP_HOURS. */
const LAST_TRIP = 'wayvik-plan-last';
const LAST_TRIP_HOURS = 24;
interface LastTrip { id: string; user: string; request: string; at: number }
function readLastTrip(user: string | undefined): LastTrip | null {
  try {
    const t = JSON.parse(localStorage.getItem(LAST_TRIP) || 'null') as LastTrip | null;
    if (!t || !user || t.user !== user || typeof t.id !== 'string' || Date.now() - t.at > LAST_TRIP_HOURS * 3600_000) return null;
    return t;
  } catch { return null; }
}
function saveLastTrip(t: LastTrip) {
  try { localStorage.setItem(LAST_TRIP, JSON.stringify(t)); } catch { /* storage full or blocked */ }
}
function forgetLastTrip() {
  try { localStorage.removeItem(LAST_TRIP); } catch { /* blocked */ }
}

/** Before a trip starts (typing, the request being read, the questions), kept for this browser tab,
 *  so leaving for another page and coming back carries on where it was. */
const PENDING = 'wayvik-plan-pending';
/** The package a trip starts from (/plan?package=<slug>): shown as a chip, sent by slug. */
interface StartPackage { slug: string; title: string; destinationSlug: string }
interface Pending { user: string; draft: string; heard: HeardStart | null; reading: string | null; pkg?: StartPackage | null }
function readPending(user: string | undefined): Pending | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(PENDING) || 'null') as Pending | null;
    return p && user && p.user === user ? p : null;
  } catch { return null; }
}
function savePending(p: Pending | null) {
  try {
    if (p && (p.draft || p.heard || p.reading || p.pkg)) sessionStorage.setItem(PENDING, JSON.stringify(p));
    else sessionStorage.removeItem(PENDING);
  } catch { /* storage blocked */ }
}
/** Reads of a request in flight or finished but not yet shown, by text: a page that left while
 *  one ran picks up the same answer when it comes back, instead of asking the model again. */
const reads = new Map<string, Promise<Awaited<ReturnType<typeof understandTrip>>>>();

/** Planner statuses a trip can be saved from (traveldesk-bot trips/snapshot.py READY). */
const SAVEABLE = new Set(['planned', 'locked', 'booking', 'booked']);

export default function Plan() {
  const navigate = useNavigate();
  const { tripId: routeTrip } = useParams();
  const phone = usePhone();
  const [session, setSession] = useState<UserSession | null>(getUserSession);
  // Nobody signed in: the sign-in window opens by itself (the planner works for a signed-in traveller).
  const [signingIn, setSigningIn] = useState<string | null>(() => (getUserSession() ? null : 'Sign in to plan and book a trip.'));
  // Each traveller plans under their own ID: switching means signing in as them, and their plans are theirs alone.
  const [travellers, setTravellers] = useState<Traveller[]>([]);
  const [switching, setSwitching] = useState<{ id: string; reason: string } | null>(null);
  const [pending] = useState(() => (routeTrip ? null : readPending(getUserSession()?.user)));
  const [draft, setDraft] = useState(() => pending?.draft ?? '');
  // Last trip planned in this browser (see LAST_TRIP): /plan reopens it, and its request comes back.
  const [lastTrip] = useState(() => readLastTrip(getUserSession()?.user));
  const [request, setRequest] = useState(() => (lastTrip && (!routeTrip || routeTrip === lastTrip.id) ? lastTrip.request : '')); // what's being planned, as said or typed
  const [voiceNote, setVoiceNote] = useState<string | null>(null); // idle/clarify: a voice problem
  const [day, setDay] = useState(0);
  const [sel, setSel] = useState(0);
  const [next, setNext] = useState<UpcomingTrip | null>(null);
  const [settings, setSettings] = useState<VoiceSettings>(loadVoiceSettings);
  const [sentMode, setSentMode] = useState<InputMode>('text'); // how the request in flight was made
  const [planByVoice, setPlanByVoice] = useState(false); // the plan's last change was spoken
  const [confirming, setConfirming] = useState(false);
  const [stayDetails, setStayDetails] = useState(false); // the stay's "View details" popup
  const [confirmByVoice, setConfirmByVoice] = useState(false);
  // A change asked for while the plan is locked: made once the traveller unlocks.
  const [lockedChange, setLockedChange] = useState<{ text: string; run: () => void } | null>(null);
  const spoken = useRef(false); // the words in the box came from the mic (maybe corrected by hand)
  const previous = useRef(''); // the box before the mic cleared it: back if nothing is heard
  const lastMode = useRef<InputMode>('text');
  const startInput = useRef<HTMLInputElement>(null);
  const answerInput = useRef<HTMLInputElement>(null);
  const changeInput = useRef<HTMLInputElement>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  /** A finished plan. */
  const onPlan = useCallback((p: PlanData) => {
    const mode = lastMode.current;
    setPlanByVoice(mode === 'voice');
    setDay((d) => Math.min(d, Math.max(0, p.days.length - 1)));
    setSel(0);
  }, []);
  const planner = usePlan(onPlan);
  const { plan, busy, question } = planner;
  const stage: Stage = planner.phase === 'question' ? 'clarify' : planner.phase;
  const note = voiceNote ?? planner.error;
  const reply = planner.reply || READY;
  const setReply = planner.setReply;

  useEffect(() => { document.title = 'Wayvik — Plan a trip'; }, []);

  // /plan?package=<slug> ("Plan this trip" on /packages or a destination page): the package
  // shows as a removable chip above an empty box. Its slug goes with the traveller's words to
  // the read and the start; the service merges the package's request and settings, the
  // traveller's words winning. Then the usual questions → plan → lock → cart → checkout runs.
  // Coming from a package, the remembered trip is not reopened on this visit.
  const fromPackage = useRef(routeTrip ? null : new URLSearchParams(window.location.search).get('package'));
  const [pkg, setPkgState] = useState<StartPackage | null>(() => pending?.pkg ?? null);
  const pkgRef = useRef(pkg);
  const setPkg = (p: StartPackage | null) => { pkgRef.current = p; setPkgState(p); };
  useEffect(() => {
    const slug = fromPackage.current;
    if (!slug) return;
    const ctl = new AbortController();
    getPackage(slug, ctl.signal).then(
      (p) => {
        setHeardStart(null);
        setDraft('');
        setPkg({ slug: p.slug, title: p.title, destinationSlug: p.destinationSlug });
        navigate('/plan', { replace: true });
        startInput.current?.focus();
      },
      (e: Error) => {
        if (e.name === 'AbortError') return;
        setVoiceNote('Couldn’t open that package: ' + e.message);
        navigate('/plan', { replace: true });
      },
    );
    return () => ctl.abort();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The trip being planned is remembered, so leaving the page (another page of the site, a reload,
  // a new tab) and coming back to /plan reopens it: the service keeps planning meanwhile and the
  // page picks the results up. Starting a new trip or switching traveller forgets it.
  useEffect(() => {
    // On arrival, and after signing in (a new tab starts signed out): reopen the remembered trip.
    if (routeTrip || planner.tripId || !session || fromPackage.current) return;
    const t = lastTrip?.user === session.user ? lastTrip : readLastTrip(session.user);
    if (!t) return;
    setRequest(t.request);
    navigate('/plan/' + t.id, { replace: true });
  }, [session?.user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (planner.tripId && session) saveLastTrip({ id: planner.tripId, user: session.user, request, at: Date.now() });
  }, [planner.tripId, request]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // A remembered trip that can't be opened any more (removed, or another ID's): don't try again.
    if (planner.phase === 'idle' && planner.error && !planner.plan) forgetLastTrip();
  }, [planner.phase, planner.error, planner.plan]);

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

  // Everyone who can plan, for the switcher in the nav.
  useEffect(() => {
    if (!session) return;
    let alive = true;
    getTravellers().then((all) => { if (alive) setTravellers(all); }, () => undefined);
    return () => { alive = false; };
  }, [session?.user]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const [heardStart, setHeardStart] = useState<HeardStart | null>(() => pending?.heard ?? null);
  const [reading, setReading] = useState(false);
  const [readingText, setReadingText] = useState<string | null>(null);
  const readJob = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const understandFirst = useCallback(async (text: string, resumed = false) => {
    const mode = resumed ? lastMode.current : takeMode();
    readJob.current?.abort();
    const ctl = new AbortController();
    readJob.current = ctl;
    setReading(true);
    setReadingText(text);
    setVoiceNote(null);
    try {
      // Not tied to this page: if the traveller leaves, the read finishes and waits in `reads`.
      const slug = pkgRef.current?.slug;
      const key = (slug ? slug + '\n' : '') + text;
      let job = reads.get(key);
      if (!job) {
        job = understandTrip(text, undefined, slug);
        reads.set(key, job);
        job.catch(() => reads.delete(key));
      }
      const h = await job;
      if (!mounted.current) return; // left meanwhile: the answer stays in `reads` for the return
      reads.delete(key);
      if (ctl.signal.aborted) return;
      setHeardStart({ said: text, ...answersFromHeard(h.heard, h.said) });
      setDraft('');
    } catch (e) {
      if (ctl.signal.aborted || (e as Error).name === 'AbortError') return;
      setVoiceNote(e instanceof PlanError ? e.message : 'Couldn’t read that. Try again, or answer the questions instead.');
      setDraft(text); // nothing lost
      spoken.current = mode === 'voice';
    } finally {
      if (!ctl.signal.aborted && mounted.current) { setReading(false); setReadingText(null); }
    }
  }, []);

  // Keep what's before the trip (box, the reading, the questions' request) for a return visit.
  useEffect(() => {
    if (planner.tripId || !session) { if (planner.tripId) savePending(null); return; }
    savePending({ user: session.user, draft, heard: heardStart, reading: reading ? readingText : null, pkg });
  }, [draft, heardStart, reading, readingText, planner.tripId, session, pkg]);
  // Came back while a request was being read: wait for that same read.
  useEffect(() => {
    if (pending?.reading && !pending.heard) void understandFirst(pending.reading, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps  

  /** Plan the trip: the sentence the questions made (with what was heard folded in). */
  const start = useCallback((text: string) => {
    if (!heardStart) { lastMode.current = 'text'; setSentMode('text'); } // answered by taps only
    setHeardStart(null);
    setRequest(text);
    setDraft('');
    setVoiceNote(null);
    setConfirming(false);
    setDay(0);
    const slug = pkgRef.current?.slug;
    setPkg(null);
    void planner.start(text, slug);
  }, [planner.start, heardStart]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The clarifying answer resumes the same trip, like a reply in a Slack thread. */
  const answer = useCallback((text: string) => {
    takeMode();
    setRequest((r) => (r ? r + ' — ' + text : text));
    setDraft('');
    setVoiceNote(null);
    void planner.answer(text);
  }, [planner.answer]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Lock, unlock, check out or the stay in/out of the cart, said or typed in the change box. */
  const command = async (cmd: PlanCommand, mode: InputMode) => {
    if (!plan) return;
    const status = plan.status;
    const locked = status === 'locked';
    if (plan.booking || status === 'booking' || status === 'booked') {
      setReply('This trip is already being booked.');
      return;
    }
    if (!plan.owner) { setReply('Only the traveller who planned this trip can lock or book it.'); return; }
    if (!locked && status !== 'planned') { setReply('Wait for the plan to finish, then lock it.'); return; }
    if (cmd === 'unlock') {
      if (locked) void planner.unlock(); else setReply('Your plan isn’t locked. Tell me what to change.');
    } else if (cmd === 'lock') {
      if (locked) setReply('Your plan is already locked. Check out when you’re ready, or say “unlock” to change it.');
      else void planner.lock();
    } else if (cmd === 'checkout') {
      // Booking spends money: it is always confirmed on a card, never done straight from the box.
      if (locked || await planner.lock()) { setConfirmByVoice(mode === 'voice' || planByVoice); setConfirming(true); }
    } else {
      const keep = cmd === 'keep_stay';
      if (!plan.stay) { setReply('This plan has no stay to ' + (keep ? 'add.' : 'remove.')); return; }
      if (locked || await planner.lock()) void planner.cartItem('stay', keep);
    }
  };

  /** "Share this trip with Asha": save the plan as a trip (once), then a link with them invited. */
  const shareWith = async (who: string) => {
    if (!plan || !planner.tripId) return;
    if (!plan.owner) { setReply('Only the traveller who planned this trip can share it.'); return; }
    if (!SAVEABLE.has(plan.status)) { setReply('Wait for the plan to finish, then share it.'); return; }
    try {
      const version = planFingerprint(plan);
      let saved = savedTripFor(planner.tripId, version);
      if (!saved) {
        saved = (await saveFromPlan(planner.tripId)).id;
        rememberSaved(planner.tripId, version, saved);
      }
      const link = await createLink(saved, { invite: who });
      const url = absoluteUrl(link.url);
      const copied = await copyText(url);
      const name = link.invite?.name || who;
      setReply(link.invite?.matched
        ? 'Shared with ' + name + '. Send them this link' + (copied ? ' (copied)' : '') + ': ' + url
        : who + ' isn’t a Wayvik traveller yet, so they can look but not join until an admin adds them. Link' + (copied ? ' (copied)' : '') + ': ' + url);
    } catch (e) {
      setReply((e as Error).message);
    }
  };

  /** "Show details of the hotel / of <name> / of hotel 1": the stay's details popup. */
  const showDetails = (target: DetailsTarget) => {
    if (!plan?.stay) { setReply('This plan has no stay yet.'); return; }
    if (pickHotel(target, [plan.stay]) < 0) {
      setReply('This plan’s stay is ' + plan.stay.name + '. Say “show details of the hotel” to see it.');
      return;
    }
    setStayDetails(true);
  };

  const refine = useCallback((text: string) => {
    if (!plan) return;
    const mode = takeMode();
    setDraft('');
    setConfirming(false);
    setLockedChange(null);
    const who = shareTarget(text);
    if (who) { void shareWith(who); return; }
    const target = detailsTarget(text);
    if (target) { showDetails(target); return; }
    const cmd = planCommand(text);
    if (cmd) { void command(cmd, mode); return; }
    if (plan.status === 'locked') {
      setReply('Your plan is locked.');
      setLockedChange({ text, run: () => void planner.refine(text) });
      return;
    }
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
  const voice: VoiceUi = { mic, off: voiceOff, settings, onSettings };

  /* ---- plan actions ---- */

  const reset = () => {
    speech.cancel();
    spoken.current = false;
    planner.reset();
    forgetLastTrip();
    forgetQuestionProgress();
    readJob.current?.abort();
    setReading(false);
    setHeardStart(null);
    setPkg(null);
    opened.current = null;
    setVoiceNote(null); setDraft(''); setConfirming(false); setRequest('');
    navigate('/plan');
    setTimeout(() => startInput.current?.focus(), 0);
  };

  /** The chip's ×: plan without the package. A reading made with it is dropped (it holds the
   *  package's fields), and what the traveller said goes back in the box. */
  const removePackage = () => {
    setPkg(null);
    if (reading) { readJob.current?.abort(); setReading(false); setDraft(readingText ?? draft); setReadingText(null); }
    if (heardStart) { setDraft(heardStart.said); setHeardStart(null); }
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

  /** A change to a locked plan waits for the traveller to unlock it. */
  const whenUnlocked = (text: string, run: () => void) => {
    if (plan?.status === 'locked') { setReply('Your plan is locked.'); setLockedChange({ text, run }); } else run();
  };
  const onPick = (f: PlanFlight) => {
    lastMode.current = 'text';
    whenUnlocked('Switch to ' + f.name, () => void planner.choose(f.id));
  };
  const onDrop = (accept: boolean) => {
    lastMode.current = 'text';
    const drop = plan?.priceDrop;
    if (accept && drop) whenUnlocked('Switch to the cheaper fare', () => void planner.choose(drop.flightId));
    else void planner.keep();
  };
  const unlockAndChange = async () => {
    const change = lockedChange;
    setLockedChange(null);
    if (change && await planner.unlock()) change.run();
  };
  const lockedCard = lockedChange && plan?.status === 'locked' && (
    <LockedChange change={lockedChange.text} onUnlock={() => void unlockAndChange()} onKeep={() => { setLockedChange(null); setReply('Kept locked. Your cart is unchanged.'); }} />
  );
  const onChip = (c: string) => { spoken.current = false; refine(c); };
  const onHold = () => { lastMode.current = 'text'; void planner.hold(); };

  // Lock the plan (fare re-checked, the plan becomes a cart), then check out the cart: the flight is
  // booked through the normal flow (checks, approvals, payment); the stay follows once LetsFG allows
  // it (24 hours after the ticket).
  const mine = !!plan && !!session && plan.owner && !plan.booking && !busy;
  const canLock = mine && plan!.status === 'planned' && plan!.flights.length > 0;
  const canBook = mine && plan!.status === 'locked';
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
  // Travel policy: an out-of-policy flight or stay in the cart asks for a reason (or a confirmation)
  // first. The service checks both again at checkout; its refusal reopens the dialog.
  const [policyAsk, setPolicyAsk] = useState<{ kind: 'reason' | 'warn'; items: { label: string; policy: PolicyEvaluation | null }[] } | null>(null);
  const policyItems = (p: PlanData) => {
    const stayIn = p.cart?.items.find((i) => i.kind === 'stay')?.included ?? true;
    return [
      { label: 'Flight · ' + (p.flights[0]?.name ?? ''), policy: p.flights[0]?.policy ?? null },
      ...(p.stay && stayIn ? [{ label: 'Stay · ' + p.stay.name, policy: p.stay.policy }] : []),
    ];
  };
  const bookNow = async (ack?: { reason: string | null }) => {
    if (!canBook || !plan) return;
    setConfirming(false);
    if (!ack) {
      const items = policyItems(plan);
      const gate = strictest(...items.map((i) => policyGate(i.policy)));
      if (gate === 'reason' || gate === 'warn') { setPolicyAsk({ kind: gate, items }); return; }
    }
    const out = await planner.book(ack?.reason ?? null);
    if (out === 'needs') handOff();
    if (out === 'started') setPolicyAsk(null);
  };
  // The service asked for a reason (the policy changed since the plan was shown): ask with what it checked.
  const refusal = planner.policyRefusal;
  useEffect(() => {
    if (refusal?.code === 'policy_reason_required') {
      setPolicyAsk({ kind: 'reason', items: [{ label: 'Out of the travel policy', policy: refusal.policy }] });
    } else if (refusal?.code === 'policy_blocked') setPolicyAsk(null);
  }, [refusal]);
  // A plan made or last changed by voice is confirmed on a card first: a misheard city or date shows there.
  const book = () => {
    if (!canBook) return;
    if (planByVoice) { setConfirmByVoice(true); setConfirming(true); } else void bookNow();
  };
  const lockNow = () => { if (canLock) { setLockedChange(null); void planner.lock(); } };
  const action: PlanAction = plan?.booking || plan?.status === 'booking'
    ? { label: 'Booking…', icon: 'arrowRight', onClick: () => undefined, disabled: true }
    : plan?.status === 'locked'
      ? { label: 'Check out' + (plan.cart?.total != null ? ' · ' + fmt(plan.cart.total) : ''), icon: 'arrowRight', onClick: book, disabled: !canBook }
      : { label: 'Lock plan & review cart', icon: 'lock', onClick: lockNow, disabled: !canLock };
  const confirmCard = confirming && plan && canBook && (
    <ConfirmBooking
      plan={plan}
      byVoice={confirmByVoice}
      onConfirm={() => void bookNow()}
      onEdit={() => { setConfirming(false); setReply('Not booked. Your cart stays as it is.'); }}
    />
  );
  const cartCard = plan?.cart && (
    <CartCard
      plan={plan}
      busy={busy}
      editable={!!plan.owner && plan.status === 'locked' && !plan.booking}
      onItem={(id, included) => void planner.cartItem(id, included)}
      onUnlock={() => { setConfirming(false); void planner.unlock(); }}
      onCheckout={book}
    />
  );

  const chips = useMemo(() => (plan ? refineChips(plan) : []), [plan]);
  const pickDay = (i: number) => { setDay(i); setSel(0); };
  const selectedDate = plan?.days[day]?.date ?? '';

  // Save / Share with companions. A changed plan is a new version: the buttons start over and save a fresh copy.
  const planVersion = plan ? planFingerprint(plan) : '';
  const saveTrip = stage === 'plan' && plan && plan.owner && planner.tripId && SAVEABLE.has(plan.status) && (
    <SaveTripButton
      compact
      key={planner.tripId + '@' + planVersion}
      savedId={savedTripFor(planner.tripId, planVersion)}
      title={[plan.trip.origin, plan.trip.destination].filter(Boolean).join(' → ') || 'this trip'}
      save={async () => {
        const t = await saveFromPlan(planner.tripId!);
        rememberSaved(planner.tripId!, planVersion, t.id);
        return t;
      }}
    />
  );
  const newTrip = stage !== 'idle' && (
    <button type="button" className="bk-chip pl-newtrip" onClick={reset}>
      <Icon name="plus" size={15} aria-hidden="true" /> New trip
    </button>
  );

  /** Switch ID: the picker stays on the current traveller until the new one signs in. */
  const chooseUser = (id: string) => {
    if (!session || id === session.user) return;
    const who = travellers.find((t) => t.id === id);
    setSwitching({ id, reason: 'To plan as ' + (who?.name || 'this traveller') + ', sign in with their name and password. Your plan stays with your ID.' });
  };
  const switched = (s: UserSession) => {
    setSwitching(null);
    setNext(null);
    setSession(s);
    reset(); // the open plan belongs to the previous ID: start clean as the new traveller
  };

  return (
    <div className="bk-page pl-page" id="top">
      <div className="bk-wrap">
        {policyAsk && (
          <PolicyReasonDialog kind={policyAsk.kind} items={policyAsk.items} busy={busy}
            error={planner.policyRefusal?.code === 'policy_blocked' ? planner.policyRefusal.message : null}
            onSubmit={(reason) => void bookNow({ reason })}
            onCancel={() => { setPolicyAsk(null); planner.clearPolicyRefusal(); }} />
        )}
        {stayDetails && plan?.stay && planner.tripId && (
          <HotelDetailsModal hotelId={plan.stay.hotelId || 'stay'} source={{ plan: planner.tripId }} name={plan.stay.name}
            onClose={() => setStayDetails(false)} />
        )}
        {signingIn && (
          <SignInDialog
            reason={signingIn}
            onSignedIn={(s) => { setSession(s); setSigningIn(null); }}
          />
        )}
        {switching && travellers.some((t) => t.id === switching.id) && (
          <SignInDialog
            key={switching.id}
            traveller={travellers.find((t) => t.id === switching.id)!}
            travellers={travellers}
            reason={switching.reason}
            onCancel={() => setSwitching(null)}
            onSignedIn={switched}
          />
        )}
        {/* phone plan view: the compact header card (with its back button) stands in for the nav */}
        {!(phone && stage === 'plan') && (
          <BookNav
            active="plan"
            before={newTrip}
            travellers={travellers.length ? travellers : session ? [{ id: session.user, name: session.username, ready: true, problems: '' }] : []}
            user={session?.user ?? ''}
            onUser={chooseUser}
          />
        )}

        {stage === 'idle' && pkg && (
          <div className="pl-pkg-note" role="status">
            <span className="pl-pkg-chip">
              <Icon name="check" size={14} aria-hidden="true" />
              <b>{pkg.title}</b>
              <button type="button" className="pl-pkg-x" onClick={removePackage} aria-label={`Remove the package ${pkg.title}`}>
                <Icon name="close" size={14} aria-hidden="true" />
              </button>
            </span>
            <span>
              {heardStart
                ? 'Planned from this package; what you said comes first.'
                : 'Add where you’re leaving from, when and who’s going. Your words come first.'}{' '}
              <a href="/packages">Other packages</a>
            </span>
          </div>
        )}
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
            {lockedCard}
            {confirmCard}
            {cartCard}
            {saveTrip && <div className="pl-save-row">{saveTrip}</div>}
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
              action={action}
              onNew={reset}
              onPick={onPick}
              onDrop={onDrop}
              onChangeStay={() => askToChange('Change the stay: ', 'What kind of stay would you like instead?')}
              onStayDetails={plan.stay && planner.tripId ? () => setStayDetails(true) : undefined}
              onHold={onHold}
              voice={voice}
            />
          </>
        ) : (
          <div className="pl-plan fade">
            {lockedCard}
            {confirmCard}
            {cartCard}
            <SummaryCard plan={plan} action={action} onFact={onFact} extra={saveTrip} />
            <div className="pl-layout">
              <div className="pl-mapcol">
                <PlanMap items={plan.days[day]?.items ?? []} selected={sel} onSelect={setSel} />
              </div>
              <main className="bk-col pl-main">
                <DayByDay days={plan.days} day={day} onDay={pickDay} sel={sel} onSel={setSel} showMap={false}
                  onStay={plan.stay && planner.tripId ? () => setStayDetails(true) : undefined} />
                <WeatherCard weather={plan.weather} place={plan.trip.destination} tip="" note={plan.weatherNote} selectedDate={selectedDate} />
                <div className="pl-pair" aria-label="Bookings">
                  <FlightsCard plan={plan} busy={busy} onPick={onPick} onDrop={onDrop} onHold={onHold} />
                  <StayCard stay={plan.stay} alternatives={plan.stayAlternatives} held={!!plan.hold} onChange={() => askToChange('Change the stay: ', 'What kind of stay would you like instead?')}
                    onDetails={plan.stay && planner.tripId ? () => setStayDetails(true) : undefined} />
                </div>
                <CostCard plan={plan} />
              </main>
            </div>
            <aside className="pl-extras" aria-label="Trip notes">
              <PlacesCard places={plan.places} />
              <TipsCard tips={plan.tips} />
            </aside>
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
