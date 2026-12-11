// The /hotels page: search hotels and book a stay (traveldesk-bot web/hotel_search_api.py).
//
//   POST /api/hotel-search                        {city, near?, check_in, check_out, adults, rooms}
//   GET  /api/hotel-search/:id                    the search again (page reload)
//   POST /api/hotel-search/:id/book               {hotel, room, policy_reason?} → {booking, warning}
//   GET  /api/hotel-bookings                      my stays, newest first
//   GET  /api/hotel-bookings/:n                   one stay; the service asks the supplier while it's booking
//
// Rooms are named by their place in the server's stored search: prices never come from here.
// One hotel's rooms come from services/hotels.ts with source { search: id }.
import { readPolicy, type PolicyEvaluation, type PolicySummary } from '../lib/policy';
import { getUserSession, signInNeeded } from './book';

export interface HotelQuery {
  city: string;
  near: string;
  check_in: string;
  check_out: string;
  adults: number;
  rooms: number;
}

export interface HotelCard {
  hotel_id: string;
  name: string;
  stars: number | null;
  rating: number | null;
  review_count: number | null;
  address: string | null;
  chain: string | null;
  lat: number | null;
  lng: number | null;
  photo: string | null;
  photos: number;
  amenities: string[];
  price: number | null;
  per_night: number | null;
  currency: string;
  room: string | null;
  board: string | null;
  refundable: boolean | null;
  free_cancellation_until: string | null;
  room_count: number;
  policy: PolicyEvaluation | null;
}

export interface HotelSearch {
  id: string;
  query: HotelQuery & { nights: number };
  city: string;
  currency: string;
  searched_at: number;
  expires_at: number;
  expired: boolean;
  caveats: string[];
  hotels: HotelCard[];
  can_book: boolean;
  policy: PolicySummary | null;
}

export type StayStatus = 'booking' | 'booked' | 'failed' | 'blocked' | 'price_changed' | 'dry_run' | 'attention';

export interface StayBooking {
  id: number;
  search_id: string;
  hotel_id: string;
  room_key: number;
  status: StayStatus;
  final: boolean;
  confirmation: string | null;
  message: string;
  created_at: string;
  updated_at: string;
  hotel_name: string;
  room_name: string;
  board: string | null;
  price: number;
  currency: string;
  city: string;
  check_in: string;
  check_out: string;
  nights: number;
  refundable: boolean | null;
  photo: string | null;
  policy_status: 'in' | 'out' | 'unknown' | null;
}

export class HotelSearchError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly field?: string, readonly policy?: unknown) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const session = getUserSession();
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      signal,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { 'X-User-Session': session.session } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new HotelSearchError('Can’t reach Wayvik right now. Try again in a moment.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.sign_in) signInNeeded();
    throw new HotelSearchError(
      data.error || (res.status >= 500 ? 'The web service isn’t running (python -m traveldesk.web).' : res.statusText),
      res.status,
      data.code,
      data.field,
      data.policy,
    );
  }
  return data as T;
}

const withPolicy = (s: HotelSearch): HotelSearch => ({ ...s, hotels: s.hotels.map((h) => ({ ...h, policy: readPolicy(h.policy) })) });

export const searchHotels = (q: HotelQuery, signal?: AbortSignal) =>
  call<HotelSearch>('POST', '/api/hotel-search', q, signal).then(withPolicy);
export const getHotelSearch = (id: string, signal?: AbortSignal) =>
  call<HotelSearch>('GET', '/api/hotel-search/' + encodeURIComponent(id), undefined, signal).then(withPolicy);
export const bookStay = (searchId: string, hotel: string, room: number, policyReason?: string | null) =>
  call<{ booking: StayBooking; warning: string | null }>('POST', '/api/hotel-search/' + encodeURIComponent(searchId) + '/book', {
    hotel, room, ...(policyReason ? { policy_reason: policyReason } : {}),
  });
export const listStays = (signal?: AbortSignal) => call<{ bookings: StayBooking[] }>('GET', '/api/hotel-bookings', undefined, signal);
export const getStay = (id: number) => call<StayBooking>('GET', '/api/hotel-bookings/' + id);

/** Nights between two YYYY-MM-DD dates (0 when either is missing or out of order). */
export function nightsBetween(a: string, b: string): number {
  const d = (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000;
  return Number.isFinite(d) && d > 0 ? Math.round(d) : 0;
}

/** What's wrong with the form before searching, by field (empty: fine). `today` is YYYY-MM-DD. */
export function queryProblems(q: HotelQuery, today: string): Partial<Record<keyof HotelQuery, string>> {
  const out: Partial<Record<keyof HotelQuery, string>> = {};
  if (q.city.trim().length < 2) out.city = 'Say which city or area to stay in.';
  if (!q.check_in) out.check_in = 'Pick a check-in date.';
  else if (q.check_in < today) out.check_in = 'Check-in can’t be in the past.';
  if (!q.check_out) out.check_out = 'Pick a check-out date.';
  else if (q.check_in && nightsBetween(q.check_in, q.check_out) < 1) out.check_out = 'Check-out must be after check-in.';
  else if (nightsBetween(q.check_in, q.check_out) > 30) out.check_out = 'Stays of up to 30 nights only.';
  if (q.rooms > q.adults) out.rooms = 'Every room needs at least one adult.';
  return out;
}

export type HotelSort = 'price' | 'rating' | 'stars';

export interface HotelFilters {
  sort: HotelSort;
  freeCancel: boolean;
  minStars: number; // 0 = any
  inPolicy: boolean;
}

export function filterHotels(hotels: HotelCard[], f: HotelFilters): HotelCard[] {
  const kept = hotels.filter((h) =>
    (!f.freeCancel || h.refundable === true) &&
    (!f.minStars || (h.stars ?? 0) >= f.minStars) &&
    (!f.inPolicy || !h.policy || h.policy.status === 'in'));
  const by: Record<HotelSort, (a: HotelCard, b: HotelCard) => number> = {
    price: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
    rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (a.price ?? Infinity) - (b.price ?? Infinity),
    stars: (a, b) => (b.stars ?? -1) - (a.stars ?? -1) || (a.price ?? Infinity) - (b.price ?? Infinity),
  };
  return [...kept].sort(by[f.sort]);
}

export const STAY_STATUS: Record<StayStatus, { label: string; tone: 'ok' | 'wait' | 'bad' | 'muted' }> = {
  booking: { label: 'Booking…', tone: 'wait' },
  booked: { label: 'Booked', tone: 'ok' },
  failed: { label: 'Not booked', tone: 'bad' },
  blocked: { label: 'Not yet', tone: 'wait' },
  price_changed: { label: 'Price changed', tone: 'bad' },
  dry_run: { label: 'Test only', tone: 'muted' },
  attention: { label: 'Needs the desk', tone: 'bad' },
};
