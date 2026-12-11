// Hotel details for the "View details" popup (traveldesk-bot web/hotels_api.py).
//
//   GET /api/hotels/:hotelId/details?plan=<planner trip id>   signed in
//   GET /api/hotels/:hotelId/details?trip=<saved trip id>     trip members
//   GET /api/hotels/:hotelId/details?token=<share token>      open, the /t/:token preview
//   GET /api/hotel-search/:searchId/hotels/:hotelId          the /hotels page's own search (owner)
//
// The service reads the hotel from its own copy of the search, plan or trip: the page only
// says which hotel and where it is shown. 410 code `search_expired`: the hotel search is too old.
import type { PolicyEvaluation } from '../lib/policy';
import { getUserSession, signInNeeded } from './book';

export interface HotelRoom {
  name: string;
  board: string | null;
  beds: string | null;
  max_occupancy: number | null;
  size_m2: number | null;
  view: string | null;
  price_total: number | null;
  currency: string;
  refundable: boolean | null;
  free_cancellation_until: string | null;
  cancellation_terms: string | null;
  /** The travel policy's badge for this room (none on a shared preview, or with no policy). */
  policy?: PolicyEvaluation | null;
  /** The /hotels page's search: this room's place in it, to book it. */
  key?: number;
}

export interface HotelDetails {
  hotel_id: string | null;
  name: string;
  stars: number | null;
  chain: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  photos: string[];
  amenities: { id: string; label: string }[];
  rooms: HotelRoom[];
  check_in_date: string | null;
  check_out_date: string | null;
  nights: number | null;
  check_in_time: string | null;
  check_out_time: string | null;
  reviews: { score: number | null; scale: number; count: number | null; source: string | null; highlights: string[] };
  price_as_of: string | null;
  missing: string[];
}

/** Where the hotel is shown: the service checks the same permission as that page. */
export type HotelSource = { plan: string } | { trip: string } | { token: string } | { search: string };

export class HotelDetailsError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

export function detailsUrl(hotelId: string, source: HotelSource): string {
  const [key, value] = Object.entries(source)[0] as [string, string];
  if (key === 'search') return '/api/hotel-search/' + encodeURIComponent(value) + '/hotels/' + encodeURIComponent(hotelId);
  return '/api/hotels/' + encodeURIComponent(hotelId) + '/details?' + new URLSearchParams({ [key]: value });
}

export async function getHotelDetails(hotelId: string, source: HotelSource, signal?: AbortSignal): Promise<HotelDetails> {
  const session = 'token' in source ? null : getUserSession();
  let res: Response;
  try {
    res = await fetch(detailsUrl(hotelId, source), {
      signal,
      headers: { Accept: 'application/json', ...(session ? { 'X-User-Session': session.session } : {}) },
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new HotelDetailsError('Can’t reach Wayvik right now. Try again in a moment.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.sign_in) signInNeeded();
    throw new HotelDetailsError(
      data.error || (res.status >= 500 ? 'The web service isn’t running (python -m traveldesk.web).' : res.statusText),
      res.status,
      data.code,
    );
  }
  return data as HotelDetails;
}
