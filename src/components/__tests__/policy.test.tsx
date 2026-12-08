// Travel policy on the page: the badge's states, the "In policy only" toggle, the reason dialog,
// the admin form's validation, the report CSV, and what the services send and read.
// Rendered as HTML (react-dom/server): no browser needed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { PolicyBadge } from '../PolicyBadge';
import { PolicyReasonDialog } from '../PolicyReasonDialog';
import { ResultsPanel } from '../../pages/book/ResultsPanel';
import { PolicyForm } from '../../pages/policy/PolicyForm';
import {
  inPolicyOnly, parseAmount, policyGate, policyReasons, policyRefusal, readPolicy, reasonProblem, reportCsv, splitNames,
  strictest, validatePolicy, type PolicyDoc, type PolicyEvaluation, type PolicyReport,
} from '../../lib/policy';
import type { FlightCard, FlightSearch } from '../../services/book';
import { ApiError, bookHere } from '../../services/book';
import { PlanError, bookPlan, readPlan } from '../../services/plan';

const html = (el: ReactElement) => renderToStaticMarkup(el);

const ev = (over: Partial<PolicyEvaluation> = {}): PolicyEvaluation => ({
  status: 'in', violations: [], unchecked: [], preferred: false, policy_id: 1, version: 3, mode: 'require_reason', ...over,
});
const OUT = ev({
  status: 'out',
  violations: [
    { rule: 'max_fare', message: 'Fare ₹14,200 > ₹10,000 cap', actual: 14200, limit: 10000 },
    { rule: 'allowed_cabins', message: 'Business class not allowed', actual: 'business', limit: ['economy'] },
  ],
});
const UNKNOWN = ev({ status: 'unknown', unchecked: [{ rule: 'max_fare', message: 'Can’t check: currency' }] });

afterEach(() => vi.unstubAllGlobals());

describe('PolicyBadge', () => {
  it('shows nothing when no policy applies', () => {
    expect(html(<PolicyBadge policy={null} />)).toBe('');
  });
  it('is green "In policy"', () => {
    const h = html(<PolicyBadge policy={ev()} />);
    expect(h).toContain('pb-in');
    expect(h).toContain('In policy');
    expect(h).not.toContain('Preferred');
  });
  it('is red "Out of policy" with its reasons behind a toggle', () => {
    const h = html(<PolicyBadge policy={OUT} />);
    expect(h).toContain('pb-out');
    expect(h).toContain('Out of policy');
    expect(h).toContain('aria-expanded="false"');
    expect(h).toContain('<span class="pb-count">2</span>');
    expect(h).not.toContain('Fare ₹14,200'); // the list opens on click
  });
  it('puts the reasons in the label when compact', () => {
    const h = html(<PolicyBadge policy={OUT} compact />);
    expect(h).toContain('aria-label="Out of policy: Fare ₹14,200 &gt; ₹10,000 cap; Business class not allowed"');
    expect(h).not.toContain('<button');
  });
  it('is grey "Can’t check" for unknown, listing what couldn’t be checked', () => {
    const h = html(<PolicyBadge policy={UNKNOWN} compact />);
    expect(h).toContain('pb-unknown');
    expect(h).toContain('Can’t check');
    expect(h).toContain('Can’t check: currency');
  });
  it('adds a small Preferred tag', () => {
    expect(html(<PolicyBadge policy={ev({ preferred: true })} />)).toContain('pb-pref');
  });
});

