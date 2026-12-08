import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../components/ui/Icon';
import { useDialogFocus } from '../lib/useDialogFocus';
import {
  ApiError, clearSession, deleteTraveller, getAdminUser, getSession, listTravellers, login, logout,
  type AdminList, type AdminTraveller,
} from '../services/admin';
import { Link, Navigate, useParams } from 'react-router-dom';
import { BookNav } from './book/BookNav';
import { TravellerForm } from './admin/TravellerForm';
import { PolicyPanel } from './policy/PolicyPanel';
import { ReportPanel } from './policy/ReportPanel';
import { getMe, usePolicyAdmin, type PolicyMe } from '../services/policy';
import '../styles/book.css';
import '../styles/admin.css';

const fullName = (t: AdminTraveller) => [t.given_name, t.middle_name, t.family_name].filter(Boolean).join(' ') || t.id;

function Ready({ ok, label, why }: { ok: boolean; label: string; why: string }) {
  return (
    <span className={'adm-pill ' + (ok ? 'ok' : 'no')} title={ok ? label + ': ready' : why}>
      <Icon name={ok ? 'check' : 'warn'} size={12} /> {label}
    </span>
  );
}

/** Admin ID + password gate; also used by the Activity page. */
export function LoginForm({ message, onLogin, purpose = 'Sign in to manage travellers.' }: { message: string | null; onLogin: () => void; purpose?: string }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user.trim() || !pass) { setError('Enter your admin ID and password.'); return; }
    setBusy(true);
    setError(null);
    try {
      await login(user.trim(), pass);
      onLogin();
    } catch (err) {
      setError((err as Error).message);
      setPass('');
      setBusy(false);
    }
  };
  const shown = error || message;
  return (
    <form className="bk-panel adm-gate" onSubmit={submit} noValidate>
      <h2>Admin sign-in</h2>
      <p>{purpose}</p>
      {shown && <p className="bk-err" role="alert">{shown}</p>}
      <label className="adm-field" htmlFor="adm-user">
        <span>Admin ID</span>
        <input id="adm-user" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus />
      </label>
      <label className="adm-field" htmlFor="adm-pass">
        <span>Password</span>
        <input id="adm-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" />
      </label>
      <button className="bk-primary adm-signin" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}

