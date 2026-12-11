import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { GroupEntry } from '../../services/book';
import * as bookings from '../../services/bookings';
import type { Booking } from '../../services/bookings';
import { progressFor } from '../../lib/bookProgress';
import { isActive } from '../../lib/status';
import { fmt } from '../../lib/format';

const POLL_MS = 5000;
const STATE_TITLE = { booking: 'Booking', invited: 'Invited', skipped: 'Not booked' } as const;

/** After a group booking: every traveller's booking, followed live, with each payment link. */
export function GroupStatus({ entries, title, onAnother }: { entries: GroupEntry[]; title: string; onAnother: () => void }) {
  const [rows, setRows] = useState<Record<number, Booking>>({});

  useEffect(() => {
    const ids = entries.filter((e) => e.state !== 'skipped' && e.booking_id).map((e) => e.booking_id!);
    let stop = false;
    let timer = 0;
    const load = async () => {
      const got = await Promise.all(ids.map((id) => bookings.get(id).catch(() => null)));
      if (stop) return;
      const next: Record<number, Booking> = {};
      got.forEach((b) => { if (b) next[b.id] = b; });
      setRows(next);
      if (got.some((b) => !b || isActive(b.status))) timer = window.setTimeout(load, POLL_MS);
    };
    load();
    return () => { stop = true; clearTimeout(timer); };
  }, [entries]);

  const total = entries.reduce((sum, e) => sum + ((e.booking_id && rows[e.booking_id]?.price) || 0), 0);
  return (
    <section className="bk-panel bk-trip" aria-labelledby="bk-grp" aria-live="polite">
      <div className="bk-eyebrow">Group booking</div>
      <h3 id="bk-grp">{title}</h3>
      <ul className="bk-group">
        {entries.map((e) => {
          const b = e.booking_id ? rows[e.booking_id] : undefined;
          const live = e.state !== 'skipped' && b;
          const pr = live ? progressFor(b.status, b.raw.pnr) : null;
          const pay = live && b.status === 'awaiting_payment' && b.raw.pay_url?.startsWith('https://') ? b.raw.pay_url : null;
          return (
            <li key={e.traveller} className={e.state}>
              <div className="top">
                <b>{e.name}</b>
                <span className="tag">{pr ? pr.title : STATE_TITLE[e.state]}</span>
              </div>
              <small>{e.booking_id ? '#' + e.booking_id + ' · ' : ''}{live && b.status === 'awaiting_confirm' ? e.message : pr ? pr.text : e.message}</small>
              {pay && (
                <a className="bk-primary bk-full" href={pay} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
                  Pay for {e.name.split(' ')[0]}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {total > 0 && <div className="bk-total" style={{ marginTop: 0 }}><span style={{ fontWeight: 600 }}>Total, all bookings</span><b>{fmt(total)}</b></div>}
      <Link className="bk-sec" to="/trips?view=bookings">Track in bookings</Link>
      <button className="bk-sec" onClick={onAnother}>Book another trip</button>
    </section>
  );
}
