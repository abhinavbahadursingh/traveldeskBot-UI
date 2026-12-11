// Client for the trip planner (backend: traveldesk-bot web/plan_api.py, plan/shape.py).
//
//   POST /api/plan {text}               → {tripId}   starts planning
//   GET  /api/plan/:id/stream (SSE)     understood · flights · stays · destination · question · plan · error
//                                       (+ hold · price_drop · booking with ?follow=1)
//   POST /api/plan/:id/answer {answer}  resumes after a question
//   POST /api/plan/:id/refine {text} | {flightId} | {keep: true}
//   POST /api/plan/:id/hold             → {heldUntil, watching, message, plan}
//   POST /api/plan/:id/lock             → {plan, message}: final, fare re-checked, plan.cart set
//   POST /api/plan/:id/unlock           → {plan, message}: changes allowed again
//   POST /api/plan/:id/cart {item, included} → {plan, message}: leave the stay out, or back in
//   POST /api/plan/:id/book {details?}  → {booking}: checks out a locked plan's cart;
//                                         409 `needs` = passenger details missing
//   GET  /api/plan/:id                  the plan, for reloads and shared links
//
// Speech is turned into text in the browser: the planner only ever gets text.

import { readPolicy, type PolicyEvaluation, type PolicySummary } from '../lib/policy';
import { getUserSession, signInNeeded } from './book';

export type ItemType = 'flight' | 'stay' | 'place';
/** How the text in flight was made: the page reads its reply aloud only for spoken requests. */
export type InputMode = 'voice' | 'text';

export interface PlanFact { key: string; label: string; said: boolean }
/** `more`: up to two further questions asked in the same turn (answered in the one reply). */
export interface PlanQuestion { text: string; options: string[]; more?: string[] }
/** kind: sight | activity | meal | rest | transfer | free | work | flight | stay ('' from older plans). */
export interface PlanItem {
  time: string; type: ItemType; kind: string; minutes: number | null;
  title: string; sub: string; lat: number | null; lng: number | null; added: boolean;
}
/** backup: the indoor alternative for a day with outdoor plans. */
export interface PlanDay { date: string; items: PlanItem[]; backup: string }
/** One line of the whole-trip cost table; live prices have estimate false. */
export interface CostLine { item: string; perPerson: number | null; total: number | null; source: string; estimate: boolean; note: string }
export interface CostFix { text: string; saves: number }
export interface PlanCosts {
  lines: CostLine[]; total: number | null; perPerson: number | null;
  /** What is held against the budget: the whole trip, or flights + hotel when the budget covers only those. */
  compared: number | null; covers: string; overBy: number; fixes: CostFix[];
}
/** A section 7 check of the plan; ok null when it doesn't apply. */
export interface PlanCheck { id: string; group: string; label: string; ok: boolean | null; detail: string }
export interface PlanFlight {
  id: string; name: string; sub: string; price: number | null; bags: string; fareRules: string; twoTickets: boolean;
  /** The travel policy's badge; null when none applies. */
  policy: PolicyEvaluation | null;
}
export interface PlanStay {
  name: string; sub: string; price: number | null; nights: number | null;
  stars: number | null; rating: number | null; photo: string | null; rateHeldUntil: string | null;
  /** LetsFG hotel code for the details popup; null on plans made before it was sent. */
  hotelId: string | null;
  policy: PolicyEvaluation | null;
}
export interface PlanWeather { date: string; hi: number | null; lo: number | null; code: number | null }
export interface PlanPlace { name: string; sub: string; photo: string | null; lat: number | null; lng: number | null; inPlan: boolean }
export interface PriceDrop { flightId: string; price: number; was: number | null }
export interface PlanHold { heldUntil: string | null; watching: boolean }
export interface StepError { step: string; message: string }
export interface BookingPart {
  status: string; message: string; bookingId?: number | string | null; pnr?: string | null;
  ticketUrl?: string | null; payUrl?: string | null; confirmation?: string | null; bookAfter?: string | null;
}
export interface PlanBooking { flight: BookingPart | null; stay: BookingPart | null }
/** A locked plan's cart: what checkout books. `required` items can't be left out (the flight). */
export interface CartItem {
  id: string; kind: string; title: string; sub: string; price: number | null;
  required: boolean; included: boolean; note: string;
}
export interface PlanCart { items: CartItem[]; total: number | null; lockedAt: string; notInCart: string }

