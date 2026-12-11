import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './ui/Icon';
import { useDialogFocus } from '../lib/useDialogFocus';
import { trapTab } from './HotelDetailsModal';
import { getPlacePhotos, type PlacePhoto } from '../services/places';
import '../styles/hotelDetails.css';

export type PhotosState =
  | { kind: 'loading' }
  | { kind: 'ready'; photos: PlacePhoto[]; source: string; summary?: string | null; article?: string | null }
  | { kind: 'error'; message: string };

interface Props {
  /** The place's name: its Wikipedia article title. */
  name: string;
  sub?: string;
  /** The photo already on the card, shown while the rest load and when there are none. */
  photo?: string | null;
  lat?: number | null;
  lng?: number | null;
  onClose: () => void;
}

/** Sample photos of one place to visit ("Worth seeing" on /plan). */
export function PlacePhotosModal({ name, onClose, ...rest }: Props) {
  const [state, setState] = useState<PhotosState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    setState({ kind: 'loading' });
    getPlacePhotos(name, ctl.signal).then(
      (r) => setState({ kind: 'ready', photos: r.photos, source: r.source, summary: r.summary, article: r.article }),
      (e: Error) => { if (e.name !== 'AbortError') setState({ kind: 'error', message: e.message || 'Couldn’t load photos.' }); },
    );
    return () => ctl.abort();
  }, [name, attempt]);
  return createPortal(<PlacePhotosDialog state={state} name={name} {...rest} onClose={onClose} onRetry={() => setAttempt((n) => n + 1)} />, document.body);
}

const mapsUrl = (name: string, lat?: number | null, lng?: number | null) =>
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lat != null && lng != null ? lat + ',' + lng : name);

/** The dialog itself (no fetching): rendered by PlacePhotosModal, and directly in tests. */
export function PlacePhotosDialog({ state, name, sub, photo, lat, lng, onClose, onRetry }: Omit<Props, 'onClose'> & { state: PhotosState; onClose: () => void; onRetry?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  // The card's own photo stands in until the gallery loads, and when the article has none.
  const photos: PlacePhoto[] = state.kind === 'ready' && state.photos.length
    ? state.photos
    : photo ? [{ url: photo, caption: name, page: null }] : [];

  return (
    <div className="bk-modal hd-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="bk-modal-box hd-box pp-box" role="dialog" aria-modal="true" aria-labelledby="pp-title"
        aria-busy={state.kind === 'loading'}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } else trapTab(e, box.current); }}>
        <button type="button" className="bk-ghost bk-modal-x pp-x" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></button>
        <div className="hd-body pp-body">
          <div className="pp-media">
            {state.kind === 'loading' && !photos.length && <div className="hd-skel" role="status" aria-label="Loading photos"><div className="hd-skel-photo" /></div>}
            {(state.kind !== 'loading' || photos.length > 0) && <Gallery key={photos.length} photos={photos} name={name} />}
          </div>
          <div className="pp-info">
            <h2 id="pp-title">{name}</h2>
            {sub && <p className="pp-sub">{sub}</p>}
            {state.kind === 'loading' && (
              <div className="hd-skel" role="status" aria-label="Loading the description">
                <div className="hd-skel-line w80" /><div className="hd-skel-line w70" /><div className="hd-skel-line w60" />
              </div>
            )}
            {state.kind === 'ready' && (state.summary
              ? <p className="pp-summary">{state.summary}</p>
              : <p className="pp-summary hd-na">No description of this place yet.</p>)}
            {state.kind === 'error' && (
              <div className="hd-error" role="alert">
                <Icon name="warn" size={18} aria-hidden="true" />
                <p>{state.message}</p>
                {onRetry && <button type="button" className="bk-sec" onClick={onRetry}>Try again</button>}
              </div>
            )}
            <p className="pp-links">
              <a className="bk-link" href={mapsUrl(name, lat, lng)} target="_blank" rel="noopener noreferrer">Open in Maps</a>
              {state.kind === 'ready' && state.article && <a className="bk-link" href={state.article} target="_blank" rel="noopener noreferrer">Read more on Wikipedia</a>}
            </p>
            {state.kind === 'ready' && (state.photos.length > 0 || state.summary) && <small className="pp-src">Photos and text from {state.source} / Wikimedia Commons</small>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Gallery({ photos, name }: { photos: PlacePhoto[]; name: string }) {
  const [i, setI] = useState(0);
  if (!photos.length) {
    return <div className="hd-photo hd-nophoto"><Icon name="image" size={28} aria-hidden="true" /><span>No photos of this place yet</span></div>;
  }
  const n = photos.length;
  const go = (d: number) => setI((x) => (x + d + n) % n);
  const p = photos[i];
  return (
    <div className="pp-gallery">
      <figure className="hd-carousel" role="group" aria-roledescription="carousel" aria-label={'Photos of ' + name}
        onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }}>
        <img className="hd-photo" src={p.url} alt={p.caption || name + ', photo ' + (i + 1) + ' of ' + n} />
        {n > 1 && (
          <>
            <button type="button" className="hd-nav prev" aria-label="Previous photo" onClick={() => go(-1)}><Icon name="chevron" size={18} aria-hidden="true" /></button>
            <button type="button" className="hd-nav next" aria-label="Next photo" onClick={() => go(1)}><Icon name="chevron" size={18} aria-hidden="true" /></button>
            <span className="hd-count" aria-live="polite">{i + 1} / {n}</span>
          </>
        )}
        {p.caption && (
          <figcaption className="pp-cap">
            {p.page ? <a href={p.page} target="_blank" rel="noopener noreferrer">{p.caption}</a> : p.caption}
          </figcaption>
        )}
      </figure>
      {n > 1 && (
        <ul className="pp-thumbs" aria-label="All photos">
          {photos.map((t, k) => (
            <li key={t.url}>
              <button type="button" className={k === i ? 'on' : ''} aria-current={k === i} aria-label={'Photo ' + (k + 1) + ': ' + (t.caption || name)} onClick={() => setI(k)}>
                <img src={t.url} alt="" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
