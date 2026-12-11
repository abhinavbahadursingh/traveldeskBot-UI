import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import {
  BUDGETS, COMPANY, DESTINATIONS, EMPTY_ANSWERS, FLIGHTS, GROUP_SIZES, INTERESTS, MAX_INTERESTS, NEAR, NIGHTS,
  ORIGINS, PURPOSES, STAYS, WHEN, buildRequest, ready, rememberFrom, rememberedFrom, whenText,
  type Answers, type Option, type StepId as QuestionId,
} from '../../lib/tripQuestions';

type StepId = QuestionId | 'heard' | 'review';
interface Step { id: StepId; title: string; sub?: string; required?: boolean }

const QUESTION_STEPS: Step[] = [
  { id: 'to', title: 'Where do you want to go?', required: true },
  { id: 'from', title: 'Where are you flying from?', required: true },
  { id: 'when', title: 'When do you want to go?', required: true },
  { id: 'nights', title: 'How long is the trip?' },
  { id: 'company', title: 'Who’s travelling?' },
  { id: 'purpose', title: 'What’s the trip for?', sub: 'It shapes the days: a work trip keeps evenings free, a honeymoon slows down.' },
  { id: 'budget', title: 'What’s the budget?', sub: 'For the whole trip and everyone: flights and stay.' },
  { id: 'interests', title: 'What do you enjoy?', sub: `Pick up to ${MAX_INTERESTS}.` },
  { id: 'stay', title: 'What kind of stay?' },
  { id: 'flights', title: 'Which flights do you prefer?' },
];
const HEARD_STEP: Step = { id: 'heard', title: 'Here’s what I heard' };
const REVIEW_STEP: Step = { id: 'review', title: 'Ready to plan?' };

const today = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

/** A spoken or typed request, already read: what it answers is confirmed, not asked again. */
export interface HeardStart { said: string; answers: Answers; known: QuestionId[] }

const PROGRESS = 'wayvik-plan-questions';
interface Progress { key: string; a: Answers; known: StepId[]; step: number }
function readProgress(key: string): Progress | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(PROGRESS) || 'null') as Progress | null;
    return p && p.key === key && p.a ? p : null;
  } catch { return null; }
}
/** "New trip": forget answers kept from before. */
export const forgetQuestionProgress = () => saveProgress(null);
function saveProgress(p: Progress | null) {
  try { if (p) sessionStorage.setItem(PROGRESS, JSON.stringify(p)); else sessionStorage.removeItem(PROGRESS); } catch { /* blocked */ }
}

interface Props {
  /** Plan with the answers, as one request sentence. */
  onPlan: (text: string) => void;
  /** Put the sentence in the text box to change it in words. */
  onEditText: (text: string) => void;
  /** Start from a spoken or typed request instead of a blank form. */
  initial?: HeardStart | null;
  /** "Not what I said": back to saying or typing it. */
  onStartOver?: () => void;
}

/** A few questions before planning, answered by tapping: typing only for a city
 *  that isn't listed or an exact date. After a spoken request, it first shows what
 *  was heard to confirm, then asks only what the request didn't say. */
