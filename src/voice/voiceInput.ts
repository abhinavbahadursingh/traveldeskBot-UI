// Voice input for the trip text box. The page only talks to the SpeechInput
// interface below: to move to server-side speech-to-text (Whisper, Sarvam),
// write another class that implements it (record with MediaRecorder, post the
// audio, call onFinal with the text) and return it from createSpeechInput().
// The UI and the /api/plan call stay as they are: both only ever see text.

export type VoiceLang = 'en-IN' | 'hi-IN';

export const VOICE_LANGS: { value: VoiceLang; label: string }[] = [
  { value: 'en-IN', label: 'English (India)' },
  { value: 'hi-IN', label: 'हिन्दी (Hindi)' },
];

export type VoiceErrorCode =
  | 'unsupported' // no recognition in this browser (Firefox, some Safari versions)
  | 'no-service' // the browser has the API but no speech service behind it (Brave)
  | 'insecure' // page isn't on HTTPS or localhost
  | 'not-allowed' // microphone permission denied
  | 'no-mic' // no microphone found
  | 'no-speech' // nothing was heard
  | 'network' // the browser's speech service can't be reached
  | 'aborted' // stopped by something other than this page
  | 'failed';

/** Settled words, and the words still being recognised (may change). */
export type InterimHandler = (settled: string, pending: string) => void;
/** Everything heard, once, when listening ends ('' if nothing was heard and there was no error). */
export type FinalHandler = (text: string) => void;
export type ErrorHandler = (code: VoiceErrorCode) => void;

export interface SpeechInput {
  /** Whether this input can run here at all. */
  supported(): VoiceErrorCode | null;
  readonly listening: boolean;
  /** Starts listening; false if it couldn't start (onError has been called). */
  start(): boolean;
  /** Finishes now: what was heard so far goes to onFinal. */
  stop(): void;
  /** Drops it: no onFinal, no onError. */
  abort(): void;
  setLang(lang: VoiceLang): void;
  /** Each returns an unsubscribe function. */
  onInterim(cb: InterimHandler): () => void;
  onFinal(cb: FinalHandler): () => void;
  onError(cb: ErrorHandler): () => void;
}

function recognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function errorCode(browserError: string): VoiceErrorCode {
  switch (browserError) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed';
    case 'audio-capture':
      return 'no-mic';
    case 'no-speech':
    case 'network':
    case 'aborted':
      return browserError;
    default:
      return 'failed';
  }
}

/** Silence after the last words before listening stops by itself. */
export const SILENCE_MS = 2000;

function subscribe<T>(set: Set<T>, cb: T): () => void {
  set.add(cb);
  return () => { set.delete(cb); };
}

/** The browser's Web Speech API (Chrome, Edge): free, no backend, audio goes to the browser vendor. */
export class VoiceInput implements SpeechInput {
  private rec: BrowserSpeechRecognition | null = null;
  private lang: VoiceLang;
  private settled = '';
  private pending = '';
  private error: VoiceErrorCode | null = null;
  private silence: ReturnType<typeof setTimeout> | null = null;
  private readonly interimCbs = new Set<InterimHandler>();
  private readonly finalCbs = new Set<FinalHandler>();
  private readonly errorCbs = new Set<ErrorHandler>();

  constructor(lang: VoiceLang = 'en-IN', private readonly silenceMs = SILENCE_MS) {
    this.lang = lang;
  }

  supported(): VoiceErrorCode | null {
    if (!recognitionCtor()) return 'unsupported';
    // Brave exposes webkitSpeechRecognition but has no Google speech service: every try ends in "network".
    if (typeof navigator !== 'undefined' && 'brave' in navigator) return 'no-service';
    // Chrome refuses the microphone outside a secure context (HTTPS, localhost).
    if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
    return null;
  }

  get listening(): boolean { return this.rec !== null; }

  setLang(lang: VoiceLang): void { this.lang = lang; }

  onInterim(cb: InterimHandler) { return subscribe(this.interimCbs, cb); }
  onFinal(cb: FinalHandler) { return subscribe(this.finalCbs, cb); }
  onError(cb: ErrorHandler) { return subscribe(this.errorCbs, cb); }

  start(): boolean {
    const problem = this.supported();
    if (problem) { this.emitError(problem); return false; }
    this.abort();
    const r = new (recognitionCtor()!)();
    r.lang = this.lang;
    r.continuous = false; // one utterance: the browser ends it on a pause
    r.interimResults = true;
    r.maxAlternatives = 1;
    this.settled = ''; this.pending = ''; this.error = null;

    r.onresult = (e) => {
      if (this.rec !== r) return;
      let fin = '', mid = '';
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0]?.transcript ?? '';
        if (e.results[i].isFinal) fin += t; else mid += t;
      }
      this.settled = fin.trim();
      this.pending = mid.trim();
      this.interimCbs.forEach((cb) => cb(this.settled, this.pending));
      this.armSilence();
    };
    r.onerror = (e) => {
      if (this.rec === r) this.error = errorCode(e.error);
    };
    r.onend = () => {
      if (this.rec !== r) return; // aborted by us: say nothing
      this.rec = null;
      this.clearSilence();
      // Stopped early: words still in flight count too.
      const text = [this.settled, this.pending].filter(Boolean).join(' ').trim();
      if (!text && this.error) this.emitError(this.error);
      else this.finalCbs.forEach((cb) => cb(text));
    };

    this.rec = r;
    try {
      r.start();
    } catch {
      this.rec = null;
      this.emitError('failed');
      return false;
    }
    return true;
  }

  stop(): void {
    this.clearSilence();
    this.rec?.stop(); // onend follows and hands over the text
  }

  abort(): void {
    this.clearSilence();
    const r = this.rec;
    this.rec = null; // first, so its onend is ignored
    r?.abort();
  }

  /** Once something was heard, ~2 s with no new words ends it, in case the browser keeps waiting. */
  private armSilence(): void {
    this.clearSilence();
    this.silence = setTimeout(() => this.stop(), this.silenceMs);
  }

  private clearSilence(): void {
    if (this.silence) clearTimeout(this.silence);
    this.silence = null;
  }

  private emitError(code: VoiceErrorCode): void {
    this.errorCbs.forEach((cb) => cb(code));
  }
}

/** The one place that picks the speech-to-text engine. */
export function createSpeechInput(lang: VoiceLang): SpeechInput {
  return new VoiceInput(lang);
}

/** What to tell the traveller for each problem. null: say nothing. */
export const VOICE_ERROR_TEXT: Record<VoiceErrorCode, string | null> = {
  unsupported: 'Voice input works in Chrome or Edge.',
  'no-service': 'Voice input doesn’t work in Brave: it has no speech service. Open this page in Chrome or Edge, or type instead.',
  insecure: 'Voice input needs a secure page: open the site over HTTPS, or on localhost.',
  'not-allowed': 'Microphone access is blocked. Click the icon at the left of the address bar, allow the microphone for this site, then press the mic again.',
  'no-mic': 'No microphone found. Connect one, or type your trip instead.',
  'no-speech': 'Didn’t catch that, try again.',
  network: 'Voice input couldn’t reach the speech service. Browsers like Brave or Chromium have none: use Chrome or Edge. In Chrome, check your connection or VPN.',
  aborted: null,
  failed: 'Voice input stopped working. Type your trip instead.',
};
