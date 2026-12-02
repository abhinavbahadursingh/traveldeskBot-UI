// What the round-trip parts of /book render, as HTML (react-dom/server: no browser needed).
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { FlightCard } from '../../../services/book';
import type { BookingRow } from '../../../services/bookings';
import { EMPTY_TRIP } from '../../../lib/trip';
import { pairView } from '../../../lib/legs';
import { FlightOption } from '../FlightOption';
import { TripControls } from '../TripControls';
import { TwoTickets } from '../TwoTickets';

const seg = { airline: '6E', flight_no: null, departure: null, arrival: null, duration_seconds: null };
const card = (over: Partial<FlightCard> = {}): FlightCard => ({
  id: 'RT1', tag: null, tone: null, airline: 'IndiGo · Nonstop', airline_name: 'IndiGo', airline_code: '6E', stops: 0,
  stop_airports: [], duration_seconds: 7800, segments: [], origin: 'DEL', destination: 'BOM', depart_at: '2026-12-12T08:00',
  dep: '08:00', arr: '10:10', arr_day_offset: 0, duration: '2h 10m', bags: 'Checked bag included', fare_rules: 'Free changes',
  fare_family: null, seller: null, cabin: 'economy', price: 12400, currency: 'INR',
  return_leg: {
    origin: 'BOM', destination: 'DEL', depart_at: '2026-12-15T19:00', dep: '19:00', arr: '21:15', arr_day_offset: 0,
    stops: 1, stop_airports: ['AMD'], duration: '2h 15m', airline_name: 'Air India', airline_code: 'AI',
    segments: [{ ...seg, origin: 'BOM', destination: 'DEL' }],
  },
  fare_kind: 'round_trip',
  ...over,
});
const html = (el: JSX.Element) => renderToStaticMarkup(el).replace(/<!-- -->/g, '');
const option = (o: FlightCard) => html(<FlightOption o={o} tag={null} on={false} focusable onPick={() => undefined} />);

describe('round-trip card', () => {
  it('shows both legs: day, airline, times, duration and stops', () => {
    const h = option(card());
    expect(h).toContain('Out</b><span>Sat 12 Dec · IndiGo');
    expect(h).toContain('Return</b><span>Tue 15 Dec · Air India');
    expect(h).toMatch(/<b>08:00<\/b>.*2h 10m.*Nonstop.*<b>10:10<\/b>/);
    expect(h).toMatch(/<b>19:00<\/b>.*2h 15m.*1 stop · AMD.*<b>21:15<\/b>/);
    expect(h).toContain('Round-trip fare');
    expect(h).toContain('aria-label="IndiGo, 08:00 to 10:10, Nonstop, return Air India 19:00 to 21:15, 1 stop,');
  });

  it('two separate tickets: badge, saving, both prices and the note', () => {
    const h = option(card({ id: 'split-1', fare_kind: 'split', saving: 1850, price: 10550, leg_prices: [5000, 5550] }));
    expect(h).toContain('2 separate tickets');
    expect(h).toContain('Saves ₹1,850');
    expect(h).toContain('₹5,000 + ₹5,550, both ways');
    expect(h).toContain('Booked separately');
  });

  it('self-transfer gets a warning', () => {
    const h = option(card({ separate_tickets: true }));
    expect(h).toContain('class="bk-warn"');
    expect(h).toContain('check in again at the connection');
    expect(option(card())).not.toContain('bk-warn');
  });

  it('one way keeps the single-flight layout', () => {
    const h = option(card({ return_leg: null, fare_kind: null }));
    expect(h).not.toContain('bk-legs2');
    expect(h).not.toContain('Round-trip fare');
  });
});

describe('trip options', () => {
  const round = { ...EMPTY_TRIP, chosen: true, type: 'round_trip' as const, depart: '2026-12-12', retDays: 3 };
  it('round trip: the return picker starts at the departure; the chip shows pressed', () => {
    const h = html(<TripControls trip={round} onTrip={() => undefined} />);
    expect(h).toContain('min="2026-12-12" value="2026-12-15"'); // the return's picker: from the departure, filled by the chip
    expect(h).toContain('aria-pressed="true" aria-label="Return 3 days after departure"');
    expect(h).toContain('Back Tue 15 Dec · 3 nights');
  });
  it('one way hides the return fields', () => {
    expect(html(<TripControls trip={{ ...round, type: 'one_way' }} onTrip={() => undefined} />)).not.toContain('Return time');
  });
});

describe('two tickets after Confirm', () => {
  const row = (over: Partial<BookingRow>) => ({ id: 10, created_at: null, slack_user: 'U1', request: 'r', status: 'completed', booking_ref: null, pnr: null, price: 5000, currency: 'INR', details: '{}', request_key: null, approver: null, approval_ts: null, payment_status: null, manager_message_ts: null, manager_channel: null, provider: null, charged_amount: null, pay_url: null, declined_booking_ref: null, pay_started_at: null, pay_expires_at: null, pay_reminded_at: null, pay_approvers: null, slack_thread_ts: null, ...over }) as BookingRow;
  const out = row({ leg: 'outbound', pnr: 'PNR1', details: JSON.stringify({ summary: 'Outbound flight', return_leg: { summary: 'Return flight' } }) });

  it('partial failure: outbound booked with its PNR, the return not, and the three choices', () => {
    const pair = pairView(out, row({ id: 11, leg: 'return', status: 'failed', pnr: null, price: 5550, details: JSON.stringify({ summary: 'Return flight', message: 'Fare sold out' }) }));
    const h = html(<TwoTickets pair={pair} busy={false} note={null} error={null} onAction={() => undefined} />);
    expect(h).toContain('Return flight not booked');
    expect(h).toContain('PNR <b>PNR1</b>');
    expect(h).toContain('Fare sold out');
    expect(h).toContain('Retry return');
    expect(h).toContain('Find another return flight');
    expect(h).toContain('Cancel outbound (alerts ops)');
    expect(h).toContain('Total for both');
  });

  it('both issued: each leg with its own PNR, no choices', () => {
    const pair = pairView(out, row({ id: 11, leg: 'return', status: 'completed', pnr: 'PNR2', details: JSON.stringify({ summary: 'Return flight' }) }));
    const h = html(<TwoTickets pair={pair} busy={false} note={null} error={null} onAction={() => undefined} />);
    expect(h).toContain('Both tickets issued');
    expect(h).toContain('PNR <b>PNR1</b>');
    expect(h).toContain('PNR <b>PNR2</b>');
    expect(h).not.toContain('Retry return');
  });
});