export interface PlanTrip {
  id: string;
  origin: string;
  destination: string;
  start: string; // yyyy-mm-dd
  end: string;
  travellers: number | null;
  nights: number | null;
}

export interface Plan {
  status: string; // planning | question | planned | locked | failed | booking | booked
  owner: boolean;
  facts: PlanFact[];
  question: PlanQuestion | null;
  trip: PlanTrip;
  days: PlanDay[];
  /** The chosen flight first, then up to two alternatives. */
  flights: PlanFlight[];
  stay: PlanStay | null;
  weather: PlanWeather[];
  weatherNote: string;
  places: PlanPlace[];
  tips: string[];
  total: number | null;
  budget: number | null;
  reply: string;
  refines: string[];
  hold: PlanHold | null;
  priceDrop: PriceDrop | null;
  booking: PlanBooking | null;
  errors: StepError[];
  /** Before booking: budget overrun with fixes, assumptions to confirm, visas, failed checks. */
  headsUp: string[];
  costs: PlanCosts | null;
  checks: PlanCheck[];
  /** Locked (or being booked): what checkout books. */
  cart: PlanCart | null;
  /** What the last change asked for that the plan couldn't do ('' when all of it was done). */
  notDone: string;
  /** The traveller's own instructions about the days, kept across changes. */
  layoutRequests: string[];
  /** The travel policy in force (null: none, or off). */
  policy: PolicySummary | null;
  /** The best stay when it is out of policy, shown after the in-policy one that was chosen. */
  stayAlternatives: PlanStay[];
}

/** The checklist while planning: one line per streamed step. */
export const STEPS = [
  'Understood your request',
  'Found flights',
  'Matched a stay',
  'Checked weather and places',
];
/** Stream event → checklist line. */
export const STEP_OF: Record<string, number> = { understood: 0, flights: 1, stays: 2, destination: 3 };

export class PlanError extends Error {
  /** `code`/`policy`: a travel policy refusal (policy_reason_required, policy_blocked). */
  constructor(message: string, readonly status = 0, readonly needs: unknown = null, readonly code?: string, readonly policy?: unknown) { super(message); }
}

/* ---- reading the plan: lenient, so a missing field blanks only itself ---- */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (...vs: unknown[]): string => {
  for (const v of vs) if (typeof v === 'string' && v.trim()) return v.trim();
  for (const v of vs) if (typeof v === 'number') return String(v);
  return '';
};
const num = (...vs: unknown[]): number | null => {
  for (const v of vs) {
    const n = typeof v === 'string' && v.trim() ? Number(v) : v;
    if (typeof n === 'number' && Number.isFinite(n)) return n;
  }
  return null;
};

function itemType(v: unknown): ItemType {
  const t = String(v || '').toLowerCase();
  if (t.startsWith('fl')) return 'flight';
  if (t.startsWith('stay') || t.startsWith('hotel')) return 'stay';
  return 'place';
}

/** A question; `all` (stream event) or `questions` (plan) carry the further ones. */
export function readQuestion(v: unknown, all?: unknown): PlanQuestion | null {
  if (typeof v === 'string' && v.trim()) return { text: v.trim(), options: [] };
  const q = obj(v);
  const text = str(q.text);
  if (!text) return null;
  const out: PlanQuestion = { text, options: arr(q.options).map((o) => str(o)).filter(Boolean).slice(0, 3) };
  const more = arr(all ?? q.all).map((x) => str(obj(x).text)).filter((t) => t && t !== text).slice(0, 2);
  if (more.length) out.more = more;
  return out;
}

function readCosts(v: unknown): PlanCosts | null {
  const c = obj(v);
  const lines = arr(c.lines).map((l) => {
    const x = obj(l);
    return { item: str(x.item), perPerson: num(x.perPerson), total: num(x.total), source: str(x.source), estimate: !!x.estimate, note: str(x.note) };
  }).filter((l) => l.item);
  if (!lines.length) return null;
  return {
    lines, total: num(c.total), perPerson: num(c.perPerson), compared: num(c.compared), covers: str(c.covers) || 'all',
    overBy: num(c.overBy) ?? 0,
    fixes: arr(c.fixes).map((f) => ({ text: str(obj(f).text), saves: num(obj(f).saves) ?? 0 })).filter((f) => f.text),
  };
}

