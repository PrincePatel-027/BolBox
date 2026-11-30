import { useEffect, useState, type FormEvent } from 'react';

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

export default function QuickSpeak({ handleTranscript, micUnavailable }: QuickSpeakProps) {
  const [open, setOpen] = useState(micUnavailable);
  const [text, setText] = useState('');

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
    <div className="rounded-xl bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center justify-between px-4 text-left text-base font-semibold"
      >
        <span>Quick-Speak</span>
        <span aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="px-4 pb-4">
          {micUnavailable && (
            <p className="mb-3 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950">{MIC_NOTE}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {CHIPS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => handleTranscript(label)}
                className="min-h-11 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-left text-sm font-medium text-slate-900 active:bg-slate-200"
              >
                {label}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="mt-3 flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="BolBox, …"
              aria-label="Type a question starting with BolBox"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-400 px-3 text-base"
            />
            <button type="submit" className="min-h-11 shrink-0 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white">
              Pucho
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
