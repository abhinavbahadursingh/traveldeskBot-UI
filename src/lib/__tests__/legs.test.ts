import { describe, expect, it } from 'vitest';
import { fareBadge, isSplit, pairView } from '../legs';
import type { BookingRow } from '../../services/bookings';

const row = (over: Partial<BookingRow>): BookingRow => ({
  id: 1, created_at: null, slack_user: 'U1', request: 'DEL to BOM 12 Dec back 15th', status: 'confirmed',
  booking_ref: null, pnr: null, price: 3000, currency: 'INR', details: '{}', request_key: null, approver: null,
  approval_ts: null, payment_status: null, manager_message_ts: null, manager_channel: null, provider: null,
  charged_amount: null, pay_url: null, declined_booking_ref: null, pay_started_at: null, pay_expires_at: null,
  pay_reminded_at: null, pay_approvers: null, slack_thread_ts: null, ...over,
});

// The outbound row as the bot leaves it once it books the first ticket (slack.app.run_booking).
const outbound = (status: string, extra: Record<string, unknown> = {}) => row({
  id: 10, status, leg: 'outbound', pnr: status === 'completed' ? 'PNR1' : null,
  details: JSON.stringify({ fare_kind: 'split', summary: '6E DEL→BOM 12 Dec 08:00', return_leg: { summary: '6E BOM→DEL 15 Dec 19:00', price: 3500 }, ...extra }),
});
const back = (status: string, extra: Record<string, unknown> = {}) => row({
  id: 11, status, leg: 'return', pair_id: 10, price: 3500, pnr: status === 'completed' ? 'PNR2' : null,
  details: JSON.stringify({ summary: '6E BOM→DEL 15 Dec 19:00', ...extra }),
});

describe('fare badge', () => {
  it('says which kind of fare a round-trip card is', () => {
    expect(fareBadge({ fare_kind: 'round_trip' })).toMatchObject({ label: 'Round-trip fare', saving: null });
    expect(fareBadge({ fare_kind: 'split', saving: 1850 })).toMatchObject({ label: '2 separate tickets', saving: 1850 });
    expect(fareBadge({ fare_kind: 'split', saving: 1850 })!.note).toMatch(/separately/);
    expect(fareBadge({ fare_kind: null })).toBeNull();
  });
});

describe('two separate tickets', () => {
  it('knows a split booking, before and after the bot starts it', () => {
    expect(isSplit(row({ details: JSON.stringify({ legs: [{}, {}] }) }))).toBe(true);
    expect(isSplit(row({ leg: 'outbound' }))).toBe(true);
    expect(isSplit(row({ details: JSON.stringify({ fare_kind: 'round_trip' }) }))).toBe(false);
  });

  it('waits for the return until the outbound is ticketed', () => {
    const p = pairView(outbound('booking_in_progress'), null);
    expect(p.legs.map((l) => l.state)).toEqual(['booking', 'waiting']);
    expect(p.legs[1]).toMatchObject({ id: null, summary: '6E BOM→DEL 15 Dec 19:00', price: 3500 });
    expect(p.keepPolling).toBe(true);
    // Ticketed, return row not made yet: keep following.
    expect(pairView(outbound('completed'), null).keepPolling).toBe(true);
  });

  it('shows both tickets with their own PNR', () => {
    const p = pairView(outbound('completed'), back('completed'));
    expect(p.title).toBe('Both tickets issued');
    expect(p.legs.map((l) => l.pnr)).toEqual(['PNR1', 'PNR2']);
    expect(p.total).toBe(6500);
    expect(p.keepPolling).toBe(false);
  });

  it('partial failure: outbound booked, return not → the traveller decides', () => {
    const p = pairView(outbound('completed'), back('failed', { message: 'Fare sold out' }));
    expect(p.returnFailed).toBe(true);
    expect(p.ok).toBe(false);
    expect(p.title).toBe('Return flight not booked');
    expect(p.text).toContain('PNR PNR1');
    expect(p.legs[1]).toMatchObject({ state: 'failed', detail: 'Fare sold out' });
    expect(p.keepPolling).toBe(false);
  });

  it('dry run: the simulated return failure is the same decision', () => {
    const p = pairView(outbound('picked', { _outbound_status: { pnr: 'DRYRUN' } }), back('failed'));
    expect(p.returnFailed).toBe(true);
    expect(p.text).toMatch(/^Dry run/);
    expect(p.legs[0].pnr).toBe('DRYRUN');
  });

  it('after the choice: retrying follows the return again; cancel says it is not cancelled yet', () => {
    expect(pairView(outbound('completed'), back('web_confirmed')).keepPolling).toBe(true);
    const c = pairView(outbound('completed'), back('cancelled'));
    expect(c.returnFailed).toBe(false);
    expect(c.text).toMatch(/not cancelled yet/);
  });

  it('a failed outbound never starts the return', () => {
    const p = pairView(outbound('failed'), null);
    expect(p.legs[1].label).toBe('Not started');
    expect(p.keepPolling).toBe(false);
  });
});
