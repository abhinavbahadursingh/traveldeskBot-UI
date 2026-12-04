import { VOICE_LANGS, type VoiceLang } from '../../voice/voiceInput';
import type { VoiceSettings as Settings } from '../../voice/settings';

interface Props {
  value: Settings;
  onChange: (s: Settings) => void;
  /** Speaker toggle only where speech output exists. */
  canSpeak: boolean;
}

/** Language, auto-submit and spoken replies: one small row under the text box. */
export function VoiceSettings({ value, onChange, canSpeak }: Props) {
  const set = (patch: Partial<Settings>) => onChange({ ...value, ...patch });
  return (
    <div className="pl-vset" role="group" aria-label="Voice settings">
      <label>
        <span className="sr-only">Speaking language</span>
        <select value={value.lang} onChange={(e) => set({ lang: e.target.value as VoiceLang })}>
          {VOICE_LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </label>
      <label className="pl-vset-check">
        <input type="checkbox" checked={value.autoSubmit} onChange={(e) => set({ autoSubmit: e.target.checked })} />
        Auto-submit after speaking
      </label>
      {canSpeak && (
        <button type="button" className="bk-chip pl-vset-spk" aria-pressed={value.speak} onClick={() => set({ speak: !value.speak })}>
          {value.speak ? 'Spoken replies: on' : 'Spoken replies: off'}
        </button>
      )}
    </div>
  );
}
