import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/ui/Icon';
import {
  ApiError, clearSession, getActivity, getAdminUser, getSession, originOf,
  type ActivityEvent, type ActivityFeed, type ActivityKind, type ActivityOrigin, type UsdInr,
} from '../services/admin';
import { BookNav } from './book/BookNav';
import { LoginForm } from './Admin';
import '../styles/book.css';
import '../styles/admin.css';
import '../styles/activity.css';

/** Live feed: polled this often while "Live" is on and the tab is visible. */
const POLL_MS = 2000;
const KEEP = 1500; // rows kept in the page

type Filter = 'all' | ActivityKind | 'problems';
const FILTERS: { id: Filter; label: string; hint: string }[] = [
  { id: 'all', label: 'Everything', hint: 'All recorded activity' },
  { id: 'http_out', label: 'API calls', hint: 'Requests the backend sent: LetsFG, Claude, local model, Slack, weather …' },
  { id: 'ai', label: 'Model calls', hint: 'Each AI call with model, task, tokens and time' },
  { id: 'http_in', label: 'Incoming', hint: 'Requests the web service answered' },
  { id: 'log', label: 'Steps', hint: 'What the bot and services logged they were doing' },
  { id: 'problems', label: 'Problems', hint: 'Warnings and errors only' },
];

type Scope = '' | ActivityOrigin;
const SCOPES: { id: Scope; label: string; hint: string }[] = [
  { id: '', label: 'Anywhere', hint: 'Calls to outside APIs and work done inside this system' },
  { id: 'anthropic', label: 'Anthropic', hint: 'Calls to Claude at api.anthropic.com (billed)' },
  { id: 'external', label: 'Other APIs', hint: 'Calls to other outside services: LetsFG, Slack, TBO, Open-Meteo, Wikipedia, DigiLocker …' },
  { id: 'local', label: 'Local', hint: 'In-system: the local model, services on this machine or network, incoming requests, logged steps' },
];

const ORIGIN: Record<ActivityOrigin, { badge: string; title: string; group: string; note: string }> = {
  anthropic: { badge: 'Anthropic', title: 'Left this system: a call to Claude at Anthropic', group: 'Anthropic', note: 'Claude API · leaves this system · billed' },
  external: { badge: 'External API', title: 'Left this system: a call to an outside service', group: 'Other external APIs', note: 'Third-party services · leave this system' },
  local: { badge: 'Local', title: 'Stayed inside this system (this machine or its local network)', group: 'Local · in-system', note: 'Local model and services on this machine or network · nothing leaves' },
};
const ORIGIN_ORDER: ActivityOrigin[] = ['anthropic', 'external', 'local'];

const KIND_LABEL: Record<ActivityKind, string> = {
  http_out: 'API call', ai: 'Model', http_in: 'Incoming', log: 'Step', process: 'Process',
};

