import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import {
  chooseChip, chooseReturn, chooseType, departOf, hotelPossible, RETURN_CHIPS, returnOf, summary, TIME_PREFS, todayIso, tripError,
} from '../../lib/trip';
import type { TimePref, TripState, TripType } from '../../lib/trip';
import { DmyDateField } from './DmyDateField';

interface Props {
  trip: TripState;
  onTrip: (t: TripState) => void;
  parsedDepart?: string | null; // what the last search read from the text
  disabled?: boolean;
}

const TYPES: { value: TripType; label: string; soon?: boolean }[] = [
  { value: 'one_way', label: 'One-way' },
  { value: 'round_trip', label: 'Round trip' },
  { value: 'multi_city', label: 'Multi-city', soon: true },
];

/**
 * One-way | Round trip (Multi-city: soon). Round trip adds the return date (min = departure),
 * +2d / +3d / +1w chips, the return time and "Book hotel for these nights".
 * Switching type keeps every field, so switching back restores them.
 */
export function TripControls({ trip, onTrip, parsedDepart, disabled }: Props) {
  const set = (patch: Partial<TripState>) => onTrip({ ...trip, ...patch, chosen: true });
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const today = todayIso();
  const depart = departOf(trip, parsedDepart);
  const ret = returnOf(trip, parsedDepart);
  const error = tripError(trip, parsedDepart, today);
  const line = summary(trip, parsedDepart);
  const hotelOk = hotelPossible(trip, parsedDepart);
  const round = trip.type === 'round_trip';

  // Radio group keys: arrows move and select, skipping the disabled option.
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const usable = TYPES.map((t, j) => (t.soon ? -1 : j)).filter((j) => j >= 0);
    const at = usable.indexOf(i);
    const next = usable[(at + step + usable.length) % usable.length];
    onTrip(chooseType(trip, TYPES[next].value));
    radios.current[next]?.focus();
  };

  return (
    <div className="bk-tripopts">
      <div className="bk-seg" role="radiogroup" aria-label="Trip type">
        {TYPES.map((t, i) => {
          const on = trip.type === t.value;
          return (
            <button
              key={t.value}
              ref={(el) => { radios.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-disabled={t.soon || undefined}
              tabIndex={on ? 0 : -1}
              className={'bk-seg-opt' + (on ? ' on' : '')}
              disabled={disabled || t.soon}
              onClick={() => !t.soon && onTrip(chooseType(trip, t.value))}
              onKeyDown={(e) => onKey(e, i)}
            >
              {t.label}{t.soon && <small className="bk-soon"> soon</small>}
            </button>
          );
        })}
      </div>

      {round && (
        <div className="bk-trip-rt" role="group" aria-label="Round trip options">
          <div className="bk-field">
            <label htmlFor="bk-trip-depart">Depart</label>
            <DmyDateField
              id="bk-trip-depart"
              label="Choose departure date"
              value={depart}
              min={today}
              describedBy="bk-trip-depart-hint"
              onChange={(v) => set({ depart: v, departAuto: false, departReplaced: undefined })}
              disabled={disabled}
            />
            <small id="bk-trip-depart-hint" className="bk-hint">
              {depart && (trip.departAuto || !trip.depart) ? 'From your request' : !depart ? 'Or say it in the request' : '\u00a0'}
            </small>
          </div>
          <div className="bk-field">
            <label htmlFor="bk-trip-return">Return</label>
            <DmyDateField
              id="bk-trip-return"
              label="Choose return date"
              value={ret}
              min={depart || today}
              invalid={!!error}
              describedBy={error ? 'bk-trip-err' : undefined}
              onChange={(v) => onTrip(chooseReturn(trip, v))}
              disabled={disabled}
            />
            <small className="bk-hint" aria-hidden="true">{'\u00a0'}</small>
          </div>
          <div className="bk-field">
          <span id="bk-trip-after">Or return after</span>
          <div className="bk-trip-chips" role="group" aria-labelledby="bk-trip-after">
            {RETURN_CHIPS.map((c) => {
              const on = !trip.ret && trip.retDays === c.days;
              return (
                <button
                  key={c.days}
                  type="button"
                  className={'bk-chip' + (on ? ' on' : '')}
                  aria-pressed={on}
                  aria-label={'Return ' + c.long}
                  onClick={() => onTrip(chooseChip(trip, c.days))}
                  disabled={disabled}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          <small className="bk-hint" aria-hidden="true">{'\u00a0'}</small>
          </div>
          <label className="bk-field">
            <span>Return time</span>
            <select value={trip.timePref} onChange={(e) => set({ timePref: e.target.value as TimePref })} disabled={disabled}>
              {TIME_PREFS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <small className="bk-hint" aria-hidden="true">{'\u00a0'}</small>
          </label>
          <p className="bk-trip-sum" aria-live="polite">
            {error ? <span id="bk-trip-err" className="bk-trip-err" role="alert">{error}</span> : line}
          </p>
          <label className={'bk-check' + (hotelOk ? '' : ' off')}>
            <input
              type="checkbox"
              checked={trip.hotel && hotelOk}
              disabled={disabled || !hotelOk}
              aria-describedby="bk-hotel-hint"
              onChange={(e) => set({ hotel: e.target.checked })}
            />
            Book hotel for these nights
          </label>
          <small id="bk-hotel-hint" className="bk-hint">
            {hotelOk ? 'Check-in on the departure day, check-out on the return day. Recorded with your booking for the travel desk; the hotel isn’t booked automatically.' : 'Needs at least one night between the flights.'}
          </small>
        </div>
      )}
    </div>
  );
}