const card = (id: string, price: number, policy: PolicyEvaluation | null): FlightCard => ({
  id, tag: null, tone: null, airline: 'IndiGo', airline_name: 'Airline ' + id, origin: 'DEL', destination: 'BOM',
  depart_at: '2026-12-12T08:00', dep: '08:00', arr: '10:10', arr_day_offset: 0, duration: '2h 10m', bags: '', fare_rules: '',
  fare_family: null, seller: null, cabin: 'economy', price, currency: 'INR', stops: 0, policy,
});
const search = (policy: boolean): FlightSearch => ({
  id: 's1', status: 'ok', message: '', text: 'DEL to BOM', route: { origin: 'DEL', destination: 'BOM', date_from: '2026-12-12' },
  started: 0, finished: 1, max_price: null, currency: 'INR',
  picks: [card('A', 14200, OUT), card('B', 8000, ev()), card('C', 9000, UNKNOWN)],
  all: [card('A', 14200, OUT), card('B', 8000, ev()), card('C', 9000, UNKNOWN)],
  policy: policy ? { mode: 'require_reason', version: 3, policy_id: 1, min_reason: 10 } : null,
});
const panel = (s: FlightSearch, policyOnly: boolean) => html(
  <ResultsPanel search={s} error={null} pick={null} onPick={() => undefined} locked={false} left={600}
    mode="best" onMode={() => undefined} policyOnly={policyOnly} onPolicyOnly={() => undefined} />,
);

describe('"In policy only" on /book', () => {
  it('keeps only in-policy cards, and every card with no policy', () => {
    const cards = [card('A', 1, OUT), card('B', 1, ev()), card('C', 1, UNKNOWN), card('D', 1, null)];
    expect(inPolicyOnly(cards, true).map((c) => c.id)).toEqual(['B', 'D']);
    expect(inPolicyOnly(cards, false)).toHaveLength(4);
  });
  it('shows the toggle and badges when a policy applies', () => {
    const h = panel(search(true), false);
    expect(h).toContain('In policy only');
    expect(h).toContain('Airline A');
    expect(h).toContain('Out of policy');
  });
  it('hides out-of-policy and unchecked flights when on', () => {
    const h = panel(search(true), true);
    expect(h).toContain('Airline B');
    expect(h).not.toContain('Airline A');
    expect(h).not.toContain('Airline C');
  });
  it('has no toggle, and filters nothing, without a policy', () => {
    const h = panel(search(false), true);
    expect(h).not.toContain('In policy only');
    expect(h).toContain('Airline A');
  });
  it('says so when nothing is in policy', () => {
    const s = search(true);
    s.picks = s.all = [card('A', 14200, OUT)];
    expect(panel(s, true)).toContain('No flight in this search is inside the travel policy');
  });
});

describe('the reason dialog', () => {
  const dialog = (kind: 'reason' | 'warn') => html(
    <PolicyReasonDialog kind={kind} items={[{ label: 'Flight', policy: OUT }, { label: 'Stay', policy: ev() }]}
      onSubmit={() => undefined} onCancel={() => undefined} />,
  );
  it('lists what is out and asks for a reason', () => {
    const h = dialog('reason');
    expect(h).toContain('role="dialog"');
    expect(h).toContain('Fare ₹14,200 &gt; ₹10,000 cap');
    expect(h).toContain('<textarea');
    expect(h).toContain('At least 10 characters');
    expect(h).toContain('Book with this reason');
    expect(h).not.toContain('<b>Stay</b>'); // in policy: not listed
  });
  it('in warn mode asks only for a confirmation', () => {
    const h = dialog('warn');
    expect(h).not.toContain('<textarea');
    expect(h).toContain('Book anyway');
  });
  it('needs at least 10 characters', () => {
    expect(reasonProblem('too short')).toMatch(/at least 10/);
    expect(reasonProblem('  a      b        ')).toMatch(/at least 10/); // spaces don't count: 'a b'
    expect(reasonProblem('Client meeting moved')).toBeNull();
    expect(reasonProblem('x'.repeat(501))).toMatch(/under 500/);
  });
  it('is shown for the right modes', () => {
    expect(policyGate(null)).toBe('none');
    expect(policyGate(ev())).toBe('none');
    expect(policyGate(OUT)).toBe('reason');
    expect(policyGate({ ...OUT, mode: 'warn' })).toBe('warn');
    expect(policyGate({ ...OUT, mode: 'block' })).toBe('blocked');
    expect(policyGate({ ...OUT, mode: 'off' })).toBe('none');
    expect(policyGate({ ...UNKNOWN, mode: 'block' })).toBe('warn'); // never blocked, never silently in
    expect(strictest('none', 'warn', 'reason')).toBe('reason');
    expect(strictest()).toBe('none');
    expect(policyReasons(UNKNOWN)).toEqual(['Can’t check: currency']);
  });
});

