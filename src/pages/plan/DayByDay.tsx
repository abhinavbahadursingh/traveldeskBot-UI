import { useRef, useState, type KeyboardEvent } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import { dayTab, duration, mapStops } from '../../lib/planView';
import type { ItemType, PlanDay, PlanItem } from '../../services/plan';
import { PlanMap } from './PlanMap';

const ICON: Record<ItemType, IconName> = { flight: 'plane', stay: 'bed', place: 'pin' };
const KIND: Record<ItemType, string> = { flight: 'Flight', stay: 'Stay', place: 'Place' };
export const SHOWN = 4; // timeline items visible before "Show all"

interface TabsProps {
  days: PlanDay[];
  day: number;
  onDay: (i: number) => void;
  idPrefix: string;
  full?: boolean;
}

/** Day tabs: arrow keys, Home and End move between days. */
export function DayTabs({ days, day, onDay, idPrefix, full = false }: TabsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const key = (e: KeyboardEvent) => {
    const last = days.length - 1;
    const to = e.key === 'ArrowRight' ? (day + 1) % days.length : e.key === 'ArrowLeft' ? (day - 1 + days.length) % days.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (to == null) return;
    e.preventDefault();
    onDay(to);
    ref.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[to]?.focus();
  };
  return (
    <div ref={ref} className={'bk-seg pl-tabs' + (full ? ' full' : '')} role="tablist" aria-label="Days" onKeyDown={key}>
      {days.map((d, i) => (
        <button
          key={d.date + i}
          type="button"
          role="tab"
          id={idPrefix + '-tab-' + i}
          aria-selected={i === day}
          aria-controls={idPrefix + '-panel'}
          tabIndex={i === day ? 0 : -1}
          onClick={() => onDay(i)}
        >
          {dayTab(d.date, i)}
        </button>
      ))}
    </div>
  );
}

interface TimelineProps {
  items: PlanItem[];
  sel: number;
  onSel?: (i: number) => void;
  compact?: boolean;
}

/** Time, an icon by type, title and one line of detail. Four show until "Show all". */
export function Timeline({ items, sel, onSel, compact = false }: TimelineProps) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  const nums = mapStops(items).numbers; // the same numbers as the map's pins
  if (!items.length) return <p className="bk-empty">Nothing planned for this day yet.</p>;
  return (
    <div className={'pl-tl' + (compact ? ' compact' : '')}>
      <ol>
        {shown.map((it, i) => {
          const body = (
            <>
              <span className="pl-time">{it.time}</span>
              <span className={'pl-kind ' + it.type} title={KIND[it.type] + (nums[i] ? ', stop ' + nums[i] + ' on the map' : '')}>
                <Icon name={ICON[it.type]} size={14} /><span className="sr-only">{KIND[it.type]}{nums[i] ? ', stop ' + nums[i] : ''}</span>
                {nums[i] != null && <span className="pl-num" aria-hidden="true">{nums[i]}</span>}
              </span>
              <span className="pl-what">
                <b>{it.title}{it.added && <span className="bk-you">Added</span>}</b>
                {(it.sub || it.minutes) && <small>{[it.sub, duration(it.minutes)].filter(Boolean).join(' · ')}</small>}
              </span>
            </>
          );
          return (
            <li key={i} className="pl-tl-item">
              {onSel
                ? <button type="button" className={'pl-row' + (i === sel ? ' on' : '')} aria-pressed={i === sel} onClick={() => onSel(i)}>{body}</button>
                : <div className="pl-row">{body}</div>}
            </li>
          );
        })}
      </ol>
      {items.length > SHOWN && (
        <button type="button" className="bk-link pl-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show less' : 'Show all ' + items.length}
        </button>
      )}
    </div>
  );
}

/** The day's indoor alternative, for rain or heat. */
export function Backup({ text }: { text?: string }) {
  if (!text) return null;
  return <p className="pl-backup"><b>If the weather turns:</b> {text}</p>;
}

interface Props {
  days: PlanDay[];
  day: number;
  onDay: (i: number) => void;
  sel: number;
  onSel: (i: number) => void;
  /** false: the page shows the map on its own (wide screens put it in a column of its own). */
  showMap?: boolean;
}

export function DayByDay({ days, day, onDay, sel, onSel, showMap = true }: Props) {
  const items = days[day]?.items ?? [];
  return (
    <section className="bk-panel pl-days" aria-labelledby="pl-days-h">
      <div className="bk-panel-h">
        <h2 id="pl-days-h">Day by day</h2>
        {days.length > 1 && <DayTabs days={days} day={day} onDay={onDay} idPrefix="pl-day" />}
      </div>
      {days.length ? (
        <div className="pl-days-body" id="pl-day-panel" role={days.length > 1 ? 'tabpanel' : undefined} aria-labelledby={days.length > 1 ? 'pl-day-tab-' + day : undefined}>
          <div className="pl-days-list">
            <Timeline key={day} items={items} sel={sel} onSel={onSel} />
            <Backup text={days[day]?.backup} />
          </div>
          {showMap && <PlanMap items={items} selected={sel} onSelect={onSel} />}
        </div>
      ) : <p className="bk-empty">The planner sent no days for this trip.</p>}
    </section>
  );
}
