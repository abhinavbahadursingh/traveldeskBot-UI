import { useState } from 'react';
import type { PairView } from '../../lib/legs';
import type { ReturnLegAction } from '../../services/book';
import { fmt } from '../../lib/format';
import { Icon } from '../../components/ui/Icon';

interface Props {
  pair: PairView;
  busy: boolean;
  note: string | null; // what the last choice did ("The travel desk has been told…")
  error: string | null;
  onAction: (a: ReturnLegAction) => void;
}

const TONE: Record<string, string> = { issued: 'g', dry_run: 'b', failed: 'r', cancelled: 'r', payment: 'a', replaced: '', waiting: '', booking: 'b' };

/** Two separate tickets after Confirm: each leg with its own status and PNR. When the return
 *  fails after the outbound is ticketed: Retry / Find another return flight / Cancel outbound
 *  (it alerts the travel desk; nothing is cancelled automatically). Same choices as Slack. */
export function TwoTickets({ pair, busy, note, error, onAction }: Props) {
  const [askCancel, setAskCancel] = useState(false);
  return (
    <div className="bk-pair">
      <div>
        <span className={pair.ok ? 'success' : 'warn'} aria-hidden="true">
          {pair.ok ? <Icon name="check" size={26} style={{ strokeWidth: 2.4 }} /> : <Icon name="warn" size={22} />}
        </span>
        <div className="bk-eyebrow">Your trip · 2 separate tickets</div>
        <h3 id="bk-sum">{pair.title}</h3>
        <p className="sub" style={{ lineHeight: 1.5 }}>{pair.text}</p>
      </div>
      <ol className="bk-pair-legs" aria-label="Your two tickets">
        {pair.legs.map((l) => (
          <li key={l.leg} className={'bk-pair-leg ' + l.state}>
            <div className="bk-pair-h">
              <b>{l.leg === 'outbound' ? 'Outbound' : 'Return'}</b>
              <span className={'bk-tag ' + (TONE[l.state] || '')}>{l.label}</span>
            </div>
            {l.summary && <div className="bk-pair-sum">{l.summary}</div>}
            <div className="bk-pair-meta">
              {l.id != null && <span>#{l.id}</span>}
              {l.pnr && <span>PNR <b>{l.pnr}</b></span>}
              {l.price != null && <span>{fmt(l.price)}</span>}
            </div>
            {l.detail && <div className="bk-pair-why">{l.detail}</div>}
          </li>
        ))}
      </ol>
      {pair.total != null && <div className="bk-total" style={{ marginTop: 0 }}><span style={{ fontWeight: 600 }}>Total for both</span><b>{fmt(pair.total)}</b></div>}
      {error && <p className="bk-err" role="alert">{error}</p>}
      {note && <p className="bk-fine" role="status" style={{ margin: 0 }}>{note}</p>}
      {pair.returnFailed && !askCancel && (
        <div className="bk-pair-acts" role="group" aria-label="What to do with the return flight">
          <button className="bk-primary bk-full" onClick={() => onAction('retry')} disabled={busy}>{busy ? 'Working…' : 'Retry return'}</button>
          <button className="bk-sec" onClick={() => onAction('alternative')} disabled={busy}>Find another return flight</button>
          <button className="bk-sec bk-danger" onClick={() => setAskCancel(true)} disabled={busy}>Cancel outbound (alerts ops)</button>
        </div>
      )}
      {pair.returnFailed && askCancel && (
        <div className="bk-pair-confirm" role="alertdialog" aria-labelledby="bk-cancel-q" aria-describedby="bk-cancel-d">
          <b id="bk-cancel-q">Ask the travel desk to cancel your outbound ticket?</b>
          <p id="bk-cancel-d" className="bk-fine" style={{ margin: 0 }}>
            This alerts the travel desk and the ops channel. Nothing is cancelled automatically: they cancel it with the airline and confirm with you.
          </p>
          <div className="bk-pair-acts">
            <button className="bk-primary bk-danger-fill" onClick={() => { setAskCancel(false); onAction('cancel_outbound'); }} disabled={busy} autoFocus>Alert the travel desk</button>
            <button className="bk-sec" onClick={() => setAskCancel(false)} disabled={busy}>Back</button>
          </div>
        </div>
      )}
    </div>
  );
}
