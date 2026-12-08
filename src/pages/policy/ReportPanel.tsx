import { Fragment, useEffect, useState } from 'react';
import { fmt } from '../../lib/format';
import { reportCsv, type PolicyReport as Report } from '../../lib/policy';
import { PolicyApiError, getReport } from '../../services/policy';

const month = (d: Date) => d.toISOString().slice(0, 7);

/** The report tab of the admin console: out-of-policy and can't-check bookings by person and
 *  month, with reasons and the spend over the cap; CSV export. Admins only (the service checks). */
export function ReportPanel() {
  const now = new Date();
  const [from, setFrom] = useState(month(new Date(now.getFullYear(), now.getMonth() - 2, 15)));
  const [to, setTo] = useState(month(now));
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    setError(null);
    getReport(from, to)
      .then((r) => { if (!gone) setReport(r); })
      .catch((e) => { if (!gone) { setReport(null); setError(e instanceof PolicyApiError ? e.message : 'Couldn’t load the report.'); } });
    return () => { gone = true; };
  }, [from, to]);

  const download = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([reportCsv(report)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `out-of-policy-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="adm-policy">
      <section className="sp-card">
        <p className="bk-fine" style={{ marginBottom: 10 }}>By traveller and month, with their reasons and what was spent over the cap. “Can’t check”: bookings some rule couldn’t be checked for (the offer lacked the data).</p>
        <div className="sp-acts" style={{ justifyContent: 'flex-start' }}>
          <label className="sp-field"><span>From</span><input type="month" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
          <label className="sp-field"><span>To</span><input type="month" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
          <span style={{ flex: 1 }} />
          <button type="button" className="bk-primary" onClick={download} disabled={!report?.rows.length}>Export CSV</button>
        </div>
      </section>
      {error && <p className={error.includes('admin') ? 'sp-banner' : 'bk-err'} role="alert">{error}</p>}
      {report && (
        <section className="sp-card" aria-live="polite">
          <p><b>{report.total_count}</b> out-of-policy {report.total_count === 1 ? 'booking' : 'bookings'} · <b>{fmt(report.total_excess_inr)}</b> over the caps · <b>{report.total_unchecked ?? 0}</b> couldn’t be checked</p>
          {!report.rows.length ? <p className="bk-quiet">None in these months.</p> : (
            <table className="sp-table">
              <thead><tr><th>Month</th><th>Traveller</th><th>Out of policy</th><th>Can’t check</th><th>Over the cap</th><th /></tr></thead>
              <tbody>
                {report.rows.map((r) => {
                  const id = r.user + r.month;
                  return (
                    <Fragment key={id}>
                      <tr>
                        <td>{r.month}</td><td>{r.name}</td><td>{r.count}</td><td>{r.unchecked_count ?? 0}</td><td>{fmt(r.excess_inr)}</td>
                        <td><button type="button" className="bk-link" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>{open === id ? 'Hide' : 'Reasons'}</button></td>
                      </tr>
                      {open === id && r.bookings.map((b) => (
                        <tr key={b.id}>
                          <td colSpan={6}>
                            <b>{b.summary || b.kind}</b> · {b.status === 'unknown' ? 'Can’t check' : 'Out of policy'} · v{b.version} · {b.mode}{b.created_at ? ' · ' + new Date(b.created_at).toLocaleDateString() : ''}
                            <ul style={{ margin: '4px 0' }}>{(b.violations.length ? b.violations : b.unchecked ?? []).map((v) => <li key={v.message}>{v.message}</li>)}</ul>
                            <span>Reason: {b.reason || <i>none given</i>}</span>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
