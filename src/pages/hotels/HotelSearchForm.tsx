import { useState, type FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { nightsBetween, queryProblems, type HotelQuery } from '../../services/hotelSearch';

interface Props {
  initial: HotelQuery;
  today: string;
  busy: boolean;
  onSearch: (q: HotelQuery) => void;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Where, when and who: the /hotels search. Checked here first, then again by the service. */
export function HotelSearchForm({ initial, today, busy, onSearch }: Props) {
  const [q, setQ] = useState<HotelQuery>(initial);
  const [tried, setTried] = useState(false);
  const problems = queryProblems(q, today);
  const shown = tried ? problems : {};
  const nights = nightsBetween(q.check_in, q.check_out);

  const set = <K extends keyof HotelQuery>(k: K, v: HotelQuery[K]) => setQ((p) => {
    const next = { ...p, [k]: v };
    // moving check-in past check-out keeps the same length of stay
    if (k === 'check_in' && typeof v === 'string' && v && (!p.check_out || p.check_out <= v)) {
      next.check_out = addDays(v, Math.max(1, nightsBetween(p.check_in, p.check_out) || 1));
    }
    if (k === 'adults' && next.rooms > next.adults) next.rooms = next.adults;
    return next;
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(problems).length) return;
    onSearch({ ...q, city: q.city.trim(), near: q.near.trim() });
  };

  const err = (k: keyof HotelQuery) => (shown[k] ? { 'aria-invalid': true as const, 'aria-describedby': 'ht-' + k + '-e' } : {});
  const msg = (k: keyof HotelQuery) => shown[k] && <small className="ht-bad" id={'ht-' + k + '-e'}>{shown[k]}</small>;

  return (
    <form className="bk-panel ht-form" onSubmit={submit} noValidate aria-label="Search hotels">
      <label className="ht-f ht-where">
        <span>Where</span>
        <div className="ht-input-ic">
          <Icon name="pin" size={17} aria-hidden="true" />
          <input value={q.city} onChange={(e) => set('city', e.target.value)} placeholder="City, e.g. Goa or Bengaluru"
            maxLength={80} autoComplete="off" {...err('city')} />
        </div>
        {msg('city')}
      </label>
      <label className="ht-f ht-near">
        <span>Near <i>(optional)</i></span>
        <input value={q.near} onChange={(e) => set('near', e.target.value)} placeholder="Area or landmark" maxLength={80} autoComplete="off" />
      </label>
      <label className="ht-f">
        <span>Check-in</span>
        <input type="date" value={q.check_in} min={today} onChange={(e) => set('check_in', e.target.value)} {...err('check_in')} />
        {msg('check_in')}
      </label>
      <label className="ht-f">
        <span>Check-out {nights > 0 && <i>· {nights} {nights === 1 ? 'night' : 'nights'}</i>}</span>
        <input type="date" value={q.check_out} min={q.check_in || today} onChange={(e) => set('check_out', e.target.value)} {...err('check_out')} />
        {msg('check_out')}
      </label>
      <div className="ht-f">
        <span id="ht-guests-l">Guests</span>
        <Stepper label="Guests" labelledBy="ht-guests-l" value={q.adults} min={1} max={9} onChange={(n) => set('adults', n)} />
      </div>
      <div className="ht-f">
        <span id="ht-rooms-l">Rooms</span>
        <Stepper label="Rooms" labelledBy="ht-rooms-l" value={q.rooms} min={1} max={Math.min(5, q.adults)} onChange={(n) => set('rooms', n)} />
        {msg('rooms')}
      </div>
      <button type="submit" className="bk-primary ht-go" disabled={busy}>
        <Icon name="search" size={17} aria-hidden="true" /> {busy ? 'Searching…' : 'Search hotels'}
      </button>
    </form>
  );
}

function Stepper({ label, labelledBy, value, min, max, onChange }: { label: string; labelledBy: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="ht-step" role="group" aria-labelledby={labelledBy}>
      <button type="button" aria-label={'Fewer ' + label.toLowerCase()} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={'More ' + label.toLowerCase()} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
