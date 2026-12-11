import { Icon } from '../../components/ui/Icon';
import { formatDate, price } from '../../lib/trips';
import { STAY_STATUS, type StayBooking } from '../../services/hotelSearch';

/** A stay booking's state, as a card: the one just made (big) or one of "Your stays". */
export function StayStatusCard({ b, onClose }: { b: StayBooking; onClose?: () => void }) {
  const s = STAY_STATUS[b.status];
  return (
    <div className={'bk-panel ht-status t-' + s.tone} role="status" aria-live="polite">
      <span className="ht-status-ic" aria-hidden="true">
        {s.tone === 'wait' ? <span className="bk-spin" /> : <Icon name={s.tone === 'ok' ? 'check' : s.tone === 'bad' ? 'warn' : 'info'} size={20} />}
      </span>
      <div>
        <b>{b.status === 'booked' ? 'Your stay is booked' : b.status === 'booking' ? 'Booking your stay…' : s.label}</b>
        <p>{b.hotel_name} · {b.room_name} · {formatDate(b.check_in)} – {formatDate(b.check_out)} · {price(b.price, b.currency)}</p>
        <p className="ht-status-msg">{b.message}</p>
        {b.confirmation && <p className="ht-conf">Confirmation <b>{b.confirmation}</b></p>}
      </div>
      {onClose && b.final && (
        <button type="button" className="bk-ghost bk-modal-x" aria-label="Dismiss" onClick={onClose}><Icon name="close" size={15} /></button>
      )}
    </div>
  );
}

export function StayList({ stays }: { stays: StayBooking[] }) {
  if (!stays.length) return null;
  return (
    <section className="bk-panel ht-stays" aria-labelledby="ht-stays-h">
      <h2 id="ht-stays-h">Your stays</h2>
      <ul>
        {stays.map((b) => {
          const s = STAY_STATUS[b.status];
          return (
            <li key={b.id}>
              {b.photo ? <img src={b.photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="ht-nophoto"><Icon name="bed" size={18} aria-hidden="true" /></span>}
              <div>
                <b>{b.hotel_name}</b>
                <small>{b.city} · {formatDate(b.check_in)} – {formatDate(b.check_out)}</small>
                {b.confirmation && <small>Conf. {b.confirmation}</small>}
              </div>
              <span className={'ht-pill t-' + s.tone}>{s.label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
