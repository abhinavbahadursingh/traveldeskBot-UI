// Voice settings, kept in localStorage. Storage can be blocked (private mode,
// browser policy): then the defaults apply and nothing is remembered.
import type { VoiceLang } from './voiceInput';

export interface VoiceSettings {
  lang: VoiceLang;
  /** Send as soon as speaking ends, instead of leaving the words in the box to check. */
  autoSubmit: boolean;
  /** Read the planner's short reply aloud. */
  speak: boolean;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = { lang: 'en-IN', autoSubmit: false, speak: true };

const KEY = 'traveldesk.voice';

export function loadVoiceSettings(): VoiceSettings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '{}') as Partial<VoiceSettings>;
    return {
      lang: raw.lang === 'hi-IN' ? 'hi-IN' : 'en-IN',
      autoSubmit: raw.autoSubmit === true,
      speak: raw.speak !== false,
    };
  } catch {
    return { ...DEFAULT_VOICE_SETTINGS };
  }
}

export function saveVoiceSettings(s: VoiceSettings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // not remembered: fine
  }
}
