import { useCallback, useEffect, useRef, useState } from 'react';
import { createSpeechInput, type SpeechInput, type VoiceErrorCode, type VoiceLang } from '../voice/voiceInput';

interface Options {
  lang: VoiceLang;
  /** Live words while speaking: settled + the ones still being recognised. */
  onInterim?: (text: string) => void;
  /** Everything heard, once, when listening ends ('' if nothing). */
  onDone: (text: string) => void;
  onProblem?: (p: VoiceErrorCode) => void;
  /** Tests (or a server-side engine) can hand in their own input. */
  input?: SpeechInput;
}

/** React state around a SpeechInput (src/voice). The page sees text only. */
export function useSpeech({ lang, onInterim, onDone, onProblem, input }: Options) {
  const engine = useRef<SpeechInput | null>(null);
  if (!engine.current) engine.current = input ?? createSpeechInput(lang);
  const cbs = useRef({ onInterim, onDone, onProblem });
  cbs.current = { onInterim, onDone, onProblem };
  const [listening, setListening] = useState(false);

  useEffect(() => { engine.current!.setLang(lang); }, [lang]);

  useEffect(() => {
    const e = engine.current!;
    const offs = [
      e.onInterim((settled, pending) => cbs.current.onInterim?.([settled, pending].filter(Boolean).join(' '))),
      e.onFinal((text) => { setListening(false); cbs.current.onDone(text); }),
      e.onError((code) => { setListening(false); cbs.current.onProblem?.(code); }),
    ];
    return () => { offs.forEach((off) => off()); e.abort(); };
  }, []);

  const start = useCallback(() => {
    const ok = engine.current!.start();
    setListening(ok);
    return ok;
  }, []);

  /** Finish now and hand over what was heard. */
  const stop = useCallback(() => { engine.current!.stop(); }, []);

  /** Drop it: nothing is handed over. */
  const cancel = useCallback(() => { engine.current!.abort(); setListening(false); }, []);

  const unsupported = engine.current.supported();

  return { listening, unsupported, start, stop, cancel };
}
