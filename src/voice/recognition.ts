export type RecognitionErrorCode = string;

export interface Recognizer {
  lang: 'hi-IN' | 'en-IN';
  start(): void;
  abort(): void;
  isRunning(): boolean;
  onInterim: ((text: string) => void) | null;
  onFinal: ((text: string) => void) | null;
  onEnd: (() => void) | null;
  onError: ((code: RecognitionErrorCode) => void) | null;
}

// The slice of the Web Speech API used here; lib.dom does not ship it everywhere.
interface SpeechResultLike { isFinal: boolean; 0: { transcript: string } }
interface SpeechEventLike { resultIndex: number; results: ArrayLike<SpeechResultLike> }
interface NativeRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult: ((e: SpeechEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type NativeCtor = new () => NativeRecognition;

function nativeCtor(): NativeCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: NativeCtor; webkitSpeechRecognition?: NativeCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function isSupported(): boolean {
  return nativeCtor() !== undefined;
}

// Brave exposes the constructor but its speech service fails with `network` (design D16).
export function micLikelyBlocked(): boolean {
  return typeof navigator !== 'undefined' && 'brave' in navigator;
}

export function createRecognizer(): Recognizer {
  const Ctor = nativeCtor();
  let running = false;
  let lang: Recognizer['lang'] = 'hi-IN';
  let native: NativeRecognition | null = null;

  const r: Recognizer = {
    get lang() { return lang; },
    set lang(v) {
      lang = v;
      if (native) native.lang = v; // takes effect on the next start()
    },
    start() {
      if (!native || running) return;
      try {
        native.lang = lang;
        native.start();
        running = true;
      } catch (err) {
        r.onError?.(`start-failed: ${err instanceof Error ? err.name : String(err)}`);
      }
    },
    abort() {
      if (!native || !running) return;
      try { native.abort(); } catch { /* already stopped */ }
    },
    isRunning: () => running,
    onInterim: null,
    onFinal: null,
    onEnd: null,
    onError: null,
  };

  if (!Ctor) return r;
  try {
    native = new Ctor();
  } catch {
    return r;
  }
  native.continuous = true;
  native.interimResults = true;
  native.lang = lang;
  native.onresult = (e) => {
    let interim = '';
    // only results from resultIndex onward are new (design §4.5)
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      const text = res[0]?.transcript ?? '';
      if (res.isFinal) {
        if (text.trim()) r.onFinal?.(text.trim());
      } else {
        interim += text;
      }
    }
    if (interim.trim()) r.onInterim?.(interim.trim());
  };
  native.onerror = (e) => {
    // `aborted` is our own abort() before audio, not a fault
    if (e.error !== 'aborted') r.onError?.(e.error);
  };
  native.onend = () => {
    running = false;
    r.onEnd?.();
  };
  return r;
}
