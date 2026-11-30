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
  BOOT_LOCKED: 'bg-ink-mute',
  IDLE_LISTENING: 'bg-got',
  ANNOUNCING_PAYMENT: 'bg-ink',
  RESOLVING_LEDGER: 'bg-ink',
  SPEAKING_RESPONSE: 'bg-ink',
  COOLDOWN_GUARD: 'bg-ink-mute',
  MUTED: 'bg-wait-strong',
  FALLBACK_TEXT_ONLY: 'bg-ink-mute',
};

export default function StatePill({ voiceState, transcript }: StatePillProps) {
  return (
    <div aria-live="polite" className="flex min-h-12 items-center gap-3">
      <span className="inline-flex shrink-0 items-center gap-2 rounded-md border border-ink px-2.5 py-1 text-sm font-bold">
        <span className={`h-2.5 w-2.5 rounded-full ${DOT[voiceState]}`} aria-hidden="true" />
        {LABEL[voiceState]}
      </span>
      <p className={`min-w-0 truncate text-base ${transcript ? 'text-ink' : 'text-ink-mute'}`}>
        {transcript || 'Boliye: “BolBox, abhi 180 aaya kya?”'}
      </p>
    </div>
  );
}