function ConfirmDelete({ t, onCancel, onDone }: { t: AdminTraveller; onCancel: () => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    try { await deleteTraveller(t.id); onDone(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <div className="bk-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="bk-modal-box adm-confirm" role="alertdialog" aria-modal="true" aria-labelledby="adm-del-h" aria-describedby="adm-del-p" ref={box}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
        <h2 id="adm-del-h">Remove {fullName(t)}?</h2>
        <p id="adm-del-p">Deletes their travellers.json entry and their encrypted passport and personal details. They won’t be able to book until added again. Past bookings stay.</p>
        {error && <p className="bk-err" role="alert">{error}</p>}
        <div className="adm-actions">
          <button className="bk-ghost" onClick={onCancel}>Cancel</button>
          <button className="bk-primary adm-danger" onClick={go} disabled={busy}>{busy ? 'Removing…' : 'Remove traveller'}</button>
        </div>
      </div>
    </div>
  );
}

type Tab = 'travellers' | 'policy' | 'report';
const TABS: { key: Tab; label: string; path: string }[] = [
  { key: 'travellers', label: 'Travellers', path: '/admin' },
  { key: 'policy', label: 'Travel policy', path: '/admin/policy' },
  { key: 'report', label: 'Policy report', path: '/admin/report' },
];
const MODE: Record<string, string> = { off: 'Off', warn: 'Warn', require_reason: 'Reason needed', block: 'Block' };

/** /admin: the admin console. Travellers (add, edit, remove; their policy grade and travel-admin
 *  flag), the travel policy (create or update; versions) and the out-of-policy report.
 *  Signed in with the admin ID + password; a traveller marked travel admin can also open the
 *  two policy tabs with their own sign-in. The service checks rights on every call. */
export default function Admin() {
  const { tab: raw } = useParams();
  const tab: Tab | null = raw === undefined ? 'travellers' : raw === 'policy' || raw === 'report' ? raw : null;
  const [data, setData] = useState<AdminList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(!getSession());
  const [adminUser, setAdminUser] = useState(getAdminUser());
  const [policy, setPolicy] = useState<PolicyMe | null>(null);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<AdminTraveller | 'new' | null>(null);
  const [removing, setRemoving] = useState<AdminTraveller | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const travelAdmin = usePolicyAdmin(); // signed in as a traveller marked travel admin

  const endSession = useCallback((message: string | null) => {
    clearSession();
    setSignedOut(true);
    setData(null);
    setPolicy(null);
    setError(message);
  }, []);

  const load = useCallback(async () => {
    if (!getSession()) return;
    getMe().then(setPolicy, () => setPolicy(null));
    try {
      setData(await listTravellers());
      setError(null);
    } catch (e) {
      const a = e as ApiError;
      if (a.status === 401) { endSession('Your session ended. Sign in again.'); return; }
      setError(a.message);
    }
  }, [endSession]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    document.title = 'Wayvik — ' + (TABS.find((t) => t.key === tab)?.label ?? 'Admin');
  }, [tab]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 3500); return () => clearTimeout(t); }, [notice]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const all = data?.travellers || [];
    return s ? all.filter((t) => [fullName(t), t.email, t.phone, t.id, t.grade].join(' ').toLowerCase().includes(s)) : all;
  }, [data, q]);

  const counts = useMemo(() => {
    const all = data?.travellers || [];
    return {
      total: all.length,
      intl: all.filter((t) => t.ready.international).length,
      dom: all.filter((t) => t.ready.domestic).length,
      admins: all.filter((t) => t.travel_admin || t.travel_admin_env).length,
    };
  }, [data]);

  if (!tab) return <Navigate to="/admin" replace />;
  // The policy tabs also open for a traveller marked travel admin, without the admin password.
  const viaTraveller = signedOut && tab !== 'travellers' && travelAdmin;
  const gated = signedOut && !viaTraveller;
  const live = policy?.policy;

  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap">
          <BookNav
            active="admin"
            right={signedOut ? <span /> : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {tab === 'travellers' && <button className="bk-iconbtn" aria-label="Refresh travellers" onClick={load}><Icon name="refresh" size={17} /></button>}
                <span className="adm-me">{adminUser}</span>
                <button className="bk-ghost" onClick={async () => { await logout().catch(() => {}); endSession(null); }}>Sign out</button>
              </div>
            )}
          />

          <div className="adm-page">
            <header className="adm-head">
              <div>
                <div className="bk-eyebrow">Admin</div>
                <h1>Admin console</h1>
                <p>Manage who can travel and the company travel policy their bookings are checked against.</p>
              </div>
              {tab === 'travellers' && data && (
                <button className="bk-primary adm-add" onClick={() => setEditing('new')}><Icon name="plus" size={17} /> Add traveller</button>
              )}
            </header>

            {gated ? (
              <LoginForm
                message={error}
                purpose="Sign in to manage travellers and the travel policy."
                onLogin={() => { setAdminUser(getAdminUser()); setSignedOut(false); setError(null); load(); }}
              />
            ) : (
              <>
                {!signedOut && (
                  <div className="adm-kpis">
                    <div className="bk-panel adm-kpi"><h2>Travellers</h2><b>{data ? counts.total : '—'}</b></div>
                    <div className="bk-panel adm-kpi"><h2>Ready for domestic</h2><b>{data ? counts.dom : '—'}<span> / {data ? counts.total : '—'}</span></b></div>
                    <div className="bk-panel adm-kpi"><h2>Ready for international</h2><b>{data ? counts.intl : '—'}<span> / {data ? counts.total : '—'}</span></b></div>
                    <Link to="/admin/policy" className="bk-panel adm-kpi adm-kpi-link">
                      <h2>Travel policy</h2>
                      {live ? <b>v{live.version}<span> · {MODE[live.mode] ?? live.mode}</span></b> : <b className="adm-kpi-none">Not set<span> · create one</span></b>}
                    </Link>
                  </div>
                )}

                <nav className="bk-seg adm-tabs" aria-label="Admin sections">
                  {TABS.map((t) => (
                    <Link key={t.key} to={t.path} className={'bk-seg-opt' + (t.key === tab ? ' on' : '')} aria-current={t.key === tab ? 'page' : undefined}>
                      {t.label}
                      {t.key === 'travellers' && data && <span className="adm-tab-n">{counts.total}</span>}
                    </Link>
                  ))}
                </nav>

                {viaTraveller && (
                  <p className="adm-notice" role="status"><Icon name="info" size={15} /> Signed in as a travel admin. Sign in with the admin ID to manage travellers too.</p>
                )}

                {tab === 'policy' && (
                  <PolicyPanel key={adminUser + String(signedOut)}
                    onSaved={(v) => setPolicy((m) => m && { ...m, policy: { ...(m.policy ?? {}), mode: v.mode, version: v.version } as PolicyMe['policy'] })}
                    onDenied={(status) => { if (!signedOut && status === 401) endSession('Your session ended. Sign in again.'); }} />
                )}
                {tab === 'report' && <ReportPanel key={adminUser + String(signedOut)} />}

                {tab === 'travellers' && (
                  <>
                    {error && <p className="bk-err" role="alert">{error}</p>}
                    {notice && <p className="adm-notice" role="status"><Icon name="check" size={15} /> {notice}</p>}
                    {data && !data.secure_storage && (
                      <p className="adm-warn" role="status"><Icon name="warn" size={15} /> Secure storage is off: set <code>TRAVELDESK_DATA_KEY</code> for the web service to see and edit passport details.</p>
                    )}

                    <section className="bk-panel">
                      <div className="adm-table-h">
                        <div>
                          <h2>All travellers</h2>
                          <p className="adm-sub">Passport and personal details are stored encrypted and never shown here — only whether they’re on file.{counts.admins ? ` ${counts.admins} travel ${counts.admins === 1 ? 'admin' : 'admins'}.` : ''}</p>
                        </div>
                        <label className="adm-search">
                          <Icon name="search" size={16} />
                          <span className="sr-only">Search travellers</span>
                          <input type="search" placeholder="Search name, email, Slack ID, grade" value={q} onChange={(e) => setQ(e.target.value)} />
                        </label>
                      </div>
                      {!data && !error && <p className="adm-empty">Loading…</p>}
                      {data && !shown.length && <p className="adm-empty">{q ? 'No traveller matches “' + q + '”.' : 'No travellers yet. Add the first one.'}</p>}
                      {!!shown.length && (
                        <div className="adm-scroll-x">
                          <table className="adm-table">
                            <thead>
                              <tr><th>Traveller</th><th>Contact</th><th>Passport</th><th>Can book</th><th>Policy</th><th><span className="sr-only">Actions</span></th></tr>
                            </thead>
                            <tbody>
                              {shown.map((t) => (
                                <tr key={t.id}>
                                  <td>
                                    <div className="adm-who">
                                      <span className="bk-avatar" aria-hidden="true">{(t.given_name || '?').charAt(0).toUpperCase()}</span>
                                      <div>
                                        <b>{fullName(t)}</b><small>{t.id}</small>
                                        {t.id_problem && <span className="adm-pill no adm-idwarn" title={t.id_problem}><Icon name="warn" size={12} /> Wrong Slack ID</span>}
                                      </div>
                                    </div>
                                  </td>
                                  <td><div>{t.email || '—'}</div><small>{t.phone || 'No mobile'}</small></td>
                                  <td>
                                    {t.on_file.passport_number
                                      ? <><div className="adm-mono">{t.passport_hint}</div><small>{t.on_file.passport_expiry ? 'Expiry on file' : 'No expiry'}</small></>
                                      : <small>Not on file</small>}
                                  </td>
                                  <td>
                                    <div className="adm-pills">
                                      <Ready ok={t.ready.domestic} label="Domestic" why={t.problems.domestic} />
                                      <Ready ok={t.ready.international} label="International" why={t.problems.international} />
                                    </div>
                                  </td>
                                  <td>
                                    <div className="adm-pills">
                                      <span className="adm-pill grade" title="Travel policy grade">{t.grade || 'default'}</span>
                                      {(t.travel_admin || t.travel_admin_env) && <span className="adm-pill admin" title="Can edit the travel policy">Travel admin</span>}
                                    </div>
                                  </td>
                                  <td className="adm-row-actions">
                                    <button className="bk-ghost" onClick={() => setEditing(t)} aria-label={'Edit ' + fullName(t)}>Edit</button>
                                    <button className="bk-ghost adm-ghost-danger" onClick={() => setRemoving(t)} aria-label={'Remove ' + fullName(t)}>Remove</button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {editing && data && (
        <TravellerForm
          traveller={editing === 'new' ? null : editing}
          meta={data}
          onClose={() => setEditing(null)}
          onSaved={(t) => {
            const n = [t.given_name, t.middle_name, t.family_name, t.email, t.phone].filter(Boolean).length + Object.values(t.on_file).filter(Boolean).length;
            setNotice((editing === 'new' ? 'Added ' : 'Saved ') + fullName(t) + ' — ' + n + ' details on file.');
            setEditing(null);
            load();
          }}
        />
      )}
      {removing && (
        <ConfirmDelete
          t={removing}
          onCancel={() => setRemoving(null)}
          onDone={() => { setNotice('Removed ' + fullName(removing) + '.'); setRemoving(null); load(); }}
        />
      )}
    </div>
  );
}
