import { describe, expect, it } from 'vitest';
import { planCommand } from '../planCommands';

describe('planCommand', () => {
  it.each([
    ['Lock it', 'lock'], ['lock the plan please', 'lock'], ['OK, finalise it.', 'lock'], ['lock karo', 'lock'],
    ['लॉक करो', 'lock'], ["that's final", 'lock'],
    ['unlock', 'unlock'], ['Unlock the plan', 'unlock'], ['अनलॉक करो', 'unlock'],
    ['Book it', 'checkout'], ['book karo', 'checkout'], ['बुक करो', 'checkout'], ['checkout', 'checkout'],
    ['go ahead and book', 'checkout'], ['Yes, book it now.', 'checkout'], ['pay now', 'checkout'],
    ['remove the hotel', 'drop_stay'], ['just the flight', 'drop_stay'], ['no hotel', 'drop_stay'],
    ['add the hotel back', 'keep_stay'], ['book the hotel too', 'keep_stay'],
  ])('%s → %s', (said, cmd) => expect(planCommand(said)).toBe(cmd));

  it.each([
    'book a nicer hotel', 'lock in a sunset cruise on day 2', 'move dinner to 8:30', 'cheaper flight',
    'remove Fort Aguada', 'make it 4 days instead', 'book a spa day', '',
  ])('a change, not a command: %s', (said) => expect(planCommand(said)).toBeNull());
});
