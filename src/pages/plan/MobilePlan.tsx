import { forwardRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { deg, routeTitle, tripLine, weekday } from '../../lib/planView';
import type { Plan, PlanFlight } from '../../services/plan';
import { Composer } from './Composer';
import { Backup, DayTabs, Timeline } from './DayByDay';
import { BudgetLeft, CostCard, FlightsCard, HeadsUp, SkyIcon, StayCard, Total, type PlanAction } from './PlanCards';
import type { VoiceUi } from './VoiceStage';

interface Props {
  plan: Plan;
  day: number;
  onDay: (i: number) => void;
  reply: string;
  chips: string[];
  busy: boolean;
  draft: string;
  onDraft: (v: string) => void;
  onSend: (text: string) => void;
  /** A suggestion chip: sent as typed text. */
  onChip: (text: string) => void;
  onMic: () => void;
  action: PlanAction;
  onNew: () => void;
  onPick: (f: PlanFlight) => void;
  onDrop: (accept: boolean) => void;
  onChangeStay: () => void;
  /** Opens the stay's details popup. */
  onStayDetails?: () => void;
  onHold: () => void;
  voice: VoiceUi;
}

/** Phone (<768px): compact header, tabs + timeline, flights + stay row, bottom sheet. */
export const MobilePlan = forwardRef<HTMLInputElement, Props>(function MobilePlan(p, ref) {
  const { plan } = p;
  const [details, setDetails] = useState(false);
  const best = plan.flights[0];
  const both = [best?.name.split(' · ')[0], plan.stay?.name].filter(Boolean).join(' · ');
  const items = plan.days[p.day]?.items ?? [];
  return (
    <div className="pl-m">
      <section className="bk-panel pl-m-head" aria-labelledby="pl-m-route">
        <div className="pl-m-row">
          <button type="button" className="bk-iconbtn" aria-label="New trip" onClick={p.onNew}><Icon name="chevron" size={16} style={{ transform: 'rotate(180deg)' }} /></button>
          <span className="bk-eyebrow">Your plan</span>
          <span className="pl-m-spacer" aria-hidden="true" />
        </div>
        <div className="pl-m-row end">
          <div>
            <h1 id="pl-m-route">{routeTitle(plan)}</h1>
            {tripLine(plan, true) && <small className="pl-sub">{tripLine(plan, true)}</small>}
          </div>
          {plan.total != null && (
            <div className="pl-m-total">
              <Total value={plan.total} className="pl-total sm" />
              <BudgetLeft total={plan.total} budget={plan.budget} />
            </div>
          )}
        </div>
        {plan.weather.length > 0 && (
          <div className="pl-m-wx">
            {plan.weather.slice(0, 3).map((w) => (
              <span key={w.date} className="pl-m-wxpill"><SkyIcon code={w.code} size={14} />{weekday(w.date)} {deg(w.hi)}</span>
            ))}
          </div>
        )}
      </section>

      {plan.headsUp.length > 0 && <section className="bk-panel"><HeadsUp lines={plan.headsUp} /></section>}
      {plan.days.length > 1 && <DayTabs days={plan.days} day={p.day} onDay={p.onDay} idPrefix="pl-mday" full />}
      <section className="bk-panel pl-m-tl" id="pl-mday-panel" role={plan.days.length > 1 ? 'tabpanel' : undefined} aria-labelledby={plan.days.length > 1 ? 'pl-mday-tab-' + p.day : undefined} aria-label={plan.days.length > 1 ? undefined : 'Day by day'}>
        {plan.days.length ? <Timeline key={p.day} items={items} sel={-1} compact onStay={p.onStayDetails} /> : <p className="bk-quiet">The planner sent no days for this trip.</p>}
        <Backup text={plan.days[p.day]?.backup} />
      </section>

      {(best || plan.stay) && (
        <section className="bk-panel pl-m-both" aria-label="Flights and stay">
          <span>
            <span className="pl-label">Flights + stay</span>
            <b>{both}</b>
          </span>
          <button type="button" className="bk-link" aria-expanded={details} aria-controls="pl-m-details" onClick={() => setDetails(!details)}>
            {details ? 'Hide' : 'Details'}
          </button>
        </section>
      )}
      {details && (
        <div id="pl-m-details" className="pl-m-details fade">
          <FlightsCard plan={plan} busy={p.busy} onPick={p.onPick} onDrop={p.onDrop} onHold={p.onHold} />
          <StayCard stay={plan.stay} alternatives={plan.stayAlternatives} onChange={p.onChangeStay} held={!!plan.hold} onDetails={p.onStayDetails} />
          <CostCard plan={plan} />
        </div>
      )}

      <section className="pl-sheet" aria-label="Talk to refine">
        <div className="pl-sheet-chips">
          {p.chips.map((c) => <button key={c} type="button" className="bk-chip" onClick={() => p.onChip(c)} disabled={p.busy}>{c}</button>)}
        </div>
        {p.reply && <p key={p.reply} className="bk-comparing pl-m-note fade" role="status" aria-live="polite">{p.busy && <span className="bk-spin" aria-hidden="true" />}{p.reply}</p>}
        <Composer
          ref={ref}
          id="pl-m-input"
          label="Change the plan"
          placeholder="Type or tap the mic"
          value={p.draft}
          onChange={p.onDraft}
          onSend={p.onSend}
          onMic={p.onMic}
          micLabel="Speak to change the plan"
          sendLabel="Send"
          busy={p.busy}
          mic={p.voice.mic}
          voiceOff={p.voice.off}
          swap
          size="sm"
        />
        {plan.booking?.flight && <p className="bk-comparing pl-m-note" role="status">Flight: {plan.booking.flight.message}{plan.booking.stay ? ' · Stay: ' + plan.booking.stay.message : ''}</p>}
        <button type="button" className="bk-primary bk-full" onClick={p.action.onClick} disabled={p.action.disabled}>
          {p.action.label}
        </button>
      </section>
    </div>
  );
});