function flight(v: unknown): PlanFlight | null {
  const f = obj(v);
  if (!str(f.name)) return null;
  return {
    id: str(f.id), name: str(f.name), sub: str(f.sub), price: num(f.price),
    bags: str(f.bags), fareRules: str(f.fareRules), twoTickets: !!f.twoTickets, policy: readPolicy(f.policy),
  };
}

function stay(s: Obj): PlanStay | null {
  if (!str(s.name)) return null;
  return {
    name: str(s.name), sub: str(s.sub), price: num(s.price), nights: num(s.nights), stars: num(s.stars),
    rating: num(s.rating), photo: str(s.photoUrl) || null, rateHeldUntil: str(s.rateHeldUntil) || null,
    hotelId: str(s.hotelId) || null, policy: readPolicy(s.policy),
  };
}

function readSummary(v: unknown): PolicySummary | null {
  const p = obj(v);
  const mode = str(p.mode);
  if (!['warn', 'require_reason', 'block'].includes(mode)) return null;
  return { mode: mode as PolicySummary['mode'], version: num(p.version) ?? 0, policy_id: num(p.policy_id) ?? 0, min_reason: num(p.min_reason) ?? 10 };
}

function bookingPart(v: unknown): BookingPart | null {
  const b = obj(v);
  if (!str(b.status)) return null;
  return {
    status: str(b.status), message: str(b.message), bookingId: (b.bookingId as number | string | null) ?? null,
    pnr: str(b.pnr) || null, ticketUrl: str(b.ticketUrl) || null, payUrl: str(b.payUrl) || null,
    confirmation: str(b.confirmation) || null, bookAfter: str(b.bookAfter) || null,
  };
}

function readCart(v: unknown): PlanCart | null {
  const c = obj(v);
  const items = arr(c.items).map((i) => {
    const x = obj(i);
    return {
      id: str(x.id), kind: str(x.kind), title: str(x.title), sub: str(x.sub), price: num(x.price),
      required: !!x.required, included: x.included !== false, note: str(x.note),
    };
  }).filter((i) => i.id && i.title);
  if (!items.length) return null;
  return { items, total: num(c.total), lockedAt: str(c.lockedAt), notInCart: str(c.notInCart) };
}

