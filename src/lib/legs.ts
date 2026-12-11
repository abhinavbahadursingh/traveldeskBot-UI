// Round trips on /book: what a card says about its fare, and the two tickets of a
// split booking (outbound row + return row) as one view. Pure: tested without a browser.
import type { FlightCard } from '../services/book';
import type { BookingRow } from '../services/bookings';

export interface FareBadge {
  kind: 'round_trip' | 'split';
  label: string;
  saving: number | null; // split: cheaper than the cheapest round-trip fare by this much
  note: string | null;
}

/** "Round-trip fare" or "2 separate tickets" (with its saving); null for one way. */
export function fareBadge(c: Pick<FlightCard, 'fare_kind' | 'saving' | 'return_leg'>): FareBadge | null {
  if (c.fare_kind === 'split') {
    return {
      kind: 'split',
      label: '2 separate tickets',
      saving: c.saving && c.saving > 0 ? c.saving : null,
      note: 'Booked separately: the outbound first, then the return once the outbound is ticketed.',
    };
  }
  if (c.fare_kind === 'round_trip' || c.return_leg) return { kind: 'round_trip', label: 'Round-trip fare', saving: null, note: null };
  return null;
}

export const SELF_TRANSFER_NOTE = 'Self-transfer: collect your bags and check in again at the connection.';

// --- two separate tickets after booking ------------------------------------------------

/** Return-leg outcomes that wait for the traveller: Retry / Alternative / Cancel outbound. */
export const RETURN_FAILED = ['failed', 'no_match', 'need_info', 'setup_required', 'needs_attention'];
const ISSUED = ['completed', 'booked'];
// Statuses that don't move by themselves any more.
const SETTLED = [...ISSUED, 'picked', 'cancelled', 'replaced', 'expired', 'payment_blocked', 'approval_expired', 'not_started', ...RETURN_FAILED];

export type LegState = 'waiting' | 'booking' | 'payment' | 'issued' | 'dry_run' | 'failed' | 'cancelled' | 'replaced';

export interface LegView {
  leg: 'outbound' | 'return';
  id: number | null; // null: the return isn't booked yet (it starts once the outbound is ticketed)
  state: LegState;
  label: string;
  summary: string;
  pnr: string | null;
  price: number | null;
  detail: string; // why it failed, when it did
}

export interface PairView {
  legs: [LegView, LegView];
  returnFailed: boolean; // outbound ticketed (or dry run), return not: the traveller decides
  keepPolling: boolean;
  total: number | null;
  title: string;
  text: string;
  ok: boolean;
}

function details(row: Pick<BookingRow, 'details'> | null | undefined): Record<string, unknown> {
  try {
    const d = JSON.parse(row?.details || '{}');
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' ? v : null);

/** The booking is the first of two separate tickets (picked, or already booking its outbound). */
export function isSplit(row: Pick<BookingRow, 'details' | 'leg'> | null | undefined): boolean {
  if (!row) return false;
  if (row.leg === 'outbound') return true;
  const d = details(row);
  return Array.isArray(d.legs) || d.fare_kind === 'split';
}

function stateOf(status: string): { state: LegState; label: string } {
  if (ISSUED.includes(status)) return { state: 'issued', label: 'Ticket issued' };
  if (status === 'picked') return { state: 'dry_run', label: 'Dry run: not booked' };
  if (RETURN_FAILED.includes(status)) return { state: 'failed', label: 'Not booked' };
  if (status === 'cancelled') return { state: 'cancelled', label: 'Cancelled' };
  if (status === 'replaced') return { state: 'replaced', label: 'Replaced by a new search' };
  if (status === 'awaiting_payment' || status === 'awaiting_approval') return { state: 'payment', label: 'Waiting for payment' };
  if (SETTLED.includes(status)) return { state: 'failed', label: 'Not booked' };
  return { state: 'booking', label: 'Booking…' };
}

/** Both tickets of a split booking. `out` = the row the page booked; `ret` = its return row, once made. */
export function pairView(out: BookingRow, ret: BookingRow | null | undefined): PairView {
  const od = details(out);
  const legs = Array.isArray(od.legs) ? (od.legs as Record<string, unknown>[]) : [];
  const plannedReturn = (od.return_leg && typeof od.return_leg === 'object' ? od.return_leg : legs[1] || {}) as Record<string, unknown>;
  const outPnr = out.pnr || str((od._outbound_status as Record<string, unknown> | undefined)?.pnr) || null;
  const o = stateOf(out.status);
  const outbound: LegView = {
    leg: 'outbound',
    id: out.id,
    ...o,
    summary: str(legs[0]?.summary) || str(od.summary) || out.request || '',
    pnr: outPnr,
    price: legs[0] ? num(legs[0].price) : out.price,
    detail: o.state === 'failed' ? str(od.message) : '',
  };
  const rd = details(ret);
  const r = ret ? stateOf(ret.status) : null;
  const back: LegView = ret
    ? { leg: 'return', id: ret.id, ...r!, summary: str(rd.summary) || str(plannedReturn.summary), pnr: ret.pnr || null, price: ret.price, detail: r!.state === 'failed' ? str(rd.message) : '' }
    : {
      leg: 'return', id: null, state: 'waiting',
      label: o.state === 'failed' || o.state === 'cancelled' ? 'Not started' : 'Booked once the outbound is ticketed',
      summary: str(plannedReturn.summary), pnr: null, price: num(plannedReturn.price), detail: '',
    };
  const outDone = o.state === 'issued' || o.state === 'dry_run';
  const returnFailed = outDone && back.state === 'failed';
  const keepPolling = !SETTLED.includes(out.status) || (outDone && (!ret || !SETTLED.includes(ret.status)));
  const total = outbound.price != null && back.price != null ? outbound.price + back.price : null;

  let title = 'Booking your two tickets', text = 'The outbound is booked first; the return starts once it is ticketed.', ok = true;
  if (returnFailed) {
    ok = false;
    title = 'Return flight not booked';
    text = (o.state === 'dry_run' ? 'Dry run: the outbound would be booked' : 'Your outbound ticket is booked' + (outPnr ? ' (PNR ' + outPnr + ')' : ''))
      + ', but the return flight was not. Choose what to do with the return.';
  } else if (o.state === 'issued' && back.state === 'issued') {
    title = 'Both tickets issued';
    text = 'Two separate bookings, each with its own PNR.';
  } else if (o.state === 'dry_run' && back.state === 'dry_run') {
    title = 'Dry run';
    text = 'Both tickets would be booked. Nothing was booked (DRY_RUN=true).';
  } else if (back.state === 'cancelled') {
    ok = false;
    title = 'Travel desk asked to cancel the outbound';
    text = 'The return was not booked. Your outbound ticket is not cancelled yet: the travel desk will confirm with you.';
  } else if (back.state === 'replaced') {
    title = 'Outbound booked';
    text = 'You searched for another return flight. Book it as a separate trip.';
  } else if (o.state === 'failed' || o.state === 'cancelled') {
    ok = false;
    title = 'Outbound not booked';
    text = 'Nothing was booked, so the return was not started either.';
  } else if (outDone) {
    title = 'Outbound booked, return in progress';
    text = 'Your outbound is ' + (o.state === 'dry_run' ? 'done (dry run)' : 'ticketed') + '. The return flight is being booked now.';
  }
  return { legs: [outbound, back], returnFailed, keepPolling, total, title, text, ok };
}
