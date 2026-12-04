import { useEffect, useRef } from 'react';
import { Icon } from '../../components/ui/Icon';
import { routeTitle } from '../../lib/planView';
import type { Plan } from '../../services/plan';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function short(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? +m[3] + ' ' + MON[+m[2] - 1] : '';
}

/** "Book Delhi → Goa, 15 Dec – 18 Dec, 2 travellers?" from what the plan holds. */
export function confirmQuestion(plan: Plan): string {
  const t = plan.trip;
  const when = short(t.start) + (t.end && t.end !== t.start && short(t.end) ? ' – ' + short(t.end) : '');
  const who = t.travellers ? t.travellers + (t.travellers === 1 ? ' traveller' : ' travellers') : '';
  return 'Book ' + [routeTitle(plan), when, who].filter(Boolean).join(', ') + '?';
}

interface Props {
  plan: Plan;
  onConfirm: () => void;
  onEdit: () => void;
}

/** Spoken requests can mishear a city or a date: before booking, the traveller sees exactly what will be booked. */
export function ConfirmBooking({ plan, onConfirm, onEdit }: Props) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => { ok.current?.focus(); }, []);
  return (
    <section className="bk-panel pl-confirm fade" role="alertdialog" aria-labelledby="pl-confirm-q" aria-describedby="pl-confirm-note">
      <span className="bk-logo" aria-hidden="true"><Icon name="check" size={16} /></span>
      <div className="pl-confirm-text">
        <b id="pl-confirm-q">{confirmQuestion(plan)}</b>
        <small id="pl-confirm-note">You asked by voice, so check the cities and dates. Confirm books the flight; the stay is booked once LetsFG allows it, 24 hours after the ticket.</small>
      </div>
      <div className="pl-confirm-actions">
        <button type="button" className="bk-chip" onClick={onEdit}>Edit</button>
        <button ref={ok} type="button" className="bk-primary" onClick={onConfirm}>Confirm</button>
      </div>
    </section>
  );
}
