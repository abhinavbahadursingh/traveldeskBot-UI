// The /packages page's filters in the address bar, so a filtered list can be shared or reloaded.
import type { PackageFilters, PackageType, TagGroup, TravelPackage } from '../services/packages';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const GROUP_LABEL: Record<TagGroup, string> = {
  inclusions: 'Includes',
  amenities: 'Stay',
  meal_plan: 'Food',
  accessibility: 'Good to know',
  season: 'Season',
};

export const EMPTY_FILTERS: PackageFilters = { type: '', tags: [], month: null, destination: '' };

export function filtersFromSearch(search: string): PackageFilters {
  const q = new URLSearchParams(search);
  const type = q.get('type');
  const month = Number(q.get('month'));
  return {
    type: type === 'holiday' || type === 'pilgrimage' ? (type as PackageType) : '',
    tags: (q.get('tags') || '').split(',').map((t) => t.trim()).filter(Boolean),
    month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : null,
    destination: q.get('destination') || '',
  };
}

export function toggleTag(tags: string[], tag: string): string[] {
  return tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
}

/** Where "Plan this trip" goes: /plan fills its box from the package. */
export function planLink(p: Pick<TravelPackage, 'slug'>): string {
  return '/plan?package=' + encodeURIComponent(p.slug);
}

/** Chips worth showing: tags not on every package (those would filter nothing). */
export function chipTags(all: string[], packages: Pick<TravelPackage, 'tags'>[]): string[] {
  if (packages.length < 2) return all;
  const on = (p: Pick<TravelPackage, 'tags'>, t: string) => Object.values(p.tags).some((g) => g?.includes(t));
  return all.filter((t) => !packages.every((p) => on(p, t)));
}

/** Destinations with a landing page (landing/destinations/<slug>.html). */
export const DESTINATION_PAGES = ['varanasi', 'tirupati', 'amritsar', 'shirdi', 'char-dham'];

export function destinationPage(p: Pick<TravelPackage, 'destinationSlug'>): string | null {
  return DESTINATION_PAGES.includes(p.destinationSlug) ? '/destinations/' + p.destinationSlug : null;
}

/** The few tags a card shows: inclusions beyond flights + stay first, then food and good-to-know. */
export function cardTags(p: Pick<TravelPackage, 'tags'>, max = 5): string[] {
  const common = new Set(['flights', 'stay', 'day-by-day plan']);
  const order: TagGroup[] = ['inclusions', 'meal_plan', 'accessibility', 'amenities'];
  const out: string[] = [];
  for (const g of order) for (const t of p.tags[g] ?? []) if (!common.has(t) && !out.includes(t)) out.push(t);
  return out.slice(0, max);
}
