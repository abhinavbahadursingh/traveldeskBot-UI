import { useEffect, useState } from 'react';
import { getLimits, type Traveller } from '../../services/book';

interface Props {
  user: string;
  travellers: Traveller[];
  members: string[];
  onMembers: (ids: string[]) => void;
  disabled?: boolean;
}

/** The members after clicking `id`: unticking always works; ticking stops at `max` (null = not known yet). */
export function nextMembers(members: string[], id: string, max: number | null): string[] {
  if (members.includes(id)) return members.filter((m) => m !== id);
  return max !== null && members.length >= max ? members : [...members, id];
}

/** Travel admins only: who gets a ticket on this flight. Everyone is from travellers.json;
 *  people whose details are missing are invited to confirm instead of booked straight away.
 *  The most people one booking may cover comes from the web service (GROUP_MAX); until it
 *  arrives nothing is capped here, and the service still refuses a group that is too big. */
export function GroupPicker({ user, travellers, members, onMembers, disabled }: Props) {
  const [max, setMax] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    getLimits().then((l) => { if (alive && l.group_max > 0) setMax(l.group_max); }, () => undefined);
    return () => { alive = false; };
  }, []);

  const full = max !== null && members.length >= max;
  const toggle = (id: string) => onMembers(nextMembers(members, id, max));
  const ordered = [...travellers].sort((a, b) => (a.id === user ? -1 : b.id === user ? 1 : 0));
  return (
    <fieldset className="bk-members" disabled={disabled}>
      <legend>
        Who&apos;s travelling <small>{members.length}{max !== null ? ' of up to ' + max : ''} selected</small>
      </legend>
      {ordered.map((t) => {
        const on = members.includes(t.id);
        return (
          <label key={t.id} className={on ? 'on' : ''}>
            <input type="checkbox" checked={on} disabled={full && !on} onChange={() => toggle(t.id)} />
            <span className="nm">{t.name}{t.id === user ? ' (you)' : ''}</span>
            <small>{!t.ready ? 'Profile needs fixing' : t.passport_on_file === false ? 'May be asked for details' : 'Ready'}</small>
          </label>
        );
      })}
      <p className="bk-fine" style={{ margin: 0 }}>
        {full && <>That’s the most for one booking ({max}). Book the rest separately. </>}
        Each person gets their own ticket. Anyone missing passenger details is invited to add them and confirm.
      </p>
    </fieldset>
  );
}
