import { PolicyBadge } from '../components/PolicyBadge';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import { byDay, dateRange, formatStamp, ITEM_ICON, ITEM_LABEL, price, savedFromText } from '../lib/trips';
import {
  addComment, addItem, changeRole, deleteItem, getTrip, listComments, removeMember, updateItem, vote,
  type ItemType, type SavedTrip, type TripAction, type TripComment, type TripItem,
} from '../services/trips';
import { BookNav } from './book/BookNav';
import { SignInDialog } from './book/SignInDialog';
import { ShareModal } from './trips/ShareModal';
import { HotelDetailsModal } from '../components/HotelDetailsModal';
import { PlacePhotosModal } from '../components/PlacePhotosModal';
import { cardClick } from '../lib/cardClick';
import { useSignedIn } from './trips/useSignedIn';
import '../styles/book.css';
import '../styles/trips.css';

/** One saved trip: items by day with votes, the comment thread, members. What each button does
 *  is checked again by the service; `trip.can` only decides which buttons are shown. */
export default function Trip() {
  const { tripId = '' } = useParams();
  const { session, signingIn, signedIn } = useSignedIn('Sign in to open this trip.');
  const [trip, setTrip] = useState<SavedTrip | null>(null);
  const [comments, setComments] = useState<TripComment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [about, setAbout] = useState<TripItem | null>(null); // the comment box's item, or the whole trip
  const [details, setDetails] = useState<TripItem | null>(null); // a hotel item's details popup
  const [photos, setPhotos] = useState<TripItem | null>(null); // an activity's place photos

  const load = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([getTrip(tripId), listComments(tripId)]);
      setTrip(t);
      setComments(c);
      setError(null);
      document.title = 'Wayvik — ' + t.title;
    } catch (e) {
      setError((e as Error).message);
    }
  }, [tripId]);

  // TODO(v2 realtime): subscribe to the trip's changes instead of reloading after each action.
  useEffect(() => { if (session) void load(); }, [session?.user, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const can = (a: TripAction) => !!trip?.can.includes(a);
  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); await load(); } catch (e) { setError((e as Error).message); }
  };

  const onVote = (it: TripItem, v: -1 | 1) => run(() => vote(tripId, it.id, it.votes.mine === v ? 0 : v));

  return (
    <div className="page-dash">
      <div className="bk-page" id="top">
        <div className="bk-wrap">
          {signingIn && <SignInDialog reason={signingIn} onSignedIn={signedIn} />}
          {details?.hotel_id && trip && (
            <HotelDetailsModal hotelId={details.hotel_id} source={{ trip: trip.id }} name={details.payload.title} onClose={() => setDetails(null)} />
          )}
          {photos && (
            <PlacePhotosModal name={photos.payload.title} sub={photos.payload.sub} onClose={() => setPhotos(null)} />
          )}
          {sharing && trip && <ShareModal tripId={trip.id} title={trip.title} onClose={() => { setSharing(false); void load(); }} />}
          <BookNav active="trips" right={session ? <span className="bk-user">{session.username}</span> : <span />} />
          <div className="tr-page">
            <Link to="/trips" className="tr-back"><Icon name="chevron" size={14} style={{ transform: 'rotate(180deg)' }} aria-hidden="true" /> My Trips</Link>
            {error && <p className="bk-err" role="alert">{error}</p>}
            {!trip && !error && session && <p className="tr-note">Loading…</p>}
            {trip && (
              <>
                <header className="tr-head">
                  <div>
                    <div className="bk-eyebrow">{trip.role === 'owner' ? 'Your trip' : trip.owner + '’s trip · you’re ' + (trip.role === 'editor' ? 'an editor' : 'a viewer')}</div>
                    <h1>{trip.title}</h1>
                    <p className="tr-sum">
                      <span className={'tr-status s-' + trip.status}>{trip.status}</span>
                      {[trip.destination, dateRange(trip.start_date, trip.end_date)].filter(Boolean).join(' · ')}
                    </p>
                    {savedFromText(trip.saved_from) && (
                      <p className="tr-snap">
                        <Icon name="info" size={14} aria-hidden="true" /> {savedFromText(trip.saved_from)}.
                        {trip.saved_from.source !== 'manual' && ' Changes made to the original plan after that aren’t copied here.'}
                      </p>
                    )}
                  </div>
                  <div className="tr-acts">
                    {can('manage_links') && <button type="button" className="bk-chip" onClick={() => setSharing(true)}><Icon name="share" size={15} aria-hidden="true" /> Share</button>}
                    {can('book') && trip.book_url && (
                      <Link className="bk-primary" to={trip.book_url} title="Booking happens where the trip was planned">
                        Book <Icon name="arrowRight" size={16} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </header>

                <div className="tr-layout">
                  <main className="tr-days">
                    {trip.items.length === 0 && (
                      <div className="bk-panel tr-empty tr-empty-c">
                        <span className="tr-empty-ico" aria-hidden="true"><Icon name="list" size={22} /></span>
                        <b>Nothing planned yet</b>
                        <span>{can('edit_items') ? 'Add a flight, stay or activity below.' : 'The trip’s owner hasn’t added anything yet.'}</span>
                      </div>
                    )}
                    {byDay(trip.items, trip.start_date).map((g) => (
                      <section key={String(g.day)} className="bk-panel tr-day" aria-label={g.label}>
                        <h2>{g.label}<span className="tr-count">{g.items.length}</span></h2>
                        <ul>
                          {g.items.map((it) => (
                            <ItemRow key={it.id} it={it} canEdit={can('edit_items')} canVote={can('vote')} isOwner={trip.role === 'owner'}
                              onVote={(v) => void onVote(it, v)}
                              onComment={() => setAbout(it)}
                              onApprove={() => void run(() => updateItem(tripId, it.id, { status: it.status === 'approved' ? 'suggested' : 'approved' }))}
                              onRemove={() => void run(() => deleteItem(tripId, it.id))}
                              onDetails={it.type === 'hotel' && it.hotel_id ? () => setDetails(it) : undefined}
                              onPhotos={it.type === 'activity' && it.payload.title ? () => setPhotos(it) : undefined} />
                          ))}
                        </ul>
                      </section>
                    ))}
                    {can('edit_items') && <AddItem onAdd={(type, day, title) => run(() => addItem(tripId, { type, day, payload: { title } }))} />}
                  </main>

                  <aside className="tr-side">
                    <Comments comments={comments} items={trip.items} about={about} onAbout={setAbout} canComment={can('comment')}
                      onSend={(body) => run(() => addComment(tripId, body, about?.id))} />
                    <section className="bk-panel tr-members" aria-labelledby="tr-mem-h">
                      <h2 id="tr-mem-h">Members</h2>
                      <ul>
                        {trip.members.map((m) => (
                          <li key={m.id}>
                            <span className={'bk-avatar' + (m.status === 'invited' ? ' tr-invited' : '')} aria-hidden="true">{m.name.charAt(0).toUpperCase()}</span>
                            <span className="tr-mem-name">{m.name}{m.you ? ' (you)' : ''}{m.contact ? <small>{m.contact}</small> : null}</span>
                            {can('manage_members') && m.role !== 'owner' ? (
                              <>
                                <select aria-label={'Role of ' + m.name} value={m.role} onChange={(e) => void run(() => changeRole(tripId, m.id, e.target.value as 'editor' | 'viewer'))}>
                                  <option value="viewer">Viewer</option>
                                  <option value="editor">Editor</option>
                                </select>
                                <button type="button" className="tr-x" aria-label={'Remove ' + m.name} onClick={() => void run(() => removeMember(tripId, m.id))}>
                                  <Icon name="close" size={14} aria-hidden="true" />
                                </button>
                              </>
                            ) : <span className="tr-role">{m.status === 'invited' ? 'invited' : m.role}</span>}
                          </li>
                        ))}
                      </ul>
                    </section>
                  </aside>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ItemRow({ it, canEdit, canVote, isOwner, onVote, onComment, onApprove, onRemove, onDetails, onPhotos }: {
  it: TripItem; canEdit: boolean; canVote: boolean; isOwner: boolean;
  onVote: (v: -1 | 1) => void; onComment: () => void; onApprove: () => void; onRemove: () => void;
  /** Hotel items: opens the details popup. */
  onDetails?: () => void;
  onPhotos?: () => void;
}) {
  const p = it.payload;
  const locked = it.status === 'booked' && !isOwner;
  return (
    <li className={'tr-item t-' + it.type + (onDetails || onPhotos ? ' hd-clickable' : '')} onClick={cardClick(onDetails || onPhotos)}>
      <span className="tr-ico" aria-hidden="true"><Icon name={ITEM_ICON[it.type]} size={17} /></span>
      <div className="tr-item-main">
        <b>{p.time && <span className="tr-time">{p.time}</span>}{p.title}</b>
        {p.sub && <span>{p.sub}</span>}
        <small>
          {ITEM_LABEL[it.type]} <span className={'tr-istatus s-' + it.status}>{it.status}</span>
          {typeof p.price === 'number' && p.priced_at && <span>Priced {formatStamp(p.priced_at)}</span>}
        </small>
        {it.policy && <span onClick={(e) => e.stopPropagation()}><PolicyBadge policy={it.policy} /></span>}
        {onDetails && <button type="button" className="hd-open" onClick={onDetails} aria-haspopup="dialog">View details<span className="hd-sr"> of {p.title}</span></button>}
        {onPhotos && <button type="button" className="hd-open" onClick={onPhotos} aria-haspopup="dialog">See photos<span className="hd-sr"> of {p.title}</span></button>}
      </div>
      {typeof p.price === 'number' && (
        <span className="tr-price" title={p.priced_at ? 'Price as of ' + formatStamp(p.priced_at) : undefined}>
          {price(p.price, p.currency)}
        </span>
      )}
      <div className="tr-item-acts">
        <button type="button" className={'tr-vote' + (it.votes.mine === 1 ? ' on' : '')} aria-pressed={it.votes.mine === 1} disabled={!canVote}
          aria-label={'Vote for ' + p.title + ', ' + it.votes.up + ' up'} onClick={() => onVote(1)}><span aria-hidden="true">▲</span> {it.votes.up}</button>
        <button type="button" className={'tr-vote down' + (it.votes.mine === -1 ? ' on' : '')} aria-pressed={it.votes.mine === -1} disabled={!canVote}
          aria-label={'Vote against ' + p.title + ', ' + it.votes.down + ' down'} onClick={() => onVote(-1)}><span aria-hidden="true">▼</span> {it.votes.down}</button>
        <button type="button" className="tr-vote" onClick={onComment} aria-label={'Comment on ' + p.title}>
          <Icon name="chat" size={14} aria-hidden="true" /> {it.comments}
        </button>
        {canEdit && !locked && (
          <>
            {it.status !== 'booked' && <button type="button" className={'bk-chip tr-approve' + (it.status === 'approved' ? ' is-on' : '')} onClick={onApprove}>{it.status === 'approved' ? 'Unapprove' : 'Approve'}</button>}
            <button type="button" className="tr-x" aria-label={'Remove ' + p.title} onClick={onRemove}><Icon name="close" size={14} aria-hidden="true" /></button>
          </>
        )}
      </div>
    </li>
  );
}

function AddItem({ onAdd }: { onAdd: (type: ItemType, day: number | null, title: string) => Promise<void> }) {
  const [type, setType] = useState<ItemType>('activity');
  const [day, setDay] = useState('');
  const [title, setTitle] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onAdd(type, day ? Math.max(1, Math.min(366, Math.round(Number(day)))) : null, title.trim());
    setTitle('');
  };
  return (
    <form className="bk-panel tr-add" onSubmit={submit}>
      <h2>Add to the plan</h2>
      <div className="tr-add-row">
        <label className="bk-field"><span>Type</span>
          <select value={type} onChange={(e) => setType(e.target.value as ItemType)}>
            {(['activity', 'note', 'hotel', 'flight'] as const).map((t) => <option key={t} value={t}>{ITEM_LABEL[t]}</option>)}
          </select>
        </label>
        <label className="bk-field tr-day-in"><span>Day</span>
          <input type="number" min={1} max={366} value={day} onChange={(e) => setDay(e.target.value)} placeholder="Any" />
        </label>
        <label className="bk-field tr-wide"><span>What</span>
          <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Sunset cruise" />
        </label>
        <button className="bk-primary" type="submit" disabled={!title.trim()}>Add</button>
      </div>
    </form>
  );
}

function Comments({ comments, items, about, onAbout, canComment, onSend }: {
  comments: TripComment[]; items: TripItem[]; about: TripItem | null; onAbout: (i: TripItem | null) => void;
  canComment: boolean; onSend: (body: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const title = (id: number | null) => items.find((i) => i.id === id)?.payload.title;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await onSend(text.trim());
    setText('');
    onAbout(null);
  };
  return (
    <section className="bk-panel tr-comments" aria-labelledby="tr-com-h">
      <h2 id="tr-com-h">Comments</h2>
      {comments.length === 0 && <p className="tr-note">No comments yet. Start the conversation.</p>}
      <ul>
        {comments.map((c) => (
          <li key={c.id} className={c.mine ? 'mine' : ''}>
            <span className="bk-avatar" aria-hidden="true">{(c.mine ? 'You' : c.author).charAt(0).toUpperCase()}</span>
            <div className="tr-com-body">
              <div className="tr-com-h">
                <b>{c.mine ? 'You' : c.author}</b>
                <small>{formatStamp(c.created_at)}</small>
              </div>
              {c.item_id && title(c.item_id) ? <span className="tr-com-on">on {title(c.item_id)}</span> : null}
              <p>{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
      {canComment && (
        <form onSubmit={submit} className="tr-com-form">
          {about && (
            <span className="bk-chip tr-about">On {about.payload.title}
              <button type="button" className="tr-x" aria-label="Comment on the whole trip" onClick={() => onAbout(null)}><Icon name="close" size={12} aria-hidden="true" /></button>
            </span>
          )}
          <textarea value={text} maxLength={2000} rows={3} onChange={(e) => setText(e.target.value)} aria-label="Write a comment" placeholder="Write a comment…" />
          <button className="bk-primary" type="submit" disabled={!text.trim()}>Post</button>
        </form>
      )}
    </section>
  );
}
