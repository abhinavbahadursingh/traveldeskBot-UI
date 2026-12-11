// Day by day (pages/plan/DayByDay.tsx): places to see open their photos, a stay the hotel details.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
vi.mock('../../pages/plan/PlanMap', () => ({ PlanMap: () => null })); // Leaflet needs a browser
import { Timeline } from '../../pages/plan/DayByDay';
import type { PlanItem } from '../../services/plan';

const item = (o: Partial<PlanItem>): PlanItem =>
  ({ time: '10:00', type: 'place', kind: 'sight', minutes: 60, title: 'Fort Aguada', sub: '', lat: null, lng: null, added: false, ...o });

describe('Timeline photos', () => {
  it('marks a place to see as opening its photos', () => {
    const h = renderToStaticMarkup(<Timeline items={[item({})]} sel={-1} compact />);
    expect(h).toContain('aria-haspopup="dialog"');
    expect(h).toContain(', see photos');
  });

  it('leaves meals and transfers alone', () => {
    const h = renderToStaticMarkup(<Timeline items={[item({ kind: 'meal', title: 'Lunch' }), item({ kind: 'transfer', title: 'Cab' })]} sel={-1} compact />);
    expect(h).not.toContain('aria-haspopup');
  });

  it('opens the hotel details from a stay only when the page gives a way to', () => {
    const stay = item({ type: 'stay', kind: 'stay', title: 'Check in at Ramada' });
    expect(renderToStaticMarkup(<Timeline items={[stay]} sel={-1} compact />)).not.toContain('aria-haspopup');
    expect(renderToStaticMarkup(<Timeline items={[stay]} sel={-1} compact onStay={() => undefined} />)).toContain(', view hotel details');
  });
});
