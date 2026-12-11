// The questions asked before planning, as tap-to-answer options, and the one
// sentence they make for the planner. The sentence goes through the same path as
// a typed or spoken request, so the planner reads it like any other.

export interface Option { value: string; label: string; hint?: string }

export type When = { kind: 'phrase'; text: string } | { kind: 'date'; iso: string };

export type Company = 'solo' | 'partner' | 'family-kids' | 'family' | 'friends' | 'colleagues';

export type StepId = 'to' | 'from' | 'when' | 'nights' | 'company' | 'purpose' | 'budget' | 'interests' | 'stay' | 'flights';

export interface Answers {
  to: string;
  from: string;
  when: When | null;
  nights: number | null;
  company: Company | null;
  pax: number | null;
  purpose: string | null;
  budget: number | null; // whole trip, INR; 0 = no fixed budget
  interests: string[];
  stay: string | null;
  near: string | null;
  flights: string | null;
  oneWay: boolean;
}

export const EMPTY_ANSWERS: Answers = {
  to: '', from: '', when: null, nights: null, company: null, pax: null, purpose: null,
  budget: null, interests: [], stay: null, near: null, flights: null, oneWay: false,
};

export const DESTINATIONS: Option[] = [
  { value: 'Goa', label: 'Goa', hint: 'Beaches' },
  { value: 'Jaipur', label: 'Jaipur', hint: 'Forts & palaces' },
  { value: 'Udaipur', label: 'Udaipur', hint: 'Lakes' },
  { value: 'Manali', label: 'Manali', hint: 'Mountains' },
  { value: 'Rishikesh', label: 'Rishikesh', hint: 'Rafting & yoga' },
  { value: 'Kochi', label: 'Kerala (Kochi)', hint: 'Backwaters' },
  { value: 'Varanasi', label: 'Varanasi', hint: 'Ghats' },
  { value: 'Port Blair', label: 'Andaman', hint: 'Islands' },
  { value: 'Dubai', label: 'Dubai', hint: 'International' },
  { value: 'Singapore', label: 'Singapore', hint: 'International' },
  { value: 'Bangkok', label: 'Bangkok', hint: 'International' },
  { value: 'Bali', label: 'Bali', hint: 'International' },
];

export const ORIGINS: Option[] = ['Delhi', 'Mumbai', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad']
  .map((c) => ({ value: c, label: c }));

export const WHEN: Option[] = [
  { value: 'this weekend', label: 'This weekend' },
  { value: 'next weekend', label: 'Next weekend' },
  { value: 'next week', label: 'Next week' },
  { value: 'in 2 weeks', label: 'In 2 weeks' },
  { value: 'next month', label: 'Next month' },
];

export const NIGHTS: Option[] = [
  { value: '1', label: '1 night' },
  { value: '2', label: '2 nights', hint: 'A weekend' },
  { value: '3', label: '3 nights' },
  { value: '4', label: '4 nights' },
  { value: '5', label: '5 nights' },
  { value: '7', label: 'A week' },
];

export const COMPANY: (Option & { value: Company; pax: number | null })[] = [
  { value: 'solo', label: 'Just me', pax: 1 },
  { value: 'partner', label: 'With my partner', pax: 2 },
  { value: 'family-kids', label: 'Family with kids', pax: null },
  { value: 'family', label: 'Family (adults)', pax: null },
  { value: 'friends', label: 'Friends', pax: null },
  { value: 'colleagues', label: 'Colleagues', pax: null },
];

/** How many people, for a group (the planner books up to 9). */
export const GROUP_SIZES: Option[] = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ value: String(n), label: String(n) }));

export const PURPOSES: Option[] = [
  { value: 'holiday', label: 'Holiday' },
  { value: 'work', label: 'Work trip' },
  { value: 'family visit', label: 'Visiting family' },
  { value: 'honeymoon', label: 'Honeymoon / romantic' },
  { value: 'adventure', label: 'Adventure' },
  { value: 'pilgrimage', label: 'Pilgrimage' },
  { value: 'event', label: 'Wedding or event' },
];

/** Whole-trip budgets: the upper end is what the planner keeps under. */
export const BUDGETS: Option[] = [
  { value: '20000', label: 'Under ₹20k' },
  { value: '40000', label: '₹20k – 40k' },
  { value: '75000', label: '₹40k – 75k' },
  { value: '150000', label: '₹75k – 1.5L' },
  { value: '300000', label: '₹1.5L – 3L' },
  { value: '0', label: 'No fixed budget' },
];

