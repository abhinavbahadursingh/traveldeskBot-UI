import { forwardRef, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { MONTHS, type UpcomingTrip } from '../../lib/tripData';
import { daysAway } from '../../lib/planView';
import type { PlanQuestion } from '../../services/plan';
import { Composer, type MicState } from './Composer';
import { TripQuestions, type HeardStart } from './TripQuestions';
import { VoiceSettings } from './VoiceSettings';
import type { VoiceSettings as Settings } from '../../voice/settings';

/** What every text box on the page needs for voice. */
export interface VoiceUi {
  mic: MicState;
  /** Why voice can't work here (mic hidden), or null. */
  off: string | null;
  settings: Settings;
  onSettings: (s: Settings) => void;
  canSpeak: boolean;
}

export const EXAMPLES = [
  '3 days in Goa for two from Mumbai, under ₹40k',
  'Team offsite in Jaipur, 6 people, mid-Feb',
  'Cheapest Delhi trip next Friday',
];

interface IdleProps {
  draft: string;
  onDraft: (v: string) => void;
  /** A spoken or typed request: read first, then confirmed and completed with questions. */
  onSend: (text: string) => void;
  /** Plan with the questions' sentence. */
  onPlan: (text: string) => void;
  /** What the last request said, read: the questions start from it. */
  heard: HeardStart | null;
  /** The request is being read. */
  reading: boolean;
  onStartOver: () => void;
  onMic: () => void;
  note: string | null; // voice problem or planner error
  next: UpcomingTrip | null;
  voice: VoiceUi;
}

/** Idle: the question, the big mic, the text box, examples and the next trip. */
export const Idle = forwardRef<HTMLInputElement, IdleProps>(function Idle({ draft, onDraft, onSend, onPlan, heard, reading, onStartOver, onMic, note, next, voice }, ref) {
  const away = next ? daysAway(next.date) : 0;
  // "Say or type it" (free text and voice) first; "Answer a few questions" is the tap-through way.
  const [mode, setMode] = useState<'ask' | 'say'>('say');
  useEffect(() => { if (heard) setMode('ask'); }, [heard]); // what was heard: confirm it, then the rest
  const shown = !heard && (voice.mic === 'listening' || reading) ? 'say' : mode;
  const tab = (m: 'ask' | 'say', text: string) => (
    <button type="button" role="tab" aria-selected={shown === m} className={'bk-seg-opt' + (shown === m ? ' on' : '')} onClick={() => setMode(m)}>
      {text}
    </button>
  );
  return (
    <section className="pl-stage" aria-labelledby="pl-title">
      <div className="pl-hero">
        <div className="bk-eyebrow">Trip planner</div>
        <h1 id="pl-title">Plan a trip</h1>
        <p className="bk-greet">{shown === 'ask'
          ? 'A few quick taps and I’ll plan flights, stay and each day. You approve before anything is booked.'
          : 'Say it the way you’d tell a friend. I’ll plan flights, stay and each day, then you approve.'}</p>
      </div>
      <div className="bk-seg pl-modes" role="tablist" aria-label="How to describe the trip">
        {tab('say', 'Say or type it')}
        {tab('ask', 'Answer a few questions')}
      </div>
      {shown === 'ask' ? (
        <>
          <TripQuestions
            key={heard ? 'heard:' + heard.said : 'blank'}
            initial={heard}
            onPlan={onPlan}
            onEditText={(t) => { onStartOver(); onDraft(t); setMode('say'); }}
            onStartOver={() => { onStartOver(); setMode('say'); }}
          />
          {note && <p className="bk-err pl-note" role="alert">{note}</p>}
        </>
      ) : (<>
      {!voice.off && (
        <>
          <button type="button" className={'pl-mic' + (voice.mic === 'listening' ? ' on' : '')} onClick={onMic}
            aria-label={voice.mic === 'listening' ? 'Stop listening' : 'Start speaking'} aria-pressed={voice.mic === 'listening'}>
            <Icon name={voice.mic === 'listening' ? 'stop' : 'mic'} size={40} />
          </button>
          <span className="pl-hint">{voice.mic === 'listening' ? 'Listening… your words appear in the box below' : 'Tap to talk, or type below'}</span>
        </>
      )}
      <Composer
        ref={ref}
        id="pl-start"
        label="Describe your trip"
        placeholder="e.g. 3 days in Goa for two from Mumbai, under ₹40k"
        value={draft}
        onChange={onDraft}
        onSend={onSend}
        onMic={onMic}
        micLabel="Speak instead"
        sendLabel="Next: check the details"
        busy={reading}
        mic={voice.mic}
        voiceOff={voice.off}
      />
      <VoiceSettings value={voice.settings} onChange={voice.onSettings} canSpeak={voice.canSpeak} />
      {reading && <p className="bk-comparing" role="status"><span className="bk-spin" aria-hidden="true" /> Reading your request…</p>}
      {note && <p className="bk-err pl-note" role="alert">{note}</p>}
      <div className="pl-examples">
        <span className="pl-hint">Try saying</span>
        <div className="bk-chips">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="bk-chip" onClick={() => { onDraft(ex); document.getElementById('pl-start')?.focus(); }}>
              “{ex}”
            </button>
          ))}
        </div>
      </div>
      </>)}
      {next && (
        <div className="bk-panel pl-next">
          <div className="bk-up">
            <div className="bk-date"><small>{MONTHS[next.date.getMonth()]}</small><b>{String(next.date.getDate()).padStart(2, '0')}</b></div>
            <div>
              <b>Next up: {next.route}</b>
              <small>{next.status} · {away === 0 ? 'today' : away === 1 ? 'tomorrow' : away + ' days away'}</small>
            </div>
            <Link className="bk-link" to={'/dashboard?booking=' + next.id}>Open</Link>
          </div>
        </div>
      )}
    </section>
  );
});

