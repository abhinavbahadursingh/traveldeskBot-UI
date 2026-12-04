// The Web Speech API's recognition half isn't in TypeScript's DOM types (synthesis is).
// Only the parts voiceInput.ts uses. Chrome and Edge ship it as webkitSpeechRecognition.

interface BrowserSpeechAlternative { readonly transcript: string; readonly confidence: number }

interface BrowserSpeechResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: BrowserSpeechAlternative;
}

interface BrowserSpeechResultEvent extends Event {
  readonly resultIndex: number;
  readonly results: { readonly length: number; readonly [index: number]: BrowserSpeechResult };
}

interface BrowserSpeechErrorEvent extends Event {
  /** no-speech | aborted | audio-capture | network | not-allowed | service-not-allowed | language-not-supported | … */
  readonly error: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: BrowserSpeechResultEvent) => void) | null;
  onerror: ((e: BrowserSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

interface Window {
  SpeechRecognition?: BrowserSpeechRecognitionCtor;
  webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
}
