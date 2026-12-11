// What the /book page does with the last search when the traveller changes what to
// search for, and how it reads a fare that changed when the bot tried to book it.
import type { FlightSearch } from '../services/book';
import type { Booking } from '../services/bookings';

export interface SearchSlice {
  search: FlightSearch | null;
  pick: string | null; // the chosen offer id (from search.id's results)
  error: string | null;
}

/** The request text, One-way / Round trip, a date, a chip or the return time changed.
 *  A finished search (results, or its failure message) and the offer picked from it
 *  belonged to the old inputs, so they go: an offer id is never booked under other
 *  inputs, and no old error stays up. A running search carries on (Find flights
 *  replaces it). A request already sent is not touched. `dropped`: a search was dropped. */
export function afterInputChange(s: SearchSlice, sent: boolean): SearchSlice & { dropped: boolean } {
  if (sent) return { ...s, dropped: false };
  const running = s.search?.status === 'running';
  return {
    search: running ? s.search : null,
    pick: running ? s.pick : null,
    error: null,
    dropped: !running && !!s.search,
  };
}

function details(b: Booking | null | undefined): Record<string, unknown> {
  try {
    const d = JSON.parse(b?.raw.details || '{}');
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}

/** The bot re-checked the fare at book time (it moved or the offer expired) and waits for
 *  the traveller: {old, new} for "Fare updated from ₹X to ₹Y. Continue?". Null otherwise. */
export function fareChange(b: Booking | null | undefined): { old: number; new: number } | null {
  if (b?.status !== 'awaiting_confirm') return null;
  const r = details(b).reprice as { old?: unknown; new?: unknown } | undefined;
  if (!r || r.old == null || r.new == null) return null;
  const o = Number(r.old), n = Number(r.new);
  return Number.isFinite(o) && Number.isFinite(n) ? { old: o, new: n } : null;
}

/** The line above Continue. */
export const fareChangeText = (c: { old: number; new: number }, fmt: (n: number) => string): string =>
  Math.abs(c.new - c.old) < 0.5
    ? `The fare had expired. It is still ${fmt(c.new)}. Continue?`
    : `Fare updated from ${fmt(c.old)} to ${fmt(c.new)}. Continue?`;

/** The flight was gone when the bot tried to book it: the page searches again by itself. */
export const offerGone = (b: Booking | null | undefined): boolean =>
  b?.status === 'expired' && details(b).offer_gone === true;
