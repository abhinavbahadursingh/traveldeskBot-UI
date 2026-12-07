/** How an ID's expiry reads on the ID's page. "Soon" is inside 6 months: the
 *  passport rule for international bookings, and enough warning to renew others. */
export type ExpiryTone = 'none' | 'ok' | 'soon' | 'expired';

const DAY = 86_400_000;
const SOON_DAYS = 183;

const fmt = (iso: string) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** `today` is YYYY-MM-DD (local), so the page and the tests agree on what day it is. */
export function expiryState(expires: string, today: string): { tone: ExpiryTone; text: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { tone: 'none', text: 'No expiry date' };
  const days = Math.round((Date.parse(expires) - Date.parse(today)) / DAY);
  if (days < 0) return { tone: 'expired', text: 'Expired ' + fmt(expires) };
  if (days === 0) return { tone: 'soon', text: 'Expires today' };
  if (days <= SOON_DAYS) return { tone: 'soon', text: 'Expires in ' + days + (days === 1 ? ' day' : ' days') };
  return { tone: 'ok', text: 'Valid until ' + fmt(expires) };
}

export const localToday = (d = new Date()) =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
