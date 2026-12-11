// ID's page: the signed-in traveller's own ID documents (traveldesk-bot web/user_ids.py).
// Calls send the /book sign-in (X-User-Session). Numbers are write-only: the service
// only ever returns the last 4 characters as `hint`.
import { getUserSession, signInNeeded } from './book';

export type IdType =
  | 'passport' | 'aadhaar' | 'pan' | 'driving_licence' | 'voter_id'
  | 'national_id' | 'visa' | 'frequent_flyer' | 'other';

export interface StoredId {
  id: string;
  type: IdType;
  type_label: string;
  label: string;
  hint: string; // "•••• 4821"
  name_on_id: string;
  country: string;
  issued: string; // YYYY-MM-DD or ""
  expires: string;
  note: string;
  source?: 'manual' | 'digilocker'; // digilocker: verified, read-only (see services/verification.ts)
  verified_at?: string;
  /** Uploaded copies (scans, photos, PDFs): details only, the content is fetched on demand. */
  files?: IdFile[];
  created_at: string;
  updated_at: string;
}

export interface IdFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  created_at: string;
}

export interface IdList {
  ids: StoredId[];
  types: Record<IdType, string>;
  max: number;
}

/** What the form sends. On edit, a blank `number` keeps the stored one. */
export interface IdInput {
  type: IdType | '';
  number: string;
  label: string;
  name_on_id: string;
  country: string;
  issued: string;
  expires: string;
  note: string;
}

export class IdsError extends Error {
  constructor(message: string, readonly status: number, readonly fieldErrors: Record<string, string> = {}) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const session = getUserSession();
  let res: Response;
  try {
    res = await fetch('/api/ids' + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { 'X-User-Session': session.session } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new IdsError('Can’t reach the web service.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.sign_in) signInNeeded();
    throw new IdsError(
      data.error || (res.status >= 500 ? 'The web service isn’t running (python -m traveldesk.web).' : res.statusText),
      res.status,
      data.field_errors || {},
    );
  }
  return data as T;
}

export const listIds = () => call<IdList>('GET', '');
export const addId = (v: IdInput) => call<{ id: string }>('POST', '', v);
export const updateId = (id: string, v: IdInput) => call<{ id: string }>('PUT', '/' + encodeURIComponent(id), v);
export const deleteId = (id: string) => call<{ ok: true }>('DELETE', '/' + encodeURIComponent(id));

// --- uploaded copies (traveldesk-bot web/user_id_files.py) -------------------------

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const FILE_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';
const FILE_TYPES = new Set(FILE_ACCEPT.split(','));

/** What's wrong with a picked file before it is sent, or null. The service checks the bytes again. */
export function fileProblem(f: File): string | null {
  if (f.type && !FILE_TYPES.has(f.type)) return f.name + ': upload a PDF, JPG, PNG or WebP file.';
  if (f.size > MAX_FILE_BYTES) return f.name + ' is over 5 MB. Try a smaller scan or photo.';
  if (!f.size) return f.name + ' is empty.';
  return null;
}

const toBase64 = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',', 2)[1] ?? '');
    r.onerror = () => reject(new IdsError('That file couldn’t be read. Try choosing it again.', 0));
    r.readAsDataURL(f);
  });

export async function uploadFile(id: string, f: File): Promise<IdFile> {
  const problem = fileProblem(f);
  if (problem) throw new IdsError(problem, 400);
  const r = await call<{ file: IdFile }>('POST', '/' + encodeURIComponent(id) + '/files', { name: f.name, data: await toBase64(f) });
  return r.file;
}

/** The file's content as a Blob, for viewing or saving. Only its owner can fetch it. */
export async function fetchFile(id: string, fileId: string): Promise<{ name: string; blob: Blob }> {
  const r = await call<{ name: string; mime: string; data: string }>('GET', '/' + encodeURIComponent(id) + '/files/' + encodeURIComponent(fileId));
  const bin = atob(r.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { name: r.name, blob: new Blob([bytes], { type: r.mime }) };
}

export const deleteFile = (id: string, fileId: string) =>
  call<{ ok: true }>('DELETE', '/' + encodeURIComponent(id) + '/files/' + encodeURIComponent(fileId));

export const fileSize = (n: number) => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB');
