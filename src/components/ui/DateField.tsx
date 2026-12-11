import { useEffect, useState } from 'react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: string | number) => String(n).padStart(2, '0');

interface Parts { d: string; m: string; y: string }

function split(iso: string): Parts {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? { y: m[1], m: String(Number(m[2])), d: String(Number(m[3])) } : { d: '', m: '', y: '' };
}

/** "YYYY-MM-DD" when the three parts make a real calendar date, else "". */
export function joinDate({ d, m, y }: Parts): string {
  if (!/^\d{4}$/.test(y) || !m || !d) return '';
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return dt.getUTCFullYear() === Number(y) && dt.getUTCMonth() === Number(m) - 1 && dt.getUTCDate() === Number(d) ? iso : '';
}

interface Props {
  id: string;
  value: string; // "YYYY-MM-DD" or ""
  onChange: (iso: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  label: string; // for the three inputs' accessible names
}

/** Day / month / year as three plain fields: the year is a normal 4-digit box, so it always
 *  takes typing (the browser's date picker drops or mangles the year in some browsers). */
export function DateField({ id, value, onChange, disabled, invalid, describedBy, label }: Props) {
  const [parts, setParts] = useState<Parts>(() => split(value));

  // A value set from outside (draft restored, form reset) replaces what's shown.
  // A half-typed date reports "" upward, so "" only clears the fields when they held a full date.
  useEffect(() => {
    const shown = joinDate(parts);
    if (value && value !== shown) setParts(split(value));
    else if (!value && shown) setParts({ d: '', m: '', y: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const update = (p: Partial<Parts>) => {
    const next = { ...parts, ...p };
    setParts(next);
    onChange(joinDate(next));
  };
  const partial = !!(parts.d || parts.m || parts.y) && !joinDate(parts);
  const yearShort = parts.y.length > 0 && parts.y.length < 4;

  return (
    <div className="datefield" role="group" aria-labelledby={id + '-lbl'} aria-describedby={describedBy}>
      <span id={id + '-lbl'} className="sr-only">{label}</span>
      <select id={id} aria-label={label + ' — day'} value={parts.d} disabled={disabled} aria-invalid={invalid}
        onChange={(e) => update({ d: e.target.value })}>
        <option value="">Day</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}
      </select>
      <select aria-label={label + ' — month'} value={parts.m} disabled={disabled} aria-invalid={invalid}
        onChange={(e) => update({ m: e.target.value })}>
        <option value="">Month</option>
        {MONTHS.map((n, i) => <option key={n} value={String(i + 1)}>{n}</option>)}
      </select>
      <input aria-label={label + ' — year'} inputMode="numeric" autoComplete="off" placeholder="YYYY" maxLength={4}
        value={parts.y} disabled={disabled} aria-invalid={invalid}
        onChange={(e) => update({ y: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
      {partial && (
        <small className="datefield-hint">{yearShort ? 'Enter the full 4-digit year' : !parts.d || !parts.m || !parts.y ? 'Pick day, month and year' : 'That date doesn’t exist'}</small>
      )}
    </div>
  );
}
