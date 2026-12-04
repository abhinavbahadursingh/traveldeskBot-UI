import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_ERROR_TEXT, VoiceInput } from '../voiceInput';
import { loadVoiceSettings, saveVoiceSettings } from '../settings';

/** A stand-in for Chrome's webkitSpeechRecognition. */
class FakeRec {
  static last: FakeRec | null = null;
  lang = '';
  continuous = true;
  interimResults = false;
  maxAlternatives = 0;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  constructor() { FakeRec.last = this; }
  start() { this.started = true; }
  stop() { this.onend?.(); }
  abort() { this.onerror?.({ error: 'aborted' }); this.onend?.(); }
  /** Results as [text, isFinal] pairs, like the browser sends them. */
  say(...parts: [string, boolean][]) {
    const results = parts.map(([t, fin]) => Object.assign([{ transcript: t, confidence: 0.9 }], { isFinal: fin }));
    this.onresult?.({ resultIndex: 0, results });
  }
}

function browser(extra: Record<string, unknown> = {}) {
  vi.stubGlobal('window', { webkitSpeechRecognition: FakeRec, isSecureContext: true, ...extra });
}

describe('VoiceInput', () => {
  beforeEach(() => { vi.useFakeTimers(); FakeRec.last = null; });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('uses one utterance, interim results, one alternative, and the chosen language', () => {
    browser();
    const v = new VoiceInput('hi-IN');
    expect(v.start()).toBe(true);
    const r = FakeRec.last!;
    expect([r.continuous, r.interimResults, r.maxAlternatives, r.lang]).toEqual([false, true, 1, 'hi-IN']);
    v.setLang('en-IN');
    v.abort();
    v.start();
    expect(FakeRec.last!.lang).toBe('en-IN');
  });

  it('passes interim words as they come, then the whole transcript once', () => {
    browser();
    const v = new VoiceInput();
    const interim: [string, string][] = [];
    const finals: string[] = [];
    v.onInterim((a, b) => interim.push([a, b]));
    v.onFinal((t) => finals.push(t));
    v.start();
    FakeRec.last!.say(['Plan a 3 day trip', false]);
    FakeRec.last!.say(['Plan a 3 day trip from Delhi to Goa', true]);
    FakeRec.last!.stop();
    expect(interim).toEqual([['', 'Plan a 3 day trip'], ['Plan a 3 day trip from Delhi to Goa', '']]);
    expect(finals).toEqual(['Plan a 3 day trip from Delhi to Goa']);
    expect(v.listening).toBe(false);
  });

  it('stops by itself after about 2 seconds without new words', () => {
    browser();
    const v = new VoiceInput();
    const finals: string[] = [];
    v.onFinal((t) => finals.push(t));
    v.start();
    FakeRec.last!.say(['Jaipur ka 2 din ka trip', false]);
    vi.advanceTimersByTime(1500);
    FakeRec.last!.say(['Jaipur ka 2 din ka trip plan karo', false]); // more words: the wait restarts
    vi.advanceTimersByTime(1500);
    expect(finals).toEqual([]);
    vi.advanceTimersByTime(600);
    expect(finals).toEqual(['Jaipur ka 2 din ka trip plan karo']); // words still in flight count
  });

  it('turns browser errors into the page’s codes, only when nothing was heard', () => {
    browser();
    const v = new VoiceInput();
    const errors: string[] = [];
    const finals: string[] = [];
    v.onError((c) => errors.push(c));
    v.onFinal((t) => finals.push(t));
    for (const e of ['not-allowed', 'service-not-allowed', 'audio-capture', 'no-speech', 'network', 'bad-grammar']) {
      v.start();
      FakeRec.last!.onerror!({ error: e });
      FakeRec.last!.onend!();
    }
    expect(errors).toEqual(['not-allowed', 'not-allowed', 'no-mic', 'no-speech', 'network', 'failed']);
    v.start();
    FakeRec.last!.say(['Goa', true]);
    FakeRec.last!.onerror!({ error: 'network' });
    FakeRec.last!.onend!();
    expect(finals).toEqual(['Goa']); // the words win over the late error
  });

  it('says nothing when the page drops it', () => {
    browser();
    const v = new VoiceInput();
    const seen: string[] = [];
    v.onFinal((t) => seen.push('final:' + t));
    v.onError((c) => seen.push('error:' + c));
    v.start();
    FakeRec.last!.say(['Goa', false]);
    v.abort();
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual([]);
  });

  it('reports a browser without recognition, and a page that isn’t secure', () => {
    vi.stubGlobal('window', { isSecureContext: true });
    const errors: string[] = [];
    const v = new VoiceInput();
    v.onError((c) => errors.push(c));
    expect(v.supported()).toBe('unsupported');
    expect(v.start()).toBe(false);
    browser({ isSecureContext: false });
    expect(v.supported()).toBe('insecure');
    expect(errors).toEqual(['unsupported']);
    expect(VOICE_ERROR_TEXT.unsupported).toBe('Voice input works in Chrome or Edge.');
    expect(VOICE_ERROR_TEXT['no-speech']).toBe('Didn’t catch that, try again.');
  });
});

describe('Brave', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is reported up front: it has the API but no speech service behind it', () => {
    browser();
    vi.stubGlobal('navigator', { brave: { isBrave: () => Promise.resolve(true) } });
    const errors: string[] = [];
    const v = new VoiceInput();
    v.onError((c) => errors.push(c));
    expect(v.supported()).toBe('no-service');
    expect(v.start()).toBe(false);
    expect(errors).toEqual(['no-service']);
    expect(VOICE_ERROR_TEXT['no-service']).toContain('Chrome or Edge');
  });
});

describe('voice settings', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('remembers the language and toggles, and falls back when storage is blocked', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } });
    expect(loadVoiceSettings()).toEqual({ lang: 'en-IN', autoSubmit: false, speak: true });
    saveVoiceSettings({ lang: 'hi-IN', autoSubmit: true, speak: false });
    expect(loadVoiceSettings()).toEqual({ lang: 'hi-IN', autoSubmit: true, speak: false });
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } });
    expect(loadVoiceSettings()).toEqual({ lang: 'en-IN', autoSubmit: false, speak: true });
    expect(() => saveVoiceSettings({ lang: 'hi-IN', autoSubmit: false, speak: true })).not.toThrow();
  });
});
