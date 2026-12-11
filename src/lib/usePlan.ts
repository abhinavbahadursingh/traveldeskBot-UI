// The Plan a trip page's connection to the planner: one hook for starting,
// answering, refining, holding and booking a trip, fed by the trip's SSE stream.
//
// Every action is a POST; what it causes arrives on the stream (each planning
// step, a question, the plan). While a held trip is watched or a booking runs,
// the stream stays open (?follow=1) so a price drop or a booking update shows up
// without a reload, and a booking's progress is re-read every 30 seconds.
import { policyRefusal as readRefusal, type PolicyRefusal } from './policy';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PlanError, STEPS, STEP_OF, answerPlan, bookPlan, chooseFlight, getPlan, holdPlan, keepFare, lockPlan, readPlan,
  readQuestion, refinePlan, setCartItem, startPlan, streamPlan, unlockPlan,
  type Plan, type PlanQuestion, type StreamEvent,
} from '../services/plan';

export type Phase = 'idle' | 'planning' | 'question' | 'plan';
export interface Step { label: string; done: boolean; failed?: boolean }

const fresh = (): Step[] => STEPS.map((label) => ({ label, done: false }));
const BOOKING_POLL_MS = 30_000;
/** A dropped stream (sleep, Wi-Fi blip): planning goes on in the service, so reconnect and
 *  resume after the last event seen, this many times before giving up. */
const RECONNECTS = 6;
const RECONNECT_MS = 2000;
const FINAL_STAY = ['booked', 'failed', 'cancelled', 'dry_run', 'needs_you'];

export interface PlanApi {
  tripId: string | null;
  phase: Phase;
  plan: Plan | null;
  steps: Step[];
  question: PlanQuestion | null;
  /** Busy changing a finished plan (refine, switch, hold, book). */
  busy: boolean;
  /** The planner's last words: shown in the reply bar. */
  reply: string;
  /** A problem before there is a plan (start box / question). */
  error: string | null;
  start: (text: string, packageSlug?: string) => Promise<void>;
  answer: (text: string) => Promise<void>;
  refine: (text: string) => Promise<void>;
  choose: (flightId: string) => Promise<void>;
  keep: () => Promise<void>;
  hold: () => Promise<void>;
  /** Make the plan final: the fare is re-checked and the plan becomes a cart. */
  lock: () => Promise<boolean>;
  /** Back to a plan that can change. */
  unlock: () => Promise<boolean>;
  /** Leave the stay out of the cart, or put it back. */
  cartItem: (item: string, included: boolean) => Promise<void>;
  /** Checks out the locked plan's cart. 'needs': passenger details are missing (finish on Book a trip). */
  book: (policyReason?: string | null) => Promise<'started' | 'needs' | 'failed' | 'policy'>;
  /** The travel policy's refusal of the last checkout (a reason needed, or blocked). */
  policyRefusal: PolicyRefusal | null;
  clearPolicyRefusal: () => void;
  load: (tripId: string) => Promise<void>;
  reset: () => void;
  setReply: (text: string) => void;
}

