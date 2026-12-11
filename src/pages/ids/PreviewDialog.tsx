import { useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../../lib/useDialogFocus';
import { Icon } from '../../components/ui/Icon';
import { saveIds, type DigiLockerType, type Preview } from '../../services/verification';

interface Props {
  preview: Preview;
  onClose: () => void;
  onSaved: (count: number) => void;
}

/** What DigiLocker holds, shown before anything is kept. The traveller ticks which IDs
 *  to keep and must tick the permission box; nothing is stored until they press Save. */
export function PreviewDialog({ preview, onClose, onSaved }: Props) {
  const box = useRef<HTMLFormElement>(null);
  useDialogFocus(box);
  const [keep, setKeep] = useState<Set<DigiLockerType>>(() => new Set(preview.found.map((f) => f.type)));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (t: DigiLockerType) =>
    setKeep((k) => {
      const n = new Set(k);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!consent || !keep.size || busy) return;
    setBusy(true);
    setError(null);
    try {
      const out = await saveIds(preview.preview, [...keep], true);
      onSaved(out.saved.length);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return createPortal(
    <div className="bk-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form ref={box} className="bk-modal-box ids-form vf-preview" role="dialog" aria-modal="true" aria-labelledby="vf-prev-h"
        onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} noValidate>
        <div className="bk-modal-h">
          <div>
            <h2 id="vf-prev-h">Found in your DigiLocker</h2>
            <p>Nothing has been saved yet. Choose what to keep.</p>
          </div>
          <button type="button" className="bk-ghost bk-modal-x" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
        {error && <p className="bk-err" role="alert">{error}</p>}

        {preview.found.length === 0 ? (
          <p className="vf-none">DigiLocker has no Aadhaar, PAN card or driving licence for this account.</p>
        ) : (
          <ul className="vf-found">
            {preview.found.map((f) => (
              <li key={f.type}>
                <label className={'vf-item t-' + f.type}>
                  <input type="checkbox" checked={keep.has(f.type)} onChange={() => toggle(f.type)} />
                  {f.photo
                    ? <img className="vf-photo" src={f.photo} alt={'Photo on the ' + f.type_label} />
                    : <span className="vf-photo vf-nophoto" aria-hidden="true"><Icon name="image" size={20} /></span>}
                  <span className="vf-item-body">
                    <span className="ids-type">{f.type_label}</span>
                    <strong>{f.name_on_id || 'Name not given'}</strong>
                    <span className="ids-num vf-num" aria-label={'Number ending ' + f.hint.slice(-4)}>{f.hint}</span>
                    {f.issued && <span className="vf-sub">Issued {f.issued}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {preview.missing.length > 0 && (
          <p className="vf-sub">Not in DigiLocker: {preview.missing.map((m) => m.type_label).join(', ')}.</p>
        )}

        {preview.found.length > 0 && (
          <label className="vf-consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              I allow Wayvik to keep, for the IDs ticked above: the name on the ID, the <b>last 4 characters</b> of
              its number, the issue date and that it was verified through DigiLocker. Full numbers and photos are not
              kept. I can remove them on this page at any time.
            </span>
          </label>
        )}

        <div className="bk-signin-acts">
          <button type="button" className="bk-ghost" onClick={onClose}>{preview.found.length ? 'Don’t save' : 'Close'}</button>
          {preview.found.length > 0 && (
            <button className="bk-primary" type="submit" disabled={!consent || !keep.size || busy}>
              {busy ? 'Saving…' : keep.size === 1 ? 'Save 1 ID' : 'Save ' + keep.size + ' IDs'}
            </button>
          )}
        </div>
      </form>
    </div>,
    document.body,
  );
}
