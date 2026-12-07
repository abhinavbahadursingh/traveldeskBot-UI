import { describe, expect, it } from 'vitest';
import { cardTags, chipTags, destinationPage, EMPTY_FILTERS, filtersFromSearch, planLink, toggleTag } from '../packages';
import { packagesQuery, type TravelPackage } from '../../services/packages';

describe('package filters', () => {
  it('only sends the filters that are set', () => {
    expect(packagesQuery(EMPTY_FILTERS)).toBe('');
    expect(packagesQuery({ type: 'pilgrimage', tags: ['ganga aarti', 'vegetarian'], month: 5, destination: ' ' }))
      .toBe('?type=pilgrimage&tags=ganga+aarti%2Cvegetarian&month=5');
  });

  it('reads them back from the address bar and drops bad values', () => {
    expect(filtersFromSearch('?type=pilgrimage&tags=langar,vegetarian&month=10'))
      .toEqual({ type: 'pilgrimage', tags: ['langar', 'vegetarian'], month: 10, destination: '' });
    expect(filtersFromSearch('?type=cruise&month=13&tags=')).toEqual(EMPTY_FILTERS);
    expect(filtersFromSearch(packagesQuery({ type: 'holiday', tags: ['a b'], month: 1, destination: 'Goa' })))
      .toEqual({ type: 'holiday', tags: ['a b'], month: 1, destination: 'Goa' });
  });

  it('hides chips that every package has', () => {
    const a = { tags: { inclusions: ['flights', 'langar'] } } as unknown as TravelPackage;
    const b = { tags: { inclusions: ['flights'], meal_plan: ['vegetarian'] } } as unknown as TravelPackage;
    expect(chipTags(['flights', 'langar', 'vegetarian'], [a, b])).toEqual(['langar', 'vegetarian']);
    expect(chipTags(['flights'], [a])).toEqual(['flights']); // one package: nothing to compare
  });

  it('toggles a tag chip', () => {
    expect(toggleTag([], 'langar')).toEqual(['langar']);
    expect(toggleTag(['langar', 'boat ride'], 'langar')).toEqual(['boat ride']);
  });
});

describe('package cards', () => {
  const pkg = {
    slug: 'varanasi-kashi-vishwanath-ganga-aarti',
    tags: {
      inclusions: ['flights', 'stay', 'day-by-day plan', 'temple visit', 'ganga aarti', 'boat ride'],
      amenities: ['near the ghats'],
      meal_plan: ['vegetarian'],
      accessibility: ['lots of walking'],
      season: ['winter'],
    },
  } as unknown as TravelPackage;

  it('opens /plan with the package', () => {
    expect(planLink(pkg)).toBe('/plan?package=varanasi-kashi-vishwanath-ganga-aarti');
  });

  it('links to a destination page only where one exists', () => {
    expect(destinationPage({ destinationSlug: 'char-dham' })).toBe('/destinations/char-dham');
    expect(destinationPage({ destinationSlug: 'goa' })).toBeNull();
  });

  it('shows what sets the trip apart, not flights and stay', () => {
    expect(cardTags(pkg)).toEqual(['temple visit', 'ganga aarti', 'boat ride', 'vegetarian', 'lots of walking']);
    expect(cardTags(pkg, 2)).toEqual(['temple visit', 'ganga aarti']);
  });
});
