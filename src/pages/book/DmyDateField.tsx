import { useEffect, useRef, useState } from 'react';
import { fromDmy, maskDmy, toDmy } from '../../lib/trip';

interface Props {
  id: string;
  value: string; // "YYYY-MM-DD" or ""
  onChange: (iso: string) => void;
  min?: string; // "YYYY-MM-DD"
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  label: string; // the calendar button's name: "Choose departure date"
}

/** A date typed or shown as dd/mm/yyyy, whatever the browser's locale, with a calendar
 *  button that opens the browser's own picker (the native input stays hidden). */
export function DmyDateField({ id, value, onChange, min, disabled, invalid, describedBy, label }: Props) {
  const [text, setText] = useState(() => toDmy(value));
  const native = useRef<HTMLInputElement>(null);

  // A value set from outside (read from the request, a chip, the picker) replaces what's shown.
  useEffect(() => {
    if (fromDmy(text) !== value) setText(toDmy(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const typed = (raw: string) => {
    const next = maskDmy(raw);
    setText(next);
    const iso = fromDmy(next);
    if (iso || !next) onChange(iso);
  };
  const tooEarly = !!(min && value && value < min);
  const bad = (!!text && !fromDmy(text) && text.length >= 8) || tooEarly;

  const openPicker = () => {
    const el = native.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus(); // older browsers: no showPicker
    }
  };

  return (
    <div className={'bk-dmy' + (invalid || bad ? ' bad' : '')}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        value={text}
        disabled={disabled}
        aria-invalid={invalid || bad || undefined}
        aria-describedby={describedBy}
        onChange={(e) => typed(e.target.value)}
        onBlur={() => { const iso = fromDmy(text); if (iso) setText(toDmy(iso)); }}
      />
      <button type="button" className="bk-dmy-btn" aria-label={label} onClick={openPicker} disabled={disabled}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
      </button>
      <input
        ref={native}
        className="bk-dmy-native"
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        min={min}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
