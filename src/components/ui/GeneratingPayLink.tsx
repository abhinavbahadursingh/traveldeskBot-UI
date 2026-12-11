import type { Booking } from '../../services/bookings';

/** Statuses where the bot is still getting the payment link from LetsFG (after Confirm,
 *  before awaiting_payment / awaiting_approval). DRY_RUN's "picked" never gets one. */
const GENERATING = new Set(['web_confirmed', 'confirmed', 'booking_started', 'web_docs_ready']);

export function isGeneratingPayLink(b: Pick<Booking, 'status' | 'raw'>): boolean {
  if (GENERATING.has(b.status)) return true;
  // The status can flip a moment before the link itself is stored.
  return b.status === 'awaiting_payment' && !(b.raw.pay_url || '').startsWith('https://');
}

/** Spinner + "Generating payment link…" while the bot asks LetsFG for the secure pay page. */
export function GeneratingPayLink({ compact = false }: { compact?: boolean }) {
  return (
    <div className={'genpay' + (compact ? ' compact' : '')} role="status" aria-live="polite">
      <span className="genpay-spin" aria-hidden="true" />
      <div>
        <div className="genpay-t">Generating payment link<span className="genpay-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></div>
        {!compact && <div className="genpay-s">Getting a secure pay page from LetsFG. This usually takes a few seconds — it appears here by itself.</div>}
      </div>
    </div>
  );
}