const time = (at: string) => at.slice(11, 23); // HH:MM:SS.mmm
const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + 'm ago' : Math.round(s / 3600) + 'h ago';
};
const ms = (n: number | null) => (n == null ? '' : n < 1000 ? n + ' ms' : (n / 1000).toFixed(n < 10_000 ? 2 : 1) + ' s');
const count = (n: number) => (n < 1000 ? String(n) : n < 1e6 ? (n / 1000).toFixed(n < 10_000 ? 1 : 0) + 'K' : (n / 1e6).toFixed(2) + 'M');
const usd = (v: number) => (v === 0 ? '$0' : v < 0.0001 ? '<$0.0001' : '$' + v.toFixed(v < 1 ? 4 : 2));
const inr = (v: number) => (v === 0 ? '₹0' : v < 0.01 ? '<₹0.01' : '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 }));
/** "$0.0070 · ₹0.65"; USD only when there's no rate; null cost = the model's price isn't known. */
const cost = (v: number | null, fx: UsdInr | null, local = false) => (
  v == null ? 'price unknown' : v === 0 && local ? 'free (local)' : usd(v) + (fx ? ' · ' + inr(v * fx.rate) : '')
);
const tokens = (e: { tokens_in: number | null; tokens_out: number | null }) => count(e.tokens_in ?? 0) + ' in → ' + count(e.tokens_out ?? 0) + ' out';
const bytes = (n: number | null) => (n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
const tone = (e: ActivityEvent) => (e.level === 'ERROR' || e.level === 'CRITICAL' ? 'is-bad' : e.level === 'WARNING' ? 'is-warn' : 'is-ok');

/** Activity: every API call, model call and logged step across the backend's processes. Admins only. */
export default function Activity() {
  const [signedOut, setSignedOut] = useState(!getSession());
  const [gateMsg, setGateMsg] = useState<string | null>(null);
  const [feed, setFeed] = useState<Omit<ActivityFeed, 'events'> | null>(null);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [scope, setScope] = useState<Scope>('');
  const [service, setService] = useState('');
  const [q, setQ] = useState('');
  const [live, setLive] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const [older, setOlder] = useState<'idle' | 'busy' | 'end'>('idle');
  const fresh = useRef<Set<number>>(new Set());
  const latest = useRef(0);
  const gen = useRef(0); // bumps when filters change, so stale responses are dropped

  useEffect(() => { document.title = 'Wayvik — Activity'; }, []);

  const query = useMemo(() => ({
    kind: filter === 'all' || filter === 'problems' ? '' : filter,
    level: filter === 'problems' ? 'warning' : '',
    origin: scope,
    service,
    q: q.trim(),
  }) as const, [filter, scope, service, q]);

  const failed = useCallback((e: unknown) => {
    const a = e as ApiError;
    if (a.status === 401) { clearSession(); setSignedOut(true); setGateMsg('Your session ended. Sign in again.'); return; }
    if (a.status === 404) {
      setLive(false); // polling can't help until the service is restarted
      setError('the web service running now is older than this page. Restart it (python -m traveldesk.web), and the Slack bot (python -m traveldesk) to see its calls too.');
      return;
    }
    setError(a.message);
  }, []);

  // First page for the current filters.
  useEffect(() => {
    if (signedOut) return;
    const g = ++gen.current;
    setEvents([]);
    setOlder('idle');
    setOpen(null);
    const t = setTimeout(() => {
      getActivity({ ...query, limit: 200 }).then((r) => {
        if (g !== gen.current) return;
        const { events: ev, ...rest } = r;
        setFeed(rest);
        setEvents(ev);
        latest.current = Math.max(r.latest, ev[0]?.id ?? 0);
        setError(null);
        if (ev.length < 200) setOlder('end');
      }, failed);
    }, q ? 250 : 0); // typing: wait for a pause
    return () => clearTimeout(t);
  }, [query, signedOut, failed]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live: fetch what's new since the newest row seen.
  useEffect(() => {
    if (signedOut || !live) return;
    let stop = false;
    const tick = async () => {
      if (stop || document.hidden) return;
      const g = gen.current;
      try {
        const r = await getActivity({ ...query, after: latest.current, limit: 500 });
        if (stop || g !== gen.current) return;
        const { events: ev, ...rest } = r;
        setFeed(rest);
        if (ev.length) {
          latest.current = Math.max(latest.current, ev[0].id);
          ev.forEach((e) => fresh.current.add(e.id));
          setEvents((old) => [...ev, ...old].slice(0, KEEP));
          setTimeout(() => ev.forEach((e) => fresh.current.delete(e.id)), 1600);
        }
        setError(null);
      } catch (e) {
        if (!stop) failed(e);
      }
    };
    const id = setInterval(tick, POLL_MS);
    return () => { stop = true; clearInterval(id); };
  }, [live, query, signedOut, failed]);

  const loadOlder = async () => {
    const oldest = events[events.length - 1]?.id;
    if (!oldest) return;
    setOlder('busy');
    try {
      const r = await getActivity({ ...query, before: oldest, limit: 200 });
      setEvents((old) => [...old, ...r.events]);
      setOlder(r.events.length < 200 ? 'end' : 'idle');
    } catch (e) {
      failed(e);
      setOlder('idle');
    }
  };

  const services = useMemo(() => {
    const s = new Set((feed?.last_hour ?? []).map((x) => x.service));
    events.forEach((e) => { if (e.service && (e.kind === 'http_out' || e.kind === 'ai')) s.add(e.service); });
    if (service) s.add(service);
    return [...s].sort();
  }, [feed, events, service]);

  const liveToggle = (
    <button type="button" className={'act-live' + (live ? ' on' : '')} aria-pressed={live} onClick={() => setLive((v) => !v)}
      title={live ? 'Pause the live feed' : 'Resume the live feed'}>
      <span className="act-live-dot" aria-hidden="true" />{live ? 'Live' : 'Paused'}
    </button>
  );

  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap">
          <BookNav active="activity" right={signedOut ? <span /> : liveToggle} />

          <div className="adm-page act-page">
            <header className="adm-head">
              <div>
                <div className="bk-eyebrow">System{getAdminUser() ? ' · ' + getAdminUser() : ''}</div>
                <h1>Activity</h1>
                <p>Every API call, model call and step the backend takes, as it happens: LetsFG searches, Claude and local-model requests, Slack messages, weather lookups and more. Each row says where it went: <span className="act-origin o-anthropic">Anthropic</span> for Claude, <span className="act-origin o-external">External API</span> for any other outside service, <span className="act-origin o-local">Local</span> for work that never left this system. Model calls show their tokens and cost at list price, in USD and INR. Query strings and bodies are never recorded.</p>
              </div>
            </header>

            {signedOut ? (
              <LoginForm message={gateMsg} purpose="Sign in with your admin ID to see backend activity."
                onLogin={() => { setSignedOut(false); setGateMsg(null); }} />
            ) : (
              <>
                {error && <p className="bk-err" role="alert">Couldn’t load activity: {error}</p>}
                {feed && !('fx' in feed) && (
                  <p className="bk-err" role="status">
                    The web service running now is older than this page, so tokens and cost aren’t shown. Restart it
                    (<code>python -m traveldesk.web</code>) and the Slack bot (<code>python -m traveldesk</code>); calls made after that show their cost.
                  </p>
                )}

                <section className="act-procs" aria-label="Processes">
                  {(feed?.processes ?? []).length === 0 && feed && (
                    <p className="act-muted">No process has reported yet. Start the web service, bot or scheduler and it appears here.</p>
                  )}
                  {(feed?.processes ?? []).map((p) => (
                    <div key={p.process} className={'bk-panel act-proc' + (p.running ? ' up' : '')}>
                      <span className="act-proc-dot" aria-hidden="true" />
                      <div>
                        <b>{p.process}</b>
                        <small>{p.running ? 'Running · pid ' + p.pid : 'Not running · last seen ' + ago(p.last_seen)}</small>
                      </div>
                    </div>
                  ))}
                </section>

                <section className="bk-panel act-hour" aria-labelledby="act-hour-h">
                  <div className="act-hour-h">
                    <h2 id="act-hour-h">Calls in the last hour</h2>
                    {(() => {
                      const models = (feed?.last_hour ?? []).filter((s) => s.tokens_in != null && s.unpriced !== undefined);
                      if (!models.length) return null;
                      const spend = models.reduce((t, s) => t + (s.cost_usd ?? 0), 0);
                      const unpriced = models.reduce((t, s) => t + s.unpriced, 0);
                      return (
                        <p className="act-spend">
                          Model spend <b>{cost(spend, feed!.fx)}</b>
                          {unpriced > 0 && <small> + {unpriced} call{unpriced > 1 ? 's' : ''} with no known price</small>}
                        </p>
                      );
                    })()}
                  </div>
                  {(feed?.last_hour ?? []).length === 0 ? (
                    <p className="act-muted">No API or model calls in the last hour.</p>
                  ) : (
                    <div className="act-groups">
                      {ORIGIN_ORDER.map((o) => {
                        const rows = feed!.last_hour.filter((s) => originOf({ kind: 'http_out', ...s }) === o);
                        if (!rows.length) return null;
                        const calls = rows.reduce((t, s) => t + s.calls, 0);
                        const priced = rows.filter((s) => s.tokens_in != null);
                        const spend = priced.reduce((t, s) => t + (s.cost_usd ?? 0), 0);
                        return (
                          <div key={o} className={'act-group g-' + o}>
                            <div className="act-group-h">
                              <span className={'act-origin o-' + o}>{ORIGIN[o].group}</span>
                              <small>{ORIGIN[o].note}</small>
                              <b>{calls} call{calls === 1 ? '' : 's'}{o !== 'local' && priced.length ? ' · ' + cost(spend, feed!.fx) : ''}</b>
                            </div>
                            <ul>
                              {rows.map((s) => (
                                <li key={s.service}>
                                  <button type="button" className={service === s.service ? 'on' : ''} aria-pressed={service === s.service}
                                    onClick={() => setService((v) => (v === s.service ? '' : s.service))}>
                                    <span className="act-svc">{s.service}</span>
                                    <b>{s.calls}</b>
                                    <small>{s.avg_ms != null ? 'avg ' + ms(s.avg_ms) : ''}{s.problems ? ' · ' : ''}{s.problems ? <em>{s.problems} problem{s.problems > 1 ? 's' : ''}</em> : null}</small>
                                    {s.tokens_in != null && (
                                      <small className="act-hour-cost">
                                        {tokens(s)}<br />
                                        {s.service === 'Local model' ? 'free (local)' : cost(s.unpriced === s.calls ? null : s.cost_usd ?? 0, feed!.fx)}
                                      </small>
                                    )}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="bk-panel act-feed" aria-labelledby="act-feed-h">
                  <div className="act-feed-h">
                    <h2 id="act-feed-h">Feed</h2>
                    <div className="act-tools">
                      <div className="act-filters" role="radiogroup" aria-label="Show">
                        {FILTERS.map((f) => (
                          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} title={f.hint}
                            className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>{f.label}</button>
                        ))}
                      </div>
                      <div className="act-filters act-scope" role="radiogroup" aria-label="Where">
                        {SCOPES.map((f) => (
                          <button key={f.id || 'all'} type="button" role="radio" aria-checked={scope === f.id} title={f.hint}
                            className={(scope === f.id ? 'on' : '') + (f.id ? ' s-' + f.id : '')} onClick={() => setScope(f.id)}>{f.label}</button>
                        ))}
                      </div>
                      <label className="sr-only" htmlFor="act-svc">Service</label>
                      <select id="act-svc" className="act-select" value={service} onChange={(e) => setService(e.target.value)}>
                        <option value="">All services</option>
                        {services.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <label className="adm-search act-search">
                        <Icon name="search" size={16} aria-hidden="true" />
                        <span className="sr-only">Search</span>
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search messages, paths, models…" />
                      </label>
                    </div>
                  </div>

                  {events.length === 0 ? (
                    <p className="act-muted act-empty">{feed ? 'Nothing recorded for these filters yet.' : 'Loading…'}</p>
                  ) : (
                    <div className="act-scroll">
                      <table className="act-table">
                        <thead>
                          <tr><th scope="col">Time</th><th scope="col">Type</th><th scope="col">Where</th><th scope="col">Service / source</th><th scope="col">What happened</th><th scope="col">Result</th><th scope="col">Took</th><th scope="col">Cost</th></tr>
                        </thead>
                        <tbody>
                          {events.map((e) => {
                            const isOpen = open === e.id;
                            const o = originOf(e);
                            return (
                              <Fragment key={e.id}>
                                <tr className={'act-row t-' + e.kind + ' r-' + o + ' ' + tone(e) + (fresh.current.has(e.id) ? ' new' : '') + (isOpen ? ' open' : '')}
                                  onClick={() => setOpen(isOpen ? null : e.id)}>
                                  <td className="act-time"><time dateTime={e.at}>{time(e.at)}</time><small>{e.process}</small></td>
                                  <td><span className={'act-kind k-' + e.kind}>{KIND_LABEL[e.kind] ?? e.kind}</span></td>
                                  <td><span className={'act-origin o-' + o} title={ORIGIN[o].title}>{ORIGIN[o].badge}</span></td>
                                  <td className="act-who">{e.service || e.source.replace(/^traveldesk\./, '')}</td>
                                  <td className="act-msg">
                                    <button type="button" className="act-expand" aria-expanded={isOpen} aria-controls={'act-d-' + e.id}
                                      onClick={(ev) => { ev.stopPropagation(); setOpen(isOpen ? null : e.id); }}>
                                      {e.message || e.target}
                                    </button>
                                    {e.kind === 'http_out' && e.target && <small>{e.target}</small>}
                                    {e.kind === 'ai' && <small>{tokens(e)}{e.cache_read ? ' · ' + count(e.cache_read) + ' cached' : ''}</small>}
                                  </td>
                                  <td>{e.status != null ? <span className={'act-status ' + tone(e)}>{e.status}</span> : e.level !== 'INFO' ? <span className={'act-status ' + tone(e)}>{e.level.toLowerCase()}</span> : null}</td>
                                  <td className="act-ms">{ms(e.ms)}</td>
                                  <td className="act-cost">{e.kind !== 'ai' ? '' : e.tokens_in == null
                                    ? <span title="Recorded before tokens and cost were tracked, or by a service that hasn't been restarted since">—</span>
                                    : cost(e.cost_usd, feed?.fx ?? null, e.service === 'Local model')}</td>
                                </tr>
                                {isOpen && (
                                  <tr className="act-detail" id={'act-d-' + e.id}>
                                    <td colSpan={8}>
                                      <dl>
                                        <dt>When</dt><dd>{e.at.replace('T', ' ')}</dd>
                                        <dt>Where</dt><dd>{ORIGIN[o].title}</dd>
                                        <dt>Process</dt><dd>{e.process} (pid {e.pid})</dd>
                                        {e.method && <><dt>Method</dt><dd>{e.method}</dd></>}
                                        {e.target && <><dt>{e.kind === 'ai' ? 'Model' : 'Target'}</dt><dd><code>{e.target}</code></dd></>}
                                        {e.source && <><dt>{e.kind === 'ai' ? 'Task' : 'Source'}</dt><dd><code>{e.source}</code></dd></>}
                                        {e.size != null && <><dt>Size</dt><dd>{bytes(e.size)}</dd></>}
                                        {e.kind === 'ai' && e.tokens_in == null && (
                                          <><dt>Cost</dt><dd>Not recorded: this call was logged by a service started before tokens and cost were tracked.</dd></>
                                        )}
                                        {e.kind === 'ai' && e.tokens_in != null && (
                                          <>
                                            <dt>Input tokens</dt><dd>{(e.tokens_in ?? 0).toLocaleString('en-IN')}</dd>
                                            <dt>Output tokens</dt><dd>{(e.tokens_out ?? 0).toLocaleString('en-IN')}</dd>
                                            {e.cache_read != null && <><dt>Cache read</dt><dd>{e.cache_read.toLocaleString('en-IN')} tokens</dd></>}
                                            {e.cache_write != null && <><dt>Cache write</dt><dd>{e.cache_write.toLocaleString('en-IN')} tokens</dd></>}
                                            <dt>Cost (USD)</dt>
                                            <dd>{e.cost_usd == null ? 'Unknown: no list price for this model' : e.service === 'Local model' ? '$0 (runs on this machine)' : '$' + e.cost_usd.toFixed(6) + ' at list price'}</dd>
                                            <dt>Cost (INR)</dt>
                                            <dd>{e.cost_usd == null ? 'Unknown' : !feed?.fx ? 'No exchange rate available yet' : '₹' + (e.cost_usd * feed.fx.rate).toFixed(4) + ' at ₹' + feed.fx.rate.toFixed(2) + ' per $1 (' + feed.fx.source + ', ' + feed.fx.rate_date + (feed.fx.stale ? ', the latest kept' : '') + ')'}</dd>
                                          </>
                                        )}
                                        <dt>Level</dt><dd>{e.level}</dd>
                                        <dt>Message</dt><dd className="act-pre">{e.message}</dd>
                                        {e.detail && <><dt>Detail</dt><dd className="act-pre">{e.detail}</dd></>}
                                      </dl>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {events.length > 0 && (
                    <div className="act-more">
                      {older === 'end'
                        ? <span className="act-muted">That’s everything kept (the newest 20,000 events).</span>
                        : <button type="button" className="bk-ghost" onClick={loadOlder} disabled={older === 'busy'}>{older === 'busy' ? 'Loading…' : 'Load older'}</button>}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
