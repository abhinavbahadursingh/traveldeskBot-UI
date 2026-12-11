import { useCallback, useEffect, useRef, useState } from 'react';
import { getTravellers, getUserSession, setSignInHandler, type Traveller, type UserSession } from '../services/book';
import { deleteId, listIds, type IdList, type StoredId } from '../services/ids';
import {
  fetchPreview, getStatus, outcomeMessage, startLink, unlink,
  type DigiLockerStatus, type Preview,
} from '../services/verification';
import { expiryState, localToday } from '../lib/idExpiry';
import { Icon } from '../components/ui/Icon';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { IdForm } from './ids/IdForm';
import { IdFiles } from './ids/IdFiles';
import { forgetAllFiles, IdPreview, openFile } from './ids/IdPreview';
import { PreviewDialog } from './ids/PreviewDialog';
import '../styles/book.css';
import '../styles/ids.css';
import '../styles/verification.css';

const SHIELD = 'M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3z';
const PEN = 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4';
const SHIELD_CHECK = 'M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3zM8.5 12l2.5 2.5 4.5-5';
const TRASH = 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13';

/** ID's: the signed-in traveller keeps their own ID documents here (encrypted, numbers write-only),
 *  and links DigiLocker to import verified ones (this page was once split into /ids and /verification). */
