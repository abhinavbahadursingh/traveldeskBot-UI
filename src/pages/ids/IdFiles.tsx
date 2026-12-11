import { useRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { deleteFile, FILE_ACCEPT, fileSize, uploadFile, type StoredId } from '../../services/ids';
import { forgetFile, openFile } from './IdPreview';

const MAX_FILES = 5;
const DOC = 'M7 3h7l5 5v13H7zM14 3v5h5';
const UPLOAD = 'M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M5 20h14';

interface Props {
  id: StoredId;
  /** Re-read the list after a change. */
  onChange: () => void;
  onError: (message: string) => void;
}

/** The uploaded copies of one ID on its card: upload, view (opens in a new tab), remove. */
export function IdFiles({ id, onChange, onError }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null); // "upload" or a file id
  const [confirm, setConfirm] = useState<string | null>(null);
  const files = id.files ?? [];
  const name = id.label || id.type_label;

  const upload = async (picked: FileList | null) => {
    const list = [...(picked ?? [])].slice(0, MAX_FILES - files.length);
    if (input.current) input.current.value = ''; // picking the same file again still fires
    if (!list.length) return;
    setBusy('upload');
    try {
      for (const f of list) await uploadFile(id.id, f);
    } catch (e) {
      onError((e as Error).message);
    }
    setBusy(null);
    onChange();
  };

  const view = async (fileId: string) => {
    setBusy(fileId);
    try {
      await openFile(id.id, fileId);
    } catch (e) {
      onError((e as Error).message);
    }
    setBusy(null);
  };

  const remove = async (fileId: string) => {
    setBusy(fileId);
    try {
      await deleteFile(id.id, fileId);
      forgetFile(fileId);
      setConfirm(null);
      onChange();
    } catch (e) {
      onError((e as Error).message);
    }
    setBusy(null);
  };

  return (
    <div className="ids-files">
      <div className="ids-files-h">
        <span>Documents</span>
        {files.length < MAX_FILES && (
          <>
            <input ref={input} type="file" accept={FILE_ACCEPT} multiple hidden onChange={(e) => upload(e.target.files)}
              aria-label={'Upload a copy of ' + name} />
            <button type="button" className="bk-link ids-upload" onClick={() => input.current?.click()} disabled={busy === 'upload'}>
              <Icon d={UPLOAD} size={14} aria-hidden="true" /> {busy === 'upload' ? 'Uploading…' : 'Upload'}
            </button>
          </>
        )}
      </div>
      {files.length === 0 ? (
        <p className="ids-files-none">No copy uploaded. Add a scan, photo or PDF (up to 5 MB).</p>
      ) : (
        <ul>
          {files.map((f) => (
            <li key={f.id}>
              <Icon d={DOC} size={15} aria-hidden="true" />
              <button type="button" className="ids-file-name" onClick={() => view(f.id)} disabled={busy === f.id} title={'Open ' + f.name}>
                {f.name}
              </button>
              <small>{fileSize(f.size)}</small>
              {confirm === f.id ? (
                <>
                  <button type="button" className="bk-link" onClick={() => setConfirm(null)}>Keep</button>
                  <button type="button" className="bk-link ids-file-del" onClick={() => remove(f.id)} disabled={busy === f.id}>Remove</button>
                </>
              ) : (
                <button type="button" className="ids-file-x" aria-label={'Remove ' + f.name} onClick={() => setConfirm(f.id)}>
                  <Icon name="close" size={13} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
