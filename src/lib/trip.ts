// One way / round trip on the /book page: the form's state, what is sent to the
// search API (traveldesk-bot web/server.py _trip_fields), and the summary line.
// Dates are ISO yyyy-mm-dd calendar days; no time zone maths.

export type TripType = 'one_way' | 'round_trip' | 'multi_city';
export type TimePref = 'any' | 'morning' | 'afternoon' | 'evening';

export const TIME_PREFS: { value: TimePref; label: string }[] = [
  { value: 'any', label: 'Any time' },
  { value: 'morning', label: 'Morning (5–12)' },
  { value: 'afternoon', label: 'Afternoon (12–17)' },
  { value: 'evening', label: 'Evening (17–24)' },
];

/** "+2d / +3d / +1w": an input shortcut only; the return date is what is stored. */
export const RETURN_CHIPS = [
  { days: 2, label: '+2d', long: '2 days after departure' },
  { days: 3, label: '+3d', long: '3 days after departure' },
  { days: 7, label: '+1w', long: 'a week after departure' },
];

export interface TripState {
  chosen: boolean; // false until the traveller touches the options: until then the text decides
  type: TripType;
  depart: string; // '' = as the request text says
  departAuto: boolean; // depart was read from the request text, not typed: the text still decides
  ret: string; // '' = not set
  retDays: number | null; // a chip pressed while the departure date is unknown
  timePref: TimePref;
  hotel: boolean;
}

