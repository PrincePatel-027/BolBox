import { useId, useState, type FormEvent } from 'react';
import type { VoiceState } from '../types';

export type QuickSpeakProps = {
  handleTranscript: (text: string) => void;
  // true when !isSupported() || micLikelyBlocked(); App computes it (T15)
  micUnavailable: boolean;
  /** Drives the mic indicator. The state machine owns the mic, so this only shows its state. */
  voiceState?: VoiceState;
};

// docs/TASKS.md T14, verbatim. Each starts with the trigger word on purpose.
export const CHIPS = [
  'BolBox, abhi 180 aaya kya?',
  'BolBox, abhi 500 rupaye aaya kya?',
  'BolBox, 5 minute pehle dhai sau bheja tha',
  'BolBox, last payment dobara bolo',
  'BolBox, aaj subah se total kitna hua?',
  'BolBox, sirf PhonePe ka total batao',
];

const MIC_NOTE = 'Mic needs Chrome. Brave and Firefox block speech recognition — use these instead.';

function micStatus(voiceState: VoiceState | undefined, micUnavailable: boolean): { word: string; live: boolean } {
  if (micUnavailable || voiceState === 'FALLBACK_TEXT_ONLY') return { word: 'Mic off. Type or tap below.', live: false };
  switch (voiceState) {
    case 'IDLE_LISTENING': return { word: 'Listening. Say “BolBox, …”', live: true };
    case 'MUTED': return { word: 'Listening, sound muted. Say “BolBox, bolo”', live: true };
    case 'ANNOUNCING_PAYMENT':
    case 'SPEAKING_RESPONSE':
    case 'COOLDOWN_GUARD': return { word: 'Mic paused while BolBox speaks', live: false };
    case 'RESOLVING_LEDGER': return { word: 'Checking the ledger', live: false };
    default: return { word: 'Mic starts with the shift', live: false };
  }
}

function MicGlyph({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7" aria-hidden="true">
      <rect x="9" y="3.75" width="6" height="10.5" rx="3" />
      <path d="M6 11.25a6 6 0 0012 0M12 17.25v3" />
      {off && <path d="M4.5 4.5l15 15" />}
    </svg>
  );
}

// "Ask BolBox": mic state, the six suggestions and the text box, always visible.
export default function QuickSpeak({ handleTranscript, micUnavailable, voiceState }: QuickSpeakProps) {
  const [text, setText] = useState('');
  const inputId = useId();
  const mic = micStatus(voiceState, micUnavailable);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    handleTranscript(text);
    setText('');
  };

  return (
    <div>
      <h2 className="sr-only text-body-lg font-medium text-fg wide:not-sr-only">Ask BolBox</h2>

      <div role="status" className="flex items-center gap-3 wide:mt-3 wide:gap-4">
        <span
          className={`relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border wide:h-16 wide:w-16 ${
            mic.live ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-raised text-muted'
          }`}
        >
          {mic.live && <span className="ring-breathe absolute -inset-1 rounded-full border-2 border-accent/50" aria-hidden="true" />}
          <MicGlyph off={!mic.live} />
        </span>
        <p className="text-body text-fg">{mic.word}</p>
      </div>

      {micUnavailable && (
        <p className="mt-3 rounded-inner border border-wait/40 bg-wait/10 px-4 py-2 text-label text-fg">{MIC_NOTE}</p>
      )}

      <h3 className="mt-4 text-label font-medium text-muted">Try saying</h3>
      {/* Phone: one swipeable row. Wide: wrapped. */}
      <div className="-mx-4 mt-2 flex snap-x gap-2 overflow-x-auto px-4 pb-1 wide:mx-0 wide:flex-wrap wide:overflow-visible wide:px-0">
        {CHIPS.map((label) => (
          <button
            key={label}
            type="button"
            onClick={() => handleTranscript(label)}
            className="press min-h-12 shrink-0 snap-start whitespace-nowrap rounded-full border border-line bg-card px-4 py-2 text-left text-body text-fg hover:border-muted/60 wide:shrink wide:whitespace-normal"
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-3 wide:mt-4">
        <label htmlFor={inputId} className="sr-only text-label font-medium text-muted wide:not-sr-only">
          Likh kar poochhiye (BolBox se shuru karein)
        </label>
        <div className="flex gap-2 wide:mt-2">
          <input
            id={inputId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="BolBox, 250 aaya kya?"
            className="min-h-12 min-w-0 flex-1 rounded-full border border-line bg-card px-4 text-body text-fg placeholder:text-muted"
          />
          <button type="submit" className="press min-h-12 shrink-0 rounded-full bg-accent px-6 text-body font-medium text-card">
            Pucho
          </button>
        </div>
      </form>
    </div>
  );
}
