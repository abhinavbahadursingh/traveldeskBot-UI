import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import type { SavedTrip } from '../../services/trips';
import { ShareModal } from './ShareModal';
import '../../styles/trips.css';

interface Props {
  /** Saves the trip; rejects with the service's message (e.g. the search expired). */
  save: () => Promise<SavedTrip>;
  /** A saved copy of exactly this plan made earlier in this tab: Share reuses it. */
  savedId?: string | null;
  /** Shown in the share dialog's heading. */
  title?: string;
  disabled?: boolean;
  className?: string;
  /** Short labels (Save / Share / Saved), for tight spots like the plan summary. */
  compact?: boolean;
}

/** "Save trip" and "Share" on the planner and on Book a trip. Share saves first when needed,
 *  then opens the share dialog (role, expiry, invite, copy link) for the saved trip. */
export function SaveTripButton({ save, savedId = null, title = 'this trip', disabled, className = '', compact = false }: Props) {
  const [saved, setSaved] = useState<{ id: string; title: string } | null>(savedId ? { id: savedId, title } : null);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ensureSaved = async (why: 'save' | 'share') => {
    if (saved) return saved;
    setBusy(why);
    setError(null);
    try {
      const t = await save();
      const s = { id: t.id, title: t.title };
      setSaved(s);
      return s;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  return (
    <span className={'tr-save-wrap ' + className}>
      <span className="tr-save-btns">
        {saved ? (
          <Link className="bk-chip ok tr-save" to={'/trips/' + saved.id}>
            <Icon name="check" size={15} aria-hidden="true" /> {compact ? 'Saved · Open' : 'Saved · Open trip'}
          </Link>
        ) : (
          <button type="button" className="bk-chip tr-save" disabled={disabled || !!busy} onClick={() => void ensureSaved('save')}>
            <Icon name="plus" size={15} aria-hidden="true" /> {busy === 'save' ? 'Saving…' : 'Save trip'}
          </button>
        )}
        <button type="button" className="bk-chip tr-save" disabled={disabled || !!busy} title="Share with companions"
          onClick={async () => { if (await ensureSaved('share')) setSharing(true); }}>
          <Icon name="share" size={15} aria-hidden="true" /> {busy === 'share' ? 'Saving…' : compact ? 'Share' : 'Share with companions'}
        </button>
      </span>
      {error && <span className="bk-err tr-save-err" role="alert">{error}</span>}
      {sharing && saved && <ShareModal tripId={saved.id} title={saved.title || title} onClose={() => setSharing(false)} />}
    </span>
  );
}