export const EMPTY_TRIP: TripState = { chosen: false, type: 'one_way', depart: '', departAuto: false, ret: '', retDays: null, timePref: 'any', hotel: false };

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parse(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 ? d : null; // 2026-02-30 is not a date
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** ISO date + n days (month and year roll over). '' for a bad date. */
export function addDays(date: string, n: number): string {
  const d = parse(date);
  if (!d) return '';
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}

/** Whole nights between two ISO dates; null if either is missing or bad. */
export function nights(depart: string, ret: string): number | null {
  const a = parse(depart), b = parse(ret);
  return a && b ? Math.round((b.getTime() - a.getTime()) / 86400000) : null;
}

/** Today in the browser's calendar, as yyyy-mm-dd (for the date pickers' min). */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** The departure the form works from: its own field, else what the last search read from the text. */
export const departOf = (t: TripState, parsed?: string | null) => t.depart || parsed || '';

/** The return date, a chip's offset applied once the departure is known. */
export function returnOf(t: TripState, parsed?: string | null): string {
  if (t.ret) return t.ret;
  const dep = departOf(t, parsed);
  return t.retDays != null && dep ? addDays(dep, t.retDays) : '';
}

/** A problem to show next to the dates, or null. */
export function tripError(t: TripState, parsed?: string | null, today = todayIso()): string | null {
  if (t.type !== 'round_trip') return null;
  const dep = departOf(t, parsed);
  if (t.depart && t.depart < today) return 'The departure date is in the past.';
  const ret = returnOf(t, parsed);
  if (ret && dep && ret < dep) return 'The return date must be on or after the departure.';
  if (ret && ret < today) return 'The return date is in the past.';
  return null;
}

/** "Back Mon 15 Dec · 3 nights" (or "· same day"); "Back 3 days after departure" while
 *  the departure is unknown; '' when there is nothing to say. */
export function summary(t: TripState, parsed?: string | null): string {
  if (t.type !== 'round_trip') return '';
  const dep = departOf(t, parsed);
  const ret = returnOf(t, parsed);
  const when = t.timePref === 'any' ? '' : ' ' + t.timePref;
  if (!ret) {
    const chip = RETURN_CHIPS.find((c) => c.days === t.retDays);
    return chip ? `Back ${chip.long}${when}` : '';
  }
  const d = parse(ret)!;
  const n = nights(dep, ret);
  const stay = n == null ? '' : n === 0 ? ' · same day' : ` · ${n} night${n === 1 ? '' : 's'}`;
  return `Back ${DAY[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}${when}${stay}`;
}

/** Hotel nights can be recorded only for a round trip with at least one night. */
export function hotelPossible(t: TripState, parsed?: string | null): boolean {
  if (t.type !== 'round_trip') return false;
  const ret = returnOf(t, parsed);
  if (!ret) return t.retDays != null && t.retDays > 0;
  const n = nights(departOf(t, parsed), ret);
  return n == null || n > 0;
}

export interface TripPayload {
  trip_type: 'one_way' | 'round_trip';
  depart_date?: string;
  return_date?: string;
  return_in_days?: number;
  return_time_pref?: TimePref;
}

/** What the search API gets: nothing until the traveller used the options (the text
 *  decides). One way sends nothing but its type (the return fields stay in the form,
 *  so toggling back keeps them). Unset fields are left to the text. */
export function toPayload(t: TripState): { trip?: TripPayload; hotel: boolean } {
  if (!t.chosen) return { hotel: false };
  if (t.type !== 'round_trip') return { trip: { trip_type: 'one_way', ...(t.depart && !t.departAuto ? { depart_date: t.depart } : {}) }, hotel: false };
  const trip: TripPayload = { trip_type: 'round_trip' };
  if (t.depart && !t.departAuto) trip.depart_date = t.depart; // read from the text: the text says it already
  if (t.ret) trip.return_date = t.ret;
  else if (t.retDays != null) trip.return_in_days = t.retDays;
  if (t.timePref !== 'any') trip.return_time_pref = t.timePref;
  return { trip, hotel: t.hotel && hotelPossible(t) };
}

const FIELD_NAMES: Record<string, string> = {
  trip_type: 'trip type', depart_date: 'departure date', return_date: 'return date',
  return_time_pref: 'return time', flex_days: 'flexible days',
};

/** Show what the last search read from the text. Until the traveller uses the options
 *  this is display only; a departure they never typed keeps following the text. */
export function fromSearch(
  t: TripState,
  s: { trip_type: string; depart_date?: string; return_date: string | null; return_time_pref: string } | null | undefined,
): TripState {
  if (!s) return t;
  const depart = (!t.depart || t.departAuto) && s.depart_date ? { depart: s.depart_date, departAuto: true } : {};
  if (t.chosen || (s.trip_type !== 'round_trip' && s.trip_type !== 'one_way')) return { ...t, ...depart };
  return { ...t, ...depart, type: s.trip_type, ret: s.return_date || '', retDays: null, timePref: (s.return_time_pref || 'any') as TimePref };
}

/** The request text changed: a departure the traveller didn't type follows it. */
export function withTextDepart(t: TripState, text: string, today = todayIso()): TripState {
  if (t.depart && !t.departAuto) return t;
  const depart = departFromText(text, today);
  return depart === t.depart ? t : { ...t, depart, departAuto: !!depart };
}

const dayMon = (isoDate?: string | null) => (parse(isoDate || '') ? Number(isoDate!.slice(8, 10)) + ' ' + MON[Number(isoDate!.slice(5, 7)) - 1] : '');
const DATE_FIELDS = ['depart_date', 'return_date', 'return_in_days'];

/** The options differ from the typed text: "Using your selected dates (return 15 Dec)".
 *  `trip` = what was searched (the search's trip); without it the fields are only named. */
export function overrideNote(
  fields: string[] | undefined,
  trip?: { trip_type?: string; depart_date?: string; return_date?: string | null; return_time_pref?: string } | null,
): string {
  const list = [...new Set(fields || [])];
  if (!list.length) return '';
  if (!trip) {
    const names = list.map((f) => FIELD_NAMES[f] || f);
    return 'Using your selected ' + names.join(', ') + '.';
  }
  const parts = list.map((f) => {
    if (f === 'depart_date') return 'depart ' + dayMon(trip.depart_date);
    if (f === 'return_date' || f === 'return_in_days') return 'return ' + dayMon(trip.return_date);
    if (f === 'return_time_pref') return trip.return_time_pref && trip.return_time_pref !== 'any' ? trip.return_time_pref + ' return' : 'any return time';
    if (f === 'trip_type') return trip.trip_type === 'round_trip' ? 'round trip' : 'one way';
    return FIELD_NAMES[f] || f;
  });
  const what = list.every((f) => DATE_FIELDS.includes(f)) ? 'dates' : 'options';
  return `Using your selected ${what} (${[...new Set(parts)].join(', ')})`;
}

// --- what the trip options' controls do (TripControls; tested without a browser) ---------

/** One-way / Round trip: every other field stays, so switching back restores them. */
export const chooseType = (t: TripState, type: TripType): TripState => ({ ...t, type, chosen: true });

/** A +2d / +3d / +1w chip: the return becomes that many days after the departure; pressed again, off. */
export const chooseChip = (t: TripState, days: number): TripState =>
  ({ ...t, ret: '', retDays: !t.ret && t.retDays === days ? null : days, chosen: true });

/** A return date typed or picked replaces any chip. */
export const chooseReturn = (t: TripState, ret: string): TripState => ({ ...t, ret, retDays: null, chosen: true });

// --- dd/mm/yyyy -------------------------------------------------------------------

/** "2026-12-15" → "15/12/2026"; '' stays ''. */
export function toDmy(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** "15/12/2026" (also 15-12-2026, 15.12.2026, 1/2/2027) → "2026-12-15"; '' unless it is a real date. */
export function fromDmy(text: string): string {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(text || '');
  if (!m) return '';
  const out = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return parse(out) ? out : '';
}

/** While typing digits: "1512" → "15/12", "15122026" → "15/12/2026". Typed slashes are kept. */
export function maskDmy(typed: string): string {
  if (/[/.-]/.test(typed)) return typed.replace(/[^\d/.-]/g, '').slice(0, 10);
  const d = typed.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

// --- the departure, read from the request as it is typed ----------------------------
// A quick reading for the form only; the search's own reading (Claude, on the server)
// replaces it when the search comes back.

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MON_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*';

/** The next yyyy-mm-dd on or after `today` with this day and month (this year or next). */
function nextOn(day: number, month: number, today: string, year?: number): string {
  const y0 = year ?? Number(today.slice(0, 4));
  for (const y of year ? [y0] : [y0, y0 + 1]) {
    const out = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (parse(out) && (year || out >= today)) return out;
  }
  return '';
}

/** The departure a request names, or '': "12 Dec", "Dec 12", "12/12/2026", "12/12",
 *  "today", "tomorrow" (tmrw…), "next day", "day after tomorrow", "Friday" / "next Friday"
 *  (both the coming Friday, as the bot reads "back next Friday"). Words after
 *  "back" / "return" are the return, not the departure. */
export function departFromText(text: string, today = todayIso()): string {
  const t = (text || '').toLowerCase().split(/\b(?:back|return(?:ing)?|coming back)\b/)[0];
  let m: RegExpExecArray | null;
  if ((m = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?\b/.exec(t))) {
    return nextOn(+m[1], +m[2], today, m[3] ? +m[3] : undefined);
  }
  if ((m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON_RE}(?:\\s+(\\d{4}))?\\b`).exec(t))) {
    return nextOn(+m[1], MONTHS[m[2]], today, m[3] ? +m[3] : undefined);
  }
  if ((m = new RegExp(`\\b${MON_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`).exec(t))) {
    return nextOn(+m[2], MONTHS[m[1]], today, m[3] ? +m[3] : undefined);
  }
  const TOMORROW = '(?:tomorrow|tomorow|tommorow|tommorrow|tmrw|tmr|2morrow)';
  if (new RegExp(`\\bday after ${TOMORROW}\\b`).test(t)) return addDays(today, 2);
  if (new RegExp(`\\b${TOMORROW}\\b`).test(t) || /\b(?:the\s+)?next\s*day\b/.test(t)) return addDays(today, 1);
  if (/\btoday\b|\btonight\b/.test(t)) return today;
  if ((m = /\b(?:next\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/.exec(t))) {
    const want = WEEKDAYS.indexOf(m[1]);
    const now = parse(today)!.getUTCDay();
    const ahead = (want - now + 7) % 7 || 7; // "Friday" on a Friday = next week's
    return addDays(today, ahead);
  }
  return '';
}
