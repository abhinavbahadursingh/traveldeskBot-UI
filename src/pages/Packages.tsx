import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import { listPackages, packagesQuery, TAG_GROUPS, type PackageFilters, type PackageList, type PackageType, type TagGroup, type TravelPackage } from '../services/packages';
import { cardTags, chipTags, destinationPage, filtersFromSearch, GROUP_LABEL, MONTHS, planLink, toggleTag } from '../lib/packages';
import { BookNav } from './book/BookNav';
import '../styles/book.css';
import '../styles/packages.css';

const TYPES: { value: PackageType | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'pilgrimage', label: 'Pilgrimage' },
  { value: 'holiday', label: 'Holiday' },
];

/** Packages: curated trips to start from. Each opens the planner with the package attached;
 *  the planner prices it live, so no card shows a fixed price. */
export default function Packages() {
  const location = useLocation();
  const navigate = useNavigate();
  const filters = useMemo(() => filtersFromSearch(location.search), [location.search]);
  const [data, setData] = useState<PackageList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { document.title = 'Wayvik — Holiday and pilgrimage packages'; }, []);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    listPackages(filters, ctl.signal).then(
      (d) => { setData(d); setError(null); setLoading(false); },
      (e: Error) => { if (e.name !== 'AbortError') { setError(e.message); setLoading(false); } },
    );
    return () => ctl.abort();
  }, [filters]);

  const set = (change: Partial<PackageFilters>) =>
    navigate({ pathname: '/packages', search: packagesQuery({ ...filters, ...change }) }, { replace: true });

  const everyPackage = data ? [...data.packages, ...data.upcoming] : [];
  // A chip that's on always shows, so it can be turned off even when every result now has it.
  const chips = (g: TagGroup) => {
    const all = data?.tags[g] ?? [];
    const useful = new Set(chipTags(all, everyPackage));
    return all.filter((t) => useful.has(t) || filters.tags.includes(t));
  };
  const groups = TAG_GROUPS.filter((g) => g !== 'season' && chips(g).length > 0);
  const filtered = filters.type || filters.tags.length || filters.month || filters.destination;

  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap">
          <BookNav active="packages" right={<span />} />

          <div className="pk-page">
            <header className="pk-head">
              <div className="bk-eyebrow">Packages</div>
              <h1>Holiday and pilgrimage trips, ready to plan</h1>
              <p>
                Pick a trip to start from, then tell Wayvik where you’re leaving from and when. It checks live
                flights and stays for your dates. Change anything by typing or speaking before you book.
              </p>
            </header>

            <section className="bk-panel pk-filters" aria-label="Filters">
              <div className="pk-row">
                <span className="pk-label" id="pk-type">Trip type</span>
                <div className="pk-seg" role="radiogroup" aria-labelledby="pk-type">
                  {TYPES.map((t) => (
                    <button key={t.label} type="button" role="radio" aria-checked={filters.type === t.value}
                      className={filters.type === t.value ? 'on' : ''} onClick={() => set({ type: t.value })}>
                      {t.label}
                    </button>
                  ))}
                </div>
                <label className="pk-month">
                  <span className="pk-label">Travel month</span>
                  <select value={filters.month ?? ''} onChange={(e) => set({ month: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Any (open now)</option>
                    {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </label>
                {filtered ? (
                  <button type="button" className="bk-ghost pk-clear" onClick={() => navigate('/packages', { replace: true })}>
                    Clear filters
                  </button>
                ) : null}
              </div>
              {groups.map((g) => (
                <div className="pk-row" key={g}>
                  <span className="pk-label">{GROUP_LABEL[g]}</span>
                  <div className="pk-chips">
                    {chips(g).map((t) => {
                      const on = filters.tags.includes(t);
                      return (
                        <button key={t} type="button" className={'pk-chip' + (on ? ' on' : '')} aria-pressed={on}
                          onClick={() => set({ tags: toggleTag(filters.tags, t) })}>
                          {on && <Icon name="check" size={13} aria-hidden="true" />}{t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>

            {error && <p className="bk-err" role="alert">{error}</p>}

            {loading && !data && (
              <div className="pk-grid" aria-busy="true">
                {[0, 1, 2].map((i) => <div key={i} className="bk-panel pk-card pk-skel" />)}
              </div>
            )}

            {data && (
              <>
                <p className="pk-count" role="status">
                  {data.packages.length === 1 ? '1 trip' : data.packages.length + ' trips'}
                  {filters.month ? ' open in ' + MONTHS[filters.month - 1] : ' open now'}
                </p>
                {data.packages.length === 0 ? (
                  <div className="bk-panel pk-empty">
                    <h2>No trips match</h2>
                    <p>Try fewer filters, or another month.</p>
                    <button type="button" className="bk-ghost" onClick={() => navigate('/packages', { replace: true })}>Clear filters</button>
                  </div>
                ) : (
                  <ul className="pk-grid">
                    {data.packages.map((p) => <PackageCard key={p.slug} p={p} month={filters.month} />)}
                  </ul>
                )}
                {data.upcoming.length > 0 && (
                  <section className="pk-upcoming" aria-label="Opening later">
                    <h2>Opening later</h2>
                    <ul>
                      {data.upcoming.map((p) => (
                        <li key={p.slug} className="bk-panel">
                          <b>{p.title}</b>
                          <span>{p.nights} nights · {p.season.opensIn ? 'Opens in ' + p.season.opensIn : 'Closed for the season'}</span>
                          {p.season.opensIn && (
                            <button type="button" className="bk-ghost" onClick={() => set({ month: MONTHS.indexOf(p.season.opensIn!.slice(0, 3)) + 1 })}>
                              Show {p.season.opensIn} trips
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PackageCard({ p, month }: { p: TravelPackage; month: number | null }) {
  const best = p.bestMonths.includes(month ?? new Date().getMonth() + 1);
  return (
    <li className={'bk-panel pk-card t-' + p.type}>
      <div className="pk-card-top">
        <span className="pk-type">{p.type === 'pilgrimage' ? 'Pilgrimage' : 'Holiday'} · {p.destination}</span>
        {best && <span className="pk-best">Best time</span>}
      </div>
      <h2>{p.title}</h2>
      <p className="pk-meta">
        {p.nights} {p.nights === 1 ? 'night' : 'nights'}
        {p.bestTime && <> · Best {p.bestTime}</>}
      </p>
      <p className="pk-summary">{p.summary}</p>
      <ul className="pk-tags" aria-label="Includes">
        {cardTags(p).map((t) => <li key={t}>{t}</li>)}
      </ul>
      <div className="pk-foot">
        <span className="pk-price" title="Flights and stays are priced for your dates when you plan">From live price</span>
        {destinationPage(p) && <a className="pk-more" href={destinationPage(p)!}>About {p.destination}</a>}
        <Link className="bk-primary pk-plan" to={planLink(p)}>Plan this trip</Link>
      </div>
    </li>
  );
}
