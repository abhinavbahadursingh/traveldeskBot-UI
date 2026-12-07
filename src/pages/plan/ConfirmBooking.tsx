import { useEffect, useRef } from 'react';
import { Icon } from '../../components/ui/Icon';
import { fmt } from '../../lib/format';
import { routeTitle } from '../../lib/planView';
import type { Plan } from '../../services/plan';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function short(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? +m[3] + ' ' + MON[+m[2] - 1] : '';
}

/** "Book Delhi → Goa, 15 Dec – 18 Dec, 2 travellers, ₹27,000?" from what the plan holds. */
export function confirmQuestion(plan: Plan): string {
  const t = plan.trip;
  const when = short(t.start) + (t.end && t.end !== t.start && short(t.end) ? ' – ' + short(t.end) : '');
  const who = t.travellers ? t.travellers + (t.travellers === 1 ? ' traveller' : ' travellers') : '';
  const total = plan.cart?.total != null ? fmt(plan.cart.total) : '';
  return 'Book ' + [routeTitle(plan), when, who, total].filter(Boolean).join(', ') + '?';
}

/** What Confirm books: the flight now, the stay later, or the flight only. */
export function confirmNote(plan: Plan, byVoice: boolean): string {
  const stay = plan.cart?.items.find((i) => i.id === 'stay');
  const what = stay?.included
    ? 'Confirm books the flight; the stay is booked once LetsFG allows it, 24 hours after the ticket.'
    : 'Confirm books the flight only.';
  return (byVoice ? 'You asked by voice, so check the cities and dates. ' : '') + what;
}

interface Props {
  plan: Plan;
  byVoice?: boolean;
  onConfirm: () => void;
  onEdit: () => void;
}

/** Spoken requests can mishear a city or a date: before booking, the traveller sees exactly what will be booked. */
export function ConfirmBooking({ plan, byVoice = true, onConfirm, onEdit }: Props) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => { ok.current?.focus(); }, []);
  return (
    <section className="bk-panel pl-confirm fade" role="alertdialog" aria-labelledby="pl-confirm-q" aria-describedby="pl-confirm-note">
      <span className="bk-logo" aria-hidden="true"><Icon name="check" size={16} /></span>
      <div className="pl-confirm-text">
        <b id="pl-confirm-q">{confirmQuestion(plan)}</b>
        <small id="pl-confirm-note">{confirmNote(plan, byVoice)}</small>
      </div>
      <div className="pl-confirm-actions">
        <button type="button" className="bk-chip" onClick={onEdit}>Not yet</button>
        <button ref={ok} type="button" className="bk-primary" onClick={onConfirm}>Confirm</button>
      </div>
    </section>
  );
}