const doc = (): PolicyDoc => ({
  name: 'Travel policy', mode: 'require_reason',
  settings: { short_haul_km: 1000, city_tiers: { mumbai: 1 } },
  rules: {
    default: {
      flight: {
        allowed_cabins: ['economy'], max_fare_inr: 10000, max_fare_by_band: { domestic_short: null, domestic_long: null, international: null },
        min_advance_days: 7, max_stops: 1, max_duration_hours: null, refundable_required: false, preferred_airlines: ['6E'], blocked_airlines: [],
      },
      hotel: { max_per_night_inr: { tier1: 7000, tier2: 5000, tier3: 3500 }, max_stars: 4, free_cancellation_required: false, preferred_chains: [] },
    },
  },
});

describe('the admin form', () => {
  it('accepts the defaults', () => {
    expect(validatePolicy(doc())).toEqual({});
  });
  it('flags each bad field by its path', () => {
    const d = doc();
    d.mode = 'sometimes' as PolicyDoc['mode'];
    d.settings.short_haul_km = 50;
    d.settings.city_tiers.goa = 4;
    d.rules.default.flight!.max_fare_inr = NaN; // "12k"
    d.rules.default.flight!.max_stops = 1.5;
    d.rules.default.flight!.blocked_airlines = ['6e'];
    d.rules.default.hotel!.max_per_night_inr.tier1 = -1;
    d.rules['Senior Staff'] = {};
    const e = validatePolicy(d);
    expect(Object.keys(e).sort()).toEqual([
      'mode',
      'rules.Senior Staff',
      'rules.default.flight.blocked_airlines',
      'rules.default.flight.max_fare_inr',
      'rules.default.flight.max_stops',
      'rules.default.hotel.max_per_night_inr.tier1',
      'settings.city_tiers.goa',
      'settings.short_haul_km',
    ]);
    expect(e['rules.default.flight.blocked_airlines']).toContain('both preferred and blocked');
  });
  it('needs the default grade', () => {
    const d = doc();
    d.rules = { senior: d.rules.default };
    expect(validatePolicy(d).rules).toMatch(/default/);
  });
  it('reads amounts and names as typed', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('₹12,000')).toBe(12000);
    expect(parseAmount('12k')).toBeNaN();
    expect(splitNames('IndiGo, AI\nAI ,')).toEqual(['IndiGo', 'AI']);
  });
  it('shows the errors next to their fields', () => {
    const h = html(
      <PolicyForm doc={doc()} defaults={doc()} grade="default" onGrade={() => undefined} onChange={() => undefined}
        errors={{ 'rules.default.flight.max_fare_inr': 'Enter an amount in rupees above 0, or leave it empty.' }} />,
    );
    expect(h).toContain('aria-invalid="true"');
    expect(h).toContain('role="alert">Enter an amount in rupees above 0');
    expect(h).toContain('Max fare per one-way');
    expect(h).toContain('Tier 1');
  });
  it('is read-only for an old version', () => {
    const h = html(<PolicyForm doc={doc()} defaults={doc()} grade="default" onGrade={() => undefined} errors={{}} />);
    expect(h).toContain('<fieldset disabled=""');
    expect(h).not.toContain('Add grade');
  });
});

