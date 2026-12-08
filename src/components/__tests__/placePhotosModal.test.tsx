// The "See photos" popup for a place to visit (components/PlacePhotosModal.tsx) and its service call.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlacePhotosDialog, type PhotosState } from '../PlacePhotosModal';
import { getPlacePhotos } from '../../services/places';
import { cardClick } from '../../lib/cardClick';

const READY: PhotosState = {
  kind: 'ready',
  source: 'Wikipedia',
  summary: 'Fort Aguada is a 17th-century Portuguese fort with a lighthouse.',
  article: 'https://en.wikipedia.org/wiki/Fort_Aguada',
  photos: [
    { url: 'https://upload.wikimedia.org/a.jpg', caption: 'Fort Aguada lighthouse', page: 'https://commons.wikimedia.org/wiki/File:A.jpg' },
    { url: 'https://upload.wikimedia.org/b.jpg', caption: 'Ramparts', page: null },
  ],
};
const html = (state: PhotosState, extra: Partial<Parameters<typeof PlacePhotosDialog>[0]> = {}) =>
  renderToStaticMarkup(<PlacePhotosDialog state={state} name="Fort Aguada" sub="Portuguese fort in Goa" onClose={() => undefined} {...extra} />);

describe('PlacePhotosDialog', () => {
  it('is a labelled modal dialog with the place name and a close button', () => {
    const h = html(READY);
    expect(h).toContain('role="dialog"');
    expect(h).toContain('aria-labelledby="pp-title"');
    expect(h).toContain('>Fort Aguada</h2>');
    expect(h).toContain('Portuguese fort in Goa');
    expect(h).toContain('aria-label="Close"');
  });

  it('shows the gallery: first photo, count, captions, thumbnails and the source', () => {
    const h = html(READY);
    expect(h).toContain('src="https://upload.wikimedia.org/a.jpg"');
    expect(h).toContain('1 / 2');
    expect(h).toContain('Fort Aguada lighthouse');
    expect(h).toContain('aria-label="Photo 2: Ramparts"');
    expect(h).toContain('Photos and text from Wikipedia');
    expect(h).toContain('Open in Maps');
  });

  it('shows the card photo while loading, then says when there are no photos', () => {
    const loading = html({ kind: 'loading' }, { photo: 'https://upload.wikimedia.org/thumb.jpg' });
    expect(loading).toContain('src="https://upload.wikimedia.org/thumb.jpg"');
    expect(loading).toContain('Loading the description');
    expect(html({ kind: 'loading' })).toContain('Loading photos');
    expect(html({ kind: 'ready', photos: [], source: 'Wikipedia' })).toContain('No photos of this place yet');
  });

  it('puts the photos and the description side by side, with a Wikipedia link', () => {
    const h = html(READY);
    expect(h.indexOf('pp-media')).toBeLessThan(h.indexOf('pp-info'));
    expect(h).toContain('17th-century Portuguese fort');
    expect(h).toContain('href="https://en.wikipedia.org/wiki/Fort_Aguada"');
    expect(html({ kind: 'ready', photos: [], source: 'Wikipedia' })).toContain('No description of this place yet');
  });

  it('shows the error with a retry button', () => {
    const h = html({ kind: 'error', message: 'Can’t reach Wayvik right now.' }, { onRetry: () => undefined });
    expect(h).toContain('role="alert"');
    expect(h).toContain('Try again');
  });

  it('uses coordinates for the Maps link when it has them', () => {
    expect(html(READY, { lat: 15.49, lng: 73.77 })).toContain('query=15.49%2C73.77');
  });
});

describe('cardClick', () => {
  const target = (tag: string) => ({ target: { closest: (sel: string) => (sel.split(', ').includes(tag) ? {} : null) } }) as never;
  it('opens on a click on the card, not on its own buttons or links', () => {
    const open = vi.fn();
    cardClick(open)!(target('div'));
    cardClick(open)!(target('button'));
    cardClick(open)!(target('a'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(cardClick(undefined)).toBeUndefined();
  });
});

describe('getPlacePhotos', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the place by title and returns its photos', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ title: 'Fort Aguada', photos: READY.kind === 'ready' ? READY.photos : [], source: 'Wikipedia' }) });
    vi.stubGlobal('fetch', fetchMock);
    const r = await getPlacePhotos('Fort Aguada');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/places/photos?title=Fort+Aguada');
    expect(r.photos).toHaveLength(2);
  });

  it('passes the service error on', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429, statusText: 'Too Many Requests', json: async () => ({ error: 'Too many tries.' }) }));
    await expect(getPlacePhotos('x')).rejects.toThrow('Too many tries.');
  });
});
