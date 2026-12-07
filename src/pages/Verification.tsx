import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTravellers, getUserSession, setSignInHandler, type Traveller, type UserSession } from '../services/book';
import { deleteId, type StoredId } from '../services/ids';
import {
  fetchPreview, listVerified, outcomeMessage, startLink, unlink,
  type Preview, type VerifiedIds,
} from '../services/verification';
import { Icon } from '../components/ui/Icon';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { PreviewDialog } from './verification/PreviewDialog';
import '../styles/book.css';
import '../styles/ids.css';
import '../styles/verification.css';

const SHIELD = 'M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3z';
const TRASH = 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13';
const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '');

/** Verification: government-verified IDs imported from DigiLocker. */
export default function Verification() {
  const [session, setSession] = useState<UserSession | null>(getUserSession);
  const [signingIn, setSigningIn] = useState<string | null>(() => (getUserSession() ? null : 'Sign in to see your verified IDs.'));
  const [switching, setSwitching] = useState<string | null>(null);
  const [travellers, setTravellers] = useState<Traveller[]>([]);
  const [data, setData] = useState<VerifiedIds | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(() => outcomeMessage(window.location.search));
  const [busy, setBusy] = useState<'link' | 'fetch' | 'unlink' | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => { document.title = 'Wayvik — Verification'; }, []);

  // ?digilocker=linked|cancelled|… is shown once, then taken off the URL.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('digilocker')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    setSignInHandler(() => {
      setSession(null);
      setData(null);
      setPreview(null);
      setSigningIn((r) => r ?? 'Your sign-in has expired. Sign in again to see your verified IDs.');
    });
    return () => setSignInHandler(null);
  }, []);

  const load = useCallback(async () => {
    try {
      setData(await listVerified());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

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

  const run = async (kind: 'link' | 'fetch' | 'unlink') => {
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

  const remove = async (id: StoredId) => {
    try {
      await deleteId(id.id);
      setConfirming(null);
      setToast(id.type_label + ' removed');
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const ids = data?.ids ?? [];
  const linked = !!data?.linked;
  const configured = data ? data.configured : true;
  const me = travellers.find((t) => t.id === session?.user);
  const switchTo = switching ? travellers.find((t) => t.id === switching) : undefined;

  const linkButton = (
    <button type="button" className="bk-primary" onClick={() => run('link')} disabled={!!busy || !configured}>
      <Icon d={SHIELD} size={17} /> {busy === 'link' ? 'Opening DigiLocker…' : 'Link DigiLocker'}
    </button>
  );
  const fetchButton = (
    <button type="button" className="bk-primary" onClick={() => run('fetch')} disabled={!!busy}>
      <Icon name="refresh" size={17} /> {busy === 'fetch' ? 'Reading DigiLocker…' : 'Fetch my IDs'}
    </button>
  );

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
              reason={'To see ' + switchTo.name + '’s verified IDs, sign in with their name and password.'}
              onCancel={() => setSwitching(null)}
              onSignedIn={(s) => { setSwitching(null); setSession(s); }}
            />
          )}
          <BookNav
            active="verification"
            travellers={travellers.length ? travellers : session ? [{ id: session.user, name: session.username, ready: true, problems: '' }] : []}
            user={session?.user ?? ''}
            onUser={(id) => { if (session && id !== session.user) setSwitching(id); }}
          />

          <div className="ids-page">
            <header className="ids-head">
              <div>
                <div className="bk-eyebrow">{me ? me.name : session?.username || 'Your documents'}</div>
                <h1>Verification</h1>
                <p>Import your Aadhaar, PAN card and driving licence from DigiLocker. You see them first and choose what to keep; only the last 4 characters of each number are kept.</p>
              </div>
              {data && linked && ids.length > 0 && fetchButton}
            </header>

            {notice && (
              <p className={'vf-notice ' + (notice.outcome === 'linked' ? 'ok' : 'bad')} role="status">
                <Icon name={notice.outcome === 'linked' ? 'check' : 'warn'} size={16} aria-hidden="true" />
                {notice.text}
              </p>
            )}
            {error && <p className="bk-err" role="alert">{error}</p>}
            {data && !configured && (
              <p className="ids-warn" role="status">
                <Icon name="warn" size={16} aria-hidden="true" />
                <span>
                  DigiLocker isn’t set up on this server yet. Ask a travel admin to add the DigiLocker partner credentials.
                  {' '}Meanwhile, you can <Link to="/ids?add=1" className="vf-add-own">add your IDs and upload your documents yourself</Link>.
                </span>
              </p>
            )}

            {data && (
              <div className="bk-panel vf-link">
                <Icon d={SHIELD} size={22} aria-hidden="true" />
                <div>
                  <strong>{linked ? 'DigiLocker linked' : 'DigiLocker not linked'}</strong>
                  <span className="vf-sub">
                    {linked
                      ? 'Your IDs are read only when you press Fetch my IDs.'
                      : 'You’ll sign in at DigiLocker and choose to allow access. Wayvik never sees your DigiLocker password.'}
                  </span>
                </div>
                {linked ? (
                  <button type="button" className="bk-ghost" onClick={() => run('unlink')} disabled={!!busy}>
                    {busy === 'unlink' ? 'Unlinking…' : 'Unlink'}
                  </button>
                ) : ids.length > 0 && linkButton}
              </div>
            )}

            {session && !data && !error && (
              <div className="ids-grid-cards" aria-busy="true">
                {[0, 1, 2].map((i) => <div key={i} className="bk-panel ids-card ids-skel" />)}
              </div>
            )}

            {data && ids.length === 0 && (
              <div className="bk-panel ids-empty">
                <Icon d={SHIELD} size={34} aria-hidden="true" />
                <h2>No IDs linked yet</h2>
                <p>
                  {linked
                    ? 'DigiLocker is linked. Fetch your IDs to see what it holds; nothing is saved until you agree.'
                    : 'Link your DigiLocker to import your government-verified IDs.'}
                </p>
                {linked ? fetchButton : linkButton}
              </div>
            )}

            {ids.length > 0 && (
              <ul className="ids-grid-cards">
                {ids.map((id) => (
                  <li key={id.id} className={'bk-panel ids-card t-' + id.type}>
                    <div className="ids-card-top">
                      <span className="ids-type">{id.type_label}</span>
                      <span className="ids-exp ok vf-verified"><Icon name="check" size={13} aria-hidden="true" /> Verified</span>
                    </div>
                    <h2>{id.name_on_id || id.type_label}</h2>
                    <p className="ids-num" aria-label={'Number ending ' + id.hint.slice(-4)}>{id.hint}</p>
                    <dl className="ids-meta">
                      {id.issued && <><dt>Issued</dt><dd>{id.issued}</dd></>}
                      <dt>Verified</dt><dd>{day(id.verified_at)} · DigiLocker</dd>
                    </dl>
                    <div className="ids-acts">
                      {confirming === id.id ? (
                        <>
                          <span>Remove this ID?</span>
                          <button type="button" className="bk-ghost" onClick={() => setConfirming(null)}>Keep</button>
                          <button type="button" className="bk-ghost ids-del" onClick={() => remove(id)}>Remove</button>
                        </>
                      ) : (
                        <button type="button" className="bk-ghost" aria-label={'Remove ' + id.type_label} onClick={() => setConfirming(id.id)}>
                          <Icon d={TRASH} size={15} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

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
