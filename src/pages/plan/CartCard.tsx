import { useEffect, useRef } from 'react';
import { Icon } from '../../components/ui/Icon';
import { fmt } from '../../lib/format';
import type { Plan } from '../../services/plan';

interface CartProps {
  plan: Plan;
  busy: boolean;
  /** The owner, before checkout: items can be left out and the plan unlocked. */
  editable: boolean;
  onItem: (id: string, included: boolean) => void;
  onUnlock: () => void;
  onCheckout: () => void;
}

/** A locked plan: what checkout books, each item with its price, and the total. */
export function CartCard({ plan, busy, editable, onItem, onUnlock, onCheckout }: CartProps) {
  const cart = plan.cart;
  if (!cart) return null;
  const booking = !!plan.booking;
  return (
    <section className="bk-panel pl-cart fade" aria-labelledby="pl-cart-h">
      <div className="pl-cart-top">
        <span className="bk-logo" aria-hidden="true"><Icon name="lock" size={16} /></span>
        <div>
          <h2 id="pl-cart-h">{booking ? 'Booking your cart' : 'Your cart'}</h2>
          <small className="bk-quiet">
            {booking ? 'Checked out.' : 'Plan locked. Nothing changes until you unlock it.'}
          </small>
        </div>
      </div>
      <ul className="pl-cart-items">
        {cart.items.map((i) => (
          <li key={i.id} className={i.included ? '' : 'out'}>
            <Icon name={i.kind === 'stay' ? 'bed' : 'plane'} size={18} aria-hidden="true" />
            <div className="pl-cart-what">
              <b>{i.title}</b>
              {i.sub && <small>{i.sub}</small>}
              <small className="bk-quiet">{i.included ? i.note : 'Left out: not booked at checkout.'}</small>
            </div>
            <span className="pl-cart-price">{fmt(i.price)}</span>
            {editable && !i.required && (
              <button type="button" className="bk-link" disabled={busy} onClick={() => onItem(i.id, !i.included)}>
                {i.included ? 'Remove' : 'Add back'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="pl-cart-total">
        <span>Total at checkout</span>
        <b>{fmt(cart.total)}</b>
      </div>
      {cart.notInCart && <small className="bk-quiet">{cart.notInCart}</small>}
      {editable && (
        <div className="pl-cart-actions">
          <button type="button" className="bk-chip" onClick={onUnlock} disabled={busy}>
            <Icon name="unlock" size={15} aria-hidden="true" />Unlock to change
          </button>
          <button type="button" className="bk-primary" onClick={onCheckout} disabled={busy}>
            Check out · {fmt(cart.total)}<Icon name="arrowRight" size={16} />
          </button>
        </div>
      )}
    </section>
  );
}

interface LockedProps {
  change: string;
  onUnlock: () => void;
  onKeep: () => void;
}

/** A change said or typed while the plan is locked: unlock and make it, or keep the cart. */
export function LockedChange({ change, onUnlock, onKeep }: LockedProps) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => { ok.current?.focus(); }, []);
  return (
    <section className="bk-panel pl-confirm fade" role="alertdialog" aria-labelledby="pl-locked-q" aria-describedby="pl-locked-note">
      <span className="bk-logo" aria-hidden="true"><Icon name="lock" size={16} /></span>
      <div className="pl-confirm-text">
        <b id="pl-locked-q">Your plan is locked. Unlock it and make this change?</b>
        <small id="pl-locked-note">“{change}”. Unlocking empties the cart; lock again when the plan is right.</small>
      </div>
      <div className="pl-confirm-actions">
        <button type="button" className="bk-chip" onClick={onKeep}>Keep locked</button>
        <button ref={ok} type="button" className="bk-primary" onClick={onUnlock}>Unlock and change</button>
      </div>
    </section>
  );
}
