import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { getTravellers, signIn, type Traveller, type UserSession } from '../../services/book';
import { useDialogFocus } from '../../lib/useDialogFocus';

interface Props {
  /** Who is picked first; left out, the first traveller in the list. */
  traveller?: Traveller;
  /** Everyone who can sign in; left out, the dialog loads them (travellers.json). */
  travellers?: Traveller[];
  /** Why the dialog is open: switching traveller, or the session ran out. */
  reason?: string;
  /** Leave out when there's no one to go back to (nobody is signed in yet). */
  onCancel?: () => void;
  onSignedIn: (s: UserSession) => void;
}

const label = (t: Traveller) => (t.username && t.username !== t.name ? t.name + ' (' + t.username + ')' : t.name);

/** Sign in as a traveller before the page plans or books for them: pick the name
 *  from the list, then their password (0000 until changed). */
export function SignInDialog({ traveller, travellers, reason, onCancel, onSignedIn }: Props) {
  const box = useRef<HTMLFormElement>(null);
  const [list, setList] = useState<Traveller[] | null>(travellers ?? null);
  const [who, setWho] = useState(traveller?.id ?? travellers?.[0]?.id ?? '');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passRef = useRef<HTMLInputElement>(null);
  useDialogFocus(box);
  useEffect(() => passRef.current?.focus({ preventScroll: true }), []); // a name is picked already

  // No list handed in: load everyone who can sign in.
  useEffect(() => {
    if (travellers) return;
    let alive = true;
    getTravellers().then(
      (all) => {
        if (!alive) return;
        setList(all);
        setWho((w) => (all.some((t) => t.id === w) ? w : all[0]?.id ?? ''));
      },
      (e: Error) => { if (alive) { setList([]); setError(e.message); } },
    );
    return () => { alive = false; };
  }, [travellers]);

  const picked = list?.find((t) => t.id === who) ?? null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!picked || !pass) { setError(picked ? 'Enter your password.' : 'Choose your name.'); return; }
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await signIn(picked.username || picked.name, pass, picked.id));
    } catch (err) {
      setError((err as Error).message);
      setPass('');
      setBusy(false);
      passRef.current?.focus();
    }
  };

  return createPortal(
    <div className="bk-modal" role="presentation" onMouseDown={(e) => { if (onCancel && e.target === e.currentTarget) onCancel(); }}>
      <form ref={box} className="bk-modal-box bk-signin" role="dialog" aria-modal="true" aria-labelledby="bk-signin-h"
        onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape' && onCancel) onCancel(); }} noValidate>
        <div className="bk-modal-h">
          <div>
            <h2 id="bk-signin-h">{picked ? 'Sign in as ' + picked.name : 'Sign in'}</h2>
            <p>{reason || 'Confirm it’s you before booking for this traveller.'}</p>
          </div>
        </div>
        {error && <p className="bk-err" role="alert">{error}</p>}
        <label className="bk-signin-field" htmlFor="bk-signin-user">
          <span>Name</span>
          <select
            id="bk-signin-user"
            value={who}
            onChange={(e) => { setWho(e.target.value); setError(null); passRef.current?.focus(); }}
            disabled={!list?.length}
            autoComplete="username"
          >
            {list === null && <option value="">Loading names…</option>}
            {list?.length === 0 && <option value="">No travellers found</option>}
            {list?.map((t) => <option key={t.id} value={t.id}>{label(t)}</option>)}
          </select>
        </label>
        <label className="bk-signin-field" htmlFor="bk-signin-pass">
          <span>Password</span>
          <input id="bk-signin-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" ref={passRef} />
        </label>
        <div className="bk-signin-acts">
          {onCancel && <button type="button" className="bk-ghost" onClick={onCancel}>Cancel</button>}
          <button className="bk-primary" type="submit" disabled={busy || !picked}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