/** `onPlan` hears every finished plan (the page reads spoken requests' replies aloud). */
export function usePlan(onPlan?: (p: Plan) => void): PlanApi {
  const [tripId, setTripId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [steps, setSteps] = useState<Step[]>(fresh);
  const [question, setQuestion] = useState<PlanQuestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const stream = useRef<AbortController | null>(null);
  const last = useRef(0); // last event id seen: a new stream resumes after it
  const hasPlan = useRef(false);
  const onPlanRef = useRef(onPlan);
  onPlanRef.current = onPlan;

  useEffect(() => () => stream.current?.abort(), []);

  const tick = (i: number, failed?: string) => setSteps((s) => s.map((st, ix) => (
    ix === i ? { label: failed || st.label, done: true, failed: !!failed } : st
  )));

  const onEvent = useCallback((e: StreamEvent) => {
    const d = e.data;
    if (e.event in STEP_OF) {
      tick(STEP_OF[e.event], typeof d.error === 'string' ? d.error : undefined);
      if (e.event === 'understood' && hasPlan.current && typeof d.reply === 'string' && d.reply) setReply(d.reply);
    } else if (e.event === 'question') {
      const q = readQuestion(d);
      if (hasPlan.current && q) {
        // A change that needs an answer: the question's options become the refine chips.
        setReply(q.text);
        setPlan((p) => (p ? { ...p, refines: q.options, status: 'question' } : p));
        setBusy(false);
      } else {
        setQuestion(q);
        setPhase('question');
      }
    } else if (e.event === 'plan') {
      const p = readPlan(d);
      hasPlan.current = true;
      setPlan(p);
      setQuestion(null);
      setBusy(false);
      setReply(p.reply);
      setPhase('plan');
      onPlanRef.current?.(p);
    } else if (e.event === 'error') {
      const msg = typeof d.message === 'string' ? d.message : 'Planning failed. Try again.';
      setBusy(false);
      if (hasPlan.current) { setReply(msg); setPhase('plan'); } else { setError(msg); setPhase((ph) => (ph === 'planning' ? 'idle' : ph)); }
    } else if (e.event === 'price_drop' || e.event === 'hold') {
      if (d.plan) setPlan(readPlan(d.plan));
      if (typeof d.message === 'string') setReply(d.message);
      else if (e.event === 'price_drop' && d.plan) setReply(readPlan(d.plan).reply);
    } else if (e.event === 'locked' || e.event === 'unlocked' || e.event === 'cart') {
      if (d.plan) {
        const p = readPlan(d.plan);
        setPlan((cur) => (cur ? { ...p, owner: cur.owner, booking: cur.booking } : p));
      }
    } else if (e.event === 'booking') {
      const b = readPlan({ booking: d.booking }).booking;
      setPlan((p) => (p ? { ...p, booking: b } : p));
    }
  }, []);

  /** Follows the trip's stream: one planning run, then (watching or booking) its later events. */
  const listen = useCallback(async (id: string, follow = false, tries = 0): Promise<void> => {
    stream.current?.abort();
    const ctl = new AbortController();
    stream.current = ctl;
    try {
      // Note each id as it arrives, so a reconnect after a drop resumes from there.
      last.current = await streamPlan(id, (e) => { if (e.id) last.current = e.id; onEvent(e); }, { after: last.current, follow, signal: ctl.signal });
    } catch (e) {
      if (ctl.signal.aborted || (e as Error).name === 'AbortError') return;
      if ((!(e instanceof PlanError) || e.status === 0) && tries < RECONNECTS) {
        // The network, not the planner: wait, then pick up where the stream stopped.
        await new Promise((r) => setTimeout(r, RECONNECT_MS));
        if (!ctl.signal.aborted && stream.current === ctl) return listen(id, follow, tries + 1);
        return;
      }
      const msg = e instanceof PlanError ? e.message : 'Lost the connection to the trip planner.';
      setBusy(false);
      if (hasPlan.current) setReply(msg); else { setError(msg); setPhase('idle'); }
      return;
    }
    if (ctl.signal.aborted) return;
    // Keep following while there is something to hear about.
    let p: Plan;
    try { p = await getPlan(id, ctl.signal); } catch { return; }
    if (ctl.signal.aborted) return;
    if (hasPlan.current) setPlan((cur) => (cur ? { ...p, reply: cur.reply } : p));
    const stayOpen = p.booking?.stay && !FINAL_STAY.includes(p.booking.stay.status);
    if (p.hold?.watching || p.status === 'booking' || stayOpen) void listen(id, true);
  }, [onEvent]);

  // A booking in progress: its flight status lives in the bookings DB, so re-read it now and then.
  useEffect(() => {
    if (!tripId || plan?.status !== 'booking') return;
    const t = setInterval(() => {
      getPlan(tripId).then((p) => setPlan((cur) => (cur ? { ...cur, booking: p.booking, status: p.status } : p)), () => undefined);
    }, BOOKING_POLL_MS);
    return () => clearInterval(t);
  }, [tripId, plan?.status]);

  const fail = (e: unknown, fallback: string) => {
    if ((e as Error).name === 'AbortError') return;
    const msg = e instanceof PlanError ? e.message : fallback;
    setBusy(false);
    if (hasPlan.current) setReply(msg); else { setError(msg); setPhase((ph) => (ph === 'planning' ? 'idle' : ph)); }
  };

  const start = useCallback(async (text: string, packageSlug?: string) => {
    stream.current?.abort();
    hasPlan.current = false;
    last.current = 0;
    setPlan(null); setQuestion(null); setError(null); setSteps(fresh()); setPhase('planning');
    try {
      const id = await startPlan(text, packageSlug);
      setTripId(id);
      void listen(id);
    } catch (e) { fail(e, 'The trip planner couldn’t start.'); }
  }, [listen]);

  const answer = useCallback(async (text: string) => {
    if (!tripId) return;
    setError(null); setSteps(fresh()); setPhase('planning');
    try {
      await answerPlan(tripId, text);
      void listen(tripId);
    } catch (e) { setPhase('question'); fail(e, 'That answer didn’t go through.'); }
  }, [tripId, listen]);

  const change = useCallback(async (send: () => Promise<unknown>, saying: string) => {
    if (!tripId) return;
    setBusy(true);
    setReply(saying);
    try {
      await send();
      void listen(tripId);
    } catch (e) { fail(e, 'That change didn’t go through. Try again.'); }
  }, [tripId, listen]);

  const refine = useCallback((text: string) => change(() => refinePlan(tripId!, text), 'Got it: “' + text + '”. Updating your plan…'), [change, tripId]);
  const choose = useCallback((flightId: string) => change(() => chooseFlight(tripId!, flightId), 'Switching flights…'), [change, tripId]);

  const keep = useCallback(async () => {
    if (!tripId) return;
    try {
      const p = await keepFare(tripId);
      setPlan(p);
      setReply('Keeping the fare you have. Still watching the price.');
    } catch (e) { fail(e, 'Couldn’t do that. Try again.'); }
  }, [tripId]);

  const hold = useCallback(async () => {
    if (!tripId) return;
    setBusy(true);
    setReply('Checking the fare…');
    try {
      const r = await holdPlan(tripId);
      setPlan(r.plan);
      setReply(r.message || r.plan.reply);
      setBusy(false);
      void listen(tripId, true);
    } catch (e) { fail(e, 'Couldn’t hold the fare. Try again.'); }
  }, [tripId, listen]);

  /** lock / unlock / cart: one POST that answers with the plan. */
  const planCall = useCallback(async (send: () => Promise<{ plan: Plan; message: string }>, saying: string, fallback: string) => {
    if (!tripId) return false;
    setBusy(true);
    setReply(saying);
    try {
      const r = await send();
      setPlan(r.plan);
      setReply(r.message || r.plan.reply);
      setBusy(false);
      if (r.plan.hold?.watching) void listen(tripId, true);
      return true;
    } catch (e) { fail(e, fallback); return false; }
  }, [tripId, listen]);

  const lock = useCallback(
    () => planCall(() => lockPlan(tripId!), 'Checking the fare and locking your plan…', 'Couldn’t lock the plan. Try again.'),
    [planCall, tripId],
  );
  const unlock = useCallback(
    () => planCall(() => unlockPlan(tripId!), 'Unlocking your plan…', 'Couldn’t unlock the plan. Try again.'),
    [planCall, tripId],
  );
  const cartItem = useCallback(async (item: string, included: boolean) => {
    await planCall(() => setCartItem(tripId!, item, included), 'Updating your cart…', 'Couldn’t change the cart. Try again.');
  }, [planCall, tripId]);

  /** policyReason: why an out-of-policy item is needed. 'policy': the service asked for a
   *  reason or refused for the travel policy; `policyRefusal` says what it checked. */
  const [policyRefusal, setPolicyRefusal] = useState<PolicyRefusal | null>(null);
  const book = useCallback(async (policyReason?: string | null) => {
    if (!tripId) return 'failed' as const;
    setBusy(true);
    setPolicyRefusal(null);
    setReply('Booking your flight…');
    try {
      const booking = await bookPlan(tripId, policyReason);
      setPlan((p) => (p ? { ...p, booking, status: 'booking', hold: p.hold && { ...p.hold, watching: false } } : p));
      setReply(booking?.flight?.message || 'Booking started.');
      setBusy(false);
      void listen(tripId, true);
      return 'started' as const;
    } catch (e) {
      const refusal = readRefusal(e);
      if (refusal) {
        setBusy(false);
        setPolicyRefusal(refusal);
        setReply(refusal.code === 'policy_blocked' ? refusal.message : 'Not booked yet: the travel policy needs a reason.');
        return 'policy' as const;
      }
      fail(e, 'The booking didn’t start. Try again.');
      return e instanceof PlanError && e.status === 409 && e.needs ? 'needs' as const : 'failed' as const;
    }
  }, [tripId, listen]);

  /** Opens a saved trip (a reload, or a shared link). */
  const load = useCallback(async (id: string) => {
    stream.current?.abort();
    last.current = 0;
    setTripId(id);
    setError(null);
    try {
      const p = await getPlan(id);
      if (p.status === 'planning') {
        hasPlan.current = p.days.length > 0;
        if (hasPlan.current) { setPlan(p); setPhase('plan'); setBusy(true); } else { setSteps(fresh()); setPhase('planning'); }
        void listen(id);
      } else if (p.status === 'question' && !p.days.length) {
        hasPlan.current = false;
        setQuestion(p.question);
        setPhase('question');
      } else if (p.status === 'failed' && !p.days.length) {
        hasPlan.current = false;
        setError('This trip couldn’t be planned. Describe it again.');
        setPhase('idle');
      } else {
        hasPlan.current = true;
        setPlan(p);
        setReply(p.reply);
        setPhase('plan');
        if (p.hold?.watching || p.status === 'booking') void listen(id, true);
      }
    } catch (e) {
      hasPlan.current = false;
      setError(e instanceof PlanError ? e.message : 'Couldn’t open this trip.');
      setPhase('idle');
    }
  }, [listen]);

  const reset = useCallback(() => {
    stream.current?.abort();
    hasPlan.current = false;
    last.current = 0;
    setTripId(null); setPlan(null); setQuestion(null); setBusy(false); setError(null); setReply(''); setSteps(fresh());
    setPhase('idle');
  }, []);

  return { tripId, phase, plan, steps, question, busy, reply, error, start, answer, refine, choose, keep, hold, lock, unlock, cartItem, book, policyRefusal, clearPolicyRefusal: () => setPolicyRefusal(null), load, reset, setReply };
}
