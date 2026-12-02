import type { Traveller } from '../../services/book';

interface Props {
  user: string;
  travellers: Traveller[];
  members: string[];
  onMembers: (ids: string[]) => void;
  disabled?: boolean;
}

const MAX = 9; // the bot books at most 9 travellers at once

/** Travel admins only: who gets a ticket on this flight. Everyone is from travellers.json;
 *  people whose details are missing are invited to confirm instead of booked straight away. */
export function GroupPicker({ user, travellers, members, onMembers, disabled }: Props) {
  const toggle = (id: string) =>
    onMembers(members.includes(id) ? members.filter((m) => m !== id) : [...members, id].slice(0, MAX));
  const ordered = [...travellers].sort((a, b) => (a.id === user ? -1 : b.id === user ? 1 : 0));
  return (
    <fieldset className="bk-members" disabled={disabled}>
      <legend>Who&apos;s travelling <small>{members.length} selected</small></legend>
      {ordered.map((t) => (
        <label key={t.id} className={members.includes(t.id) ? 'on' : ''}>
          <input type="checkbox" checked={members.includes(t.id)} onChange={() => toggle(t.id)} />
          <span className="nm">{t.name}{t.id === user ? ' (you)' : ''}</span>
          <small>{!t.ready ? 'Profile needs fixing' : t.passport_on_file === false ? 'May be asked for details' : 'Ready'}</small>
        </label>
      ))}
      <p className="bk-fine" style={{ margin: 0 }}>
        Each person gets their own ticket. Anyone missing passenger details is invited to add them and confirm.
      </p>
    </fieldset>
  );
}
