import { useEffect, useState } from 'react';
import { fetchFile, type StoredId } from '../../services/ids';

/** Uploaded files already fetched on this page, by file id: one download per file, shared by the
 *  card preview and "open". Object URLs live until the file is removed or the page is left. */
const cache = new Map<string, Promise<{ url: string; name: string; mime: string }>>();

export function fileUrl(idRef: string, fileId: string) {
  let hit = cache.get(fileId);
  if (!hit) {
    hit = fetchFile(idRef, fileId).then(({ name, blob }) => ({ url: URL.createObjectURL(blob), name, mime: blob.type }));
    hit.catch(() => cache.delete(fileId)); // a failed fetch is retried next time
    cache.set(fileId, hit);
  }
  return hit;
}

export function forgetFile(fileId: string) {
  cache.get(fileId)?.then((f) => URL.revokeObjectURL(f.url), () => undefined);
  cache.delete(fileId);
}

/** Called when the ID's page unmounts: frees every fetched file. */
export function forgetAllFiles() {
  for (const id of [...cache.keys()]) forgetFile(id);
}

/** Opens a file in a new tab (or saves it if tabs are blocked). Call it straight from a click. */
export async function openFile(idRef: string, fileId: string): Promise<void> {
  const tab = window.open('', '_blank'); // opened during the click, so it isn't blocked as a popup
  try {
    const f = await fileUrl(idRef, fileId);
    if (tab) tab.location.href = f.url;
    else {
      const a = document.createElement('a');
      a.href = f.url;
      a.download = f.name;
      a.click();
    }
  } catch (e) {
    tab?.close();
    throw e;
  }
}

/** A small preview of the ID's first uploaded copy, on its card. Click to open it full size. */
export function IdPreview({ id, onOpen }: { id: StoredId; onOpen: (fileId: string) => void }) {
  const files = id.files ?? [];
  const first = files[0];
  const [shown, setShown] = useState<{ url: string; mime: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setShown(null);
    setFailed(false);
    if (!first) return;
    let alive = true;
    fileUrl(id.id, first.id).then(
      (f) => { if (alive) setShown(f); },
      () => { if (alive) setFailed(true); },
    );
    return () => { alive = false; };
  }, [id.id, first?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!first) return null;
  const pdf = first.mime === 'application/pdf';

  return (
    <button type="button" className="ids-preview" onClick={() => onOpen(first.id)}
      aria-label={'Open ' + first.name} title={'Open ' + first.name}>
      {failed ? (
        <span className="ids-preview-msg">Preview unavailable</span>
      ) : !shown ? (
        <span className="ids-preview-msg ids-preview-wait" aria-hidden="true" />
      ) : pdf ? (
        // The browser's own PDF viewer, first page only; clicks go to the button.
        <iframe src={shown.url + '#toolbar=0&navpanes=0&scrollbar=0&view=FitH'} title={first.name} tabIndex={-1} />
      ) : (
        <img src={shown.url} alt="" />
      )}
      {pdf && <span className="ids-preview-tag">PDF</span>}
      {files.length > 1 && <span className="ids-preview-more">+{files.length - 1}</span>}
    </button>
  );
}
