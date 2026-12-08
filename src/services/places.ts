// Sample photos of a place in the planner's "Worth seeing" list (traveldesk-bot web/places_api.py).
//
//   GET /api/places/photos?title=<Wikipedia article title>   open
//
// The places come from Wikipedia, so the name is the article's title. photos is [] when the
// article has none or Wikipedia can't be reached.

export interface PlacePhoto { url: string; caption: string; page: string | null }
export interface PlacePhotos { title: string; photos: PlacePhoto[]; summary: string | null; article: string | null; source: string }

export async function getPlacePhotos(title: string, signal?: AbortSignal): Promise<PlacePhotos> {
  let res: Response;
  try {
    res = await fetch('/api/places/photos?' + new URLSearchParams({ title }), { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Can’t reach Wayvik right now. Try again in a moment.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || (res.status >= 500 ? 'The web service isn’t running (python -m traveldesk.web).' : res.statusText));
  return {
    title: String(data.title || title),
    source: String(data.source || 'Wikipedia'),
    photos: Array.isArray(data.photos) ? data.photos : [],
    summary: typeof data.summary === 'string' && data.summary ? data.summary : null,
    article: typeof data.article === 'string' && data.article ? data.article : null,
  };
}
