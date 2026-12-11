import { describe, expect, it } from 'vitest';
import { EMPTY_ANSWERS, answersFromHeard, buildRequest, ready, type Answers } from '../tripQuestions';

const base: Answers = { ...EMPTY_ANSWERS, to: 'Goa', from: 'Delhi', when: { kind: 'phrase', text: 'next weekend' } };

describe('questions before planning', () => {
  it('needs where, from and when before it can plan', () => {
    expect(ready(EMPTY_ANSWERS)).toBe(false);
    expect(ready({ ...base, when: null })).toBe(false);
    expect(ready(base)).toBe(true);
  });

  it('makes a short request from only the required answers', () => {
    expect(buildRequest(base)).toBe('Plan a trip to Goa from Delhi, next weekend.');
  });

  it('puts every answer in one sentence the planner reads', () => {
    const a: Answers = {
      ...base, nights: 3, company: 'partner', pax: 2, purpose: 'honeymoon', budget: 75000,
      interests: ['Beaches', 'Food & cafés'], stay: 'upscale', near: 'the beach', flights: 'nonstop',
    };
    expect(buildRequest(a)).toBe(
      'Plan a honeymoon to Goa from Delhi, next weekend, for 3 nights, for a couple (2 people). '
      + 'Budget up to ₹75,000 for the whole trip. Interested in beaches, food & cafés. '
      + 'A luxury 4–5 star stay near the beach. Nonstop flights only.',
    );
  });

  it('says exact dates, group sizes and a week plainly; no budget and best value add nothing', () => {
    const a: Answers = {
      ...base, when: { kind: 'date', iso: '2027-01-16' }, nights: 7, company: 'family-kids', pax: 4,
      purpose: 'work', budget: 0, flights: 'best',
    };
    expect(buildRequest(a)).toBe('Plan a work trip to Goa from Delhi, on 16 Jan 2027, for a week (7 nights), for a family of 4 with kids.');
  });
});


describe('a spoken request: confirm what was said, ask the rest', () => {
  const heard = {
    origin_city: 'Delhi', destination_city: 'Goa', start_date: '2026-12-15', end_date: '2026-12-17', pax: 2,
    budget: null, round_trip: true, flight_pref: 'best', stay_near: '', stay_style: 'any', activities: [],
    purpose: 'holiday', companions: '', // the planner's own guess of a purpose, as it really answered
  };

  it('skips only what was actually said', () => {
    // "Plan a 3 day trip from Delhi to Goa on 15 December for 2 people"
    const { answers, known } = answersFromHeard(heard, ['destination', 'origin', 'dates', 'pax']);
    expect(known).toEqual(['to', 'from', 'when', 'nights']);
    expect(answers.when).toEqual({ kind: 'date', iso: '2026-12-15' });
    expect(answers.nights).toBe(2);
    // "2 people": a couple or two colleagues? Who's travelling is asked, with 2 kept.
    expect(answers).toMatchObject({ company: null, pax: 2, purpose: null });
    // purpose (only guessed), budget, interests, stay and flights weren't said: they are asked
  });

  it('asks again what the planner only assumed', () => {
    // "Jaipur ka 2 din ka trip": the origin and party size were guessed
    const { answers, known } = answersFromHeard({ ...heard, destination_city: 'Jaipur', pax: 1 }, ['destination']);
    expect(known).toEqual(['to', 'when']);
    expect(answers.from).toBe('Delhi'); // shown preselected, but still asked
    expect(answers.company).toBeNull();
  });

  it('reads who, why, budget, interests, stay and flights when they were said', () => {
    const { answers, known } = answersFromHeard(
      { ...heard, pax: 4, companions: 'family with kids', purpose: 'holiday', budget: 80000, activities: ['beaches', 'water sports'], stay_style: 'upscale', stay_near: 'the beach', flight_pref: 'nonstop', round_trip: false },
      ['destination', 'origin', 'dates', 'pax', 'budget', 'activities', 'stay', 'flights', 'trip_type', 'purpose', 'companions'],
    );
    expect(known).toEqual(['to', 'from', 'when', 'nights', 'company', 'purpose', 'budget', 'interests', 'stay', 'flights']);
    expect(answers).toMatchObject({ company: 'family-kids', pax: 4, purpose: 'holiday', budget: 80000, stay: 'upscale', near: 'the beach', flights: 'nonstop', oneWay: true });
    expect(answers.interests).toEqual(['Beaches', 'Water sports']);
  });

  it('a group with an unknown size is asked', () => {
    const { answers, known } = answersFromHeard({ ...heard, companions: 'friends', pax: 1 }, ['destination', 'companions']);
    expect(answers.company).toBe('friends');
    expect(known).not.toContain('company');
  });
});
