// The admin console: the traveller form's travel-policy fields, and the policy service sending
// the console's admin sign-in.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TravellerForm } from '../../pages/admin/TravellerForm';
import { getPolicy } from '../../services/policy';
import type { AdminList, AdminTraveller } from '../../services/admin';

afterEach(() => vi.unstubAllGlobals());

const meta: AdminList = {
  travellers: [],
  secure_storage: true,
  fields: { contact: ['given_name', 'middle_name', 'family_name', 'email', 'phone'], secure: [], labels: {}, id_types: {} },
  grades: ['default', 'senior'],
};

const person = (over: Partial<AdminTraveller> = {}): AdminTraveller => ({
  id: 'U0123ABCDE', given_name: 'Asha', middle_name: '', family_name: 'Rao', email: 'asha@example.com', phone: '',
  on_file: {}, passport_hint: '', id_problem: null, grade: '', travel_admin: false, travel_admin_env: false,
  ready: { search: true, domestic: true, international: false }, problems: { search: '', domestic: '', international: '' },
  ...over,
});

const form = (t: AdminTraveller | null) =>
  renderToStaticMarkup(<TravellerForm traveller={t} meta={meta} onClose={() => {}} onSaved={() => {}} />);

describe('the traveller form’s travel policy section', () => {
  it('shows the grade, the grades the policy has, and the travel admin box', () => {
    const html = form(person({ grade: 'senior', travel_admin: true }));
    expect(html).toContain('Travel policy');
    expect(html).toMatch(/id="adm-grade"[^>]*value="senior"/);
    expect(html).toContain('<option value="senior">');
    expect(html).toMatch(/id="adm-tadmin"[^>]*checked=""/);
  });
  it('a new traveller starts on the default rules and not as an admin', () => {
    const html = form(null);
    expect(html).toMatch(/id="adm-grade"[^>]*value=""/);
    expect(html).not.toMatch(/id="adm-tadmin"[^>]*checked/);
    expect(html).toContain('Blank = default');
  });
  it('says when the grade has no rules of its own', () => {
    expect(form(person({ grade: 'intern' }))).toContain('no rules for this grade yet');
  });
  it('an admin set on the server can’t be unticked here', () => {
    const html = form(person({ travel_admin_env: true }));
    const box = html.match(/<input id="adm-tadmin"[^>]*>/)?.[0] ?? '';
    expect(box).toContain('checked=""');
    expect(box).toContain('disabled=""');
    expect(html).toContain('TRAVEL_ADMIN_SLACK_IDS');
  });
});

describe('the policy service in the console', () => {
  it('sends the admin console’s sign-in', async () => {
    const store: Record<string, string> = { 'traveldesk.adminSession': 'tok-1' };
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store[k] ?? null, setItem: () => {}, removeItem: () => {} });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ live: null, defaults: {} }) });
    vi.stubGlobal('fetch', fetchMock);
    await getPolicy();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/policy');
    expect(fetchMock.mock.calls[0][1].headers['X-Admin-Session']).toBe('tok-1');
  });
  it('sends no admin header when the console isn’t signed in', async () => {
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ live: null, defaults: {} }) });
    vi.stubGlobal('fetch', fetchMock);
    await getPolicy();
    expect(fetchMock.mock.calls[0][1].headers['X-Admin-Session']).toBeUndefined();
  });
});
