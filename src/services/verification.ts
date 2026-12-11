// DigiLocker on the ID’s page (/ids): IDs imported from DigiLocker (traveldesk-bot web/digilocker.py).
// Calls send the /book sign-in (X-User-Session). Fetching from DigiLocker only shows a
// preview; IDs are stored only by saveIds() with consent === true, and only the last 4
// characters of each number are kept. Photos appear in the preview and are never stored.
import { getUserSession, signInNeeded } from './book';
import type { StoredId } from './ids';

export type DigiLockerType = 'aadhaar' | 'pan' | 'driving_licence';

export interface DigiLockerStatus {
  configured: boolean;
  linked: boolean;
  linked_at: string | null;
}

export interface VerifiedIds {
  ids: StoredId[]; // source === 'digilocker'
  linked: boolean;
  configured: boolean;
}

export interface FoundId {
  type: DigiLockerType;
  type_label: string;
  name_on_id: string;
  hint: string; // "•••• 1234"
  issued: string; // YYYY-MM-DD or ""
  photo: string | null; // data: URL, preview only
}

export interface Preview {
  preview: string;
  expires_in: number;
  found: FoundId[];
  missing: { type: DigiLockerType; type_label: string }[];
}

/** How the DigiLocker sign-in ended (?digilocker= on the way back to the page). */
export type LinkOutcome = 'linked' | 'cancelled' | 'failed' | 'expired';

export class VerificationError extends Error {
  constructor(message: string, readonly status: number, readonly needsLink = false) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const session = getUserSession();
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin', // the one-time link cookie set by POST /api/digilocker/link
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { 'X-User-Session': session.session } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new VerificationError('Can’t reach the web service.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.sign_in) signInNeeded();
    throw new VerificationError(
      data.error || (res.status >= 500 ? 'The web service isn’t running (python -m traveldesk.web).' : res.statusText),
      res.status,
      !!data.link,
    );
  }
  return data as T;
}

export const getStatus = () => call<DigiLockerStatus>('GET', '/api/digilocker/status');
export const listVerified = () => call<VerifiedIds>('GET', '/api/fetch-ids');
/** Reads Aadhaar, PAN and driving licence from DigiLocker now. Stores nothing. */
export const fetchPreview = () => call<Preview>('POST', '/api/fetch-ids');
/** Stores the ticked IDs. `consent` must be the literal true: the service refuses anything else. */
export const saveIds = (preview: string, keep: DigiLockerType[], consent: true) =>
  call<{ saved: { id: string; type: DigiLockerType }[] }>('POST', '/api/fetch-ids/save', { preview, keep, consent });
export const unlink = () => call<{ ok: true }>('DELETE', '/api/digilocker/link');

/** Sends the browser to DigiLocker to sign in and allow access; it comes back to /verification, which redirects to /ids. */
export async function startLink(): Promise<void> {
  const { url } = await call<{ url: string }>('POST', '/api/digilocker/link');
  window.location.assign(url);
}

const OUTCOMES: Record<LinkOutcome, string> = {
  linked: 'DigiLocker is linked. Fetch your IDs to see what it holds.',
  cancelled: 'DigiLocker wasn’t linked: access was not allowed.',
  failed: 'DigiLocker couldn’t be linked. Start again from this browser.',
  expired: 'That DigiLocker sign-in took too long or was already used. Start again.',
};

/** The message for ?digilocker=… on the URL, or null. */
export function outcomeMessage(search: string): { outcome: LinkOutcome; text: string } | null {
  const v = new URLSearchParams(search).get('digilocker') as LinkOutcome | null;
  return v && Object.prototype.hasOwnProperty.call(OUTCOMES, v) ?{ outcome: v, text: OUTCOMES[v] } : null;
}