export function TripQuestions({ onPlan: plan, onEditText, initial = null, onStartOver }: Props) {
  const STEPS = initial ? [HEARD_STEP, ...QUESTION_STEPS, REVIEW_STEP] : [...QUESTION_STEPS, REVIEW_STEP];
  const key = initial?.said ?? '';
  const [saved] = useState(() => readProgress(key));
  const [a, setA] = useState<Answers>(() => saved?.a ?? (initial ? { ...initial.answers } : { ...EMPTY_ANSWERS }));
  const [known, setKnown] = useState<Set<StepId>>(() => new Set(saved?.known ?? initial?.known ?? []));
  const [step, setStep] = useState(() => Math.min(saved?.step ?? 0, STEPS.length - 1));
  // Answers so far survive leaving the page (this tab); planning clears them.
  useEffect(() => {
    if (step === 0 && !saved && JSON.stringify(a) === JSON.stringify(initial ? initial.answers : EMPTY_ANSWERS)) return;
    saveProgress({ key, a, known: [...known], step });
  }, [a, known, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const onPlan = (text: string) => { saveProgress(null); plan(text); };
  const [other, setOther] = useState(''); // the "Other city" or date box of this step
  const [otherOpen, setOtherOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const s = STEPS[step];
  useEffect(() => {
    setOther(''); setOtherOpen(false);
    if (first.current) { first.current = false; return; }
    heading.current?.focus(); // screen readers hear the new question
  }, [step]);

  const set = (patch: Partial<Answers>) => setA((cur) => ({ ...cur, ...patch }));
  /** Questions the request already answered are skipped both ways. */
  const asked = (i: number) => STEPS[i].id === 'heard' || STEPS[i].id === 'review' || !known.has(STEPS[i].id);
  const next = () => setStep((i) => {
    let j = i + 1;
    while (j < STEPS.length - 1 && !asked(j)) j++;
    return Math.min(j, STEPS.length - 1);
  });
  const back = () => setStep((i) => {
    let j = i - 1;
    while (j > 0 && !asked(j)) j--;
    return Math.max(j, 0);
  });
  const goReview = () => setStep(STEPS.length - 1);
  /** Change one answer the request gave: ask that question. */
  const edit = (id: StepId) => {
    setKnown((k) => { const c = new Set(k); c.delete(id); return c; });
    setStep(STEPS.findIndex((x) => x.id === id));
  };
  const toAsk = STEPS.filter((x, i) => x.id !== 'heard' && x.id !== 'review' && asked(i));
  const QUESTIONS = toAsk.length;
  const position = toAsk.findIndex((x) => x.id === STEPS[step].id);
  /** Answer and move on. */
  const pick = (patch: Partial<Answers>) => { set(patch); next(); };

  const origins: Option[] = (() => {
    const last = rememberedFrom();
    if (!last) return ORIGINS;
    return [{ value: last, label: last }, ...ORIGINS.filter((o) => o.value.toLowerCase() !== last.toLowerCase())];
  })();

  const chips = (opts: Option[], isOn: (v: string) => boolean, onPick: (v: string) => void, label: string) => (
    <div className="pl-q-opts" role="group" aria-label={label}>
      {opts.map((o) => (
        <button key={o.value} type="button" className={'bk-chip pl-q-opt' + (isOn(o.value) ? ' on' : '')} aria-pressed={isOn(o.value)} onClick={() => onPick(o.value)}>
          <span>{o.label}</span>
          {o.hint && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  );

  const otherBox = (placeholder: string, type: 'text' | 'date', onDone: (v: string) => void) => (
    otherOpen ? (
      <form className="pl-q-other" onSubmit={(e) => { e.preventDefault(); if (other.trim()) onDone(other.trim()); }}>
        <input
          autoFocus
          type={type}
          min={type === 'date' ? today() : undefined}
          maxLength={60}
          placeholder={placeholder}
          aria-label={placeholder}
          value={other}
          onChange={(e) => setOther(e.target.value)}
        />
        <button type="submit" className="bk-primary" disabled={!other.trim()}>Next</button>
      </form>
    ) : (
      <button type="button" className="bk-chip pl-q-opt pl-q-more" onClick={() => setOtherOpen(true)}>
        <Icon name={type === 'date' ? 'calendar' : 'plus'} size={14} /> {type === 'date' ? 'Pick a date' : 'Other city'}
      </button>
    )
  );

  const sentence = ready(a) ? buildRequest(a) : '';

  const body = (() => {
    switch (s.id) {
      case 'to':
        return (<>
          {chips(DESTINATIONS, (v) => v === a.to, (v) => pick({ to: v }), 'Destinations')}
          {otherBox('Type a city or place', 'text', (v) => pick({ to: v }))}
        </>);
      case 'from':
        return (<>
          {chips(origins, (v) => v === a.from, (v) => { rememberFrom(v); pick({ from: v }); }, 'Departure cities')}
          {otherBox('Type your city', 'text', (v) => { rememberFrom(v); pick({ from: v }); })}
        </>);
      case 'when':
        return (<>
          {chips(WHEN, (v) => a.when?.kind === 'phrase' && a.when.text === v, (v) => pick({ when: { kind: 'phrase', text: v } }), 'When')}
          {otherBox('Departure date', 'date', (v) => pick({ when: { kind: 'date', iso: v } }))}
        </>);
      case 'nights':
        return chips(NIGHTS, (v) => String(a.nights) === v, (v) => pick({ nights: +v }), 'Trip length');
      case 'company': {
        const c = COMPANY.find((x) => x.value === a.company);
        return (<>
          {chips(COMPANY, (v) => v === a.company, (v) => {
            const opt = COMPANY.find((x) => x.value === v)!;
            if (opt.pax) pick({ company: opt.value, pax: opt.pax }); // solo or a couple: no count to ask
            else set({ company: opt.value, pax: null });
          }, 'Who’s travelling')}
          {c && !c.pax && (
            <div className="pl-q-sub">
              <span className="pl-hint">How many people, you included?</span>
              {chips(GROUP_SIZES, (v) => String(a.pax) === v, (v) => pick({ pax: +v }), 'Number of travellers')}
            </div>
          )}
        </>);
      }
      case 'purpose':
        return chips(PURPOSES, (v) => v === a.purpose, (v) => pick({ purpose: v }), 'Purpose');
      case 'budget':
        return chips(BUDGETS, (v) => String(a.budget) === v, (v) => pick({ budget: +v }), 'Budget');
      case 'interests':
        return (<>
          {chips([...INTERESTS, ...a.interests.filter((i) => !INTERESTS.some((o) => o.value === i)).map((i) => ({ value: i, label: i }))], (v) => a.interests.includes(v), (v) => set({
            interests: a.interests.includes(v) ? a.interests.filter((x) => x !== v)
              : a.interests.length < MAX_INTERESTS ? [...a.interests, v] : a.interests,
          }), 'Interests')}
          <span className="pl-hint" aria-live="polite">{a.interests.length} of {MAX_INTERESTS} picked</span>
        </>);
      case 'stay':
        return (<>
          {chips(STAYS, (v) => v === a.stay, (v) => set({ stay: v }), 'Stay style')}
          <div className="pl-q-sub">
            <span className="pl-hint">Stay near (optional)</span>
            {chips(NEAR, (v) => v === a.near, (v) => set({ near: a.near === v ? null : v }), 'Stay near')}
          </div>
        </>);
      case 'flights':
        return chips(FLIGHTS, (v) => v === a.flights, (v) => pick({ flights: v }), 'Flight preference');
      case 'heard': {
        const chipsHeard = QUESTION_STEPS.map((q) => ({ id: q.id, v: known.has(q.id) ? summary(q.id, a) : '' })).filter((x) => x.v);
        return (
          <div className="pl-q-review">
            <p className="bk-greet pl-request">“{initial?.said}”</p>
            {chipsHeard.length > 0 && (
              <div className="pl-q-summary" aria-label="What I understood">
                {chipsHeard.map((x) => (
                  <button key={x.id} type="button" className="bk-chip pl-fact said" onClick={() => edit(x.id)} title="Not right? Tap to change">
                    <Icon name="check" size={13} /> {x.v}
                  </button>
                ))}
              </div>
            )}
            <p className="pl-hint">
              {QUESTIONS ? `Tap anything that’s wrong. Then ${QUESTIONS === 1 ? 'one quick question' : QUESTIONS + ' quick questions'} for what you didn’t mention.` : 'Tap anything that’s wrong, then plan.'}
            </p>
            <div className="pl-q-acts">
              <button type="button" className="bk-primary" onClick={next}>Yes, that’s right <Icon name="arrowRight" size={16} /></button>
              {onStartOver && <button type="button" className="bk-ghost" onClick={onStartOver}>Say it again</button>}
            </div>
          </div>
        );
      }
      case 'review':
        return (
          <div className="pl-q-review">
            <div className="pl-q-summary" aria-label="Your answers">
              {QUESTION_STEPS.map((q) => {
                const v = summary(q.id, a);
                return v ? (
                  <button key={q.id} type="button" className="bk-chip pl-fact said" onClick={() => edit(q.id)} title="Change this">
                    {v}
                  </button>
                ) : null;
              })}
            </div>
            {sentence && <p className="bk-greet pl-request">“{sentence}”</p>}
            <div className="pl-q-acts">
              <button type="button" className="bk-primary" disabled={!sentence} onClick={() => onPlan(sentence)}>
                Plan this trip <Icon name="arrowRight" size={16} />
              </button>
              <button type="button" className="bk-ghost" disabled={!sentence} onClick={() => onEditText(sentence)}>Change it in words</button>
            </div>
          </div>
        );
    }
  })();

  // Multi-choice steps move on with Next; single choices move on by themselves.
  const needsNext = s.id === 'interests' || s.id === 'stay' || (s.id === 'company' && !!a.company);
  const answered = answeredStep(s.id, a);

  return (
    <section className="bk-panel pl-q" aria-labelledby="pl-q-h">
      {position >= 0 && (
        <div className="pl-q-progress">
          <span className="pl-hint">Question {position + 1} of {QUESTIONS}{s.required ? '' : ' · optional'}</span>
          <div className="bk-bar" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={QUESTIONS} aria-valuenow={position}>
            <i style={{ width: (position / QUESTIONS) * 100 + '%' }} />
          </div>
        </div>
      )}
      <h2 id="pl-q-h" ref={heading} tabIndex={-1}>{s.title}</h2>
      {s.sub && <p className="pl-hint">{s.sub}</p>}
      <div key={s.id} className="pl-q-body fade">{body}</div>
      {s.id !== 'review' && s.id !== 'heard' && (
        <div className="pl-q-acts">
          {step > 0 && <button type="button" className="bk-ghost" onClick={back}>Back</button>}
          <span className="pl-q-gap" />
          {!s.required && !answered && <button type="button" className="bk-ghost" onClick={next}>Skip</button>}
          {needsNext && answered && <button type="button" className="bk-primary" onClick={next}>Next</button>}
          {ready(a) && step > STEPS.findIndex((x) => x.id === 'when') && <button type="button" className="bk-chip" onClick={goReview}>Plan now</button>}
        </div>
      )}
    </section>
  );
}

function answeredStep(id: StepId, a: Answers): boolean {
  switch (id) {
    case 'to': return !!a.to;
    case 'from': return !!a.from;
    case 'when': return !!a.when;
    case 'nights': return a.nights != null;
    case 'company': return !!a.company && a.pax != null;
    case 'purpose': return !!a.purpose;
    case 'budget': return a.budget != null;
    case 'interests': return a.interests.length > 0;
    case 'stay': return !!(a.stay || a.near);
    case 'flights': return !!a.flights;
    default: return true;
  }
}

const label = (opts: Option[], v: string | null | undefined) => opts.find((o) => o.value === v)?.label ?? v ?? '';

/** One short chip per answer for the review. */
function summary(id: StepId, a: Answers): string {
  switch (id) {
    case 'to': return a.to;
    case 'from': return a.from && 'From ' + a.from;
    case 'when': return a.when ? (a.when.kind === 'phrase' ? label(WHEN, a.when.text) : whenText(a.when).replace(/^on /, '')) : '';
    case 'nights': return a.nights ? label(NIGHTS, String(a.nights)) : '';
    case 'company': return a.company ? label(COMPANY, a.company) + (a.pax && a.pax > 2 ? ' · ' + a.pax : '') : '';
    case 'purpose': return a.purpose ? label(PURPOSES, a.purpose) : '';
    case 'budget': return a.budget != null ? label(BUDGETS, String(a.budget)) : '';
    case 'interests': return a.interests.join(', ');
    case 'stay': return [a.stay && label(STAYS, a.stay), a.near && 'Near ' + label(NEAR, a.near).toLowerCase()].filter(Boolean).join(' · ');
    case 'flights': return a.flights ? label(FLIGHTS, a.flights) + ' flights' : '';
    default: return '';
  }
}
