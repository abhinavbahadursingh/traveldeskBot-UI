import { forwardRef } from 'react';
import { Icon } from '../../components/ui/Icon';
import { Composer } from './Composer';
import { VoiceSettings } from './VoiceSettings';
import type { VoiceUi } from './VoiceStage';

interface Props {
  reply: string;
  chips: string[];
  busy: boolean;
  draft: string;
  onDraft: (v: string) => void;
  onSend: (text: string) => void;
  /** A suggestion chip: sent as typed text. */
  onChip: (text: string) => void;
  onMic: () => void;
  voice: VoiceUi;
}

/** Sticky along the bottom: the last reply, refine chips and the composer. */
export const RefineBar = forwardRef<HTMLInputElement, Props>(function RefineBar({ reply, chips, busy, draft, onDraft, onSend, onChip, onMic, voice }, ref) {
  return (
    <section className="bk-panel pl-refine" aria-label="Talk to refine">
      <div className="pl-reply">
        <span className="bk-logo pl-reply-ic" aria-hidden="true"><Icon name="chat" size={16} /></span>
        <span key={reply} className="fade" role="status" aria-live="polite">
          {busy && <span className="bk-spin" aria-hidden="true" />} {reply}
        </span>
      </div>
      <div className="bk-chips pl-refine-chips">
        {chips.map((c) => <button key={c} type="button" className="bk-chip" onClick={() => onChip(c)} disabled={busy}>{c}</button>)}
      </div>
      <Composer
        ref={ref}
        id="pl-change"
        label="Change the plan"
        placeholder="Type a change, like “move dinner to 8:30”"
        value={draft}
        onChange={onDraft}
        onSend={onSend}
        onMic={onMic}
        micLabel="Speak to change the plan"
        sendLabel="Send change"
        busy={busy}
        mic={voice.mic}
        voiceOff={voice.off}
        size="sm"
      />
      <VoiceSettings value={voice.settings} onChange={voice.onSettings} canSpeak={voice.canSpeak} />
    </section>
  );
});
