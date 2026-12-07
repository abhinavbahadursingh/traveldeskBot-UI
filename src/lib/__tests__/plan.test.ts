import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanError, STREAM_STALE_MS, bookPlan, readPlan, refinePlan, startPlan, streamPlan, understandTrip, type StreamEvent } from '../../services/plan';
import { bookRequest, budgetUse, dateRange, dayTab, duration, packingTip, refineChips, shortRange, sky, tripLine } from '../planView';

// The backend's plan shape (traveldesk-bot plan/shape.py).
const SAMPLE = {
  tripId: 't1',
  status: 'planned',
  owner: true,
  facts: [{ key: 'destination', label: 'Goa', said: true }, { key: 'flights', label: 'Nonstop flights', said: false }],
  question: null,
  trip: { from: 'Mumbai', to: 'Goa', start: '2027-01-16', end: '2027-01-18', pax: 2, nights: 2 },
  days: [
    { date: '2027-01-16', items: [{ time: '08:05', type: 'flight', title: 'Fly Mumbai → Goa', sub: 'IndiGo', lat: 15.38, lng: 73.83 }] },
    { date: '2027-01-17', items: [{ time: '09:30', type: 'stay', title: 'Check out', sub: '', lat: null, lng: null }] },
  ],
  flights: {
    chosen: { id: 'a', name: 'IndiGo · Nonstop', sub: 'Out 08:05 → 09:20', price: 14800, currency: 'INR', bags: 'Cabin bag only', fareRules: 'Non-refundable', twoTickets: false },
    alternatives: [{ id: 'b', name: 'Akasa · Nonstop', sub: 'Out 06:10', price: 11600 }],
  },
  stay: { name: 'Casa Saligao', sub: 'Candolim', price: 15400, nights: 2, stars: 4, rating: 4.6, photoUrl: null, rateHeldUntil: '2027-01-10T18:00' },
  weather: [{ date: '2027-01-16', hi: 31, lo: 20, code: 0 }],
  weatherNote: null,
  places: [{ name: 'Fort Aguada', sub: 'Fort', photoUrl: 'https://x/y.jpg', lat: 15.49, lng: 73.77, inPlan: true }],
  tips: ['Carry cash'],
  total: 30200,
  budget: 40000,
  hold: { heldUntil: '2027-01-10T18:00', watching: true },
  priceDrop: { flightId: 'c', price: 12000, was: 14800 },
  booking: null,
  errors: [{ step: 'destination', message: 'No forecast yet.' }],
  reply: 'Here’s your Goa plan.',
  refines: [],
};

describe('readPlan', () => {
  it('reads the backend plan shape', () => {
    const p = readPlan(SAMPLE);
    expect(p.trip).toEqual({ id: 't1', origin: 'Mumbai', destination: 'Goa', start: '2027-01-16', end: '2027-01-18', travellers: 2, nights: 2 });
    expect(p.flights.map((f) => f.id)).toEqual(['a', 'b']); // chosen first
    expect(p.flights[0]).toMatchObject({ price: 14800, bags: 'Cabin bag only' });
    expect(p.stay).toMatchObject({ name: 'Casa Saligao', stars: 4, rateHeldUntil: '2027-01-10T18:00' });
    expect(p.places[0]).toMatchObject({ photo: 'https://x/y.jpg', inPlan: true });
    expect(p.hold).toEqual({ heldUntil: '2027-01-10T18:00', watching: true });
    expect(p.priceDrop).toEqual({ flightId: 'c', price: 12000, was: 14800 });
    expect(p.errors).toEqual([{ step: 'destination', message: 'No forecast yet.' }]);
    expect(p.facts[1]).toEqual({ key: 'flights', label: 'Nonstop flights', said: false });
  });

  it('keeps missing data empty instead of inventing it', () => {
    const p = readPlan({});
    expect(p).toMatchObject({ total: null, budget: null, stay: null, flights: [], days: [], weather: [], hold: null, booking: null });
    expect(p.trip.travellers).toBeNull();
  });

  it('reads the v2 fields: heads-up, cost table, checks, item kind and minutes, day backup', () => {
    const p = readPlan({
      ...SAMPLE,
      days: [{ date: '2027-01-17', backup: 'Museum of Goa', items: [{ time: '10:00', type: 'place', kind: 'sight', minutes: 90, title: 'Fort Aguada', sub: '', lat: 15.49, lng: 73.77 }] }],
      headsUp: ['Assumed: Round trip. Please confirm or tell me what to change.'],
      costs: {
        lines: [
          { item: 'Flights', perPerson: 7400, total: 14800, source: 'LetsFG live fare', estimate: false, note: '' },
          { item: 'Food', perPerson: 3000, total: 6000, source: 'Numbeo Goa + Jaipur', estimate: true, note: '1,500/day' },
        ],
        total: 20800, perPerson: 10400, compared: 20800, covers: 'all', budget: 40000, overBy: 0, fixes: [],
      },
      checks: [{ id: 'budget', group: 'hard', label: 'Total within budget', ok: true, detail: '' }, { id: 'needs', group: 'hard', label: 'Diet', ok: null, detail: '' }],
    });
    expect(p.days[0]).toMatchObject({ backup: 'Museum of Goa' });
    expect(p.days[0].items[0]).toMatchObject({ kind: 'sight', minutes: 90 });
    expect(p.headsUp).toHaveLength(1);
    expect(p.costs?.lines.map((l) => l.estimate)).toEqual([false, true]);
    expect(p.costs).toMatchObject({ total: 20800, perPerson: 10400, overBy: 0, fixes: [] });
    expect(p.checks.map((c) => c.ok)).toEqual([true, null]);
  });

  it('older plans have no cost table, heads-up or checks', () => {
    const p = readPlan(SAMPLE);
    expect(p).toMatchObject({ costs: null, headsUp: [], checks: [] });
    expect(p.days[0].items[0]).toMatchObject({ kind: '', minutes: null });
  });

  it('reads further questions asked in the same turn', () => {
    const first = { text: 'From where?', options: ['Delhi'] };
    expect(readPlan({ question: first, questions: [first, { text: 'When?', options: [] }] }).question)
      .toEqual({ text: 'From where?', options: ['Delhi'], more: ['When?'] });
  });

  it('reads a question', () => {
    expect(readPlan({ question: { text: 'Back when?', options: ['Afternoon', 'Evening', 'Night', 'Late'] } }).question)
      .toEqual({ text: 'Back when?', options: ['Afternoon', 'Evening', 'Night'] });
  });

  it('reads booking progress', () => {
    const p = readPlan({ booking: { flight: { status: 'awaiting_payment', message: 'Waiting for approval', payUrl: 'https://pay' }, stay: { status: 'queued', message: 'After the flight' } } });
    expect(p.booking?.flight).toMatchObject({ status: 'awaiting_payment', payUrl: 'https://pay' });
    expect(p.booking?.stay?.status).toBe('queued');
  });
});

