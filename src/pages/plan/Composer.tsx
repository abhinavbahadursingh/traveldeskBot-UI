import { forwardRef, type FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';

export type MicState = 'idle' | 'listening' | 'processing';

interface Props {
  id: string;
  label: string; // for screen readers
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string) => void;
  /** Starts listening, or stops it while listening. */
  onMic: () => void;
  micLabel: string;
  sendLabel: string;
  busy?: boolean;
  mic?: MicState;
  /** Set when voice can't work here: the mic is hidden and this shows as a tooltip instead. */
  voiceOff?: string | null;
  /** Phone: one round button, the mic until there's text, then send. */
  swap?: boolean;
  size?: 'lg' | 'sm';
}

// Ctrl+M on every platform: on a Mac, ⌘M minimises the window before the page sees it.
const SHORTCUT = 'Ctrl+M';

/** Text box with mic and send. Enter sends; send is off while the box is empty.
 *  Spoken words land in this same box, so voice and typing share one submit path. */
export const Composer = forwardRef<HTMLInputElement, Props>(function Composer(
  { id, label, placeholder, value, onChange, onSend, onMic, micLabel, sendLabel, busy = false, mic = 'idle', voiceOff = null, swap = false, size = 'lg' }, ref,
) {
  const text = value.trim();
  const listening = mic === 'listening';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text && !busy && !listening) onSend(text);
  };
  const micBtn = voiceOff ? (
    <span className="pl-micbtn off" role="img" tabIndex={0} title={voiceOff} aria-label={voiceOff}>
      <Icon name="info" size={18} />
    </span>
  ) : (
    <button
      type="button"
      className={'pl-micbtn' + (listening ? ' on' : '')}
      onClick={onMic}
      aria-label={listening ? 'Stop listening' : micLabel}
      aria-pressed={listening}
      aria-keyshortcuts="Control+M"
      title={(listening ? 'Stop listening' : micLabel) + ' (' + SHORTCUT + ')'}
      disabled={busy && !listening}
    >
      {mic === 'processing' ? <span className="bk-spin" aria-hidden="true" /> : <Icon name={listening ? 'stop' : 'mic'} size={18} />}
    </button>
  );
  const send = (
    <button type="submit" className="bk-primary pl-send" aria-label={sendLabel} disabled={!text || busy || listening}>
      <Icon name="arrowRight" size={18} />
    </button>
  );
  return (
    <form className={'bk-search pl-composer ' + size + (listening ? ' listening' : '')} onSubmit={submit}>
      <div className="bk-search-row">
        <label className="sr-only" htmlFor={id}>{label}</label>
        <input
          ref={ref}
          id={id}
          type="text"
          autoComplete="off"
          maxLength={300}
          placeholder={listening ? 'Listening… speak now' : placeholder}
          value={value}
          readOnly={listening}
          onChange={(e) => onChange(e.target.value)}
        />
        {swap ? (text && !listening ? send : micBtn) : <>{micBtn}{send}</>}
      </div>
      {listening && <span className="sr-only" role="status">Listening. Press the mic or {SHORTCUT} to stop.</span>}
    </form>
  );
});
