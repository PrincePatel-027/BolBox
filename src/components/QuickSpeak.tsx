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

// On phones it docks just above CounterMirror's 64 px tab bar; inline from lg up.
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
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-dock px-2 pb-2 lg:static lg:p-0">
      <div className="mx-auto max-w-3xl rounded-card border border-line bg-raised shadow-toast lg:shadow-card">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="press flex min-h-12 w-full items-center justify-between rounded-card px-4 text-left"
        >
          <span className="text-body-lg font-medium text-fg">Quick-Speak</span>
          <ChevronUpIcon
            className={`h-5 w-5 text-muted transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? '' : 'rotate-180'}`}
          />
        </button>

        {open && (
          <div className="max-h-[50dvh] overflow-y-auto border-t border-line px-4 pb-4 pt-4">
            {micUnavailable && (
              <p className="mb-4 rounded-inner border border-wait/40 bg-wait/10 px-4 py-2 text-label text-fg">{MIC_NOTE}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {CHIPS.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleTranscript(label)}
                  className="press min-h-12 rounded-full border border-line bg-card px-4 py-2 text-left text-body text-fg hover:border-muted/60"
                >
                  {label}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="mt-4">
              <label htmlFor={inputId} className="text-label font-medium text-muted">
                Likh kar poochhiye (BolBox se shuru karein)
              </label>
              <div className="mt-2 flex gap-2">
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
        )}
      </div>
    </div>
  );
}
