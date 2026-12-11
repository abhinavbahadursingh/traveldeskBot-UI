// Holiday and pilgrimage packages (traveldesk-bot web/packages_api.py). Read-only and open:
// browsing books nothing. A package carries no price; "Plan this trip" opens
// /plan?package=<slug>, which sends the slug with the traveller's own words and the
// planner merges the two (theirs win) and prices the trip live.

export type PackageType = 'holiday' | 'pilgrimage';
export const TAG_GROUPS = ['inclusions', 'amenities', 'meal_plan', 'accessibility', 'season'] as const;
export type TagGroup = (typeof TAG_GROUPS)[number];

export interface TravelPackage {
  slug: string;
  title: string;
  destination: string;
  destinationSlug: string;
  type: PackageType;
  tags: Record<TagGroup, string[]>;
  nights: number;
  bestMonths: number[];
  bestTime: string; // "Oct–Mar"
  season: { open: string | null; close: string | null; inSeason: boolean; opensIn: string | null };
  summary: string;
  plannerRequest: string;
  plannerSettings: Record<string, unknown>;
}

export interface PackageList {
  packages: TravelPackage[];
  upcoming: TravelPackage[]; // out of season for the month asked (or today)
  tags: Record<TagGroup, string[]>;
}

export interface PackageFilters {
  type: PackageType | '';
  tags: string[];
  month: number | null; // 1–12
  destination: string;
}

export class PackagesError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new PackagesError('Can’t reach Wayvik right now. Try again in a moment.', 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new PackagesError((body as { error?: string }).error || 'Couldn’t load packages.', res.status);
  return body as T;
}

/** The query for GET /api/packages: only the filters that are set. */
export function packagesQuery(f: PackageFilters): string {
  const q = new URLSearchParams();
  if (f.type) q.set('type', f.type);
  if (f.tags.length) q.set('tags', f.tags.join(','));
  if (f.month) q.set('month', String(f.month));
  if (f.destination.trim()) q.set('destination', f.destination.trim());
  const s = q.toString();
  return s ? '?' + s : '';
}

export function listPackages(f: PackageFilters, signal?: AbortSignal): Promise<PackageList> {
  return get<PackageList>('/api/packages' + packagesQuery(f), signal);
}

export function getPackage(slug: string, signal?: AbortSignal): Promise<TravelPackage> {
  return get<TravelPackage>('/api/packages/' + encodeURIComponent(slug), signal);
}
