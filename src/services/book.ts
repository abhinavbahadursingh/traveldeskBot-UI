// Client for the bot's web booking service (traveldesk-bot: python -m traveldesk.web),
// reached through the Vite proxy at /api/book/*. See vite.config.ts.

import type { RouteSegment } from '../lib/route';
import type { TripPayload } from '../lib/trip';
import type { PolicyEvaluation, PolicySummary } from '../lib/policy';

export interface Traveller {
  id: string;
  name: string;
  ready: boolean;
  problems: string;
  passport_on_file?: boolean; // yes/no only; older bot versions leave it out
  admin?: boolean; // travel admin: may add other travellers to a booking
  username?: string; // their Slack name: what the sign-in box is filled with
}

/** One traveller's outcome of a group booking. booked = booking now (web only);
 *  invited = details missing, sent the booking to confirm; skipped = see message. */
export interface GroupEntry {
  traveller: string;
  name: string;
  booking_id: number | null;
  state: 'booking' | 'invited' | 'skipped';
  message: string;
}

export interface Route {
  origin: string;
  destination: string;
  date_from: string;
  return_from: string | null;
  passengers: number;
}

export interface FlightCard {
  id: string;
  tag: string | null;
  tone: 'blue' | 'green' | 'violet' | null;
  airline: string;
  airline_name: string;
  // Newer bot versions only; a search saved by an older version leaves these out.
  airline_code?: string | null;
  stops?: number;
  stop_airports?: string[];
  duration_seconds?: number | null;
  // Each outbound leg (airports, local times, flight number when given). Newer bot versions only.
  segments?: RouteSegment[];
  origin: string;
  destination: string;
  depart_at: string | null;
  dep: string;
  arr: string;
  arr_day_offset: number;
  duration: string;
  bags: string;
  fare_rules: string;
  // The fare's full rules as the seller gave them (refund, change, no-show, bags…).
  // Newer bot versions only.
  fare_conditions?: { label: string; value: string }[];
  fare_family: string | null;
  seller: string | null;
  cabin: string | null;
  price: number;
  currency: string;
  // Round trip: the return flight (price covers both). Newer bot versions only.
  return_leg?: ReturnLeg | null;
  // round_trip = one fare covers both flights; split = two one-way tickets booked one after the other.
  fare_kind?: 'round_trip' | 'split' | null;
  saving?: number | null; // split only: cheaper than the cheapest round-trip fare by this much
  leg_prices?: [number, number]; // split only: outbound, return
  separate_tickets?: boolean; // self-transfer: bags collected and checked in again at the connection
  // The travel policy's badge (none when no policy applies). Newer bot versions only.
  policy?: PolicyEvaluation | null;
}

export interface ReturnLeg {
  origin: string;
  destination: string;
  depart_at: string | null;
  dep: string;
  arr: string;
  arr_day_offset: number;
  stops: number;
  stop_airports?: string[];
  duration: string;
  airline_name?: string | null;
  airline_code?: string | null;
  segments: RouteSegment[];
}

export interface SearchTrip {
  trip_type: 'one_way' | 'round_trip' | 'multi_city';
  depart_date: string;
  return_date: string | null;
  return_time_pref: 'any' | 'morning' | 'afternoon' | 'evening';
  flex_days: number;
}

export type SearchStatus = 'running' | 'ok' | 'need_info' | 'no_match' | 'failed';

export interface FlightSearch {
  id: string;
  status: SearchStatus;
  message: string;
  text: string;
  route: Partial<Route>;
  started: number;
  finished: number | null;
  max_price: number | null;
  currency: string;
  found?: number;
  // Set when the request asked for more tickets than this traveller may book (non-admins: 1).
  ticket_warning?: string | null;
  // Round trips (newer bot versions only).
  trip?: SearchTrip | null;
  trip_summary?: string | null; // "Back Tue 15 Dec · 3 nights"
  overridden?: string[]; // trip fields from the options that replaced what the text said
  need_return?: boolean; // round trip asked for, return day unknown
  hotel?: { check_in: string; check_out: string; nights: number } | null; // recorded only
  // Round trips: fares are shown while the separate one-way fares are still compared.
  comparing?: boolean;
  fare_compare?: { winner: string; reason: string; round_trip_price: number | null; split_price: number | null; saving: number | null } | null;
  picks?: FlightCard[];
  all?: FlightCard[];
  // The travel policy in force (null: none, or it is off). Newer bot versions only.
  policy?: PolicySummary | null;
}

/** Passenger details the booking still needs (saved values are never sent here). */
export interface PassengerField {
  name: string;
  label: string;
  kind: 'text' | 'date' | 'select';
  options: { value: string; label: string }[] | null;
  max_length: number;
  optional: boolean;
  on_file: boolean; // saved already: leave blank to keep it
  error: string | null;
}

export interface PassengerFormSpec {
  domestic: boolean;
  intro: string;
  fields: PassengerField[];
}

/** An API refusal; `needs` = passenger form to show, `field_errors` = per-field problems,
 *  `signIn` = the page must sign in (again) as the traveller it acts for. */
export class ApiError extends Error {
  /** `code`/`policy`: a travel policy refusal (policy_reason_required, policy_blocked) and what it checked. */
  constructor(message: string, readonly status: number, readonly needs?: PassengerFormSpec, readonly fieldErrors?: Record<string, string>, readonly signIn = false,
    readonly code?: string, readonly policy?: unknown) {
    super(message);
  }
}

