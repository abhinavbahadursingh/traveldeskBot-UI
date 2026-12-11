// The travel policy on the page (traveldesk-bot traveldesk/policy). The service works out every
// badge from its own copy of the offer, and checks again just before booking: the page only
// shows what it was told and asks for a reason when the service says one is needed.

export type PolicyStatus = 'in' | 'out' | 'unknown';
export type PolicyMode = 'off' | 'warn' | 'require_reason' | 'block';

export interface PolicyViolation {
  rule: string;
  message: string; // "Fare ₹14,200 > ₹10,000 cap"
  actual: unknown;
  limit: unknown;
}

/** One flight or room checked against the policy (policy/evaluate.py). */
export interface PolicyEvaluation {
  status: PolicyStatus;
  violations: PolicyViolation[];
  unchecked: { rule: string; message: string }[]; // rules the data couldn't answer
  preferred: boolean;
  policy_id: number | null;
  version: number | null;
  mode: PolicyMode;
  excess_inr?: number;
}

/** What a search / plan says about the policy as a whole (null: none applies). */
export interface PolicySummary {
  mode: PolicyMode;
  version: number;
  policy_id: number;
  min_reason: number;
}

export const MIN_REASON = 10;
export const MAX_REASON = 500;

const STATUSES: PolicyStatus[] = ['in', 'out', 'unknown'];

/** A badge from the service, or null for anything that isn't one. */
export function readPolicy(raw: unknown): PolicyEvaluation | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!STATUSES.includes(r.status as PolicyStatus)) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object' && typeof (x as { message?: unknown }).message === 'string');
  return {
    status: r.status as PolicyStatus,
    violations: list(r.violations) as PolicyViolation[],
    unchecked: list(r.unchecked) as { rule: string; message: string }[],
    preferred: r.preferred === true,
    policy_id: typeof r.policy_id === 'number' ? r.policy_id : null,
    version: typeof r.version === 'number' ? r.version : null,
    mode: (['off', 'warn', 'require_reason', 'block'].includes(r.mode as string) ? r.mode : 'warn') as PolicyMode,
    excess_inr: typeof r.excess_inr === 'number' ? r.excess_inr : undefined,
  };
}

export const POLICY_LABEL: Record<PolicyStatus, string> = {
  in: 'In policy',
  out: 'Out of policy',
  unknown: 'Can’t check',
};

/** The reasons to list under a badge: what broke a rule, else what couldn't be checked. */
export function policyReasons(ev: PolicyEvaluation | null | undefined): string[] {
  if (!ev || ev.status === 'in') return [];
  return (ev.violations.length ? ev.violations : ev.unchecked).map((v) => v.message);
}

/** What booking this needs first. none: book; warn: confirm a warning; reason: a reason
 *  (at least MIN_REASON characters); blocked: it can't be booked. */
export type PolicyGate = 'none' | 'warn' | 'reason' | 'blocked';

export function policyGate(ev: PolicyEvaluation | null | undefined): PolicyGate {
  if (!ev || ev.status === 'in' || ev.mode === 'off') return 'none';
  if (ev.status === 'unknown') return 'warn';
  if (ev.mode === 'block') return 'blocked';
  if (ev.mode === 'require_reason') return 'reason';
  return 'warn';
}

/** The stricter of several gates (a planner checkout has a flight and a stay). */
export function strictest(...gates: PolicyGate[]): PolicyGate {
  const order: PolicyGate[] = ['none', 'warn', 'reason', 'blocked'];
  return gates.reduce((a, b) => (order.indexOf(b) > order.indexOf(a) ? b : a), 'none' as PolicyGate);
}

export function reasonProblem(reason: string): string | null {
  const t = reason.trim().replace(/\s+/g, ' ');
  if (t.length < MIN_REASON) return `Give at least ${MIN_REASON} characters.`;
  if (t.length > MAX_REASON) return `Keep it under ${MAX_REASON} characters.`;
  return null;
}

