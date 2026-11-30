import { useEffect, useState, type ReactNode } from 'react';
import * as ledgerDb from '../data/ledgerDb';
import type { Lang, PaymentEvent, PspApp, ResolvedResult, VoiceState } from '../types';
import AlertBanner from './AlertBanner';
import LedgerList from './LedgerList';
import StatePill from './StatePill';

// The slice of ledgerDb the screen reads. Defaults to the real ledger; the dev harness
// passes sample rows while the data lane is not merged.
export interface LedgerSource {
  allRows(limit: number): Promise<PaymentEvent[]>;
  summary(from: number, to: number, psp?: PspApp): Promise<{ count: number; paise: number }>;
  istDayBounds(nowMs: number): { start: number; end: number };
  subscribe(cb: () => void): () => void;
}

export const PSP_APPS: PspApp[] = ['PhonePe', 'GPay', 'Paytm', 'BHIM'];

export function formatRupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export type CounterMirrorProps = {
  voiceState: VoiceState;
  transcript: string;
  muted: boolean;
  lang: Lang;
  highlightIds: string[];
  banner: ResolvedResult | null;
  onToggleMute: () => void;
  onToggleLang: () => void;
  source?: LedgerSource;
  children?: ReactNode;
};

type Totals = { count: number; paise: number; perApp: Record<PspApp, number> };

export default function CounterMirror({
  voiceState, transcript, muted, lang, highlightIds, banner,
  onToggleMute, onToggleLang, source = ledgerDb, children,
}: CounterMirrorProps) {
  const [totals, setTotals] = useState<Totals | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const now = Date.now();
      const { start } = source.istDayBounds(now);
      const [all, ...apps] = await Promise.all([
        source.summary(start, now),
        ...PSP_APPS.map((p) => source.summary(start, now, p)),
      ]);
      if (!alive) return;
      const perApp = {} as Record<PspApp, number>;
      PSP_APPS.forEach((p, i) => { perApp[p] = apps[i].paise; });
      setTotals({ count: all.count, paise: all.paise, perApp });
    };
    refresh().catch(() => { if (alive) setTotals(null); });
    const unsubscribe = source.subscribe(() => { refresh().catch(() => {}); });
    return () => { alive = false; unsubscribe(); };
  }, [source]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div className="mx-auto max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6 lg:p-6">
        <main className="min-w-0">
          <AlertBanner result={banner} />
          <header className="bg-slate-900 px-4 pb-4 pt-4 text-white lg:rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-300">Aaj ka total</p>
                <p className="text-4xl font-bold tabular-nums leading-tight">
                  {totals ? formatRupees(totals.paise) : '—'}
                </p>
                <p className="text-base text-slate-300">
                  {totals ? `${totals.count} payment aaj` : 'Ledger load ho raha hai'}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={onToggleLang}
                  className="min-h-11 rounded-lg border border-slate-500 px-3 text-sm font-semibold"
                  aria-label={lang === 'hi' ? 'Language: Hindi. Switch to English' : 'Language: English. Switch to Hindi'}
                >
                  {lang === 'hi' ? 'Hindi' : 'English'}
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-pressed={muted}
                  className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${
                    muted ? 'bg-amber-400 text-slate-900' : 'border border-slate-500'
                  }`}
                >
                  {muted ? 'Muted' : 'Sound on'}
                </button>
              </div>
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Aaj, app ke hisaab se">
              {PSP_APPS.map((p) => (
                <li key={p} className="flex items-center justify-between gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm">
                  <span className="font-medium">{p}</span>
                  <span className="font-semibold tabular-nums">{totals ? formatRupees(totals.perApp[p]) : '—'}</span>
                </li>
              ))}
            </ul>
          </header>

          <section aria-label="Voice state" className="px-4 py-3 lg:px-0">
            <StatePill voiceState={voiceState} transcript={transcript} />
          </section>

          <section aria-label="Ledger" className="px-4 pb-6 lg:px-0">
            <LedgerList highlightIds={highlightIds} source={source} />
          </section>
        </main>

        {children && <aside className="px-4 pb-6 lg:px-0">{children}</aside>}
      </div>
    </div>
  );
}
