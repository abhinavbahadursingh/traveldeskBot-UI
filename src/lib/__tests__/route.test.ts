import { describe, expect, it } from 'vitest';
import { buildRoute, durationText, segmentsFromStops, stopsText, type AirportIndex } from '../route';

const AIRPORTS: AirportIndex = {
  DEL: ['Indira Gandhi International Airport', 'New Delhi', 28.5556, 77.0952],
  DXB: ['Dubai International Airport', 'Dubai', 25.2498, 55.371],
  LHR: ['London Heathrow Airport', 'London', 51.4707, -0.4599],
  BOM: ['Chhatrapati Shivaji Maharaj International Airport', 'Mumbai', 19.0887, 72.8679],
};

const DEL_DXB_LHR = [
  { origin: 'DEL', destination: 'DXB', airline: 'EK', flight_no: 'EK511', departure: '2026-12-05T04:15', arrival: '2026-12-05T06:30', duration_seconds: 13500 },
  { origin: 'DXB', destination: 'LHR', airline: 'EK', flight_no: '1', departure: '2026-12-05T08:45', arrival: '2026-12-05T12:55', duration_seconds: 29400 },
];

describe('buildRoute', () => {
  it('1 stop: departure, layover, arrival with times and the layover between', () => {
    const r = buildRoute(DEL_DXB_LHR, AIRPORTS, 49800);
    expect(r.stops.map((s) => s.code + ':' + s.role)).toEqual(['DEL:Departure', 'DXB:Layover', 'LHR:Arrival']);
    expect(r.stopsLabel).toBe('1 stop');
    expect(r.legs.map((l) => [l.from.code, l.dep, l.to.code, l.arr, l.flight, l.duration])).toEqual([
      ['DEL', '04:15', 'DXB', '06:30', 'EK 511', '3h 45m'],
      ['DXB', '08:45', 'LHR', '12:55', 'EK 1', '8h 10m'],
    ]);
    expect(r.layovers).toHaveLength(1);
    expect(r.layovers[0].stop.code).toBe('DXB');
    expect(r.layovers[0].duration).toBe('2h 15m');
    expect(r.total).toBe('13h 50m');
    expect(r.stops[1].airport?.name).toBe('Dubai International Airport');
  });

  it('non-stop: two stops, one leg, no layovers', () => {
    const r = buildRoute([{ origin: 'DEL', destination: 'BOM', departure: '2026-12-05T07:10', arrival: '2026-12-05T09:20' }], AIRPORTS);
    expect(r.stops.map((s) => s.role)).toEqual(['Departure', 'Arrival']);
    expect(r.legs).toHaveLength(1);
    expect(r.layovers).toEqual([]);
    expect(r.stopsLabel).toBe('Non-stop');
    expect(r.legs[0].flight).toBeNull();
  });

  it('an airport missing from the dataset keeps its code and has no coordinates', () => {
    const r = buildRoute([{ origin: 'DEL', destination: 'ZZZ' }, { origin: 'ZZZ', destination: 'LHR' }], AIRPORTS);
    expect(r.stops.map((s) => [s.code, s.airport ? 'map' : 'text'])).toEqual([['DEL', 'map'], ['ZZZ', 'text'], ['LHR', 'map']]);
    expect(r.layovers[0].duration).toBeNull();
    expect(r.total).toBeNull();
  });

  it('works before the dataset has loaded', () => {
    const r = buildRoute(DEL_DXB_LHR, null);
    expect(r.stops.every((s) => s.airport === null)).toBe(true);
    expect(r.legs).toHaveLength(2);
  });

  it('marks next-day times and adds up the total when the card has none', () => {
    const r = buildRoute([
      { origin: 'DEL', destination: 'DXB', departure: '2026-12-05T22:00', arrival: '2026-12-06T00:30', duration_seconds: 12600 },
      { origin: 'DXB', destination: 'LHR', departure: '2026-12-06T02:00', arrival: '2026-12-06T06:00', duration_seconds: 28800 },
    ], AIRPORTS);
    expect(r.legs.map((l) => [l.depDay, l.arrDay])).toEqual([[0, 1], [1, 1]]);
    expect(r.layovers[0].duration).toBe('1h 30m');
    expect(r.total).toBe('13h 00m'); // 3h30 + 1h30 + 8h
  });

  it('builds legs from the card stops when the card has no segments', () => {
    expect(segmentsFromStops('DEL', ['DXB'], 'LHR')).toEqual([
      { origin: 'DEL', destination: 'DXB' },
      { origin: 'DXB', destination: 'LHR' },
    ]);
    expect(buildRoute(segmentsFromStops('DEL', [], 'BOM'), AIRPORTS).stopsLabel).toBe('Non-stop');
  });
});

describe('labels', () => {
  it('formats durations and stop counts', () => {
    expect(durationText(7500)).toBe('2h 05m');
    expect(durationText(null)).toBeNull();
    expect([0, 1, 2].map(stopsText)).toEqual(['Non-stop', '1 stop', '2 stops']);
  });
});
