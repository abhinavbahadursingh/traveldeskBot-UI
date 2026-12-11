import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { BookNav } from '../book/BookNav';
import '../../styles/trips.css';

/** The two sections of My Trips: saved & shared trips, and flight bookings. */
export type MyTripsView = 'trips' | 'bookings';

/** Trips are the default at /trips; flight bookings at /trips?view=bookings (also any /trips?booking=<id>). */
export const MY_TRIPS_HREF: Record<MyTripsView, string> = { trips: '/trips', bookings: '/trips?view=bookings' };

const SECTION: Record<MyTripsView, { label: string; icon: 'pin' | 'plane'; sub: string }> = {
  trips: { label: 'Trips', icon: 'pin', sub: 'Plans you saved, and trips companions shared with you to vote and comment on.' },
  bookings: { label: 'Flight bookings', icon: 'plane', sub: 'Every flight request, where it stands, what’s owed and what’s stuck.' },
};

interface Props {
  view: MyTripsView;
  /** Shown on the right of the section heading (e.g. live status and refresh for flight bookings). */
  controls?: ReactNode;
  /** Shown on the right of the nav, in place of the traveller picker. */
  navRight?: ReactNode;
}

/** My Trips: nav, page title, the Trips / Flight bookings switcher, and the open section's own heading. */
export function MyTripsHeader({ view, controls, navRight }: Props) {
  useEffect(() => { document.title = 'Wayvik — ' + SECTION[view].label; }, [view]);
  const s = SECTION[view];
  return (
    <>
      <BookNav active="trips" right={navRight ?? <span />} />
      <header className="mt-head">
        <h1>My Trips</h1>
        <nav className="bk-seg mt-switch" aria-label="My Trips sections">
          {(['trips', 'bookings'] as const).map((v) => (
            <Link
              key={v}
              to={MY_TRIPS_HREF[v]}
              className={'bk-seg-opt' + (view === v ? ' on' : '')}
              aria-current={view === v ? 'page' : undefined}
            >
              <Icon name={SECTION[v].icon} size={15} aria-hidden="true" />
              {SECTION[v].label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="mt-section">
        <span className={'mt-section-ico ' + view} aria-hidden="true"><Icon name={s.icon} size={18} /></span>
        <div className="mt-section-text">
          <h2>{s.label}</h2>
          <p>{s.sub}</p>
        </div>
        {controls && <div className="mt-controls">{controls}</div>}
      </div>
    </>
  );
}
