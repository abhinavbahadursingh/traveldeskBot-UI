import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../../lib/useDialogFocus';
import { absoluteUrl, copyText, formatDate } from '../../lib/trips';
import { createLink, LINK_DAYS_DEFAULT, LINK_DAYS_MAX, listLinks, revokeLink, type ShareLink } from '../../services/trips';

interface Props {
  tripId: string;
  title: string;
  onClose: () => void;
  /** A name or email to invite straight away (the "share this trip with …" command). */
  invite?: string;
}

const STATE_LABEL: Record<ShareLink['state'], string> = { active: 'Active', expired: 'Expired', revoked: 'Turned off', used_up: 'Used up' };

/** Share a trip: choose role and expiry (≤ 30 days), copy the link, turn old links off. Owner only. */
export function ShareModal({ tripId, title, onClose, invite = '' }: Props) {
  const box = useRef<HTMLFormElement>(null);
  useDialogFocus(box);
  const [role, setRole] = useState<'viewer' | 'editor'>('viewer');
  const [days, setDays] = useState(LINK_DAYS_DEFAULT);
  const [uses, setUses] = useState('');
  const [who, setWho] = useState(invite);
  const [made, setMade] = useState<ShareLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => listLinks(tripId).then(setLinks, (e: Error) => setError(e.message));
  useEffect(() => { void load(); }, [tripId]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const maxUses = uses.trim() ? Number(uses) : null;
    if (maxUses != null && (!Number.isInteger(maxUses) || maxUses < 1)) { setError('Uses must be a whole number, 1 or more.'); return; }
    setBusy(true);
    setError(null);
    try {
      const link = await createLink(tripId, { role, expires_in_days: days, max_uses: maxUses, invite: who.trim() || undefined });
      setMade(link);
      setCopied(await copyText(absoluteUrl(link.url)));
      void load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (token: string) => {
    try {
      await revokeLink(tripId, token);
      if (made?.token === token) setMade(null);
      void load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return createPortal(
    <div className="bk-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form ref={box} className="bk-modal-box tr-share" role="dialog" aria-modal="true" aria-labelledby="tr-share-h"
        onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} noValidate>
        <div className="bk-modal-h">
          <div>
            <h2 id="tr-share-h">Share “{title}”</h2>
            <p>Anyone with the link can preview the trip. They join after signing in.</p>
          </div>
        </div>
        {error && <p className="bk-err" role="alert">{error}</p>}

        <fieldset className="tr-share-row">
          <legend>They can</legend>
          <div className="bk-seg" role="radiogroup" aria-label="Role">
            {(['viewer', 'editor'] as const).map((r) => (
              <button key={r} type="button" role="radio" aria-checked={role === r} className={'bk-seg-opt' + (role === r ? ' on' : '')} onClick={() => setRole(r)}>
                {r === 'viewer' ? 'View, vote, comment' : 'Also change the plan'}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="tr-share-grid">
          <label className="bk-field" htmlFor="tr-days">
            <span>Expires after (days)</span>
            <input id="tr-days" type="number" min={1} max={LINK_DAYS_MAX} value={days}
              onChange={(e) => setDays(Math.min(LINK_DAYS_MAX, Math.max(1, Math.round(Number(e.target.value) || 1))))} />
          </label>
          <label className="bk-field" htmlFor="tr-uses">
            <span>Max uses (blank = no limit)</span>
            <input id="tr-uses" type="number" min={1} inputMode="numeric" value={uses} onChange={(e) => setUses(e.target.value)} />
          </label>
          <label className="bk-field tr-wide" htmlFor="tr-invite">
            <span>Invite someone (optional name or email)</span>
            <input id="tr-invite" type="text" maxLength={320} value={who} onChange={(e) => setWho(e.target.value)} placeholder="asha@example.com" />
          </label>
        </div>
        <div className="bk-signin-acts">
          <button type="button" className="bk-ghost" onClick={onClose}>Done</button>
          <button className="bk-primary" type="submit" disabled={busy}>{busy ? 'Making link…' : 'Create link'}</button>
        </div>

        {made && (
          <div className="tr-made" role="status">
            <input readOnly value={absoluteUrl(made.url)} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="bk-chip" onClick={async () => setCopied(await copyText(absoluteUrl(made.url)))}>
              {copied ? 'Copied' : 'Copy'}
            </button>
            {made.invite && (
              <p className="tr-note">
                {made.invite.matched
                  ? 'Send this link to ' + (made.invite.name || made.invite.contact) + '. Wayvik doesn’t send it for you yet.'
                  : made.invite.contact + ' isn’t a Wayvik traveller yet. They can preview the trip but can’t join until an admin adds them.'}
              </p>
            )}
          </div>
        )}

        <h3 className="tr-sub">Links</h3>
        {links === null ? <p className="tr-note">Loading…</p> : links.length === 0 ? <p className="tr-note">No links yet.</p> : (
          <ul className="tr-links">
            {links.map((l) => (
              <li key={l.token} className={l.state !== 'active' ? 'off' : ''}>
                <span><b>{l.role === 'editor' ? 'Editor' : 'Viewer'}</b> · {STATE_LABEL[l.state]} · until {formatDate(l.expires_at)} · used {l.uses}{l.max_uses ? ' of ' + l.max_uses : ''}</span>
                {l.state === 'active' && <button type="button" className="bk-chip" onClick={() => void revoke(l.token)}>Turn off</button>}
              </li>
            ))}
          </ul>
        )}
      </form>
    </div>,
    document.body,
  );
}
