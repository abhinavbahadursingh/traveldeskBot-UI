// The hotel "View details" popup (components/HotelDetailsModal.tsx) and its service call.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HotelDetailsDialog, telHref, type DetailsState } from '../HotelDetailsModal';
import type { HotelDetails } from '../../services/hotels';

const FULL: HotelDetails = {
  hotel_id: '1197806',
  name: 'Ramada by Wyndham Goa Arpora',
  stars: 4,
  chain: 'Ramada',
  address: 'No 18 1, Bardez Goa 403516, Arpora, India',
  lat: 15.5605,
  lng: 73.7707,
  phone: '+91 832 123 4567',
  photos: ['https://i.travelapi.com/a.jpg', 'https://i.travelapi.com/b.jpg'],
  amenities: [{ id: 'wifi', label: 'Wi-Fi' }, { id: 'pool', label: 'Swimming pool' }],
  rooms: [
    { name: 'Deluxe room with balcony', board: 'Room Only', beds: '1 x King bed', max_occupancy: 2, size_m2: 28, view: 'Pool view',
      price_total: 6540.22, currency: 'INR', refundable: false, free_cancellation_until: null, cancellation_terms: 'Non-Refundable' },
    { name: 'De Luxe - Pool View', board: 'Breakfast', beds: null, max_occupancy: null, size_m2: null, view: null,
      price_total: 8032.3, currency: 'INR', refundable: true, free_cancellation_until: '2027-01-11T23:59:59+00:00',
      cancellation_terms: 'Free cancellation until 2027-01-11T23:59:59+00:00' },
  ],
  check_in_date: '2027-01-15',
  check_out_date: '2027-01-17',
  nights: 2,
  check_in_time: '14:00',
  check_out_time: '12:00',
  reviews: { score: 4.8, scale: 5, count: 3053, source: 'Google', highlights: ['Great pool', 'Friendly staff'] },
  price_as_of: '2026-12-07T10:30:00+00:00',
  missing: [],
};

const PARTIAL: HotelDetails = {
  ...FULL,
  name: 'Grand Continent Anjuna',
  stars: null,
  chain: null,
  address: null,
  lat: null,
  lng: null,
  phone: null,
  photos: [],
  amenities: [],
  rooms: [{ name: 'Room', board: null, beds: null, max_occupancy: null, size_m2: null, view: null, price_total: null,
    currency: 'INR', refundable: null, free_cancellation_until: null, cancellation_terms: null }],
  check_in_date: null,
  check_out_date: null,
  nights: null,
  check_in_time: null,
  check_out_time: null,
  reviews: { score: null, scale: 5, count: null, source: null, highlights: [] },
  price_as_of: null,
  missing: ['stars', 'address', 'location', 'phone', 'photos', 'amenities', 'check_in_time', 'check_out_time', 'review_score', 'review_highlights', 'price_as_of'],
};

const render = (state: DetailsState, name?: string) =>
  renderToStaticMarkup(<HotelDetailsDialog state={state} name={name} onClose={() => undefined} onRetry={() => undefined} />)
    .replace(/<!-- -->/g, '');

describe('HotelDetailsDialog with full data', () => {
  const html = render({ kind: 'ready', details: FULL });

  it('is a labelled modal dialog with a close button', () => {
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="hd-title"');
    expect(html).toContain('id="hd-title">Ramada by Wyndham Goa Arpora</h2>');
    expect(html).toContain('aria-label="Close"');
  });

  it('shows stars, the photo carousel and the address with a Maps link', () => {
    expect(html).toContain('aria-label="4-star hotel"');
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('src="https://i.travelapi.com/a.jpg"');
    expect(html).toContain('aria-label="Next photo"');
    expect(html).toContain('1 / 2');
    expect(html).toContain('No 18 1, Bardez Goa 403516, Arpora, India');
    expect(html).toContain('href="https://www.google.com/maps/search/?api=1&amp;query=15.5605%2C73.7707"');
    expect(html).toContain('Open in Maps');
  });

  it('makes the phone tap-to-call with a copy button', () => {
    expect(html).toContain('href="tel:+918321234567"');
    expect(html).toContain('+91 832 123 4567');
    expect(html).toContain('aria-label="Copy phone number +91 832 123 4567"');
  });

  it('lists amenities, rooms with prices and cancellation terms, times, reviews and the price time', () => {
    expect(html).toContain('Wi-Fi');
    expect(html).toContain('Swimming pool');
    expect(html).toContain('Deluxe room with balcony');
    expect(html).toContain('Room Only · 1 x King bed · Pool view · 28 m² · Sleeps 2');
    expect(html).toContain('₹6,540');
    expect(html).toContain('Non-Refundable');
    expect(html).toContain('Free cancellation until');
    expect(html).toContain('total for 2 nights');
    expect(html).toContain('from 14:00');
    expect(html).toContain('until 12:00');
    expect(html).toContain('4.8</b> / 5 from 3,053 reviews on Google');
    expect(html).toContain('Great pool');
    expect(html).toContain('Prices as of');
    expect(html).not.toMatch(/undefined|null|NaN/);
  });
});

describe('HotelDetailsDialog with partial data', () => {
  const html = render({ kind: 'ready', details: PARTIAL });

  it('says "not available" for each missing field, never blank or undefined', () => {
    expect(html).toContain('Star rating not available');
    expect(html).toContain('Photos not available');
    expect(html).not.toContain('Open in Maps');
    expect(html).not.toContain('tel:');
    expect(html).toContain('time not available');
    expect(html).toContain('Review score not available');
    expect(html).toContain('Review highlights not available');
    expect(html).toContain('Beds and board not available');
    expect(html).toContain('Cancellation terms not available');
    expect(html).toContain('Price n/a');
    expect(html).toContain('Price time not available.');
    const na = html.match(/Not available/g) || [];
    expect(na.length).toBe(3); // address, phone, amenities
    expect(html).not.toMatch(/undefined|>null<|NaN/);
  });
});

describe('HotelDetailsDialog loading and errors', () => {
  it('shows a skeleton with the name while loading', () => {
    const html = render({ kind: 'loading' }, 'Sea Breeze');
    expect(html).toContain('Sea Breeze');
    expect(html).toContain('class="hd-skel"');
    expect(html).toContain('aria-busy="true"');
  });

  it('shows the error with a retry button', () => {
    const html = render({ kind: 'error', message: 'This hotel isn’t in this plan.' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('This hotel isn’t in this plan.');
    expect(html).toContain('Try again');
  });

  it('asks to search again when the search expired', () => {
    const html = render({ kind: 'error', message: 'expired', expired: true });
    expect(html).toContain('Please search again');
    expect(html).not.toContain('Try again');
  });
});

describe('telHref', () => {
  it('keeps digits and a leading plus only', () => {
    expect(telHref('+91 (832) 123-4567')).toBe('tel:+918321234567');
  });
});

describe('getHotelDetails', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('asks for the hotel with where it is shown, and passes search_expired on', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(FULL), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'This hotel search has expired. Please search again.', code: 'search_expired' }), { status: 410 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    const { getHotelDetails, detailsUrl } = await import('../../services/hotels');
    expect(detailsUrl('1197806', { trip: 'abc_DEF-12' })).toBe('/api/hotels/1197806/details?trip=abc_DEF-12');
    expect((await getHotelDetails('1197806', { plan: 'p1' })).name).toBe(FULL.name);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hotels/1197806/details?plan=p1');
    await expect(getHotelDetails('1197806', { token: 't' })).rejects.toMatchObject({ status: 410, code: 'search_expired' });
  });
});
