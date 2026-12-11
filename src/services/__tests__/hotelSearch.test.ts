// The /hotels page's pure helpers (services/hotelSearch.ts) and the details URL for its search.
import { describe, expect, it } from 'vitest';
import { filterHotels, nightsBetween, queryProblems, type HotelCard, type HotelQuery } from '../hotelSearch';
import { detailsUrl } from '../hotels';

const q = (o: Partial<HotelQuery> = {}): HotelQuery => ({ city: 'Goa', near: '', check_in: '2027-01-10', check_out: '2027-01-12', adults: 1, rooms: 1, ...o });
const card = (o: Partial<HotelCard>): HotelCard => ({
  hotel_id: 'h', name: 'H', stars: null, rating: null, review_count: null, address: null, chain: null, lat: null, lng: null,
  photo: null, photos: 0, amenities: [], price: null, per_night: null, currency: 'INR', room: null, board: null,
  refundable: null, free_cancellation_until: null, room_count: 1, policy: null, ...o,
});

describe('nightsBetween', () => {
  it('counts nights and is 0 for missing or reversed dates', () => {
    expect(nightsBetween('2027-01-10', '2027-01-13')).toBe(3);
    expect(nightsBetween('2027-01-10', '2027-01-10')).toBe(0);
    expect(nightsBetween('2027-01-12', '2027-01-10')).toBe(0);
    expect(nightsBetween('', '2027-01-10')).toBe(0);
  });
});

describe('queryProblems', () => {
  const today = '2027-01-01';
  it('accepts a good query', () => expect(queryProblems(q(), today)).toEqual({}));
  it('names each bad field', () => {
    expect(queryProblems(q({ city: ' ' }), today)).toHaveProperty('city');
    expect(queryProblems(q({ check_in: '2026-12-30' }), today)).toHaveProperty('check_in');
    expect(queryProblems(q({ check_out: '2027-01-10' }), today)).toHaveProperty('check_out');
    expect(queryProblems(q({ check_out: '2027-03-01' }), today).check_out).toMatch(/30 nights/);
    expect(queryProblems(q({ adults: 1, rooms: 2 }), today)).toHaveProperty('rooms');
  });
});

describe('filterHotels', () => {
  const list = [
    card({ hotel_id: 'a', price: 5000, rating: 4.1, stars: 3, refundable: false }),
    card({ hotel_id: 'b', price: 9000, rating: 4.8, stars: 5, refundable: true, policy: { status: 'out' } as HotelCard['policy'] }),
    card({ hotel_id: 'c', price: 3000, rating: null, stars: 4, refundable: true }),
  ];
  const ids = (l: HotelCard[]) => l.map((h) => h.hotel_id);
  const base = { sort: 'price' as const, freeCancel: false, minStars: 0, inPolicy: false };
  it('sorts', () => {
    expect(ids(filterHotels(list, base))).toEqual(['c', 'a', 'b']);
    expect(ids(filterHotels(list, { ...base, sort: 'rating' }))).toEqual(['b', 'a', 'c']);
    expect(ids(filterHotels(list, { ...base, sort: 'stars' }))).toEqual(['b', 'c', 'a']);
  });
  it('filters', () => {
    expect(ids(filterHotels(list, { ...base, freeCancel: true }))).toEqual(['c', 'b']);
    expect(ids(filterHotels(list, { ...base, minStars: 4 }))).toEqual(['c', 'b']);
    expect(ids(filterHotels(list, { ...base, inPolicy: true }))).toEqual(['c', 'a']);
  });
});

describe('detailsUrl', () => {
  it('reads a /hotels search hotel from its own endpoint', () => {
    expect(detailsUrl('123', { search: 'abc_DEF-12' })).toBe('/api/hotel-search/abc_DEF-12/hotels/123');
    expect(detailsUrl('123', { plan: 'p1' })).toBe('/api/hotels/123/details?plan=p1');
  });
});