describe('the report CSV', () => {
  const report: PolicyReport = {
    from: '2026-11', to: '2026-12', total_count: 1, total_excess_inr: 4200,
    rows: [{
      user: 'U1', name: 'Asha Rao', month: '2026-12', count: 1, excess_inr: 4200,
      bookings: [{
        id: 1, kind: 'flight', user: 'U1', status: 'out', version: 3, mode: 'require_reason', excess_inr: 4200,
        violations: [OUT.violations[0]], reason: '=Client, "urgent"', summary: 'IndiGo DEL → BOM', created_at: '2026-12-02T10:00:00+00:00',
      }],
    }],
  };
  it('has one line per booking, quoted, with formulas defused', () => {
    const [head, line] = reportCsv(report).trim().split('\n');
    expect(head).toContain('Over the cap (INR)');
    expect(line).toContain('2026-12,Asha Rao,U1');
    expect(line).toContain('Fare ₹14,200 > ₹10,000 cap');
    expect(line).toContain('"\'=Client, ""urgent"""');
    expect(line.endsWith(',4200')).toBe(true);
  });
  it('counts can’t-check bookings and lists the rules not checked', () => {
    const r: PolicyReport = {
      ...report, total_unchecked: 1,
      rows: [{ ...report.rows[0], unchecked_count: 1, bookings: [...report.rows[0].bookings, {
        ...report.rows[0].bookings[0], id: 2, status: 'unknown', violations: [], excess_inr: 0, reason: null,
        unchecked: [{ rule: 'max_fare', message: 'Can’t check: currency' }],
      }] }],
    };
    const lines = reportCsv(r).trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain(',Out of policy,');
    expect(lines[2]).toContain(',Can’t check,');
    expect(lines[2]).toContain('Can’t check: currency');
  });
});

describe('the services', () => {
  it('reads badges leniently', () => {
    expect(readPolicy({ status: 'maybe' })).toBeNull();
    expect(readPolicy({ status: 'out', violations: [{ message: 'x' }, 'junk'] })?.violations).toHaveLength(1);
  });
  it('sends the reason with a /book booking and reads the policy refusal', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false, status: 409, statusText: 'Conflict',
      json: async () => ({ error: 'Out of the travel policy: give a reason.', code: 'policy_reason_required', policy: OUT }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const e = await bookHere('U1', 's1', 'A', undefined, 'Client meeting moved').catch((x) => x);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).policy_reason).toBe('Client meeting moved');
    expect(e).toBeInstanceOf(ApiError);
    const r = policyRefusal(e)!;
    expect(r.code).toBe('policy_reason_required');
    expect(r.policy?.violations[0].message).toBe('Fare ₹14,200 > ₹10,000 cap');
    expect(policyRefusal(new Error('other'))).toBeNull();
  });
  it('sends the reason at planner checkout and reads a block', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false, status: 403, json: async () => ({ error: 'The stay is out of the travel policy.', code: 'policy_blocked', policy: OUT }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const e = await bookPlan('t1', 'Team offsite hotel').catch((x) => x);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ policy_reason: 'Team offsite hotel' });
    expect(e).toBeInstanceOf(PlanError);
    expect(policyRefusal(e)?.code).toBe('policy_blocked');
  });
  it('reads the plan’s badges and the out-of-policy best stay', () => {
    const p = readPlan({
      flights: { chosen: { id: 'A', name: 'IndiGo', policy: ev() }, alternatives: [{ id: 'C', name: 'Vistara', policy: OUT }] },
      stay: { name: 'Casa', policy: ev({ preferred: true }) },
      stayAlternatives: [{ name: 'Palace', policy: OUT }],
      policy: { mode: 'warn', version: 2, policy_id: 4, min_reason: 10 },
    });
    expect(p.flights.map((f) => f.policy?.status)).toEqual(['in', 'out']);
    expect(p.stay?.policy?.preferred).toBe(true);
    expect(p.stayAlternatives.map((s) => s.name)).toEqual(['Palace']);
    expect(p.policy?.mode).toBe('warn');
    expect(readPlan({}).policy).toBeNull();
  });
});
