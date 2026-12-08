// Saved & shared trips (traveldesk-bot web/trips_api.py, traveldesk/trips/).
//
//   GET    /api/trips                           {mine, shared}
//   POST   /api/trips                           {from_plan} | {from_search, offer} | {title, …} → trip
//   GET    /api/trips/:id  PATCH /api/trips/:id
//   POST   /api/trips/:id/items   PATCH|DELETE /api/trips/:id/items/:item   POST …/items/:item/vote
//   GET|POST /api/trips/:id/comments
//   POST   /api/trips/:id/share → link   GET /api/trips/:id/share   DELETE /api/trips/:id/share/:token
//   GET    /api/trips/:id/members   PATCH|DELETE /api/trips/:id/members/:member
//   GET    /api/join/:token (open preview)   POST /api/join/:token (signed in: join)
//
// Permissions are enforced by the service; `trip.can` only tells the page which buttons to show.
// A saved trip is a snapshot: later edits to the plan it came from don't reach it.
import type { PolicyEvaluation } from '../lib/policy';
import { getUserSession, signInNeeded } from './book';

export type TripRole = 'owner' | 'editor' | 'viewer';
export type TripStatus = 'draft' | 'planning' | 'booked';
export type ItemType = 'flight' | 'hotel' | 'activity' | 'note';
export type ItemStatus = 'suggested' | 'approved' | 'booked';
export type TripAction =
  | 'view' | 'comment' | 'vote' | 'edit_items' | 'edit_trip'
  | 'manage_members' | 'manage_links' | 'book' | 'see_contacts';

export interface ItemPayload {
  title: string;
  sub?: string;
  time?: string;
  date?: string;
  price?: number | null;
  currency?: string;
  priced_at?: string;
  [key: string]: unknown;
}

export interface Votes { up: number; down: number; mine: -1 | 0 | 1 }

export interface TripItem {
  id: number;
  type: ItemType;
  day: number | null;
  status: ItemStatus;
  payload: ItemPayload;
  added_by: string;
  created_at: string;
  votes: Votes;
  comments: number;
  /** Hotel items: the LetsFG hotel code for the details popup (GET /api/hotels/:id/details). */
  hotel_id?: string | null;
  /** Flight and hotel items: the travel policy's badge for the owner (none on a shared preview). */
  policy?: PolicyEvaluation | null;
}

/** Names only. `contact` (what an invite was sent to) is there for the owner only. */
export interface TripMember {
  id: number;
  name: string;
  role: TripRole;
  status: 'invited' | 'joined';
  you: boolean;
  contact?: string;
}

export interface SavedTrip {
  id: string;
  title: string;
  destination: string;
  start_date: string | null;
  end_date: string | null;
  status: TripStatus;
  role: TripRole;
  can: TripAction[];
  owner: string;
  saved_from: { source: 'plan' | 'book' | 'manual'; at: string };
  /** Owner only: where to book it (the planner trip, or /book). */
  book_url: string | null;
  created_at: string;
  updated_at: string;
  items: TripItem[];
  members: TripMember[];
}

export interface TripCard {
  id: string;
  title: string;
  destination: string;
  start_date: string | null;
  end_date: string | null;
  status: TripStatus;
  role: TripRole;
  members: number;
  items: number;
  updated_at: string;
  owner?: string; // shared trips: whose trip it is
}

export interface TripComment {
  id: number;
  item_id: number | null;
  author: string;
  mine: boolean;
  body: string;
  created_at: string;
}

export interface ShareLink {
  token: string;
  url: string;
  role: TripRole;
  expires_at: string;
  max_uses: number | null;
  uses: number;
  revoked: boolean;
  state: 'active' | 'expired' | 'revoked' | 'used_up';
  created_at: string;
  invite?: { contact: string; matched: boolean; name: string | null; can_join: boolean };
}

export interface ShareInput {
  role?: 'editor' | 'viewer';
  expires_in_days?: number; // 1–30, default 7
  max_uses?: number | null; // null = unlimited
  invite?: string; // a name or email to invite
}

