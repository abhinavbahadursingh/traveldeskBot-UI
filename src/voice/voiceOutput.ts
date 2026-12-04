// Spoken replies with the browser's speechSynthesis. Only the planner's short
// speech_summary is read out; the full plan stays on screen.
import type { VoiceLang } from './voiceInput';

export function speechOutputSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** A voice for the language if the system has one ("hi-IN", else any "hi-…"); else the browser's default. */
function voiceFor(lang: VoiceLang): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const base = lang.split('-')[0];
  return voices.find((v) => v.lang === lang)
    || voices.find((v) => v.lang.replace('_', '-') === lang)
    || voices.find((v) => v.lang.toLowerCase().startsWith(base + '-') || v.lang.toLowerCase() === base);
}

/** Reads text aloud, cutting off anything still being read. */
export function speak(text: string, lang: VoiceLang): void {
  if (!speechOutputSupported() || !text.trim()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 1.0;
  const v = voiceFor(lang);
  if (v) u.voice = v;
  synth.speak(u);
}

/** Stops speaking now (the traveller started talking, or left). */
export function cancel(): void {
  if (speechOutputSupported()) window.speechSynthesis.cancel();
}
