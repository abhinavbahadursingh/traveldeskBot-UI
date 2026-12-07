// What the Plan a trip page shows, worked out from a plan. No made-up values:
// anything the plan doesn't carry comes back empty and the page leaves it out.
import type { ItemType, Plan, PlanItem, PlanWeather } from '../services/plan';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function day(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "2027-01-16" → "Sat 16"; anything else as given (or "Day n"). */
export function dayTab(iso: string, index: number): string {
  const d = day(iso);
  return d ? DOW[d.getDay()] + ' ' + d.getDate() : iso || 'Day ' + (index + 1);
}

/** "2027-01-16" → "Sat". */
export function weekday(iso: string): string {
  const d = day(iso);
  return d ? DOW[d.getDay()] : iso;
}

/** "Sat 16 – Mon 18 Jan", "Sat 30 Jan – Mon 1 Feb", or "16 Jan" for one day. */
export function dateRange(start: string, end: string): string {
  const a = day(start), b = day(end);
  if (!a) return '';
  const one = (d: Date, withMonth: boolean) => DOW[d.getDay()] + ' ' + d.getDate() + (withMonth ? ' ' + MON[d.getMonth()] : '');
  if (!b || b.getTime() === a.getTime()) return one(a, true);
  return one(a, a.getMonth() !== b.getMonth()) + ' – ' + one(b, true);
}

/** Compact "16–18 Jan" for the phone header. */
export function shortRange(start: string, end: string): string {
  const a = day(start), b = day(end);
  if (!a) return '';
  if (!b || b.getTime() === a.getTime()) return a.getDate() + ' ' + MON[a.getMonth()];
  if (a.getMonth() === b.getMonth()) return a.getDate() + '–' + b.getDate() + ' ' + MON[b.getMonth()];
  return a.getDate() + ' ' + MON[a.getMonth()] + ' – ' + b.getDate() + ' ' + MON[b.getMonth()];
}

/** "Sat 16 – Mon 18 Jan · 2 travellers · 2 nights" from what the plan has. */
export function tripLine(p: Plan, short = false): string {
  const t = p.trip;
  const parts = [
    short ? shortRange(t.start, t.end) : dateRange(t.start, t.end),
    t.travellers ? t.travellers + (t.travellers === 1 ? ' traveller' : ' travellers') : '',
    !short && t.nights ? t.nights + (t.nights === 1 ? ' night' : ' nights') : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

export function routeTitle(p: Plan): string {
  const { origin, destination } = p.trip;
  if (origin && destination) return origin + ' → ' + destination;
  return destination || origin || 'Your trip';
}

/** WMO weather code (Open-Meteo) → icon. */
export type Sky = 'sun' | 'cloud' | 'rain' | 'snow' | 'storm';
export function sky(code: number | null): Sky {
  if (code == null || code <= 1) return 'sun';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  return 'cloud';
}

const SKY_WORD: Record<Sky, string> = { sun: 'Clear', cloud: 'Cloudy', rain: 'Rain', snow: 'Snow', storm: 'Thunderstorms' };
export const skyWord = (code: number | null) => SKY_WORD[sky(code)];

/** One line of packing advice from the forecast itself, when the planner sends none. */
export function packingTip(weather: PlanWeather[]): string {
  if (!weather.length) return '';
  const his = weather.map((w) => w.hi).filter((v): v is number => v != null);
  const los = weather.map((w) => w.lo).filter((v): v is number => v != null);
  const skies = weather.map((w) => sky(w.code));
  const wet = skies.includes('rain') || skies.includes('storm');
  const hot = his.length > 0 && Math.max(...his) >= 30;
  const cold = los.length > 0 && Math.min(...los) <= 12;
  const tips: string[] = [];
  if (wet) tips.push('Rain on the way: pack an umbrella or a light rain jacket.');
  if (skies.includes('snow')) tips.push('Snow expected: pack warm, waterproof layers.');
  if (hot) tips.push('Warm days: pack sunscreen and light cottons.');
  if (cold && !skies.includes('snow')) tips.push('Cool evenings: bring a warm layer.');
  if (!tips.length && skies.every((s) => s === 'sun')) tips.push('Clear skies all trip: sunglasses will do.');
  return tips.slice(0, 1).join(' ');
}

export const deg = (v: number | null) => (v == null ? '–' : Math.round(v) + '°');

/** Budget bar: how full (0–100) and how much is left (negative = over). */
export function budgetUse(total: number | null, budget: number | null): { pct: number; left: number } | null {
  if (total == null || budget == null || budget <= 0) return null;
  return { pct: Math.max(0, Math.min(100, (total / budget) * 100)), left: budget - total };
}

/** Days from today to a yyyy-mm-dd date (0 = today). */
export function daysAway(date: Date, now = new Date()): number {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((b - a) / 86400000);
}

/** The flight request handed to Book a trip, in the words its search box understands. */
export function bookRequest(p: Plan): string {
  const t = p.trip;
  if (!t.origin || !t.destination) return '';
  const on = (iso: string) => {
    const d = day(iso);
    return d ? d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() : '';
  };
  const parts = [t.origin + ' to ' + t.destination];
  if (on(t.start)) parts.push('on ' + on(t.start));
  if (on(t.end) && t.end !== t.start) parts.push('back ' + on(t.end));
  if (t.travellers && t.travellers > 1) parts.push('for ' + t.travellers + ' people');
  return parts.join(', ');
}

/** The refine chips: the planner's own suggestions, else the standard three. */
export const DEFAULT_REFINES = ['Cheaper flight', 'Stay on the beach', 'Add activity'];
export const refineChips = (p: Plan) => (p.refines.length ? p.refines : DEFAULT_REFINES);

/** "1 h 30" for an item's minutes; '' when unknown. */
export function duration(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? (m ? `${h} h ${m}` : `${h} h`) : `${m} min`;
}

/** One pin on the day map: a spot the day visits, maybe more than once (the hotel at noon and at night). */
export interface MapStop {
  lat: number; lng: number; type: ItemType;
  numbers: number[]; // the visit numbers made here, in order
  items: number[]; // the matching indexes into the day's items
  titles: string[];
}

/**
 * The day's stops in visit order. Only items with a position get a number, so
 * the numbers run 1, 2, 3 with no gaps where a meal or a transfer has none.
 * `numbers[i]` is item i's number (null: not on the map); `route` is the order
 * of visits as stop indexes, with a stay in one spot counted once.
 */
export function mapStops(items: PlanItem[]): { stops: MapStop[]; numbers: (number | null)[]; route: number[] } {
  const stops: MapStop[] = [];
  const numbers: (number | null)[] = [];
  const route: number[] = [];
  const at = new Map<string, number>();
  let n = 0;
  items.forEach((it, i) => {
    if (it.lat == null || it.lng == null) { numbers.push(null); return; }
    n += 1;
    numbers.push(n);
    const key = it.lat.toFixed(5) + ',' + it.lng.toFixed(5);
    let s = at.get(key);
    if (s == null) {
      s = stops.length;
      at.set(key, s);
      stops.push({ lat: it.lat, lng: it.lng, type: it.type, numbers: [], items: [], titles: [] });
    }
    stops[s].numbers.push(n);
    stops[s].items.push(i);
    stops[s].titles.push(it.title);
    if (route[route.length - 1] !== s) route.push(s);
  });
  return { stops, numbers, route };
}
