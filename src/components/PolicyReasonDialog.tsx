import { useRef, useState, type FormEvent } from 'react';
import { MIN_REASON, MAX_REASON, policyReasons, reasonProblem, type PolicyEvaluation } from '../lib/policy';
import { useDialogFocus } from '../lib/useDialogFocus';
import { trapTab } from './HotelDetailsModal';

interface Props {
  /** reason: a reason is needed (require_reason); warn: a confirmation (warn mode, or can't check). */
  kind: 'reason' | 'warn';
  /** Each item being booked with its badge ("Flight", "Stay"). */
  items: { label: string; policy: PolicyEvaluation | null }[];
  busy?: boolean;
  error?: string | null;
  onSubmit: (reason: string | null) => void;
  onCancel: () => void;
}

/** Before an out-of-policy booking: lists what's out and why, and asks for a reason (at least
 *  MIN_REASON characters) or a confirmation. The service checks again when it books. */
export function PolicyReasonDialog({ kind, items, busy, error, onSubmit, onCancel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const problem = kind === 'reason' ? reasonProblem(reason) : null;
  const shown = items.filter((i) => i.policy && i.policy.status !== 'in');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem) return;
    onSubmit(kind === 'reason' ? reason.trim().replace(/\s+/g, ' ') : null);
  };
  return (
    <div className="bk-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div ref={box} className="bk-modal-box pr-box" role="dialog" aria-modal="true" aria-labelledby="pr-title"
        onKeyDown={(e) => { if (e.key === 'Escape' && !busy) onCancel(); trapTab(e, box.current); }}>
        <form onSubmit={submit} noValidate>
          <div className="bk-modal-h">
            <h2 id="pr-title">{kind === 'reason' ? 'Out of the travel policy' : 'Check before booking'}</h2>
          </div>
          <div className="pr-body">
            {shown.map((i) => (
              <div key={i.label} className="pr-item">
                <b>{i.label}</b>
                <ul>{policyReasons(i.policy).map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
            ))}
            {kind === 'reason' ? (
              <label className="pr-field">
                <span>Why is it needed?</span>
                <textarea value={reason} rows={3} maxLength={MAX_REASON} autoFocus
                  aria-invalid={touched && !!problem} aria-describedby="pr-hint"
                  onChange={(e) => setReason(e.target.value)} onBlur={() => setTouched(true)} />
                <small id="pr-hint" className={touched && problem ? 'pr-err' : ''}>
                  {touched && problem ? problem : `At least ${MIN_REASON} characters. Your travel admin sees it.`}
                </small>
              </label>
            ) : (
              <p className="pr-note">This booking is outside the travel policy or couldn’t be fully checked. It is recorded for your travel admin.</p>
            )}
            {error && <p className="bk-err" role="alert">{error}</p>}
          </div>
          <div className="pr-acts">
            <button type="button" className="bk-sec" onClick={onCancel} disabled={busy}>Back</button>
            <button type="submit" className="bk-primary" disabled={busy || (touched && !!problem)}>
              {busy ? 'Booking…' : kind === 'reason' ? 'Book with this reason' : 'Book anyway'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
