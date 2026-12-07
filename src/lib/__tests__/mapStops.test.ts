import { describe, expect, it } from 'vitest';
import { mapStops } from '../planView';
import type { PlanItem } from '../../services/plan';

const item = (title: string, type: PlanItem['type'], lat: number | null, lng: number | null): PlanItem =>
  ({ time: '', type, kind: '', minutes: null, title, sub: '', lat, lng, added: false });

describe('mapStops', () => {
  const day = [
    item('Land in Goa', 'flight', 15.38, 73.83),
    item('Check in', 'stay', 15.55, 73.79),
    item('Lunch', 'place', null, null), // no position: no number, no gap
    item('Fort Aguada', 'place', 15.49, 73.77),
    item('Back to the hotel', 'stay', 15.55, 73.79),
    item('Rest', 'stay', 15.55, 73.79),
  ];

  it('numbers only located items, in order, with no gaps', () => {
    expect(mapStops(day).numbers).toEqual([1, 2, null, 3, 4, 5]);
  });

  it('puts repeat visits to one spot on one pin', () => {
    const { stops } = mapStops(day);
    expect(stops).toHaveLength(3);
    expect(stops[1]).toMatchObject({ type: 'stay', numbers: [2, 4, 5], items: [1, 4, 5] });
  });

  it('routes through the stops in visit order, once per stay in a spot', () => {
    expect(mapStops(day).route).toEqual([0, 1, 2, 1]);
  });

  it('is empty when nothing has a position', () => {
    expect(mapStops([item('Lunch', 'place', null, null)])).toEqual({ stops: [], numbers: [null], route: [] });
  });
});
