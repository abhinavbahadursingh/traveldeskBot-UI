// Bug repro, Thu 3 Dec 2026 (Asia/Kolkata): "DEL to patna next friday" → Round trip showed
// "DEPART Sat, 12 Dec" and a stale red "The fare's price changed on LetsFG.".
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlightSearch } from '../../services/book';
import type { Booking, BookingRow } from '../../services/bookings';
import { addDays, chooseChip, chooseType, departFromText, EMPTY_TRIP, returnOf, summary, toPayload, todayIso, withTextDepart } from '../trip';
import type { TripState } from '../trip';
import { afterInputChange, fareChange, fareChangeText, offerGone } from '../searchInputs';
import { fmt } from '../format';
import { shortDay } from '../../pages/book/dates';

const THU = '2026-12-03';

describe('relative days on Thu 3 Dec 2026 (documented rule: the next such day after today)', () => {
  it.each([
    ['DEL to patna next friday', '2026-12-04'],
    ['DEL to patna friday', '2026-12-04'],
    ['DEL to patna this friday', '2026-12-04'],
    ['DEL to patna tomorrow', '2026-12-04'],
    ['DEL to patna next week', ''], // no day named: the search reads it
    ['DEL to patna friday next week', '2026-12-11'],
    ['DEL to patna next week friday', '2026-12-11'],
    ['DEL to patna next thursday', '2026-12-10'], // said on a Thursday: a week later
    ['DEL to patna in monsoon', ''], // "mon" inside a word is not Monday
  ])('%s → %s', (text, want) => {
    expect(departFromText(text, THU)).toBe(want);
  });

  it('the weekday label and the date agree (one Date for both)', () => {
    expect(shortDay(departFromText('DEL to patna next friday', THU))).toBe('Fri 4 Dec');
    expect(shortDay('2026-12-12')).toBe('Sat 12 Dec');
    expect(summary({ ...EMPTY_TRIP, type: 'round_trip', depart: '2026-12-04', ret: '2026-12-11' })).toBe('Back Fri 11 Dec · 7 nights');
  });
});

describe('today is the IST day, around midnight IST', () => {
  afterEach(() => { vi.useRealTimers(); });
  const at = (utc: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(utc)); };

  it('23:59 IST Wed 2 Dec: still Wednesday', () => {
    at('2026-12-02T18:29:00Z');
    expect(todayIso()).toBe('2026-12-02');
    expect(departFromText('DEL to patna tomorrow')).toBe('2026-12-03');
    expect(departFromText('DEL to patna next friday')).toBe('2026-12-04');
    expect(departFromText('DEL to patna friday')).toBe('2026-12-04');
  });

  it('00:01 IST Thu 3 Dec (18:31 UTC Wed): already Thursday, whatever the browser zone', () => {
    at('2026-12-02T18:31:00Z');
    expect(todayIso()).toBe('2026-12-03');
    expect(departFromText('DEL to patna tomorrow')).toBe('2026-12-04');
    expect(departFromText('DEL to patna next friday')).toBe('2026-12-04');
    expect(departFromText('DEL to patna next week')).toBe('');
  });

  it('23:59 IST Thu 3 Dec: still Thursday', () => {
    at('2026-12-03T18:29:00Z');
    expect(todayIso()).toBe('2026-12-03');
    expect(departFromText('DEL to patna next friday')).toBe('2026-12-04');
  });

  it('00:01 IST Fri 4 Dec: "next friday" is a week later, "tomorrow" is Saturday', () => {
    at('2026-12-03T18:31:00Z');
    expect(todayIso()).toBe('2026-12-04');
    expect(departFromText('DEL to patna next friday')).toBe('2026-12-11');
    expect(departFromText('DEL to patna tomorrow')).toBe('2026-12-05');
  });
});

