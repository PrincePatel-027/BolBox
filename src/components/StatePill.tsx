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
  BOOT_LOCKED: 'bg-slate-400',
  IDLE_LISTENING: 'bg-emerald-500',
  ANNOUNCING_PAYMENT: 'bg-blue-500',
  RESOLVING_LEDGER: 'bg-violet-500',
  SPEAKING_RESPONSE: 'bg-blue-500',
  COOLDOWN_GUARD: 'bg-slate-500',
  MUTED: 'bg-amber-500',
  FALLBACK_TEXT_ONLY: 'bg-slate-500',
};

export default function StatePill({ voiceState, transcript }: StatePillProps) {
  return (
    <div aria-live="polite" className="flex items-center gap-3 rounded-xl bg-white px-3 py-2">
      <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-slate-900 px-3 py-1 text-sm font-semibold text-white">
        <span className={`h-2.5 w-2.5 rounded-full ${DOT[voiceState]}`} aria-hidden="true" />
        {LABEL[voiceState]}
      </span>
      <p className={`min-w-0 truncate text-base ${transcript ? 'text-slate-900' : 'text-slate-500'}`}>
        {transcript || 'Boliye: “BolBox, …”'}
      </p>
    </div>
  );
}
