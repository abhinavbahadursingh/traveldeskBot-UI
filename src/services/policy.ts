// Client for the travel policy (traveldesk-bot web/policy_api.py), through the Vite proxy at
// /api/policy. Admin endpoints answer 403 (code not_admin) to everyone else: the server decides.
// Admins are the admin console's signed-in account (X-Admin-Session) or a signed-in traveller
// marked travel admin; both headers are sent when present.
//
//   GET /api/policy/me                → {admin, grade, policy}
//   GET /api/policy                   → {live, defaults}                       admin
//   PUT /api/policy                   → the new version (201) | 400 field_errors admin
//   GET /api/policy/versions          → [{id, version, mode, live, …}]           admin
//   GET /api/policy/versions/:id      → one version, read-only                   admin
//   GET /api/policy/report?from&to    → out-of-policy bookings by person, month  admin

import { useEffect, useState } from 'react';
import type { PolicyDoc, PolicyReport, PolicySummary } from '../lib/policy';
import { getUserSession, signInNeeded } from './book';
import { getSession as getAdminSession } from './admin';

export class PolicyApiError extends Error {
  constructor(message: string, readonly status: number, readonly fieldErrors: Record<string, string> = {}, readonly code?: string) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'PUT', url: string, body?: unknown): Promise<T> {
  const session = getUserSession();
  let admin = '';
  try { admin = getAdminSession(); } catch { /* no sessionStorage: not signed in */ }
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { 'X-User-Session': session.session } : {}),
        ...(admin ? { 'X-Admin-Session': admin } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new PolicyApiError('Can’t reach the booking service.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.sign_in && !admin) signInNeeded();
    throw new PolicyApiError(
      data.error || (res.status >= 500 ? 'The booking service isn’t running (python -m traveldesk.web).' : res.statusText),
      res.status,
      data.field_errors || {},
      data.code,
    );
  }
  return data as T;
}

export interface PolicyMe { admin: boolean; grade: string; policy: PolicySummary | null; panel?: string }
export interface PolicyDefaults extends PolicyDoc { modes: string[]; cabins: string[]; bands: string[]; tiers: string[] }
export interface PolicyVersion { id: number; version: number; name: string; mode: string; note: string; created_by: string; created_at: string | null; live: boolean }

export const getMe = () => call<PolicyMe>('GET', '/api/policy/me');
export const getPolicy = () => call<{ live: PolicyDoc | null; defaults: PolicyDefaults }>('GET', '/api/policy');
export const savePolicy = (doc: PolicyDoc) =>
  call<PolicyDoc>('PUT', '/api/policy', { name: doc.name, mode: doc.mode, settings: doc.settings, rules: doc.rules, note: doc.note ?? '' });
export const getVersions = () => call<PolicyVersion[]>('GET', '/api/policy/versions');
export const getVersion = (id: number) => call<PolicyDoc>('GET', '/api/policy/versions/' + id);
export const getReport = (from: string, to: string) =>
  call<PolicyReport>('GET', '/api/policy/report?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to));

/** Whether the signed-in traveller is a travel admin: asked once per sign-in, false until known. */
let meCache: { user: string; admin: Promise<boolean> } | null = null;
export function usePolicyAdmin(): boolean {
  const user = getUserSession()?.user ?? '';
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!user) { setAdmin(false); return; }
    if (meCache?.user !== user) meCache = { user, admin: getMe().then((m) => m.admin, () => false) };
    let gone = false;
    void meCache.admin.then((a) => { if (!gone) setAdmin(a); });
    return () => { gone = true; };
  }, [user]);
  return admin;
}
