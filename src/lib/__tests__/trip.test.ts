import { describe, expect, it } from 'vitest';
import { addDays, chooseChip, chooseReturn, chooseType, EMPTY_TRIP, fromSearch, hotelPossible, nights, overrideNote, returnOf, summary, toPayload, tripError } from '../trip';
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
  const trip = { trip_type: 'round_trip', depart_date: '2026-12-12', return_date: '2026-12-15', return_time_pref: 'evening' };
  it('says which of the selected options were used', () => {
    expect(overrideNote(['return_date'], trip)).toBe('Using your selected dates (return 15 Dec)');
    expect(overrideNote(['depart_date', 'return_in_days'], trip)).toBe('Using your selected dates (depart 12 Dec, return 15 Dec)');
    expect(overrideNote(['return_date', 'return_time_pref', 'trip_type'], trip)).toBe(
      'Using your selected options (return 15 Dec, evening return, round trip)',
    );
    expect(overrideNote([], trip)).toBe('');
  });
  it('names the fields when the search has no trip (older bot)', () => {
    expect(overrideNote(['return_date'])).toBe('Using your selected return date.');
  });
});

describe('trip controls', () => {
  it('switching type keeps every field, so switching back restores them', () => {
    const filled = rt({ depart: '2026-12-12', ret: '2026-12-15', timePref: 'evening', hotel: true });
    const oneWay = chooseType(filled, 'one_way');
    expect(oneWay).toMatchObject({ type: 'one_way', depart: '2026-12-12', ret: '2026-12-15', timePref: 'evening', hotel: true });
    expect(chooseType(oneWay, 'round_trip')).toEqual({ ...filled, chosen: true });
  });
  it('a chip sets the return date from the departure; pressed again, off', () => {
    const t = chooseChip(rt({ depart: '2026-12-30', ret: '2027-01-10' }), 3);
    expect(t).toMatchObject({ ret: '', retDays: 3 });
    expect(returnOf(t)).toBe('2027-01-02'); // across the year
    expect(summary(t)).toBe('Back Sat 2 Jan · 3 nights');
    expect(chooseChip(t, 3).retDays).toBeNull();
    expect(returnOf(chooseChip(rt(), 7), '2026-12-12')).toBe('2026-12-19'); // the departure read from the text
  });
  it('a typed return date replaces the chip, and must not be before the departure', () => {
    const t = chooseReturn(chooseChip(rt({ depart: '2026-12-12' }), 2), '2026-12-11');
    expect(t).toMatchObject({ ret: '2026-12-11', retDays: null });
    expect(tripError(t, null, '2026-12-02')).toMatch(/on or after/);
    expect(tripError(chooseReturn(t, '2026-12-12'), null, '2026-12-02')).toBeNull(); // same day is fine
  });
});

describe('dd/mm/yyyy', () => {
  it('shows and reads dd/mm/yyyy', async () => {
    const { toDmy, fromDmy, maskDmy } = await import('../trip');
    expect(toDmy('2026-12-05')).toBe('05/12/2026');
    expect(toDmy('')).toBe('');
    expect(fromDmy('05/12/2026')).toBe('2026-12-05');
    expect(fromDmy('5/12/2026')).toBe('2026-12-05');
    expect(fromDmy('05-12-2026')).toBe('2026-12-05');
    expect(fromDmy('31/02/2027')).toBe(''); // not a date
    expect(fromDmy('12/2026')).toBe('');
    expect(maskDmy('0512')).toBe('05/12');
    expect(maskDmy('05122026')).toBe('05/12/2026');
    expect(maskDmy('5/12/2026')).toBe('5/12/2026');
  });
});