export function readPlan(raw: unknown): Plan {
  const r = obj(raw);
  const t = obj(r.trip);
  const fl = obj(r.flights);
  const s = obj(r.stay);
  const drop = obj(r.priceDrop);
  const hold = obj(r.hold);
  const booking = obj(r.booking);
  return {
    status: str(r.status),
    owner: r.owner !== false,
    facts: arr(r.facts).map((f) => ({ key: str(obj(f).key), label: str(obj(f).label), said: !!obj(f).said })).filter((f) => f.label),
    question: readQuestion(r.question, r.questions),
    trip: {
      id: str(r.tripId),
      origin: str(t.from),
      destination: str(t.to),
      start: str(t.start),
      end: str(t.end),
      travellers: num(t.pax),
      nights: num(t.nights),
    },
    days: arr(r.days).map((d) => ({
      date: str(obj(d).date),
      items: arr(obj(d).items).map((i) => {
        const it = obj(i);
        return {
          time: str(it.time), type: itemType(it.type), kind: str(it.kind), minutes: num(it.minutes),
          title: str(it.title), sub: str(it.sub), lat: num(it.lat), lng: num(it.lng), added: !!it.added,
        };
      }).filter((i) => i.title),
      backup: str(obj(d).backup),
    })),
    flights: [fl.chosen, ...arr(fl.alternatives)].map(flight).filter((f): f is PlanFlight => !!f),
    stay: stay(s),
    weather: arr(r.weather).map((w) => {
      const x = obj(w);
      return { date: str(x.date), hi: num(x.hi), lo: num(x.lo), code: num(x.code) };
    }).filter((w) => w.date),
    weatherNote: str(r.weatherNote),
    places: arr(r.places).map((p) => {
      const x = obj(p);
      return { name: str(x.name), sub: str(x.sub), photo: str(x.photoUrl) || null, lat: num(x.lat), lng: num(x.lng), inPlan: !!x.inPlan };
    }).filter((p) => p.name),
    tips: arr(r.tips).map((x) => str(x)).filter(Boolean),
    total: num(r.total),
    budget: num(r.budget),
    reply: str(r.reply),
    refines: arr(r.refines).map((x) => str(x)).filter(Boolean).slice(0, 3),
    hold: r.hold ? { heldUntil: str(hold.heldUntil) || null, watching: !!hold.watching } : null,
    priceDrop: str(drop.flightId) && num(drop.price) != null
      ? { flightId: str(drop.flightId), price: num(drop.price)!, was: num(drop.was) }
      : null,
    booking: r.booking ? { flight: bookingPart(booking.flight), stay: bookingPart(booking.stay) } : null,
    errors: arr(r.errors).map((e) => ({ step: str(obj(e).step), message: str(obj(e).message) })).filter((e) => e.message),
    headsUp: arr(r.headsUp).map((x) => str(x)).filter(Boolean),
    costs: readCosts(r.costs),
    checks: arr(r.checks).map((c) => {
      const x = obj(c);
      return { id: str(x.id), group: str(x.group), label: str(x.label), ok: typeof x.ok === 'boolean' ? x.ok : null, detail: str(x.detail) };
    }).filter((c) => c.id),
    cart: readCart(r.cart),
    notDone: str(r.notDone),
    layoutRequests: arr(r.layoutRequests).map((x) => str(x)).filter(Boolean),
    policy: readSummary(r.policy),
    stayAlternatives: arr(r.stayAlternatives).map((v) => stay(obj(v))).filter((x): x is PlanStay => !!x),
  };
}

/* ---- transport ---- */

function headers(): HeadersInit {
  const session = getUserSession();
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(session ? { 'X-User-Session': session.session } : {}),
  };
}

async function failed(res: Response): Promise<never> {
  const data = obj(await res.json().catch(() => ({})));
  if (res.status === 401 && data.sign_in) signInNeeded(); // the page opens its sign-in window
  const down = res.status === 502 || res.status === 503 || res.status === 504;
  throw new PlanError(
    str(data.error) || (down ? 'The trip planner service isn’t available right now.' : 'The trip planner couldn’t do that.'),
    res.status,
    data.needs ?? null,
    typeof data.code === 'string' ? data.code : undefined,
    data.policy,
  );
}

async function call(method: 'GET' | 'POST', url: string, body?: unknown, signal?: AbortSignal): Promise<Obj> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: headers(), body: body === undefined ? undefined : JSON.stringify(body), signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new PlanError('Can’t reach the trip planner.');
  }
  if (!res.ok) return failed(res);
  return obj(await res.json().catch(() => ({})));
}

const path = (id: string, what = '') => '/api/plan/' + encodeURIComponent(id) + (what ? '/' + what : '');

/** packageSlug: the trip starts from that package (/plan?package=); the service merges its
 *  request and settings with `text`, the traveller's words winning. */
export async function startPlan(text: string, packageSlug?: string): Promise<string> {
  const r = await call('POST', '/api/plan', packageSlug ? { text, package_slug: packageSlug } : { text });
  const id = str(r.tripId);
  if (!id) throw new PlanError('The trip planner didn’t start the trip.');
  return id;
}
/** What a spoken or typed request says, read like planning does but with nothing searched:
 *  `heard` = the trip fields, `said` = the fact keys the traveller actually said. */
export interface Heard { heard: Record<string, unknown>; said: string[] }
export async function understandTrip(text: string, signal?: AbortSignal, packageSlug?: string): Promise<Heard> {
  const r = await call('POST', '/api/plan/understand', packageSlug ? { text, package_slug: packageSlug } : { text }, signal);
  return { heard: obj(r.heard), said: arr(r.said).map(String) };
}

