import type { PaymentEvent, ResolvedResult, VoiceState } from '../types';
import type { Speaker } from '../audio/announceQueue';
import type { Recognizer } from './recognition';

export type TranscriptSource = 'mic' | 'chip' | 'text';

export interface VoiceStateMachineDeps {
  recognizer?: Recognizer;
  speaker?: Speaker;
}

export interface VoiceStateMachine {
  start(): void;
  handleTranscript(raw: string, source: TranscriptSource): Promise<void>;
  handlePaymentEvent(e: PaymentEvent): Promise<void>;
  getState(): VoiceState;
  onStateChange(cb: (s: VoiceState) => void): () => void;
  onResult(cb: (result: ResolvedResult, replyText: string) => void): () => void;
  isMuted(): boolean;
}

export function createVoiceStateMachine(deps?: VoiceStateMachineDeps): VoiceStateMachine {
  throw new Error('TODO T10');
}
