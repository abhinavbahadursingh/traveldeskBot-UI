// Pure helpers for the saved-trip pages (services/trips.ts): days, labels, links.
import { fmt } from './format';
import type { ItemType, SavedTrip, TripItem } from '../services/trips';

export interface DayGroup { day: number | null; label: string; items: TripItem[] }

const DAY_FMT = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const DATE_FMT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const STAMP_FMT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** "Day 2 · Sat, 21 Dec" (the date when the trip has a start date). Items with no day: "Any day". */
export function dayLabel(day: number | null, start: string | null): string {
  if (day == null) return 'Any day';
  if (!start) return 'Day ' + day;
  const d = new Date(start + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return 'Day ' + day;
  d.setUTCDate(d.getUTCDate() + day - 1);
  return 'Day ' + day + ' · ' + DAY_FMT.format(d);
}

/** Items by day (1, 2, …), then the ones tied to no day; the service's order kept within a day. */
export function byDay(items: TripItem[], start: string | null): DayGroup[] {
  const groups = new Map<number | null, TripItem[]>();
  for (const it of items) {
    const list = groups.get(it.day) ?? [];
    list.push(it);
    groups.set(it.day, list);
  }
  const days = [...groups.keys()].sort((a, b) => (a == null ? 1 : b == null ? -1 : a - b));
  return days.map((day) => ({ day, label: dayLabel(day, start), items: groups.get(day)! }));
}

export const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : DATE_FMT.format(d);
};

export const formatStamp = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : STAMP_FMT.format(d);
};

/** "20 Dec – 23 Dec 2026" style range, or one date, or "". */
export function dateRange(start: string | null, end: string | null): string {
  if (start && end && start !== end) return formatDate(start) + ' – ' + formatDate(end);
  return formatDate(start || end);
}

const SOURCE: Record<SavedTrip['saved_from']['source'], string> = { plan: 'plan', book: 'Book a trip', manual: '' };

/** "Saved from plan on 7 Dec 2026": the trip is a snapshot and doesn't follow later edits. */
export function savedFromText(s: SavedTrip['saved_from']): string {
  const when = formatDate(s.at);
  if (!SOURCE[s.source]) return when ? 'Created on ' + when : '';
  return 'Saved from ' + SOURCE[s.source] + (when ? ' on ' + when : '');
}

export function price(p: number | null | undefined, currency?: string | null): string {
  if (typeof p !== 'number') return '';
  return !currency || currency === 'INR' ? fmt(p) : currency + ' ' + Math.round(p).toLocaleString('en-IN');
}

/** The service sends /t/<token> when DASHBOARD_URL isn't set: make it a link to this site. */
export function absoluteUrl(url: string, origin = typeof window !== 'undefined' ? window.location.origin : ''): string {
  return url.startsWith('/') ? origin + url : url;
}

export const ITEM_ICON: Record<ItemType, 'plane' | 'bed' | 'pin' | 'list'> = { flight: 'plane', hotel: 'bed', activity: 'pin', note: 'list' };
export const ITEM_LABEL: Record<ItemType, string> = { flight: 'Flight', hotel: 'Stay', activity: 'Activity', note: 'Note' };

/** A short fingerprint of what a saved copy holds (days, flight, stay, dates). A saved trip is a
 *  snapshot, so once the plan changes the fingerprint does too and sharing saves a fresh copy. */
export function planFingerprint(plan: { days: unknown; flights: { id: string }[]; stay: { name: string } | null; trip: unknown }): string {
  const text = JSON.stringify([plan.trip, plan.days, plan.flights[0]?.id ?? null, plan.stay?.name ?? null]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// The saved trip made from this version of a planner trip in this tab, so Share and
// "share this trip with …" don't save the same plan twice.
const SAVED_KEY = 'wayvik.savedFromPlan';
const key = (planId: string, version: string) => planId + '@' + version;
export function savedTripFor(planId: string, version: string): string | null {
  try { return (JSON.parse(sessionStorage.getItem(SAVED_KEY) || '{}') as Record<string, string>)[key(planId, version)] ?? null; } catch { return null; }
}
export function rememberSaved(planId: string, version: string, tripId: string): void {
  try {
    const all = JSON.parse(sessionStorage.getItem(SAVED_KEY) || '{}') as Record<string, string>;
    sessionStorage.setItem(SAVED_KEY, JSON.stringify({ ...all, [key(planId, version)]: tripId }));
  } catch { /* private mode: saved again next time */ }
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
