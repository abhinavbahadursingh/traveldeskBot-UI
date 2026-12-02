import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { signIn, type Traveller, type UserSession } from '../../services/book';
import { useDialogFocus } from '../../lib/useDialogFocus';

interface Props {
  traveller: Traveller;
  /** Why the dialog is open: switching traveller, or the session ran out. */
  reason?: string;
  /** Leave out when there's no one to go back to (nobody is signed in yet). */
  onCancel?: () => void;
  onSignedIn: (s: UserSession) => void;
}

/** Sign in as a traveller before the page books for them. The name is filled in
 *  from Slack; the password is theirs (0000 until changed). */
export function SignInDialog({ traveller, reason, onCancel, onSignedIn }: Props) {
  const box = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(traveller.username || traveller.name);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passRef = useRef<HTMLInputElement>(null);
  useDialogFocus(box);
  useEffect(() => passRef.current?.focus({ preventScroll: true }), []); // the name is filled in already

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !pass) { setError('Enter your name and password.'); return; }
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await signIn(name.trim(), pass, traveller.id));
    } catch (err) {
      setError((err as Error).message);
      setPass('');
      setBusy(false);
    }
  };

  return createPortal(
    <div className="bk-modal" role="presentation" onMouseDown={(e) => { if (onCancel && e.target === e.currentTarget) onCancel(); }}>
      <form ref={box} className="bk-modal-box bk-signin" role="dialog" aria-modal="true" aria-labelledby="bk-signin-h"
        onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape' && onCancel) onCancel(); }} noValidate>
        <div className="bk-modal-h">
          <div>
            <h2 id="bk-signin-h">Sign in as {traveller.name}</h2>
            <p>{reason || 'Confirm it’s you before booking for this traveller.'}</p>
          </div>
        </div>
        {error && <p className="bk-err" role="alert">{error}</p>}
        <label className="bk-signin-field" htmlFor="bk-signin-user">
          <span>Name (as in Slack)</span>
          <input id="bk-signin-user" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" spellCheck={false} />
        </label>
        <label className="bk-signin-field" htmlFor="bk-signin-pass">
          <span>Password</span>
          <input id="bk-signin-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" ref={passRef} />
        </label>
        <div className="bk-signin-acts">
          {onCancel && <button type="button" className="bk-ghost" onClick={onCancel}>Cancel</button>}
          <button className="bk-primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