export default function Ids() {
  const [session, setSession] = useState<UserSession | null>(getUserSession);
  const [signingIn, setSigningIn] = useState<string | null>(() => (getUserSession() ? null : 'Sign in to see and store your IDs.'));
  const [switching, setSwitching] = useState<string | null>(null);
  const [travellers, setTravellers] = useState<Traveller[]>([]);
  const [data, setData] = useState<IdList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ editing?: StoredId } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // DigiLocker: null until known, or when the service doesn't offer it (then the panel is hidden).
  const [dl, setDl] = useState<DigiLockerStatus | null>(null);
  const [notice, setNotice] = useState(() => outcomeMessage(window.location.search));
  const [busy, setBusy] = useState<'link' | 'fetch' | 'unlink' | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const today = localToday();

  useEffect(() => { document.title = 'Wayvik — ID’s'; return forgetAllFiles; }, []);

  // ?digilocker=linked|cancelled|… (back from DigiLocker) is shown once, then taken off the URL.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('digilocker')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  // /ids?add=1: open the Add ID form once the list is in.
  const wantsAdd = useRef(new URLSearchParams(window.location.search).has('add'));
  useEffect(() => {
    if (!wantsAdd.current || !data) return;
    wantsAdd.current = false;
    window.history.replaceState(null, '', window.location.pathname);
    if (data.ids.length < data.max) setForm({});
  }, [data]);

  // The service says the session is gone (expired, or the web service restarted): sign in again.
  useEffect(() => {
    setSignInHandler(() => {
      setSession(null);
      setData(null);
      setDl(null);
      setPreview(null);
      setSigningIn((r) => r ?? 'Your sign-in has expired. Sign in again to see your IDs.');
    });
    return () => setSignInHandler(null);
  }, []);

  const load = useCallback(async () => {
    getStatus().then(setDl, () => setDl(null));
    try {
      setData(await listIds());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const runDl = async (kind: 'link' | 'fetch' | 'unlink') => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      if (kind === 'link') {
        await startLink(); // leaves the page for DigiLocker
        return;
      }
      if (kind === 'fetch') setPreview(await fetchPreview());
      if (kind === 'unlink') {
        await unlink();
        setToast('DigiLocker unlinked');
        await load();
      }
    } catch (e) {
      setError((e as Error).message);
      if ((e as { needsLink?: boolean }).needsLink) await load(); // the link is gone: show "Link DigiLocker"
    }
    setBusy(null);
  };

  useEffect(() => {
    if (!session) return;
    setData(null);
    load();
    let alive = true;
    getTravellers().then((all) => { if (alive) setTravellers(all); }, () => undefined);
    return () => { alive = false; };
  }, [session?.user, load]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const remove = async (id: StoredId) => {
    try {
      await deleteId(id.id);
      setConfirming(null);
      setToast((id.label || id.type_label) + ' removed');
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const ids = data?.ids ?? [];
  const soon = ids.filter((i) => expiryState(i.expires, today).tone !== 'ok' && i.expires).length;
  const me = travellers.find((t) => t.id === session?.user);
  const switchTo = switching ? travellers.find((t) => t.id === switching) : undefined;

  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap">
          {signingIn && (
            <SignInDialog reason={signingIn} onSignedIn={(s) => { setSession(s); setSigningIn(null); }} />
          )}
          {switchTo && (
            <SignInDialog
              key={switchTo.id}
              traveller={switchTo}
              travellers={travellers}
              reason={'To see ' + switchTo.name + '’s IDs, sign in with their name and password.'}
              onCancel={() => setSwitching(null)}
              onSignedIn={(s) => { setSwitching(null); setSession(s); }}
            />
          )}
          <BookNav
            active="ids"
            travellers={travellers.length ? travellers : session ? [{ id: session.user, name: session.username, ready: true, problems: '' }] : []}
            user={session?.user ?? ''}
            onUser={(id) => { if (session && id !== session.user) setSwitching(id); }}
          />

          <div className="ids-page">
            <header className="ids-head">
              <div>
                <div className="bk-eyebrow">{me ? me.name : session?.username || 'Your documents'}</div>
                <h1>ID’s</h1>
                <p>Keep your passport, Aadhaar, PAN and other IDs in one place, with a scan or photo of each. Everything is encrypted and only you can see it. Typed numbers show only their last 4 characters after saving.</p>
              </div>
              <button type="button" className="bk-primary ids-add" onClick={() => setForm({})}
                disabled={!session || !data || ids.length >= (data?.max ?? 0)}>
                <Icon name="plus" size={17} /> Add ID
              </button>
            </header>

            {notice && (
              <p className={'vf-notice ' + (notice.outcome === 'linked' ? 'ok' : 'bad')} role="status">
                <Icon name={notice.outcome === 'linked' ? 'check' : 'warn'} size={16} aria-hidden="true" />
                {notice.text}
              </p>
            )}
            {error && <p className="bk-err" role="alert">{error}</p>}
            {session && dl && (
              <div className="bk-panel vf-link">
                <Icon d={SHIELD_CHECK} size={22} aria-hidden="true" />
                <div>
                  <strong>
                    {!dl.configured ? 'Verified IDs from DigiLocker' : dl.linked ? 'DigiLocker linked' : 'Add verified IDs from DigiLocker'}
                  </strong>
                  <span className="vf-sub">
                    {!dl.configured
                      ? 'DigiLocker isn’t set up on this server yet. Ask a travel admin to add the DigiLocker partner credentials.'
                      : dl.linked
                        ? 'Your Aadhaar, PAN and driving licence are read only when you press Fetch my IDs. You see them first and choose what to keep.'
                        : 'Import your Aadhaar, PAN and driving licence. You’ll sign in at DigiLocker and allow access; Wayvik never sees your DigiLocker password.'}
                  </span>
                </div>
                {dl.configured && (dl.linked ? (
                  <>
                    <button type="button" className="bk-ghost" onClick={() => runDl('unlink')} disabled={!!busy}>
                      {busy === 'unlink' ? 'Unlinking…' : 'Unlink'}
                    </button>
                    <button type="button" className="bk-primary" onClick={() => runDl('fetch')} disabled={!!busy}>
                      <Icon name="refresh" size={17} /> {busy === 'fetch' ? 'Reading DigiLocker…' : 'Fetch my IDs'}
                    </button>
                  </>
                ) : (
                  <button type="button" className="bk-primary" onClick={() => runDl('link')} disabled={!!busy}>
                    <Icon d={SHIELD} size={17} /> {busy === 'link' ? 'Opening DigiLocker…' : 'Link DigiLocker'}
                  </button>
                ))}
              </div>
            )}
            {soon > 0 && (
              <p className="ids-warn" role="status">
                <Icon name="warn" size={16} aria-hidden="true" />
                {soon === 1 ? '1 ID has expired or expires within 6 months.' : soon + ' IDs have expired or expire within 6 months.'}
              </p>
            )}

            {session && !data && !error && (
              <div className="ids-grid-cards" aria-busy="true">
                {[0, 1, 2].map((i) => <div key={i} className="bk-panel ids-card ids-skel" />)}
              </div>
            )}

            {data && ids.length === 0 && (
              <div className="bk-panel ids-empty">
                <Icon d={SHIELD} size={34} aria-hidden="true" />
                <h2>No IDs yet</h2>
                <p>Add your first ID — a passport is a good place to start{dl?.configured ? ' — or import verified ones from DigiLocker above' : ''}.</p>
                <button type="button" className="bk-primary" onClick={() => setForm({})}><Icon name="plus" size={17} /> Add ID</button>
              </div>
            )}

            {ids.length > 0 && (
              <ul className="ids-grid-cards">
                {ids.map((id) => {
                  const exp = expiryState(id.expires, today);
                  return (
                    <li key={id.id} className={'bk-panel ids-card t-' + id.type}>
                      <div className="ids-card-top">
                        <span className="ids-type">
                          {id.type_label}
                          {id.source === 'digilocker' && (
                            <span className="ids-verified" title={id.verified_at ? 'Verified ' + id.verified_at.slice(0, 10) : undefined}>
                              <Icon d={SHIELD_CHECK} size={13} aria-hidden="true" /> DigiLocker
                            </span>
                          )}
                        </span>
                        <span className={'ids-exp ' + exp.tone}>{exp.text}</span>
                      </div>
                      <IdPreview id={id} onOpen={(fid) => { openFile(id.id, fid).catch((e: Error) => setError(e.message)); }} />
                      <h2>{id.label || id.type_label}</h2>
                      <p className="ids-num" aria-label={'Number ending ' + id.hint.slice(-4)}>{id.hint}</p>
                      <dl className="ids-meta">
                        {id.name_on_id && <><dt>Name</dt><dd>{id.name_on_id}</dd></>}
                        {id.country && <><dt>Country</dt><dd>{id.country}</dd></>}
                        {id.issued && <><dt>Issued</dt><dd>{id.issued}</dd></>}
                        {id.source === 'digilocker' && id.verified_at && <><dt>Verified</dt><dd>{id.verified_at.slice(0, 10)}</dd></>}
                        {id.note && <><dt>Note</dt><dd>{id.note}</dd></>}
                      </dl>
                      <IdFiles id={id} onChange={load} onError={setError} />
                      <div className="ids-acts">
                        {confirming === id.id ? (
                          <>
                            <span>Remove this ID?</span>
                            <button type="button" className="bk-ghost" onClick={() => setConfirming(null)}>Keep</button>
                            <button type="button" className="bk-ghost ids-del" onClick={() => remove(id)}>Remove</button>
                          </>
                        ) : (
                          <>
                            {id.source === 'digilocker'
                              ? (dl?.configured && (
                                <button type="button" className="bk-ghost ids-refetch" disabled={!!busy}
                                  onClick={() => runDl(dl.linked ? 'fetch' : 'link')}>
                                  {dl.linked ? 'Fetch again' : 'Link to fetch again'}
                                </button>
                              ))
                              : <button type="button" className="bk-ghost" onClick={() => setForm({ editing: id })}><Icon d={PEN} size={15} /> Edit</button>}
                            <button type="button" className="bk-ghost" aria-label={'Remove ' + (id.label || id.type_label)} onClick={() => setConfirming(id.id)}><Icon d={TRASH} size={15} /></button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {form && data && (
        <IdForm
          types={data.types}
          editing={form.editing}
          onClose={() => setForm(null)}
          onSaved={(warning) => {
            setToast(form.editing ? 'Changes saved' : 'ID added');
            setError(warning ?? null);
            setForm(null);
            load();
          }}
        />
      )}
      {preview && (
        <PreviewDialog
          preview={preview}
          onClose={() => setPreview(null)}
          onSaved={(n) => { setPreview(null); setToast(n === 1 ? '1 ID saved' : n + ' IDs saved'); load(); }}
        />
      )}
      {toast && <div className="ids-toast" role="status">{toast}</div>}
    </div>
  );
}