describe('a date in the request wins over a stale picked one (the repro)', () => {
  // A departure of 12 Dec picked earlier (a restored draft) and a +1w chip.
  const stale: TripState = { ...EMPTY_TRIP, chosen: true, type: 'round_trip', depart: '2026-12-12', departAuto: false, retDays: 7 };

  it('"next friday" replaces 12 Dec; the +1w chip counts from the new day', () => {
    const t = withTextDepart(stale, 'DEL to patna next friday', THU);
    expect(t).toMatchObject({ depart: '2026-12-04', departAuto: true, departReplaced: '2026-12-12' });
    expect(returnOf(t)).toBe(addDays('2026-12-04', 7));
    // The page no longer overrides the text's departure; the chip goes as days.
    expect(toPayload(t).trip).toEqual({ trip_type: 'round_trip', return_in_days: 7 });
  });

  it('a date picked after typing is the page\'s choice again', () => {
    const t = withTextDepart(stale, 'DEL to patna next friday', THU);
    const picked = { ...t, depart: '2026-12-05', departAuto: false, departReplaced: undefined };
    expect(toPayload(picked).trip?.depart_date).toBe('2026-12-05');
    expect(chooseChip(picked, 3).depart).toBe('2026-12-05');
  });
});

const search = (over: Partial<FlightSearch> = {}): FlightSearch => ({
  id: 'S1', status: 'ok', message: '', text: 'DEL to patna next friday', route: {}, started: 1, finished: 2, max_price: null, currency: 'INR', ...over,
} as FlightSearch);

describe('changing the inputs', () => {
  it('clears a failed search and its error (no red text before a new search)', () => {
    const failed = search({ status: 'failed', message: 'LetsFG isn\'t taking more searches…' });
    const next = afterInputChange({ search: failed, pick: null, error: 'Network down' }, false);
    expect(next).toEqual({ search: null, pick: null, error: null, dropped: true });
  });

  it('drops the picked offer id when switching to Round trip: it can\'t be booked under other inputs', () => {
    const oneWay = search({ all: [{ id: 'OFF-ONEWAY' }] as FlightSearch['all'] });
    const typeBefore = EMPTY_TRIP;
    const typeAfter = chooseType(typeBefore, 'round_trip');
    expect(typeAfter.type).toBe('round_trip');
    const next = afterInputChange({ search: oneWay, pick: 'OFF-ONEWAY', error: null }, false);
    expect(next.pick).toBeNull();
    expect(next.search).toBeNull();
  });

  it('lets a running search carry on, and leaves a sent request alone', () => {
    const running = search({ status: 'running', id: '' });
    expect(afterInputChange({ search: running, pick: null, error: 'old' }, false)).toMatchObject({ search: running, error: null, dropped: false });
    const ok = search();
    expect(afterInputChange({ search: ok, pick: 'OFF-1', error: null }, true)).toMatchObject({ search: ok, pick: 'OFF-1', dropped: false });
  });
});

const booking = (status: string, details: object, over: Partial<BookingRow> = {}): Booking => ({
  id: 7, created: '', createdAt: '', createdMs: 0, request: 'DEL to patna next friday', status, price: 5600, payment: 'unpaid', requester: 'U1',
  raw: { id: 7, status, details: JSON.stringify(details), price: 5600, request: 'DEL to patna next friday', ...over } as BookingRow,
});

describe('a fare that changed when the bot tried to book it', () => {
  it('asks "Fare updated from ₹X to ₹Y. Continue?"', () => {
    const c = fareChange(booking('awaiting_confirm', { reprice: { old: 5200, new: 5600, currency: 'INR' } }));
    expect(c).toEqual({ old: 5200, new: 5600 });
    expect(fareChangeText(c!, fmt)).toBe(`Fare updated from ${fmt(5200)} to ${fmt(5600)}. Continue?`);
    expect(fareChangeText({ old: 5600, new: 5600 }, fmt)).toMatch(/expired\. It is still/);
  });
  it('is nothing for an ordinary card, and "gone" only when the bot says so', () => {
    expect(fareChange(booking('awaiting_confirm', {}))).toBeNull();
    expect(fareChange(booking('web_confirmed', { reprice: { old: 1, new: 2 } }))).toBeNull();
    expect(offerGone(booking('expired', { offer_gone: true }))).toBe(true);
    expect(offerGone(booking('expired', {}))).toBe(false);
    expect(offerGone(booking('failed', { offer_gone: true }))).toBe(false);
  });
});
