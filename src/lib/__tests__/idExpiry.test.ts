import { describe, expect, it } from 'vitest';
import { expiryState } from '../idExpiry';

describe('expiryState', () => {
  const today = '2026-12-05';
  it('has no tone without a date', () => {
    expect(expiryState('', today).tone).toBe('none');
  });
  it('marks past dates expired', () => {
    expect(expiryState('2026-12-04', today)).toEqual({ tone: 'expired', text: 'Expired 4 Dec 2026' });
  });
  it('warns inside six months', () => {
    expect(expiryState('2026-12-05', today).text).toBe('Expires today');
    expect(expiryState('2026-12-06', today).text).toBe('Expires in 1 day');
    expect(expiryState('2027-06-01', today).tone).toBe('soon');
  });
  it('is fine further out', () => {
    expect(expiryState('2030-04-21', today)).toEqual({ tone: 'ok', text: 'Valid until 21 Apr 2030' });
  });
});
