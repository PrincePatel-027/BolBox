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

export function isSupported(): boolean {
  throw new Error('TODO T10');
}

export function micLikelyBlocked(): boolean {
  throw new Error('TODO T10');
}

export function createRecognizer(): Recognizer {
  throw new Error('TODO T10');
}
