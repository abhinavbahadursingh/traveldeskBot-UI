import { useRef, useState, type FormEvent } from 'react';
import { trapTab } from '../../components/HotelDetailsModal';
import { PolicyBadge } from '../../components/PolicyBadge';
import { Icon } from '../../components/ui/Icon';
import { MAX_REASON, MIN_REASON, policyGate, policyReasons, reasonProblem, type PolicyEvaluation } from '../../lib/policy';
import { formatDate, price } from '../../lib/trips';
import { useDialogFocus } from '../../lib/useDialogFocus';

/** One room of one hotel, as the dialog confirms it. */
export interface StayPick {
  hotelId: string;
  hotelName: string;
  photo: string | null;
  roomKey: number;
  roomName: string;
  board: string | null;
  total: number | null;
  currency: string;
  refundable: boolean | null;
  terms: string | null;
  policy: PolicyEvaluation | null;
}

interface Props {
  pick: StayPick;
  guest: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  busy: boolean;
  error: string | null;
  /** The service asked for a reason although the badge didn't (the policy changed). */
  needReason: boolean;
  onBook: (reason: string | null) => void;
  onCancel: () => void;
}

/** "Book this stay?": the room, dates, guest and total, the travel policy, then Book. */
export function BookStayDialog({ pick, guest, checkIn, checkOut, nights, rooms, busy, error, needReason, onBook, onCancel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  const gate = needReason ? 'reason' : policyGate(pick.policy);
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const problem = gate === 'reason' ? reasonProblem(reason) : null;
  const reasons = policyReasons(pick.policy);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (gate === 'blocked' || problem) return;
    onBook(gate === 'reason' ? reason.trim().replace(/\s+/g, ' ') : null);
  };

  return (
    <div className="bk-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div ref={box} className="bk-modal-box ht-confirm" role="dialog" aria-modal="true" aria-labelledby="ht-confirm-h"
        onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.stopPropagation(); onCancel(); } else trapTab(e, box.current); }}>
        <form onSubmit={submit} noValidate>
          <div className="bk-modal-h">
            <h2 id="ht-confirm-h">Book this stay?</h2>
            <button type="button" className="bk-ghost bk-modal-x" aria-label="Close" onClick={onCancel} disabled={busy}><Icon name="close" size={16} /></button>
          </div>

          <div className="ht-confirm-hotel">
            {pick.photo ? <img src={pick.photo} alt="" referrerPolicy="no-referrer" /> : <span className="ht-nophoto"><Icon name="bed" size={24} aria-hidden="true" /></span>}
            <div>
              <b>{pick.hotelName}</b>
              <span>{pick.roomName}{pick.board ? ' · ' + pick.board : ''}</span>
            </div>
          </div>

          <dl className="ht-confirm-facts">
            <dt>Dates</dt><dd>{formatDate(checkIn)} – {formatDate(checkOut)} · {nights} {nights === 1 ? 'night' : 'nights'}</dd>
            <dt>Guest</dt><dd>{guest}{rooms > 1 ? ' · ' + rooms + ' rooms' : ''}</dd>
            <dt>Cancellation</dt>
            <dd className={pick.refundable ? 'ok' : pick.refundable === false ? 'no' : ''}>
              {pick.terms || (pick.refundable ? 'Free cancellation' : pick.refundable === false ? 'Non-refundable' : 'Not stated')}
            </dd>
            <dt>Total</dt><dd className="ht-confirm-total">{price(pick.total, pick.currency)}</dd>
          </dl>

          {pick.policy && pick.policy.status !== 'in' && (
            <div className={'ht-policy ' + (gate === 'blocked' ? 'bad' : '')}>
              <PolicyBadge policy={pick.policy} />
              {reasons.length > 0 && <ul>{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
              {gate === 'blocked' && <p>This stay can’t be booked under your company’s travel policy. Pick another room or hotel.</p>}
            </div>
          )}
          {gate === 'reason' && (
            <label className="pr-field ht-reason">
              <span>Why is this stay needed?</span>
              <textarea value={reason} rows={3} maxLength={MAX_REASON} autoFocus
                aria-invalid={touched && !!problem} aria-describedby="ht-reason-hint"
                onChange={(e) => setReason(e.target.value)} onBlur={() => setTouched(true)} />
              <small id="ht-reason-hint" className={touched && problem ? 'pr-err' : ''}>
                {touched && problem ? problem : `At least ${MIN_REASON} characters. Your travel admin sees it.`}
              </small>
            </label>
          )}

          <p className="ht-confirm-note">
            <Icon name="lock" size={14} aria-hidden="true" /> Booked with the hotel supplier in your name, from your traveller profile.
            The price is checked again when you book.
          </p>
          {error && <p className="bk-err" role="alert">{error}</p>}

          <div className="ht-confirm-acts">
            <button type="button" className="bk-sec" onClick={onCancel} disabled={busy}>Cancel</button>
            <button type="submit" className="bk-primary" disabled={busy || gate === 'blocked'}>
              {busy ? 'Booking…' : 'Book for ' + price(pick.total, pick.currency)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