export const answerPlan = (id: string, answer: string) => call('POST', path(id, 'answer'), { answer });
export const refinePlan = (id: string, text: string) => call('POST', path(id, 'refine'), { text });
export const chooseFlight = (id: string, flightId: string) => call('POST', path(id, 'refine'), { flightId });
export const keepFare = async (id: string) => readPlan((await call('POST', path(id, 'refine'), { keep: true })).plan);
export async function holdPlan(id: string): Promise<{ plan: Plan; message: string }> {
  const r = await call('POST', path(id, 'hold'));
  return { plan: readPlan(r.plan), message: str(r.message) };
}
async function planAndMessage(id: string, what: string, body?: unknown): Promise<{ plan: Plan; message: string }> {
  const r = await call('POST', path(id, what), body ?? {});
  return { plan: readPlan(r.plan), message: str(r.message) };
}
export const lockPlan = (id: string) => planAndMessage(id, 'lock');
export const unlockPlan = (id: string) => planAndMessage(id, 'unlock');
export const setCartItem = (id: string, item: string, included: boolean) => planAndMessage(id, 'cart', { item, included });
/** policyReason: why an out-of-policy flight or stay is needed (the service asks with 409). */
export async function bookPlan(id: string, policyReason?: string | null): Promise<PlanBooking | null> {
  const r = await call('POST', path(id, 'book'), policyReason ? { policy_reason: policyReason } : {});
  const b = obj(r.booking);
  return r.booking ? { flight: bookingPart(b.flight), stay: bookingPart(b.stay) } : null;
}
export const getPlan = async (id: string, signal?: AbortSignal) => readPlan(await call('GET', path(id), undefined, signal));

/* ---- the SSE stream (fetch, so the sign-in header goes with it) ---- */

export interface StreamEvent { id: number; event: string; data: Obj }

/** Splits an SSE body into events as they arrive. */
export async function* sseEvents(res: Response, onBytes?: () => void): AsyncGenerator<StreamEvent> {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    onBytes?.(); // keep-alive comments count: the connection is alive
    buf += done ? '' : dec.decode(value, { stream: true });
    buf = buf.replace(/\r\n/g, '\n');
    let cut: number;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      let event = 'message';
      let id = 0;
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('id:')) id = Number(line.slice(3).trim()) || 0;
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (!data.length) continue;
      let parsed: unknown;
      try { parsed = JSON.parse(data.join('\n')); } catch { continue; }
      yield { id, event, data: obj(parsed) };
    }
    if (done) return;
  }
}

/** Opens the trip's stream and hands each event over; resolves with the last event id when it closes. */
export async function streamPlan(
  id: string,
  onEvent: (e: StreamEvent) => void,
  opts: { after?: number; follow?: boolean; signal?: AbortSignal } = {},
): Promise<number> {
  const q = new URLSearchParams();
  if (opts.after) q.set('after', String(opts.after));
  if (opts.follow) q.set('follow', '1');
  const session = getUserSession();
  // The service writes a keep-alive every 15 s. Silence for STREAM_STALE_MS means the connection
  // died without closing (sleep, a dropped network, a proxy): give it up as a network error, so
  // the caller reconnects and resumes after the last event.
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  opts.signal?.addEventListener('abort', stop);
  if (opts.signal?.aborted) ctl.abort();
  let stale = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { stale = true; ctl.abort(); }, STREAM_STALE_MS);
  };
  let last = opts.after ?? 0;
  try {
    alive();
    let res: Response;
    try {
      res = await fetch(path(id, 'stream') + (q.toString() ? '?' + q.toString() : ''), {
        headers: { Accept: 'text/event-stream', ...(session ? { 'X-User-Session': session.session } : {}) },
        signal: ctl.signal,
      });
    } catch (e) {
      if ((e as Error).name === 'AbortError' && !stale) throw e;
      throw new PlanError('Can’t reach the trip planner.');
    }
    if (!res.ok) return failed(res);
    if (!res.body) throw new PlanError('The trip planner sent no progress.');
    try {
      for await (const e of sseEvents(res, alive)) {
        if (e.id) last = e.id;
        onEvent(e);
      }
    } catch (e) {
      if (stale) throw new PlanError('Lost the connection to the trip planner.'); // status 0: reconnect
      throw e;
    }
    return last;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', stop);
  }
}

/** No bytes (not even a keep-alive) for this long: the stream is dead. */
export const STREAM_STALE_MS = 40_000;
