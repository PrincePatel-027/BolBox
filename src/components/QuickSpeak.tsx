import { useEffect, useId, useState, type FormEvent } from 'react';
import { ChevronUpIcon } from './icons';

export type QuickSpeakProps = {
  handleTranscript: (text: string) => void;
  // true when !isSupported() || micLikelyBlocked(); App computes it (T15)
  micUnavailable: boolean;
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

// Docked to the bottom edge on phones (thumb reach), inline from lg up.
export default function QuickSpeak({ handleTranscript, micUnavailable }: QuickSpeakProps) {
  const [open, setOpen] = useState(micUnavailable);
  const [text, setText] = useState('');
  const inputId = useId();

  useEffect(() => {
    if (micUnavailable) setOpen(true);
  }, [micUnavailable]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    handleTranscript(text);
    setText('');
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-dock border-t-2 border-ink bg-surface pb-[env(safe-area-inset-bottom)] lg:static lg:rounded-xl lg:border-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="press flex min-h-14 w-full items-center justify-between px-4 text-left text-lg font-bold"
      >
        <span>Quick-Speak</span>
        <ChevronUpIcon
          className={`h-6 w-6 transition-transform duration-150 motion-reduce:transition-none ${open ? '' : 'rotate-180'}`}
        />
      </button>

      {open && (
        <div className="max-h-[55dvh] overflow-y-auto px-4 pb-4">
          {micUnavailable && (
            <p className="mb-3 rounded-md bg-wait-tint px-3 py-2 text-base text-wait">{MIC_NOTE}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {CHIPS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => handleTranscript(label)}
                className="press min-h-12 rounded-lg border-2 border-ink bg-paper px-3 py-2 text-left text-base font-semibold active:bg-line"
              >
                {label}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="mt-4">
            <label htmlFor={inputId} className="text-base font-semibold text-ink-soft">
              Likh kar poochhiye (BolBox se shuru karein)
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id={inputId}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="BolBox, 250 aaya kya?"
                className="min-h-12 min-w-0 flex-1 rounded-lg border-2 border-ink-mute bg-paper px-3 text-base"
              />
              <button type="submit" className="press min-h-12 shrink-0 rounded-lg bg-ink px-5 text-base font-bold text-surface">
                Pucho
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
