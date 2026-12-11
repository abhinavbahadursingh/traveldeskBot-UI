import { useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../../lib/useDialogFocus';
import { addId, FILE_ACCEPT, fileProblem, fileSize, IdsError, updateId, uploadFile, type IdInput, type IdType, type StoredId } from '../../services/ids';
import { Icon } from '../../components/ui/Icon';

interface Props {
  types: Record<IdType, string>;
  /** Left out: adding a new ID. */
  editing?: StoredId;
  onClose: () => void;
  /** `warning`: the ID was saved but some files weren't uploaded. */
  onSaved: (warning?: string) => void;
}

const HINTS: Partial<Record<IdType, string>> = {
  aadhaar: '12 digits, e.g. 2345 6789 0123',
  pan: '10 characters, e.g. ABCDE1234F',
  passport: '6–9 letters and digits',
  frequent_flyer: 'Membership number — put the airline in the label',
};

const blank: IdInput = { type: '', number: '', label: '', name_on_id: '', country: '', issued: '', expires: '', note: '' };

/** Add or edit one ID. The stored number is never shown: leave it blank to keep it. */
export function IdForm({ types, editing, onClose, onSaved }: Props) {
  const box = useRef<HTMLFormElement>(null);
  useDialogFocus(box);
  const [v, setV] = useState<IdInput>(() => (editing ? { ...blank, ...editing, number: '' } : blank));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const room = 5 - (editing?.files?.length ?? 0);

  const pick = (list: FileList | null) => {
    const picked = [...(list ?? [])];
    const bad = picked.map(fileProblem).find(Boolean);
    setErrors((o) => { const rest = { ...o }; delete rest.files; return bad ? { ...rest, files: bad } : rest; });
    setFiles((old) => [...old, ...picked.filter((f) => !fileProblem(f))].slice(0, room));
  };

  const set = (k: keyof IdInput) => (e: { target: { value: string } }) => {
    setV((o) => ({ ...o, [k]: e.target.value }));
    setErrors((o) => { const rest = { ...o }; delete rest[k]; return rest; });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!v.type) local.type = 'Choose the kind of ID.';
    if (!editing && !v.number.trim()) local.number = 'Enter the ID number.';
    if (Object.keys(local).length) { setErrors(local); return; }
    setBusy(true);
    setError(null);
    try {
      const { id } = editing ? await updateId(editing.id, v) : await addId(v);
      const failed: string[] = [];
      for (const f of files) {
        try { await uploadFile(id, f); } catch (err) { failed.push(f.name + ' (' + (err as Error).message + ')'); }
      }
      onSaved(failed.length ? 'Saved, but these files weren’t uploaded: ' + failed.join('; ') : undefined);
    } catch (err) {
      const x = err as IdsError;
      setErrors(x.fieldErrors ?? {});
      setError(x.message);
      setBusy(false);
    }
  };

  const field = (k: keyof IdInput, label: string, input: JSX.Element, hint?: string) => (
    <label className="ids-field" htmlFor={'ids-' + k}>
      <span>{label}</span>
      {input}
      {errors[k] ? <small className="ids-bad" id={'ids-' + k + '-e'}>{errors[k]}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );
  const inv = (k: string) => (errors[k] ? { 'aria-invalid': true as const, 'aria-describedby': 'ids-' + k + '-e' } : {});

  return createPortal(
    <div className="bk-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form ref={box} className="bk-modal-box ids-form" role="dialog" aria-modal="true" aria-labelledby="ids-form-h"
        onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} noValidate autoComplete="off">
        <div className="bk-modal-h">
          <div>
            <h2 id="ids-form-h">{editing ? 'Edit ' + (editing.label || editing.type_label) : 'Add an ID'}</h2>
            <p>Stored encrypted. Only you can see it, and the full number is never shown again.</p>
          </div>
          <button type="button" className="bk-ghost bk-modal-x" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
        {error && <p className="bk-err" role="alert">{error}</p>}
        <div className="ids-grid">
          {field('type', 'Kind of ID',
            <select id="ids-type" value={v.type} onChange={set('type')} {...inv('type')}>
              <option value="">Choose…</option>
              {(Object.keys(types) as IdType[]).map((t) => <option key={t} value={t}>{types[t]}</option>)}
            </select>)}
          {field('label', 'Label (optional)',
            <input id="ids-label" value={v.label} onChange={set('label')} maxLength={40} placeholder="e.g. Air India Flying Returns" />)}
          <div className="ids-wide">
            {field('number', editing ? 'New number (optional)' : 'ID number',
              <input id="ids-number" value={v.number} onChange={set('number')} spellCheck={false} autoCapitalize="characters"
                className="ids-mono" placeholder={editing ? 'Leave blank to keep ' + editing.hint : ''} {...inv('number')} />,
              (v.type && HINTS[v.type as IdType]) || undefined)}
          </div>
          {field('name_on_id', 'Name as printed',
            <input id="ids-name_on_id" value={v.name_on_id} onChange={set('name_on_id')} maxLength={80} />)}
          {field('country', 'Issuing country',
            <input id="ids-country" value={v.country} onChange={set('country')} maxLength={2} placeholder="IN" {...inv('country')} />,
            '2-letter code')}
          {field('issued', 'Issued on',
            <input id="ids-issued" type="date" value={v.issued} onChange={set('issued')} {...inv('issued')} />)}
          {field('expires', 'Expires on',
            <input id="ids-expires" type="date" value={v.expires} onChange={set('expires')} {...inv('expires')} />)}
          {room > 0 && (
            <div className="ids-wide ids-attach">
              <span>Upload a copy (optional)</span>
              <label className="ids-drop" htmlFor="ids-files"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files); }}>
                <input id="ids-files" type="file" accept={FILE_ACCEPT} multiple className="sr-only"
                  onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
                <b>Choose files</b> or drop them here
                <small>Scan, photo or PDF · up to 5 MB each · {room} more {room === 1 ? 'file' : 'files'}</small>
              </label>
              {v.type === 'aadhaar' && (
                <small className="ids-aadhaar">For Aadhaar, upload the <b>masked Aadhaar</b> (only the last 4 digits showing), which you can download from UIDAI’s myAadhaar site.</small>
              )}
              {errors.files && <small className="ids-bad" role="alert">{errors.files}</small>}
              {files.length > 0 && (
                <ul className="ids-picked">
                  {files.map((f, i) => (
                    <li key={i}>
                      <span>{f.name}</span><small>{fileSize(f.size)}</small>
                      <button type="button" className="ids-file-x" aria-label={'Don’t upload ' + f.name}
                        onClick={() => setFiles((o) => o.filter((_, j) => j !== i))}><Icon name="close" size={13} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="ids-wide">
            {field('note', 'Note (optional)',
              <input id="ids-note" value={v.note} onChange={set('note')} maxLength={200} />)}
          </div>
        </div>
        <div className="bk-signin-acts">
          <button type="button" className="bk-ghost" onClick={onClose}>Cancel</button>
          <button className="bk-primary" type="submit" disabled={busy}>{busy ? (files.length ? 'Saving and uploading…' : 'Saving…') : editing ? 'Save changes' : 'Add ID'}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
