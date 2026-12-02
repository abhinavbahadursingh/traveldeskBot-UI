import { describe, expect, it } from 'vitest';
import { addDays, EMPTY_TRIP, fromSearch, hotelPossible, nights, overrideNote, returnOf, summary, toPayload, tripError } from '../trip';
import type { TripState } from '../trip';

const rt = (over: Partial<TripState> = {}): TripState => ({ ...EMPTY_TRIP, chosen: true, type: 'round_trip', ...over });

describe('dates', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-12', 3)).toBe('2026-12-15');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-30', 1)).toBe('');
  });
  it('counts nights', () => {
    expect(nights('2026-12-12', '2026-12-15')).toBe(3);
    expect(nights('2026-12-12', '2026-12-12')).toBe(0);
    expect(nights('', '2026-12-12')).toBeNull();
  });
});

describe('summary', () => {
  it('reads like the card', () => {
    expect(summary(rt({ depart: '2026-12-12', ret: '2026-12-15' }))).toBe('Back Tue 15 Dec · 3 nights');
    expect(summary(rt({ depart: '2026-12-12', ret: '2026-12-13', timePref: 'evening' }))).toBe('Back Sun 13 Dec evening · 1 night');
    expect(summary(rt({ ret: '2026-12-12' }), '2026-12-12')).toBe('Back Sat 12 Dec · same day');
  });
  it('uses the parsed departure for chips', () => {
    expect(returnOf(rt({ retDays: 7 }), '2026-12-28')).toBe('2027-01-04');
    expect(summary(rt({ retDays: 3 }))).toBe('Back 3 days after departure');
  });
  it('is empty for one way', () => {
    expect(summary({ ...EMPTY_TRIP, ret: '2026-12-15' })).toBe('');
  });
});

describe('checks', () => {
  const today = '2026-12-02';
  it('refuses a return before the departure and past dates', () => {
    expect(tripError(rt({ depart: '2026-12-12', ret: '2026-12-10' }), null, today)).toMatch(/on or after/);
    expect(tripError(rt({ depart: '2026-11-30' }), null, today)).toMatch(/past/);
    expect(tripError(rt({ depart: '2026-12-12', ret: '2026-12-12' }), null, today)).toBeNull();
    expect(tripError({ ...EMPTY_TRIP, depart: '2026-12-12', ret: '2026-12-01' }, null, today)).toBeNull(); // one way ignores it
  });
  it('allows a hotel only with at least one night', () => {
    expect(hotelPossible(rt({ depart: '2026-12-12', ret: '2026-12-12' }))).toBe(false);
    expect(hotelPossible(rt({ depart: '2026-12-12', ret: '2026-12-14' }))).toBe(true);
    expect(hotelPossible(rt({ retDays: 2 }))).toBe(true);
    expect(hotelPossible(EMPTY_TRIP)).toBe(false);
  });
});

describe('payload', () => {
  it('sends nothing until the options are used: the text decides', () => {
    expect(toPayload({ ...EMPTY_TRIP, type: 'round_trip', ret: '2026-12-15' })).toEqual({ hotel: false });
  });
  it('shows what the text said without counting as a choice', () => {
    const shown = fromSearch(EMPTY_TRIP, { trip_type: 'round_trip', return_date: '2026-12-15', return_time_pref: 'evening' });
    expect(shown).toMatchObject({ chosen: false, type: 'round_trip', ret: '2026-12-15', timePref: 'evening' });
    expect(fromSearch(rt({ ret: '2026-12-20' }), { trip_type: 'one_way', return_date: null, return_time_pref: 'any' }).ret).toBe('2026-12-20');
  });
  it('one way sends no return fields, but the form keeps them', () => {
    const t = { ...EMPTY_TRIP, chosen: true, ret: '2026-12-15', timePref: 'evening' as const, hotel: true };
    expect(toPayload(t)).toEqual({ trip: { trip_type: 'one_way' }, hotel: false });
    expect(t.ret).toBe('2026-12-15');
  });
  it('round trip sends what is set', () => {
    expect(toPayload(rt({ ret: '2026-12-15', timePref: 'evening', hotel: true }))).toEqual({
      trip: { trip_type: 'round_trip', return_date: '2026-12-15', return_time_pref: 'evening' },
      hotel: true,
    });
    expect(toPayload(rt({ retDays: 3 })).trip).toEqual({ trip_type: 'round_trip', return_in_days: 3 });
  });
});

describe('override note', () => {
  it('names the fields', () => {
    expect(overrideNote(['return_date'])).toBe('Your return date from the options was used instead of what the text says.');
    expect(overrideNote(['return_date', 'return_time_pref', 'trip_type'])).toBe(
      'Your return date, return time and trip type from the options were used instead of what the text says.',
    );
    expect(overrideNote([])).toBe('');
  });
});
