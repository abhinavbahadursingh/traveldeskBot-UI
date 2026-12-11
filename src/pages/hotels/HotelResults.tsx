import { PolicyBadge } from '../../components/PolicyBadge';
import { Icon } from '../../components/ui/Icon';
import { formatDate, price } from '../../lib/trips';
import { filterHotels, type HotelCard, type HotelFilters, type HotelSearch, type HotelSort } from '../../services/hotelSearch';

interface Props {
  search: HotelSearch;
  filters: HotelFilters;
  onFilters: (f: HotelFilters) => void;
  onDetails: (h: HotelCard) => void;
  onBook: (h: HotelCard) => void;
  onSearchAgain: () => void;
}

const SORTS: { id: HotelSort; label: string }[] = [
  { id: 'price', label: 'Lowest price' },
  { id: 'rating', label: 'Top rated' },
  { id: 'stars', label: 'Most stars' },
];

/** The search's hotels as cards, with sort and a few filters (all in the browser). */
export function HotelResults({ search, filters, onFilters, onDetails, onBook, onSearchAgain }: Props) {
  const q = search.query;
  const shown = filterHotels(search.hotels, filters);
  const set = (p: Partial<HotelFilters>) => onFilters({ ...filters, ...p });
  const guests = q.adults + (q.adults === 1 ? ' guest' : ' guests') + (q.rooms > 1 ? ' · ' + q.rooms + ' rooms' : '');

  return (
    <section className="ht-results" aria-labelledby="ht-results-h">
      <div className="ht-results-h">
        <div>
          <h2 id="ht-results-h">{search.hotels.length ? `${search.hotels.length} stays in ${search.city}` : `No stays found in ${search.city}`}</h2>
          <p>{formatDate(q.check_in)} – {formatDate(q.check_out)} · {q.nights} {q.nights === 1 ? 'night' : 'nights'} · {guests}{q.near ? ' · near ' + q.near : ''}</p>
        </div>
        {search.hotels.length > 0 && (
          <div className="ht-tools">
            <div className="bk-seg ht-sort" role="radiogroup" aria-label="Sort by">
              {SORTS.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={filters.sort === s.id} onClick={() => set({ sort: s.id })}>{s.label}</button>
              ))}
            </div>
            <button type="button" className={'bk-chip' + (filters.freeCancel ? ' on' : '')} aria-pressed={filters.freeCancel}
              onClick={() => set({ freeCancel: !filters.freeCancel })}>Free cancellation</button>
            <button type="button" className={'bk-chip' + (filters.minStars ? ' on' : '')} aria-pressed={!!filters.minStars}
              onClick={() => set({ minStars: filters.minStars ? 0 : 4 })}>4★ and up</button>
            {search.policy && (
              <button type="button" className={'bk-chip' + (filters.inPolicy ? ' on' : '')} aria-pressed={filters.inPolicy}
                onClick={() => set({ inPolicy: !filters.inPolicy })}>In policy</button>
            )}
          </div>
        )}
      </div>

      {search.expired && (
        <p className="ht-note warn" role="status">
          <Icon name="clock" size={16} aria-hidden="true" />
          <span>These prices are no longer held. Search again to see current rooms and prices.</span>
          <button type="button" className="bk-sec" onClick={onSearchAgain}>Search again</button>
        </p>
      )}
      {!search.can_book && (
        <p className="ht-note" role="status">
          <Icon name="info" size={16} aria-hidden="true" />
          <span>You can compare stays for {q.adults} guests here. Booking here is for one guest; for a group, the travel desk books it with every guest’s name.</span>
        </p>
      )}
      {search.caveats.map((c) => <p key={c} className="ht-note"><Icon name="info" size={16} aria-hidden="true" /><span>{c}</span></p>)}

      {search.hotels.length > 0 && shown.length === 0 && (
        <div className="bk-panel ht-empty">
          <p>No stays match these filters.</p>
          <button type="button" className="bk-sec" onClick={() => onFilters({ ...filters, freeCancel: false, minStars: 0, inPolicy: false })}>Clear filters</button>
        </div>
      )}
      {search.hotels.length === 0 && (
        <div className="bk-panel ht-empty">
          <Icon name="bed" size={30} aria-hidden="true" />
          <p>Nothing is available for these dates. Try other dates, or a nearby city.</p>
        </div>
      )}

      <ul className="ht-grid">
        {shown.map((h, i) => (
          <li key={h.hotel_id} className="bk-panel ht-card" style={{ ['--i' as string]: Math.min(i, 12) }}>
            <button type="button" className="ht-photo" onClick={() => onDetails(h)} aria-label={'View details of ' + h.name}>
              {h.photo
                ? <img src={h.photo} alt="" loading="lazy" referrerPolicy="no-referrer" />
                : <span className="ht-nophoto"><Icon name="bed" size={30} aria-hidden="true" /></span>}
              {h.rating != null && (
                <span className="ht-rating" aria-label={`Rated ${h.rating.toFixed(1)} out of 5`}>
                  ★ {h.rating.toFixed(1)}{h.review_count ? <small> ({h.review_count.toLocaleString('en-IN')})</small> : null}
                </span>
              )}
              {h.photos > 1 && <span className="ht-count"><Icon name="image" size={13} aria-hidden="true" /> {h.photos}</span>}
            </button>
            <div className="ht-body">
              <div className="ht-title">
                <h3>{h.name}</h3>
                {h.stars ? <span className="ht-stars" aria-label={Math.round(h.stars) + '-star hotel'}>{'★'.repeat(Math.round(h.stars))}</span> : null}
              </div>
              {h.address && <p className="ht-addr"><Icon name="pin" size={13} aria-hidden="true" /> {h.address}</p>}
              {h.amenities.length > 0 && (
                <ul className="ht-amen" aria-label="Amenities">{h.amenities.slice(0, 4).map((a) => <li key={a}>{a}</li>)}</ul>
              )}
              <p className="ht-room">
                {[h.room, h.board].filter(Boolean).join(' · ') || 'Room'}
                {' · '}
                <span className={h.refundable ? 'ok' : h.refundable === false ? 'no' : ''}>
                  {h.refundable ? 'Free cancellation' : h.refundable === false ? 'Non-refundable' : 'Cancellation terms in details'}
                </span>
              </p>
              {h.policy && <PolicyBadge policy={h.policy} compact />}
              <div className="ht-foot">
                <div className="ht-price">
                  <b>{price(h.price, h.currency)}</b>
                  <small>{h.per_night != null ? price(h.per_night, h.currency) + ' / night · ' : ''}total{q.rooms > 1 ? ' for ' + q.rooms + ' rooms' : ''}</small>
                </div>
                <div className="ht-acts">
                  <button type="button" className="bk-ghost" onClick={() => onDetails(h)}>
                    {h.room_count > 1 ? h.room_count + ' rooms' : 'Details'}
                  </button>
                  <button type="button" className="bk-primary" onClick={() => onBook(h)} disabled={search.expired || !search.can_book}>Book</button>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