export const INTERESTS: Option[] = [
  'Beaches', 'Food & cafés', 'History & culture', 'Nature & views', 'Adventure sports',
  'Nightlife', 'Shopping', 'Spa & relaxing', 'Temples & spiritual', 'Photography',
].map((v) => ({ value: v, label: v }));
export const MAX_INTERESTS = 4;

export const STAYS: Option[] = [
  { value: 'budget', label: 'Budget', hint: 'Clean and simple' },
  { value: 'mid', label: 'Comfortable', hint: '3★ – 4★' },
  { value: 'upscale', label: 'Luxury', hint: '4★ – 5★' },
  { value: 'any', label: 'Best value' },
];

export const NEAR: Option[] = [
  { value: 'the city centre', label: 'City centre' },
  { value: 'the beach', label: 'Beach' },
  { value: 'the main sights', label: 'Near the sights' },
  { value: 'a quiet area', label: 'Quiet area' },
  { value: 'the airport', label: 'Airport' },
];

export const FLIGHTS: Option[] = [
  { value: 'best', label: 'Best value' },
  { value: 'cheapest', label: 'Cheapest' },
  { value: 'nonstop', label: 'Nonstop', hint: 'Direct only' },
  { value: 'fastest', label: 'Fastest' },
];

/** Where, from and when: the planner can't price a trip without them. */
export const ready = (a: Answers) => !!(a.to.trim() && a.from.trim() && a.when);

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function whenText(w: When): string {
  if (w.kind === 'phrase') return w.text;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w.iso);
  return m ? 'on ' + +m[3] + ' ' + MON[+m[2] - 1] + ' ' + m[1] : w.iso;
}

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

function who(a: Answers): string {
  const n = a.pax ?? 1;
  switch (a.company) {
    case 'solo': return 'travelling solo (1 person)';
    case 'partner': return 'for a couple (2 people)';
    case 'family-kids': return `for a family of ${n} with kids`;
    case 'family': return `for a family of ${n} adults`;
    case 'friends': return `for ${n} friends`;
    case 'colleagues': return `for ${n} colleagues`;
    default: return '';
  }
}

const PURPOSE_TEXT: Record<string, string> = {
  holiday: 'a holiday', work: 'a work trip', 'family visit': 'a trip to visit family', honeymoon: 'a honeymoon',
  adventure: 'an adventure trip', pilgrimage: 'a pilgrimage', event: 'a trip for a wedding or event',
};

const FLIGHT_TEXT: Record<string, string> = {
  best: '', cheapest: 'Cheapest flights.', nonstop: 'Nonstop flights only.', fastest: 'Fastest flights.',
};

const STAY_TEXT: Record<string, string> = { budget: 'A budget stay', mid: 'A comfortable 3–4 star stay', upscale: 'A luxury 4–5 star stay', any: 'A good-value stay' };

/** The answers as one plain request, e.g. "Plan a holiday to Goa from Delhi, next
 *  weekend, for 3 nights, for a couple (2 people). Budget up to ₹40,000 …". */
export function buildRequest(a: Answers): string {
  const head = ['Plan ' + (a.purpose ? PURPOSE_TEXT[a.purpose] ?? 'a trip' : 'a trip') + ' to ' + a.to.trim() + ' from ' + a.from.trim()];
  if (a.when) head.push(whenText(a.when));
  if (a.nights) head.push(a.nights === 7 ? 'for a week (7 nights)' : `for ${a.nights} night${a.nights === 1 ? '' : 's'}`);
  if (a.company) head.push(who(a));
  const parts = [head.join(', ') + '.'];
  if (a.budget) parts.push(`Budget up to ${inr(a.budget)} for the whole trip.`);
  if (a.interests.length) parts.push('Interested in ' + a.interests.map((i) => i.toLowerCase()).join(', ') + '.');
  if (a.stay || a.near) parts.push((a.stay ? STAY_TEXT[a.stay] : 'A stay') + (a.near ? ' near ' + a.near : '') + '.');
  if (a.flights && FLIGHT_TEXT[a.flights]) parts.push(FLIGHT_TEXT[a.flights]);
  if (a.oneWay) parts.push('One way.');
  return parts.join(' ');
}

/* ---- the last departure city, so it's the first option next time ---- */

const FROM_KEY = 'traveldesk.plan.from';
export function rememberedFrom(): string {
  try { return window.localStorage.getItem(FROM_KEY) || ''; } catch { return ''; }
}
export function rememberFrom(city: string): void {
  try { window.localStorage.setItem(FROM_KEY, city); } catch { /* not remembered */ }
}