/** "In policy only": the cards whose badge says in. With no policy every card stays. */
export function inPolicyOnly<T extends { policy?: PolicyEvaluation | null }>(cards: T[], on: boolean): T[] {
  if (!on) return cards;
  return cards.filter((c) => !c.policy || c.policy.status === 'in');
}

/** The service refused a booking for the policy: the code and the evaluation it checked. */
export interface PolicyRefusal {
  code: 'policy_reason_required' | 'policy_blocked';
  policy: PolicyEvaluation | null;
  message: string;
}

export function policyRefusal(e: unknown): PolicyRefusal | null {
  const err = e as { code?: unknown; policy?: unknown; message?: unknown } | null;
  if (!err || (err.code !== 'policy_reason_required' && err.code !== 'policy_blocked')) return null;
  return { code: err.code, policy: readPolicy(err.policy), message: String(err.message || '') };
}

// --- the admin page ---------------------------------------------------------------------------

export const CABINS = ['economy', 'premium_economy', 'business', 'first'] as const;
export const BANDS = ['domestic_short', 'domestic_long', 'international'] as const;
export const TIERS = ['tier1', 'tier2', 'tier3'] as const;
export const MODES: PolicyMode[] = ['off', 'warn', 'require_reason', 'block'];

export const CABIN_LABEL: Record<string, string> = {
  economy: 'Economy',
  premium_economy: 'Premium economy',
  business: 'Business',
  first: 'First',
};
export const BAND_LABEL: Record<string, string> = {
  domestic_short: 'Domestic short',
  domestic_long: 'Domestic long',
  international: 'International',
};
export const MODE_LABEL: Record<PolicyMode, string> = {
  off: 'Off: no checks',
  warn: 'Warn: badges, booking goes ahead after a warning',
  require_reason: 'Require a reason for out-of-policy bookings',
  block: 'Block out-of-policy bookings',
};

export interface FlightRules {
  allowed_cabins: string[];
  max_fare_inr: number | null;
  max_fare_by_band: Record<string, number | null>;
  min_advance_days: number | null;
  max_stops: number | null;
  max_duration_hours: number | null;
  refundable_required: boolean;
  preferred_airlines: string[];
  blocked_airlines: string[];
}
export interface HotelRules {
  max_per_night_inr: Record<string, number | null>;
  max_stars: number | null;
  free_cancellation_required: boolean;
  preferred_chains: string[];
}
export interface PolicyDoc {
  id?: number;
  version?: number;
  name: string;
  mode: PolicyMode;
  settings: { short_haul_km: number; city_tiers: Record<string, number> };
  rules: Record<string, { flight?: FlightRules; hotel?: HotelRules }>;
  note?: string;
  created_by?: string;
  created_at?: string | null;
}

/** "Indigo, AI\nVistara" → ["Indigo", "AI", "Vistara"] */
export function splitNames(text: string): string[] {
  return [...new Set(text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))];
}

/** "" → null; "12,000" → 12000; anything else that isn't a number → NaN (shown as an error). */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[,₹\s]/g, '');
  if (!t) return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

const GRADE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** The same checks the service makes (policy/rules.py), so the form shows them before saving.
 *  Returns {field path: message}; empty when it can be saved. */
