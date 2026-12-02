import { describe, expect, it } from 'vitest';
import { bookingAirports } from '../../pages/dashboard/AirportsCard';
import { airportLocation, airportOf } from '../route';

describe('bookingAirports', () => {
  it('uses the legs, with the stop in the middle', () => {
    const d = JSON.stringify({ origin: 'DEL', destination: 'LHR', signature: [['AI', '1', 'DEL', 'DXB', 'x'], ['EK', '2', 'DXB', 'LHR', 'y']] });
    expect(bookingAirports(d)).toEqual([
      { code: 'DEL', role: 'Departure' }, { code: 'DXB', role: 'Stop' }, { code: 'LHR', role: 'Arrival' },
    ]);
  });
  it('shows a return trip airport once', () => {
    const d = JSON.stringify({ origin: 'DEL', destination: 'BOM', signature: [['6E', '', 'DEL', 'BOM', ''], ['6E', '', 'BOM', 'DEL', '']] });
    expect(bookingAirports(d).map((s) => s.code)).toEqual(['DEL', 'BOM']);
  });
  it('falls back to airports, then origin/destination; bad JSON → none', () => {
    expect(bookingAirports(JSON.stringify({ airports: ['del', 'goi'] })).map((s) => s.role)).toEqual(['Departure', 'Arrival']);
    expect(bookingAirports(JSON.stringify({ origin: 'BLR', destination: 'CCU' })).length).toBe(2);
    expect(bookingAirports('not json')).toEqual([]);
    expect(bookingAirports(null)).toEqual([]);
  });
});

describe('airportLocation', () => {
  it('joins city, state and country without repeats', () => {
    const idx = { BOM: ['Chhatrapati Shivaji Maharaj International Airport', 'Mumbai', 19.09, 72.87, 'Maharashtra', 'IN'] as [string, string, number, number, string, string] };
    expect(airportLocation(airportOf('BOM', idx)!)).toBe('Mumbai, Maharashtra, India');
    expect(airportLocation({ city: 'New York', region: 'New York', country: 'US' })).toBe('New York, United States');
    expect(airportLocation({ city: 'Anaa', region: '', country: '' })).toBe('Anaa');
  });
});