// Who the page acts as: one signed-in traveller per tab (web/user_auth.py).
// Switching traveller means signing in as them; the old session is dropped.
const SESSION_KEY = 'traveldesk.book.session';
export interface UserSession { session: string; user: string; username: string }
export function getUserSession(): UserSession | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    return s && typeof s.session === 'string' && typeof s.user === 'string' ? s : null;
  } catch {
    return null;
  }
}
function saveUserSession(s: UserSession | null) {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* private mode: signed in for this page load only */ }
  current = s;
}
let current: UserSession | null = getUserSession();

/** Called when the service says the session is missing or expired. */
let onSignInNeeded: (() => void) | null = null;
export const setSignInHandler = (fn: (() => void) | null) => { onSignInNeeded = fn; };
/** Another service (the planner) was told to sign in: drop the session and ask the page. */
export function signInNeeded() {
  saveUserSession(null);
  onSignInNeeded?.();
}

async function call<T>(method: 'GET' | 'POST', url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(current ? { 'X-User-Session': current.session } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Can’t reach the booking service.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data.sign_in && res.status === 401) signInNeeded();
    throw new ApiError(
      data.error || (res.status >= 500 ? 'The booking service isn’t running (python -m traveldesk.web).' : res.statusText),
      res.status,
      data.needs,
      data.field_errors,
      !!data.sign_in,
      typeof data.code === 'string' ? data.code : undefined,
      data.policy,
    );
  }
  return data as T;
}

/** Sign in as a traveller: their Slack name (or travellers.json name) and password. */
export async function signIn(username: string, password: string, user: string): Promise<UserSession> {
  const out = await call<UserSession>('POST', '/api/book/login', { username, password, user });
  saveUserSession({ session: out.session, user: out.user, username: out.username });
  return current!;
}

export async function signOut(): Promise<void> {
  if (!current) return;
  await call('POST', '/api/book/logout', {}).catch(() => undefined);
  saveUserSession(null);
}

export const getTravellers = () => call<Traveller[]>('GET', '/api/book/travellers');

/** Limits set on the web service: `group_max` is GROUP_MAX in traveldesk-bot's .env,
 *  the most travellers one group booking may cover (the same limit as Slack's). */
export interface Limits { group_max: number }
let limits: Promise<Limits> | null = null;
/** Asked once per page load; asked again after a failure. */
export function getLimits(): Promise<Limits> {
  if (!limits) {
    limits = call<Limits>('GET', '/api/book/limits');
    limits.catch(() => { limits = null; });
  }
  return limits;
}

/** `trip`: the page's One-way / Round trip options; fields set there win over the text.
 *  `hotel`: record hotel nights for the round trip (not booked). */
export const startSearch = (user: string, text: string, trip?: TripPayload, hotel = false) =>
  call<FlightSearch>('POST', '/api/book/searches', { user, text, ...(trip ? { trip } : {}), ...(hotel ? { hotel } : {}) });

export const getSearch = (id: string) => call<FlightSearch>('GET', '/api/book/searches/' + encodeURIComponent(id));

export type Details = Record<string, string>;

/** Confirm & book the chosen flight right here (no Slack card); the bot books it within seconds. */
export const bookHere = (user: string, search: string, offer: string, details?: Details, policyReason?: string | null) =>
  call<{ booking_id: number }>('POST', '/api/book/bookings', { user, search, offer, details, ...(policyReason ? { policy_reason: policyReason } : {}) });

/** Confirm on the page a request already sent to Slack. */
export const confirmOnWeb = (user: string, bookingId: number, details?: Details, policyReason?: string | null) =>
  call<{ booking_id: number; status: string }>('POST', '/api/book/requests/' + bookingId + '/confirm', { user, details, ...(policyReason ? { policy_reason: policyReason } : {}) });

/** Travel admins: book the chosen flight for several travellers (one booking each). */
export const bookGroup = (user: string, search: string, offer: string, travellers: string[], policyReason?: string | null) =>
  call<{ bookings: GroupEntry[] }>('POST', '/api/book/group-bookings', { user, search, offer, travellers, ...(policyReason ? { policy_reason: policyReason } : {}) });

/** LetsFG asked for more passenger details (need_documents). Without details the API
 *  answers 409 with `needs` (the form); with them it saves them and the bot retries the booking. */
export const submitDocuments = (user: string, bookingId: number, details?: Details) =>
  call<{ booking_id: number; status: string }>('POST', '/api/book/bookings/' + bookingId + '/documents', { user, details });

/** The return of two separate tickets failed after the outbound was issued: retry it, search
 *  another return flight (answers the search text), or ask the travel desk to cancel the outbound
 *  (alerts ops; nothing is cancelled automatically). */
export type ReturnLegAction = 'retry' | 'alternative' | 'cancel_outbound';
export const returnLegAction = (user: string, returnId: number, action: ReturnLegAction) =>
  call<{ booking_id: number; status: string; search_text?: string; ops_told?: boolean }>(
    'POST', '/api/book/bookings/' + returnId + '/return-leg', { user, action });

/** Posts the standard confirmation card to the traveller in Slack; returns the new booking id. */
export const sendToSlack = (user: string, search: string, offer: string) =>
  call<{ booking_id: number }>('POST', '/api/book/requests', { user, search, offer });
