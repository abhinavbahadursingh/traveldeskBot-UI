// Admin panel: manage travellers via the bot's web service (traveldesk-bot web/admin.py).
// Sign in with admin ID + password; every call then sends the session token (kept for this tab only).

export interface AdminTraveller {
  id: string;
  given_name: string;
  middle_name: string;
  family_name: string;
  email: string;
  phone: string;
  /** Sensitive fields: whether each is on file. Values are never sent to the browser. */
  on_file: Record<string, boolean>;
  passport_hint: string; // "•••567" or ""
  id_problem: string | null; // set when the key isn't a Slack member ID (U…/W…)
  ready: { search: boolean; domestic: boolean; international: boolean };
  problems: { search: string; domestic: string; international: string };
}

export interface AdminList {
  travellers: AdminTraveller[];
  secure_storage: boolean;
  fields: { contact: string[]; secure: string[]; labels: Record<string, string>; id_types: Record<string, string> };
}

export interface Changes {
  set: Record<string, string>;
  clear: string[];
  new_id?: string; // move to another Slack member ID
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public fieldErrors: Record<string, string> = {}) {
    super(message);
  }
}

const KEY = 'traveldesk.adminSession';
const USER_KEY = 'traveldesk.adminUser';
export const getSession = () => sessionStorage.getItem(KEY) || '';
export const getAdminUser = () => sessionStorage.getItem(USER_KEY) || '';
export function clearSession() {
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem(USER_KEY);
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch('/api/admin' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Admin-Session': getSession() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let j: { error?: string; field_errors?: Record<string, string> } = {};
  try {
    j = await r.json();
  } catch {
    if (!r.ok) throw new ApiError(r.status, r.status === 502 || r.status === 504
      ? 'The web service isn’t running — start it with `python -m traveldesk.web` in traveldesk-bot.'
      : 'HTTP ' + r.status);
  }
  if (!r.ok) throw new ApiError(r.status, j.error || 'HTTP ' + r.status, j.field_errors || {});
  return j as T;
}

export async function login(username: string, password: string): Promise<string> {
  const r = await call<{ session: string; username: string }>('POST', '/login', { username, password });
  sessionStorage.setItem(KEY, r.session);
  sessionStorage.setItem(USER_KEY, r.username);
  return r.username;
}

export async function logout(): Promise<void> {
  try { await call('POST', '/logout'); } finally { clearSession(); }
}

const T = '/travellers';
export const listTravellers = () => call<AdminList>('GET', T);
export const createTraveller = (id: string, set: Record<string, string>) => call<AdminTraveller>('POST', T, { id, set });
export const updateTraveller = (id: string, c: Changes) => call<AdminTraveller>('PUT', T + '/' + encodeURIComponent(id), c);
export const deleteTraveller = (id: string) => call<{ deleted: string }>('DELETE', T + '/' + encodeURIComponent(id));

export interface Draft {
  id: string;
  values: Record<string, string>;
  updated_at: string;
}
export const getDraft = () => call<{ draft: Draft | null }>('GET', '/draft').then((r) => r.draft);
export const saveDraft = (id: string, values: Record<string, string>) =>
  call<{ draft: Draft | null }>('PUT', '/draft', { id, values }).then((r) => r.draft);
export const deleteDraft = () => call<{ draft: null }>('DELETE', '/draft');
