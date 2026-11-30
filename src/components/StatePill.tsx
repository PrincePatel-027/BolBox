import type { VoiceState } from '../types';

export type StatePillProps = {
  voiceState: VoiceState;
  transcript: string;
};

const LABEL: Record<VoiceState, string> = {
  BOOT_LOCKED: 'Not started',
  IDLE_LISTENING: 'Listening',
  ANNOUNCING_PAYMENT: 'Announcing',
  RESOLVING_LEDGER: 'Thinking',
  SPEAKING_RESPONSE: 'Speaking',
  COOLDOWN_GUARD: 'Cooldown',
  MUTED: 'Muted',
  FALLBACK_TEXT_ONLY: 'Text only',
};

const DOT: Record<VoiceState, string> = {
  BOOT_LOCKED: 'bg-muted',
  IDLE_LISTENING: 'bg-ok',
  ANNOUNCING_PAYMENT: 'bg-accent',
  RESOLVING_LEDGER: 'bg-accent',
  SPEAKING_RESPONSE: 'bg-accent',
  COOLDOWN_GUARD: 'bg-muted',
  MUTED: 'bg-wait',
  FALLBACK_TEXT_ONLY: 'bg-muted',
};

export default function StatePill({ voiceState, transcript }: StatePillProps) {
  return (
    <div aria-live="polite" className="flex min-h-12 items-center gap-3 rounded-card border border-line bg-card px-4 shadow-card">
      <span className="inline-flex shrink-0 items-center gap-2 text-label font-medium text-fg">
        <span className={`h-2 w-2 rounded-full ${DOT[voiceState]}`} aria-hidden="true" />
        {LABEL[voiceState]}
      </span>
      <span className="h-4 w-px shrink-0 bg-line" aria-hidden="true" />
      <p className={`min-w-0 truncate text-body ${transcript ? 'text-fg' : 'text-muted'}`}>
        {transcript || 'Boliye: “BolBox, abhi 180 aaya kya?”'}
      </p>
    </div>
  );
}
