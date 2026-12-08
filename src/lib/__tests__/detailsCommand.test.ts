// "show details of <hotel name/number>" in the plan's change box (lib/planCommands.ts).
import { describe, expect, it } from 'vitest';
import { detailsTarget, pickHotel, planCommand, shareTarget } from '../planCommands';

describe('detailsTarget', () => {
  it.each([
    ['show details of the hotel', {}],
    ['Show details', {}],
    ['show me the details of the stay', {}],
    ['hotel details', {}],
    ['details of the hotel please', {}],
    ['hotel ki details dikhao', {}],
    ['होटल की डिटेल्स दिखाओ', {}],
    ['show details of hotel 1', { index: 1 }],
    ['show details of hotel #2', { index: 2 }],
    ['details for option 3', { index: 3 }],
    ['show details of the first hotel', { index: 1 }],
    ['show details of 2', { index: 2 }],
    ['Show details of Ramada', { name: 'Ramada' }],
    ['show details of Grand Continent Anjuna.', { name: 'Grand Continent Anjuna' }],
    ['open Ramada details', { name: 'Ramada' }],
  ])('%s', (text, want) => {
    expect(detailsTarget(text)).toEqual(want);
  });

  it.each([
    'move dinner to 8:30', 'book a nicer hotel', 'remove the hotel', 'lock it', 'flight details',
    'show details of the flight', 'trip details', 'add more details about the beach day', '',
  ])('is not a details command: %s', (text) => {
    expect(detailsTarget(text)).toBeNull();
  });

  it('does not take over the other commands', () => {
    expect(planCommand('show details of the hotel')).toBeNull();
    expect(shareTarget('show details of the hotel')).toBeNull();
  });
});

describe('pickHotel', () => {
  const hotels = [{ name: 'Ramada by Wyndham Goa Arpora' }, { name: 'Grand Continent Anjuna' }];
  it('finds by number, by name words, or the only hotel', () => {
    expect(pickHotel({ index: 2 }, hotels)).toBe(1);
    expect(pickHotel({ index: 3 }, hotels)).toBe(-1);
    expect(pickHotel({ name: 'ramada' }, hotels)).toBe(0);
    expect(pickHotel({ name: 'Grand Anjuna' }, hotels)).toBe(1);
    expect(pickHotel({ name: 'Taj' }, hotels)).toBe(-1);
    expect(pickHotel({}, [hotels[0]])).toBe(0);
    expect(pickHotel({}, hotels)).toBe(-1);
    expect(pickHotel({}, [])).toBe(-1);
  });
});