export function validatePolicy(doc: PolicyDoc): Record<string, string> {
  const errors: Record<string, string> = {};
  const money = (v: number | null | undefined, path: string) => {
    if (v == null) return;
    if (!Number.isFinite(v) || v <= 0 || v > 10_000_000) errors[path] = 'Enter an amount in rupees above 0, or leave it empty.';
  };
  const count = (v: number | null | undefined, path: string, lo: number, hi: number) => {
    if (v == null) return;
    if (!Number.isInteger(v) || v < lo || v > hi) errors[path] = `Enter a whole number from ${lo} to ${hi}, or leave it empty.`;
  };
  if (!doc.name.trim() || doc.name.length > 120) errors.name = 'Give the policy a name (at most 120 characters).';
  if (!MODES.includes(doc.mode)) errors.mode = 'Choose a mode.';
  count(doc.settings.short_haul_km, 'settings.short_haul_km', 100, 5000);
  if (doc.settings.short_haul_km == null) errors['settings.short_haul_km'] = 'Enter the short-haul limit in km.';
  for (const [city, tier] of Object.entries(doc.settings.city_tiers)) {
    if (!city.trim() || city.length > 60) errors['settings.city_tiers'] = `“${city}” isn’t a city name.`;
    if (![1, 2, 3].includes(tier)) errors['settings.city_tiers.' + city] = 'Tier must be 1, 2 or 3.';
  }
  if (!doc.rules.default) errors.rules = 'Rules for the “default” grade are required.';
  for (const [grade, kinds] of Object.entries(doc.rules)) {
    if (!GRADE.test(grade)) errors['rules.' + grade] = 'A grade is lower-case letters, digits, - or _.';
    const f = kinds.flight;
    if (f) {
      const p = `rules.${grade}.flight.`;
      money(f.max_fare_inr, p + 'max_fare_inr');
      for (const b of BANDS) money(f.max_fare_by_band[b], p + 'max_fare_by_band.' + b);
      count(f.min_advance_days, p + 'min_advance_days', 0, 365);
      count(f.max_stops, p + 'max_stops', 0, 5);
      count(f.max_duration_hours, p + 'max_duration_hours', 1, 72);
      if (f.allowed_cabins.some((c) => !(CABINS as readonly string[]).includes(c))) errors[p + 'allowed_cabins'] = 'Unknown cabin.';
      const both = f.preferred_airlines.filter((a) => f.blocked_airlines.map((b) => b.toLowerCase()).includes(a.toLowerCase()));
      if (both.length) errors[p + 'blocked_airlines'] = 'An airline can’t be both preferred and blocked: ' + both.join(', ') + '.';
    }
    const h = kinds.hotel;
    if (h) {
      const p = `rules.${grade}.hotel.`;
      for (const t of TIERS) money(h.max_per_night_inr[t], p + 'max_per_night_inr.' + t);
      count(h.max_stars, p + 'max_stars', 1, 5);
    }
  }
  return errors;
}

// --- the report ---------------------------------------------------------------------------------

export interface ReportBooking {
  id: number;
  kind: string;
  user: string;
  status: string; // out | unknown (can't check)
  version: number | null;
  mode: string;
  violations: PolicyViolation[];
  unchecked?: { rule: string; message: string }[];
  reason: string | null;
  excess_inr: number;
  summary: string;
  created_at: string | null;
}
/** count / excess_inr: out-of-policy bookings; unchecked_count: bookings some rule couldn't be checked for. */
export interface ReportRow { user: string; name: string; month: string; count: number; unchecked_count?: number; excess_inr: number; bookings: ReportBooking[] }
export interface PolicyReport { from: string; to: string; rows: ReportRow[]; total_count: number; total_unchecked?: number; total_excess_inr: number }

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
  return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
};

/** One line per out-of-policy or can't-check booking. */
export function reportCsv(report: PolicyReport): string {
  const head = ['Month', 'Traveller', 'Slack ID', 'Booked at', 'Kind', 'Booking', 'Status', 'Policy version', 'Mode', 'Violations', 'Not checked', 'Reason', 'Over the cap (INR)'];
  const lines = [head.map(csvCell).join(',')];
  for (const row of report.rows) {
    for (const b of row.bookings) {
      lines.push([
        row.month, row.name, row.user, b.created_at ?? '', b.kind, b.summary,
        b.status === 'unknown' ? 'Can’t check' : 'Out of policy', b.version ?? '', b.mode,
        b.violations.map((v) => v.message).join('; '), (b.unchecked ?? []).map((v) => v.message).join('; '),
        b.reason ?? '', b.excess_inr ?? 0,
      ].map(csvCell).join(','));
    }
  }
  return lines.join('\n') + '\n';
}
