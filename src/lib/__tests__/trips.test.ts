import { describe, expect, it } from 'vitest';
import { shareTarget, planCommand } from '../planCommands';
import { absoluteUrl, byDay, dayLabel, planFingerprint, rememberSaved, savedFromText, savedTripFor } from '../trips';
import type { TripItem } from '../../services/trips';

describe('shareTarget', () => {
  it.each([
    ['share this trip with Asha', 'Asha'],
    ['Share the plan with ravi@example.com.', 'ravi@example.com'],
    ['please share it with Ravi Kumar', 'Ravi Kumar'],
    ['send this trip to my friend Asha', 'Asha'],
    ['share with Meera', 'Meera'],
    ['Asha ke saath share karo', 'Asha'],
    ['Ravi ko bhejo', 'Ravi'],
  ])('%s → %s', (said, who) => expect(shareTarget(said)).toBe(who));

  it.each(['share it', 'share with everyone', 'book a nicer hotel', 'move dinner to 8:30', 'lock it', ''])(
    'not a share: %s', (said) => expect(shareTarget(said)).toBeNull());

  it('does not turn share lines into plan commands', () => {
    expect(planCommand('share this trip with Asha')).toBeNull();
  });
});

const item = (id: number, day: number | null): TripItem => ({
  id, type: 'activity', day, status: 'suggested', payload: { title: 'x' + id }, added_by: 'A', created_at: '',
  votes: { up: 0, down: 0, mine: 0 }, comments: 0,
});

describe('trip helpers', () => {
  it('groups by day, no-day last', () => {
    const groups = byDay([item(1, 2), item(2, null), item(3, 1), item(4, 2)], '2026-12-20');
    expect(groups.map((g) => g.day)).toEqual([1, 2, null]);
    expect(groups[1].items.map((i) => i.id)).toEqual([1, 4]);
    expect(groups[2].label).toBe('Any day');
  });

  it('labels days from the start date', () => {
    expect(dayLabel(2, '2026-12-20')).toMatch(/^Day 2 · .*21.*Dec/);
    expect(dayLabel(3, null)).toBe('Day 3');
  });

  it('says where a snapshot came from', () => {
    expect(savedFromText({ source: 'plan', at: '2026-12-07T09:00:00+00:00' })).toMatch(/^Saved from plan on 7 Dec 2026$/);
    expect(savedFromText({ source: 'book', at: '2026-12-07T09:00:00+00:00' })).toMatch(/^Saved from Book a trip on/);
  });

  it('makes relative share links absolute', () => {
    expect(absoluteUrl('/t/abc', 'https://wayvik.test')).toBe('https://wayvik.test/t/abc');
    expect(absoluteUrl('https://x.test/t/abc', 'https://wayvik.test')).toBe('https://x.test/t/abc');
  });
});

describe('saved copy per plan version', () => {
  const plan = (dinner: string) => ({
    trip: { origin: 'Mumbai', destination: 'Goa' },
    days: [{ date: '2026-12-20', items: [{ time: dinner, title: 'Dinner' }] }],
    flights: [{ id: 'OF1' }],
    stay: { name: 'Sea Breeze' },
  });

  it('changes when the plan changes', () => {
    expect(planFingerprint(plan('20:00'))).toBe(planFingerprint(plan('20:00')));
    expect(planFingerprint(plan('20:30'))).not.toBe(planFingerprint(plan('20:00')));
  });

  it('reuses a saved copy only for the same version', () => {
    const store: Record<string, string> = {};
    Object.assign(globalThis, {
      sessionStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
    });
    const v1 = planFingerprint(plan('20:00'));
    const v2 = planFingerprint(plan('20:30'));
    rememberSaved('P1', v1, 'T1');
    expect(savedTripFor('P1', v1)).toBe('T1');
    expect(savedTripFor('P1', v2)).toBeNull();
    expect(savedTripFor('P2', v1)).toBeNull();
  });
});