interface ClarifyProps {
  q: PlanQuestion;
  onAnswer: (text: string) => void;
  onMic: () => void;
  draft: string;
  onDraft: (v: string) => void;
  voice: VoiceUi;
}

/** One question, only when a wrong guess would cost money. */
export const Clarify = forwardRef<HTMLInputElement, ClarifyProps>(function Clarify({ q, onAnswer, onMic, draft, onDraft, voice }, ref) {
  return (
    <section className="pl-stage pl-voice fade" aria-labelledby="pl-q">
      <span className="bk-eyebrow">{q.more?.length ? 'A few quick checks' : 'One quick check'}</span>
      <p id="pl-q" className="pl-said">{q.text}</p>
      {q.more?.map((m) => <p key={m} className="pl-said pl-said-more">{m}</p>)}
      <div className="bk-chips pl-center">
        {q.options.map((o) => <button key={o} type="button" className="bk-chip" onClick={() => onAnswer(o)}>{o}</button>)}
        <button type="button" className="bk-chip" onClick={() => onAnswer('You decide')}>You decide</button>
      </div>
      <Composer
        ref={ref}
        id="pl-answer"
        label="Your answer"
        placeholder="Type or say your answer"
        value={draft}
        onChange={onDraft}
        onSend={onAnswer}
        onMic={onMic}
        micLabel="Answer by voice"
        sendLabel="Send answer"
        mic={voice.mic}
        voiceOff={voice.off}
        size="sm"
      />
      <span className="pl-hint">I only ask when a guess could cost you.</span>
    </section>
  );
});

export interface Step { label: string; done: boolean }

/** The checklist that ticks as each backend step finishes. */
export function Planning({ request, steps }: { request: string; steps: Step[] }) {
  const current = steps.findIndex((s) => !s.done);
  return (
    <section className="pl-stage pl-voice fade" aria-labelledby="pl-planning">
      <span id="pl-planning" className="bk-eyebrow">Planning your trip</span>
      <p className="bk-greet pl-request">“{request}”</p>
      <div className="bk-panel pl-steps">
        <ol className="bk-checks" aria-live="polite">
          {steps.map((s, i) => (
            <li key={i} className={'bk-ck' + (s.done ? '' : ' pl-wait')} aria-current={i === current ? 'step' : undefined}>
              {s.done ? <i aria-hidden="true">✓</i> : i === current ? <span className="bk-spin" aria-hidden="true" /> : <i aria-hidden="true" />}
              <span>{s.label}</span>
              <span className="sr-only">{s.done ? ' done' : i === current ? ' in progress' : ' waiting'}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
