import { useEffect, useState } from 'react';
import { validatePolicy, type PolicyDoc } from '../../lib/policy';
import { PolicyApiError, getPolicy, getVersion, getVersions, savePolicy, type PolicyVersion } from '../../services/policy';
import { PolicyForm } from './PolicyForm';

type Load = { kind: 'loading' } | { kind: 'denied'; status: number; message: string } | { kind: 'error'; message: string } | { kind: 'ready' };

const MODE_TEXT: Record<string, string> = {
  off: 'Off: no badges, no checks',
  warn: 'Warn: out-of-policy bookings go ahead after a warning',
  require_reason: 'Reason needed: out-of-policy bookings need a reason',
  block: 'Block: out-of-policy bookings are refused',
};

/** The travel policy tab of the admin console: create the first policy, or update the live one.
 *  Saving adds a version; old ones stay read-only. The service checks admin rights on every call. */
export function PolicyPanel({ onDenied, onSaved }: { onDenied?: (status: number, message: string) => void; onSaved?: (v: PolicyDoc) => void }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [doc, setDoc] = useState<PolicyDoc | null>(null);
  const [defaults, setDefaults] = useState<PolicyDoc | null>(null);
  const [live, setLive] = useState<PolicyDoc | null>(null);
  const [editing, setEditing] = useState(false);
  const [versions, setVersions] = useState<PolicyVersion[]>([]);
  const [grade, setGrade] = useState('default');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [viewing, setViewing] = useState<PolicyDoc | null>(null);
  const [viewGrade, setViewGrade] = useState('default');
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const [p, v] = await Promise.all([getPolicy(), getVersions()]);
        if (gone) return;
        setDefaults(p.defaults);
        setLive(p.live);
        setDoc(structuredClone(p.live ?? p.defaults));
        setVersions(v);
        setLoad({ kind: 'ready' });
      } catch (e) {
        if (gone) return;
        if (e instanceof PolicyApiError && (e.status === 401 || e.status === 403)) {
          setLoad({ kind: 'denied', status: e.status, message: e.message });
          onDenied?.(e.status, e.message);
        } else setLoad({ kind: 'error', message: (e as Error).message });
      }
    })();
    return () => { gone = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!doc) return;
    const found = validatePolicy(doc);
    setErrors(found);
    setSaved(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const v = await savePolicy(doc);
      const first = !live;
      setLive(v);
      setDoc(structuredClone(v));
      setFormKey((n) => n + 1);
      setVersions(await getVersions());
      setEditing(false);
      onSaved?.(v);
      setSaved(first
        ? `Policy created (version ${v.version}). Bookings from now on are checked against it.`
        : `Saved as version ${v.version}. Bookings from now on are checked against it.`);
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

  const discard = () => {
    setDoc(structuredClone(live ?? defaults));
    setErrors({});
    setFormKey((n) => n + 1);
    setEditing(false);
  };

  if (load.kind === 'loading') return <p className="bk-quiet" role="status">Loading the policy…</p>;
  if (load.kind === 'denied') return <p className="sp-banner" role="alert">{load.message}</p>;
  if (load.kind === 'error') return <p className="bk-err" role="alert">{load.message}</p>;
  if (!doc || !defaults) return null;

  const count = Object.keys(errors).filter((k) => k !== '_').length;
  const grades = Object.keys((live ?? doc).rules);
  return (
    <div className="adm-policy">
      {saved && <p className="sp-ok" role="status">{saved}</p>}

      <section className="bk-panel adm-policy-sum" aria-labelledby="adm-pol-h">
        <div>
          <h2 id="adm-pol-h">{live ? `Version ${live.version} is live` : 'No travel policy yet'}</h2>
          <p>
            {live
              ? <>{MODE_TEXT[live.mode] ?? live.mode}. Grades: {grades.join(', ')}.{live.created_by ? ` Saved by ${live.created_by}${live.created_at ? ' on ' + new Date(live.created_at).toLocaleDateString() : ''}.` : ''}</>
              : 'Until you create one there are no In policy / Out of policy badges and no checks at booking.'}
          </p>
        </div>
        {!editing && (
          <button type="button" className="bk-primary adm-add" onClick={() => setEditing(true)}>
            {live ? 'Update policy' : 'Create policy'}
          </button>
        )}
      </section>

      {editing && (
        <>
          {errors._ && <p className="bk-err" role="alert">{errors._}</p>}
          {count > 0 && <p className="sp-banner" role="alert">{count === 1 ? 'One field needs fixing.' : count + ' fields need fixing.'} Nothing was saved.</p>}
          {!live && <p className="adm-notice" role="status">Starting from the suggested rules. Change what you need, then create the policy.</p>}
          <PolicyForm key={formKey} doc={doc} defaults={defaults} errors={errors} onChange={setDoc} grade={doc.rules[grade] ? grade : 'default'} onGrade={setGrade} />
          <section className="sp-card">
            <label className="sp-field">
              <span>What changed (kept with the version)</span>
              <input value={doc.note ?? ''} maxLength={500} placeholder={live ? 'e.g. Raised the Mumbai hotel cap' : 'e.g. First policy'}
                onChange={(e) => setDoc({ ...doc, note: e.target.value })} />
            </label>
            <div className="sp-acts" style={{ marginTop: 12 }}>
              <button type="button" className="bk-sec" disabled={saving} onClick={discard}>{live ? 'Discard changes' : 'Cancel'}</button>
              <button type="button" className="bk-primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : live ? `Save as version ${(versions[0]?.version ?? live.version) + 1}` : 'Create policy'}
              </button>
            </div>
          </section>
        </>
      )}

      <section className="sp-card" aria-labelledby="sp-history">
        <h2 id="sp-history">Version history</h2>
        {!versions.length ? <p className="bk-quiet">No versions yet.</p> : (
          <table className="sp-table">
            <thead><tr><th>Version</th><th>Mode</th><th>Saved</th><th>By</th><th>Note</th><th /></tr></thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id} className={v.live ? 'sp-live' : ''}>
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
    </div>
  );
}