/* ---- a spoken or typed request: what it already answers ---- */

const has = (re: RegExp, v: string) => re.test(v.toLowerCase());

function companyOf(v: string): Company | null {
  if (!v) return null;
  if (has(/kid|child|son|daughter|बच्च/, v)) return 'family-kids';
  if (has(/solo|alone|myself|just me|akela|अकेल/, v)) return 'solo';
  if (has(/couple|partner|wife|husband|honeymoon|girlfriend|boyfriend|spouse/, v)) return 'partner';
  if (has(/famil|parents|परिवार/, v)) return 'family';
  if (has(/friend|dost|दोस्त/, v)) return 'friends';
  if (has(/colleague|team|office|work|offsite/, v)) return 'colleagues';
  return null;
}

function purposeOf(v: string): string | null {
  if (!v) return null;
  if (has(/honeymoon|romantic|anniversary/, v)) return 'honeymoon';
  if (has(/work|business|office|meeting|conference|offsite/, v)) return 'work';
  if (has(/visit|relatives|family/, v)) return 'family visit';
  if (has(/pilgrim|temple|darshan|yatra|spiritual/, v)) return 'pilgrimage';
  if (has(/wedding|event|concert|match|festival/, v)) return 'event';
  if (has(/adventure|trek|rafting|ski|dive|diving/, v)) return 'adventure';
  if (has(/holiday|vacation|leisure|getaway|break|chutti|छुट्टी/, v)) return 'holiday';
  return null;
}

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

function nightsBetween(a: string, b: string): number | null {
  const x = Date.parse(a + 'T00:00:00Z'), y = Date.parse(b + 'T00:00:00Z');
  if (Number.isNaN(x) || Number.isNaN(y) || y <= x) return null;
  return Math.round((y - x) / 86400000);
}

/** The planner's reading of a request as answers, and which questions it settles.
 *  Only what the traveller said counts as answered: an assumption is still asked. */
export function answersFromHeard(heard: Record<string, unknown>, said: string[]): { answers: Answers; known: StepId[] } {
  const was = (k: string) => said.includes(k);
  const a: Answers = { ...EMPTY_ANSWERS, interests: [] };
  const known: StepId[] = [];
  a.to = s(heard.destination_city);
  if (a.to) known.push('to');
  a.from = s(heard.origin_city);
  if (a.from && was('origin')) known.push('from');
  const start = s(heard.start_date), end = s(heard.end_date);
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    a.when = { kind: 'date', iso: start };
    known.push('when');
    const nights = nightsBetween(start, end);
    if (nights && was('dates')) { a.nights = nights; known.push('nights'); }
  }
  const pax = n(heard.pax);
  // "2 people" doesn't say a couple or two colleagues: only the words about who count.
  const company = (was('companions') ? companyOf(s(heard.companions)) : null) ?? (was('pax') && pax === 1 ? 'solo' : null);
  if (company) {
    a.company = company;
    a.pax = company === 'solo' ? 1 : company === 'partner' ? 2 : (was('pax') && pax && pax > 1 ? pax : null);
    if (a.pax) known.push('company');
  } else if (was('pax') && pax) {
    a.pax = pax; // the count is known; who they are is still asked
  }
  // The planner fills a purpose in on its own ("holiday"): only a said one is settled.
  a.purpose = was('purpose') ? purposeOf(s(heard.purpose)) : null;
  if (a.purpose) known.push('purpose');
  const budget = n(heard.budget);
  if (budget && budget > 0 && was('budget')) { a.budget = budget; known.push('budget'); }
  const acts = was('activities') && Array.isArray(heard.activities) ? heard.activities.map(s).filter(Boolean) : [];
  if (acts.length) {
    a.interests = acts.slice(0, MAX_INTERESTS).map((x) => INTERESTS.find((i) => i.value.toLowerCase() === x.toLowerCase())?.value ?? cap(x));
    known.push('interests');
  }
  const style = s(heard.stay_style), near = s(heard.stay_near);
  if (style && style !== 'any' && was('stay')) a.stay = style;
  if (near) a.near = near;
  if (a.stay || a.near) known.push('stay');
  const pref = s(heard.flight_pref);
  if (pref && was('flights') && FLIGHTS.some((f) => f.value === pref)) { a.flights = pref; known.push('flights'); }
  if (heard.round_trip === false && was('trip_type')) a.oneWay = true;
  return { answers: a, known };
}
