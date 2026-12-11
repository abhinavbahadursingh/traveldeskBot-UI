import { describe, expect, it } from 'vitest';
import { joinDate } from '../../components/ui/DateField';

describe('joinDate', () => {
  it('builds YYYY-MM-DD from complete parts', () => {
    expect(joinDate({ d: '1', m: '6', y: '2023' })).toBe('2023-06-01');
    expect(joinDate({ d: '29', m: '2', y: '2024' })).toBe('2024-02-29');
  });
  it('is empty until the year has 4 digits or the date is real', () => {
    expect(joinDate({ d: '1', m: '6', y: '202' })).toBe('');
    expect(joinDate({ d: '', m: '6', y: '2023' })).toBe('');
    expect(joinDate({ d: '31', m: '2', y: '2023' })).toBe('');
    expect(joinDate({ d: '29', m: '2', y: '2023' })).toBe('');
  });
});
