import { describe, expect, it } from 'vitest';
import { outcomeMessage } from '../verification';

describe('outcomeMessage', () => {
  it('reads how the DigiLocker sign-in ended', () => {
    expect(outcomeMessage('?digilocker=linked')?.outcome).toBe('linked');
    expect(outcomeMessage('?x=1&digilocker=cancelled')?.text).toMatch(/not allowed/);
  });
  it('ignores anything else', () => {
    expect(outcomeMessage('')).toBeNull();
    expect(outcomeMessage('?digilocker=<script>')).toBeNull();
    expect(outcomeMessage('?digilocker=toString')).toBeNull();
  });
});