describe('planView', () => {
  const p = readPlan(SAMPLE);
  it('labels days and ranges', () => {
    expect(dayTab('2027-01-16', 0)).toBe('Sat 16');
    expect(dayTab('', 2)).toBe('Day 3');
    expect(dateRange('2027-01-16', '2027-01-18')).toBe('Sat 16 – Mon 18 Jan');
    expect(dateRange('2027-01-30', '2027-02-01')).toBe('Sat 30 Jan – Mon 1 Feb');
    expect(shortRange('2027-01-16', '2027-01-18')).toBe('16–18 Jan');
    expect(tripLine(p)).toBe('Sat 16 – Mon 18 Jan · 2 travellers · 2 nights');
  });

  it('works out the budget', () => {
    expect(budgetUse(34000, 40000)).toEqual({ pct: 85, left: 6000 });
    expect(budgetUse(44000, 40000)).toEqual({ pct: 100, left: -4000 });
    expect(budgetUse(34000, null)).toBeNull();
  });

  it('maps weather codes and gives a packing tip from the forecast', () => {
    expect([0, 3, 61, 73, 95].map(sky)).toEqual(['sun', 'cloud', 'rain', 'snow', 'storm']);
    expect(packingTip([{ date: 'a', hi: 32, lo: 21, code: 0 }])).toMatch(/sunscreen/);
    expect(packingTip([{ date: 'a', hi: 25, lo: 18, code: 63 }])).toMatch(/umbrella/);
    expect(packingTip([])).toBe('');
  });

  it('hands the flight to Book a trip when passenger details are missing', () => {
    expect(bookRequest(p)).toBe('Mumbai to Goa, on 16 Jan 2027, back 18 Jan 2027, for 2 people');
  });

  it('uses the planner’s refine chips, else the standard three', () => {
    expect(refineChips(p)).toEqual(['Cheaper flight', 'Stay on the beach', 'Add activity']);
    expect(refineChips({ ...p, refines: ['Add a day'] })).toEqual(['Add a day']);
  });
});

function sse(chunks: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(enc.encode(x))); c.close(); } });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

