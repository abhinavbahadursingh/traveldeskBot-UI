import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { validatePolicy, type PolicyDoc } from '../lib/policy';
import { PolicyApiError, getMe, getPolicy, getVersion, getVersions, savePolicy, type PolicyVersion } from '../services/policy';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { useSignedIn } from './trips/useSignedIn';
import { PolicyForm } from './policy/PolicyForm';
import '../styles/book.css';

type Load = { kind: 'loading' } | { kind: 'denied'; message: string } | { kind: 'error'; message: string } | { kind: 'ready' };

/** /settings/policy: travel admins edit the travel policy. Saving adds a version; old ones are
 *  read-only. The service checks that the caller is an admin on every request. */
export default function PolicySettings() {
  const { session, signingIn, signedIn } = useSignedIn('Sign in as a travel admin to edit the travel policy.');
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [doc, setDoc] = useState<PolicyDoc | null>(null);
  const [defaults, setDefaults] = useState<PolicyDoc | null>(null);
  const [live, setLive] = useState<PolicyDoc | null>(null);
  const [versions, setVersions] = useState<PolicyVersion[]>([]);
  const [grade, setGrade] = useState('default');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [viewing, setViewing] = useState<PolicyDoc | null>(null);
  const [viewGrade, setViewGrade] = useState('default');
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    if (!session) return;
    let gone = false;
    (async () => {
      try {
        const me = await getMe();
        if (!me.admin) { if (!gone) setLoad({ kind: 'denied', message: 'Only travel admins can see or change the travel policy.' }); return; }
        const [p, v] = await Promise.all([getPolicy(), getVersions()]);
        if (gone) return;
        setDefaults(p.defaults);
        setLive(p.live);
        setDoc(structuredClone(p.live ?? p.defaults));
        setVersions(v);
        setLoad({ kind: 'ready' });
      } catch (e) {
        if (gone) return;
        if (e instanceof PolicyApiError && e.status === 403) setLoad({ kind: 'denied', message: e.message });
        else setLoad({ kind: 'error', message: (e as Error).message });
      }
    })();
    return () => { gone = true; };
  }, [session?.user]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!doc) return;
    const found = validatePolicy(doc);
    setErrors(found);
    setSaved(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const v = await savePolicy(doc);
      setLive(v);
      setDoc(structuredClone(v));
      setFormKey((n) => n + 1);
      setVersions(await getVersions());
      setSaved(`Saved as version ${v.version}. Bookings from now on are checked against it.`);
    } catch (e) {
      if (e instanceof PolicyApiError && Object.keys(e.fieldErrors).length) setErrors(e.fieldErrors);
      else setErrors({ _: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const view = async (id: number) => {
    try {
      setViewing(await getVersion(id));
      setViewGrade('default');
    } catch (e) {
      setErrors({ _: (e as Error).message });
    }
  };

  const count = Object.keys(errors).filter((k) => k !== '_').length;
  return (
    <div className="bk-page" id="top">
      <div className="bk-wrap">
        {signingIn && <SignInDialog reason={signingIn} onSignedIn={signedIn} />}
        <BookNav active="policy" right={session ? <span className="bk-user">{session.username}</span> : <span />} />
        <div className="sp-page">
          <header className="sp-h">
            <div>
              <div className="bk-eyebrow">Settings</div>
              <h1>Travel policy</h1>
              <p>{live ? `Version ${live.version} is live${live.created_by ? ', saved by ' + live.created_by : ''}.` : 'No policy yet: no badges and no checks until you save one.'}</p>
            </div>
            <Link className="bk-sec" to="/settings/policy/report">Out-of-policy report →</Link>
          </header>

          {load.kind === 'loading' && session && <p className="bk-quiet" role="status">Loading the policy…</p>}
          {load.kind === 'denied' && <p className="sp-banner" role="alert">{load.message}</p>}
          {load.kind === 'error' && <p className="bk-err" role="alert">{load.message}</p>}

          {load.kind === 'ready' && doc && defaults && (
            <>
              {saved && <p className="sp-ok" role="status">{saved}</p>}
              {errors._ && <p className="bk-err" role="alert">{errors._}</p>}
              {count > 0 && <p className="sp-banner" role="alert">{count === 1 ? 'One field needs fixing.' : count + ' fields need fixing.'} Nothing was saved.</p>}
              <PolicyForm key={formKey} doc={doc} defaults={defaults} errors={errors} onChange={setDoc} grade={doc.rules[grade] ? grade : 'default'} onGrade={setGrade} />
              <section className="sp-card">
                <label className="sp-field">
                  <span>What changed (kept with the version)</span>
                  <input value={doc.note ?? ''} maxLength={500} onChange={(e) => setDoc({ ...doc, note: e.target.value })} />
                </label>
                <div className="sp-acts" style={{ marginTop: 12 }}>
                  <button type="button" className="bk-sec" disabled={saving}
                    onClick={() => { setDoc(structuredClone(live ?? defaults)); setErrors({}); setFormKey((n) => n + 1); }}>Discard changes</button>
                  <button type="button" className="bk-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save as a new version'}</button>
                </div>
              </section>

              <section className="sp-card" aria-labelledby="sp-history">
                <h2 id="sp-history">Version history</h2>
                {!versions.length ? <p className="bk-quiet">No versions yet.</p> : (
                  <table className="sp-table">
                    <thead><tr><th>Version</th><th>Mode</th><th>Saved</th><th>By</th><th>Note</th><th /></tr></thead>
                    <tbody>
                      {versions.map((v) => (
                        <tr key={v.id} className={v.live ? 'live' : ''}>
                          <td>{v.version}{v.live ? ' (live)' : ''}</td>
                          <td>{v.mode}</td>
                          <td>{v.created_at ? new Date(v.created_at).toLocaleString() : ''}</td>
                          <td>{v.created_by}</td>
                          <td>{v.note}</td>
                          <td><button type="button" className="bk-link" onClick={() => view(v.id)}>View</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              {viewing && (
                <section className="sp-card" aria-labelledby="sp-old">
                  <div className="sp-h" style={{ marginBottom: 8 }}>
                    <h2 id="sp-old">Version {viewing.version} (read-only)</h2>
                    <button type="button" className="bk-sec" onClick={() => setViewing(null)}>Close</button>
                  </div>
                  <PolicyForm key={'v' + viewing.id + viewGrade} doc={viewing} defaults={defaults} errors={{}} grade={viewing.rules[viewGrade] ? viewGrade : 'default'} onGrade={setViewGrade} />
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