describe('departure read from the request', () => {
  const today = '2026-12-02'; // a Wednesday
  it('reads the usual ways of saying it', async () => {
    const { departFromText: d } = await import('../trip');
    expect(d('Delhi to Mumbai 12 Dec', today)).toBe('2026-12-12');
    expect(d('DEL to BOM 12th December 2026', today)).toBe('2026-12-12');
    expect(d('DEL to BOM Dec 12', today)).toBe('2026-12-12');
    expect(d('DEL to BOM 12/12/2026', today)).toBe('2026-12-12');
    expect(d('DEL to BOM 5/1', today)).toBe('2027-01-05'); // dd/mm, next one ahead
    expect(d('DEL to BOM 1 Dec', today)).toBe('2027-12-01'); // already past this year
    expect(d('Delhi to Mumbai tomorrow morning', today)).toBe('2026-12-03');
    expect(d('Delhi to Mumbai day after tomorrow', today)).toBe('2026-12-04');
    expect(d('Delhi to Bengaluru Friday, back Sunday', today)).toBe('2026-12-04');
    expect(d('Delhi to Mumbai Wednesday', today)).toBe('2026-12-09'); // today is Wednesday: next week's
  });
  it('reads next day and next <weekday>', async () => {
    const { departFromText: d } = await import('../trip');
    expect(d('Delhi to Mumbai next day', today)).toBe('2026-12-03');
    expect(d('Delhi to Mumbai the next day morning', today)).toBe('2026-12-03');
    expect(d('DEL BOM nextday', today)).toBe('2026-12-03');
    expect(d('DEL to BOM tmrw', today)).toBe('2026-12-03');
    expect(d('DEL to BOM day after tomorow', today)).toBe('2026-12-04');
    expect(d('DEL to BOM next Monday', today)).toBe('2026-12-07');
    expect(d('DEL to BOM next mon evening', today)).toBe('2026-12-07');
    expect(d('DEL to BOM next Wednesday', today)).toBe('2026-12-09'); // said on a Wednesday: next week's
    expect(d('DEL to BOM next Friday', today)).toBe('2026-12-04'); // the coming Friday
    expect(d('DEL to BOM next Monday, back the next day', today)).toBe('2026-12-07'); // the return's "next day" isn't the departure
    expect(d('DEL to BOM 12 Dec, next day back', today)).toBe('2026-12-12'); // a date wins
  });
  it('ignores the return and requests without a date', async () => {
    const { departFromText: d } = await import('../trip');
    expect(d('DEL to BOM, back 15 Dec', today)).toBe('');
    expect(d('Cheapest Delhi to Dubai next week', today)).toBe('');
  });
  it('follows the text until typed, and the search result corrects it', async () => {
    const { withTextDepart, fromSearch } = await import('../trip');
    let t = withTextDepart(EMPTY_TRIP, 'DEL to BOM 12 Dec', today);
    expect(t).toMatchObject({ depart: '2026-12-12', departAuto: true });
    t = withTextDepart(t, 'DEL to BOM 14 Dec', today);
    expect(t.depart).toBe('2026-12-14');
    t = fromSearch(t, { trip_type: 'one_way', depart_date: '2026-12-15', return_date: null, return_time_pref: 'any' });
    expect(t.depart).toBe('2026-12-15');
    const typed = { ...t, depart: '2026-12-20', departAuto: false };
    expect(withTextDepart(typed, 'DEL to BOM', today)).toBe(typed); // no date in the request: the typed one stays
    // A date in the request wins over the typed one, which is kept for the note…
    const replaced = withTextDepart(typed, 'DEL to BOM 1 Jan', today);
    expect(replaced).toMatchObject({ depart: '2027-01-01', departAuto: true, departReplaced: '2026-12-20' });
    expect(toPayload({ ...replaced, chosen: true }).trip).toEqual({ trip_type: 'one_way' }); // not sent: the text says it
    // …and comes back when the request stops naming a day.
    expect(withTextDepart(replaced, 'DEL to BOM', today)).toMatchObject({ depart: '2026-12-20', departAuto: false, departReplaced: undefined });
    expect(toPayload({ ...rt(), depart: '2026-12-12', departAuto: true }).trip).toEqual({ trip_type: 'round_trip' });
    expect(toPayload({ ...rt(), depart: '2026-12-12' }).trip).toEqual({ trip_type: 'round_trip', depart_date: '2026-12-12' });
  });
});