describe('the planner API', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts a trip and returns its id', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ tripId: 't9' }), { status: 202 }));
    vi.stubGlobal('fetch', f);
    expect(await startPlan('3 days in Goa')).toBe('t9');
    expect(f).toHaveBeenCalledWith('/api/plan', expect.objectContaining({ method: 'POST', body: JSON.stringify({ text: '3 days in Goa' }) }));
  });

  it('sends a package by slug, not as text, to the read and the start', async () => {
    const f = vi.fn(async (u: string) => new Response(JSON.stringify(u.endsWith('/understand') ? { heard: {}, said: [] } : { tripId: 't9' }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    await startPlan('From Pune in March', 'shirdi-sai-baba');
    await understandTrip('From Pune in March', undefined, 'shirdi-sai-baba');
    const body = { text: 'From Pune in March', package_slug: 'shirdi-sai-baba' };
    expect(f).toHaveBeenCalledWith('/api/plan', expect.objectContaining({ body: JSON.stringify(body) }));
    expect(f).toHaveBeenCalledWith('/api/plan/understand', expect.objectContaining({ body: JSON.stringify(body) }));
  });

  it('streams each step, split across chunks, and resumes after the last id', async () => {
    const plan = JSON.stringify(SAMPLE);
    const f = vi.fn(async () => sse([
      'retry: 3000\n\nid: 4\nevent: understood\ndata: {"facts":[],"steps":["flights"]}\n\n',
      'id: 5\nevent: flights\ndata: {"flights":{}}\n\nid: 6\nevent: st',
      'ays\ndata: {"error":"No hotels"}\n\n',
      'id: 7\nevent: plan\ndata: ' + plan.slice(0, 40),
      plan.slice(40) + '\n\n: keep-alive\n\n',
    ]));
    vi.stubGlobal('fetch', f);
    const seen: StreamEvent[] = [];
    const last = await streamPlan('t1', (e) => seen.push(e), { after: 3 });
    expect(seen.map((e) => e.event)).toEqual(['understood', 'flights', 'stays', 'plan']);
    expect(seen[2].data.error).toBe('No hotels');
    expect(readPlan(seen[3].data).total).toBe(30200);
    expect(last).toBe(7);
    expect(f).toHaveBeenCalledWith('/api/plan/t1/stream?after=3', expect.anything());
  });

  it('gives up a stream that goes silent, as a network error the page reconnects from', async () => {
    vi.useFakeTimers();
    try {
      // One event, then the connection hangs open with nothing more (not even a keep-alive).
      vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => new Response(new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('id: 2\nevent: understood\ndata: {}\n\n'));
          init.signal?.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')));
        },
      }))));
      const seen: string[] = [];
      const done = streamPlan('t1', (e) => seen.push(e.event)).catch((e) => e);
      await vi.advanceTimersByTimeAsync(STREAM_STALE_MS + 10);
      const e = await done;
      expect(seen).toEqual(['understood']);
      expect(e).toBeInstanceOf(PlanError);
      expect(e.status).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a stop from the page is not mistaken for a dead stream', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => new Response(new ReadableStream({
      start(c) { init.signal?.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError'))); },
    }))));
    const ctl = new AbortController();
    const done = streamPlan('t1', () => undefined, { signal: ctl.signal }).catch((e) => e);
    ctl.abort();
    expect((await done).name).toBe('AbortError');
  });

  it('says what the planner said when it refuses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"Trip not found."}', { status: 404 })));
    await expect(refinePlan('t1', 'cheaper')).rejects.toThrow('Trip not found.');
  });

  it('passes the passenger form on when booking needs details', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Passenger details are needed.', needs: { fields: ['dob'] } }), { status: 409 })));
    const e = await bookPlan('t1').catch((x) => x);
    expect(e).toBeInstanceOf(PlanError);
    expect(e.status).toBe(409);
    expect(e.needs).toEqual({ fields: ['dob'] });
  });

  it('sends the text to refine', async () => {
    const f = vi.fn(async () => new Response('{"tripId":"t1","run":2}', { status: 202 }));
    vi.stubGlobal('fetch', f);
    await refinePlan('t1', 'Cheaper flight');
    expect(f).toHaveBeenCalledWith('/api/plan/t1/refine', expect.objectContaining({ method: 'POST', body: JSON.stringify({ text: 'Cheaper flight' }) }));
  });
});

describe('duration', () => {
  it('reads minutes as hours', () => {
    expect([duration(90), duration(60), duration(45), duration(null)]).toEqual(['1 h 30', '1 h', '45 min', '']);
  });
});

describe('a locked plan', () => {
  it('reads the cart, what a change couldn’t do and the traveller’s kept changes', () => {
    const p = readPlan({
      ...SAMPLE,
      status: 'locked',
      notDone: 'Dudhsagar Falls isn’t in the places found.',
      layoutRequests: ['Dinner at 20:30 on day 1', ''],
      cart: {
        items: [
          { id: 'flight', kind: 'flight', title: 'Mumbai → Goa · IndiGo', sub: '1 traveller', price: 11600, required: true, included: true, note: 'Booked first.' },
          { id: 'stay', kind: 'stay', title: 'Casa', sub: '2 nights', price: 15400, required: false, included: false, note: '' },
          { id: '', title: 'nameless' },
        ],
        total: 11600,
        lockedAt: '2027-01-10T10:00:00',
        notInCart: 'Food is paid during the trip.',
      },
    });
    expect(p.status).toBe('locked');
    expect(p.cart?.items.map((i) => [i.id, i.included, i.required])).toEqual([['flight', true, true], ['stay', false, false]]);
    expect(p.cart?.total).toBe(11600);
    expect(p.notDone).toMatch(/Dudhsagar/);
    expect(p.layoutRequests).toEqual(['Dinner at 20:30 on day 1']);
    expect(readPlan(SAMPLE).cart).toBeNull();
  });
});