export interface TripPreview {
  trip: { title: string; destination: string; start_date: string | null; end_date: string | null };
  days: { day: number | null; items: { type: ItemType; title: string; sub: string; time: string; price: number | null; currency: string | null; hotel_id?: string | null }[] }[];
  prices_as_of: string;
  role: TripRole;
  expires_at: string;
}

export const LINK_DAYS_DEFAULT = 7;
export const LINK_DAYS_MAX = 30;

export class TripsError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly field?: string) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

async function call<T>(method: Method, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const session = getUserSession();
  let res: Response;
  try {
    res = await fetch(url, {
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
    throw new TripsError('Can’t reach Wayvik right now. Try again in a moment.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.sign_in) signInNeeded();
    throw new TripsError(
      data.error || (res.status >= 500 ? 'The web service isn’t running (python -m traveldesk.web).' : res.statusText),
      res.status,
      data.code,
      data.field,
    );
  }
  return data as T;
}

const T = (id: string) => '/api/trips/' + encodeURIComponent(id);

export const listTrips = (signal?: AbortSignal) => call<{ mine: TripCard[]; shared: TripCard[] }>('GET', '/api/trips', undefined, signal);
export const getTrip = (id: string, signal?: AbortSignal) => call<SavedTrip>('GET', T(id), undefined, signal);
export const updateTrip = (id: string, change: Partial<Pick<SavedTrip, 'title' | 'destination' | 'start_date' | 'end_date' | 'status'>>) =>
  call<SavedTrip>('PATCH', T(id), change);

/** "Save trip" on the planner: a snapshot of the planner trip. */
export const saveFromPlan = (planTripId: string) => call<SavedTrip>('POST', '/api/trips', { from_plan: planTripId });
/** "Save trip" on Book a trip: one flight from the search. 410 `search_expired` once the search is gone. */
export const saveFromSearch = (searchId: string, offerId: string) =>
  call<SavedTrip>('POST', '/api/trips', { from_search: searchId, offer: offerId });

export const addItem = (id: string, item: { type: ItemType; day?: number | null; status?: ItemStatus; payload: ItemPayload }) =>
  call<TripItem>('POST', T(id) + '/items', item);
export const updateItem = (id: string, itemId: number, change: Partial<Pick<TripItem, 'type' | 'day' | 'status' | 'payload'>>) =>
  call<TripItem>('PATCH', T(id) + '/items/' + itemId, change);
export const deleteItem = (id: string, itemId: number) => call<{ ok: true }>('DELETE', T(id) + '/items/' + itemId);
export const vote = (id: string, itemId: number, v: -1 | 0 | 1) =>
  call<{ item_id: number } & Votes>('POST', T(id) + '/items/' + itemId + '/vote', { vote: v });

export const listComments = (id: string, signal?: AbortSignal) => call<TripComment[]>('GET', T(id) + '/comments', undefined, signal);
export const addComment = (id: string, body: string, itemId?: number | null) =>
  call<TripComment>('POST', T(id) + '/comments', { body, item_id: itemId ?? null });

export const createLink = (id: string, input: ShareInput = {}) => call<ShareLink>('POST', T(id) + '/share', input);
export const listLinks = (id: string) => call<ShareLink[]>('GET', T(id) + '/share');
export const revokeLink = (id: string, token: string) => call<ShareLink>('DELETE', T(id) + '/share/' + encodeURIComponent(token));

export const changeRole = (id: string, memberId: number, role: 'editor' | 'viewer') =>
  call<TripMember[]>('PATCH', T(id) + '/members/' + memberId, { role });
export const removeMember = (id: string, memberId: number) => call<TripMember[]>('DELETE', T(id) + '/members/' + memberId);

export const previewLink = (token: string, signal?: AbortSignal) =>
  call<TripPreview>('GET', '/api/join/' + encodeURIComponent(token), undefined, signal);
export const joinLink = (token: string) =>
  call<{ trip_id: string; role: TripRole; already_member: boolean }>('POST', '/api/join/' + encodeURIComponent(token), {});
