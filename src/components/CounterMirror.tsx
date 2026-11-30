import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as ledgerDb from '../data/ledgerDb';
import type { Lang, PaymentEvent, PspApp, ResolvedResult, VoiceState } from '../types';
import { CloseIcon, MoonIcon, SimulatorIcon, SunIcon } from './icons';
import LedgerList from './LedgerList';
import SoundBox from './SoundBox';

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
  /** The "Ask BolBox" panel (QuickSpeak). */
  ask?: ReactNode;
  /** Simulator content (SimulatorDrawer), opened as a side sheet from the header. */
  children?: ReactNode;
};

type Snapshot = { count: number; paise: number; shown: PaymentEvent | null };
type Theme = 'light' | 'dark';

const iconButton = 'press inline-flex h-12 w-12 items-center justify-center rounded-full text-fg hover:bg-line/60';

function systemTheme(): Theme {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// Follows prefers-color-scheme; the header toggle overrides it until reload (no storage).
function useTheme(): [Theme, () => void] {
  const [system, setSystem] = useState<Theme>(systemTheme);
  const [override, setOverride] = useState<Theme | null>(null);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    if (override) root.dataset.theme = override;
    else delete root.dataset.theme;
  }, [override]);
  const resolved = override ?? system;
  return [resolved, () => setOverride(resolved === 'dark' ? 'light' : 'dark')];
}

// The software soundbox (left, 60%) and its log plus Ask panel (right, 40%).
// Below 900 px it stacks: box, Ask BolBox, Recent transactions.
export default function CounterMirror({
  voiceState, transcript, muted, lang, highlightIds, banner,
  onToggleMute, onToggleLang, source = ledgerDb, ask, children,
}: CounterMirrorProps) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const sheetButton = useRef<HTMLButtonElement>(null);
  const sheetClose = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const t = Date.now();
      const { start } = source.istDayBounds(t);
      const [all, rows] = await Promise.all([source.summary(start, t), source.allRows(100)]);
      if (!alive) return;
      const sorted = [...rows].sort((a, b) => b.timestamp_ist - a.timestamp_ist);
      // the last payment the box actually announced; the newest row before anything is announced
      const shown = sorted.find((r) => r.announced_at !== null) ?? sorted[0] ?? null;
      setSnap({ count: all.count, paise: all.paise, shown });
      setNow(t);
      setFailed(false);
    };
    refresh().catch(() => { if (alive) setFailed(true); });
    const unsubscribe = source.subscribe(() => { refresh().catch(() => { if (alive) setFailed(true); }); });
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => { alive = false; unsubscribe(); clearInterval(tick); };
  }, [source]);

  useEffect(() => {
    if (!sheetOpen) return;
    sheetClose.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheetOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  const closeSheet = () => { setSheetOpen(false); sheetButton.current?.focus(); };
  const todayStart = source.istDayBounds(now).start;
  const ThemeIcon = theme === 'dark' ? SunIcon : MoonIcon;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg text-fg wide:grid wide:h-[100dvh] wide:grid-cols-[3fr_2fr] wide:overflow-hidden">
      <section
        aria-label="BolBox soundbox"
        className="order-2 flex items-center justify-center px-4 pb-4 wide:order-none wide:h-full wide:px-8 wide:py-8"
      >
        <div className="flex w-full items-center justify-center wide:h-full">
          <SoundBox
            voiceState={voiceState}
            muted={muted}
            lang={lang}
            banner={banner}
            shown={snap?.shown ?? null}
            totals={snap ? { count: snap.count, paise: snap.paise } : null}
            failed={failed}
            now={now}
            todayStart={todayStart}
            onToggleMute={onToggleMute}
            onToggleLang={onToggleLang}
          />
        </div>
      </section>

      <div className="contents border-line wide:relative wide:flex wide:h-full wide:min-h-0 wide:flex-col wide:border-l wide:bg-card">
        <header className="order-1 flex min-h-14 items-center justify-between gap-2 px-4 wide:order-none wide:border-b wide:border-line">
          <p className="text-title font-semibold tracking-tight">BolBox</p>
          <div className="flex items-center gap-1">
            <button
              ref={sheetButton}
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-expanded={sheetOpen}
              aria-controls="bolbox-simulator"
              className="press inline-flex min-h-12 items-center gap-2 rounded-full border border-line px-4 text-label font-medium text-fg hover:bg-line/60"
            >
              <SimulatorIcon className="h-5 w-5" />
              Simulator
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Dark theme. Switch to light' : 'Light theme. Switch to dark'}
              className={iconButton}
            >
              <ThemeIcon />
            </button>
          </div>
        </header>

        {/* DOM order sets the focus order: Ask BolBox first, then the list. */}
        <div className="order-3 flex flex-col wide:order-none wide:min-h-0 wide:flex-1">
          <section
            aria-label="Ask BolBox"
            className="order-1 border-y border-line bg-card px-4 py-4 wide:order-2 wide:bg-transparent wide:min-h-0 wide:flex-[2] wide:overflow-y-auto wide:border-b-0 wide:border-t"
          >
            {ask}
            {transcript && (
              <p className="mt-3 truncate text-label text-muted">
                Suna: <span className="text-fg">{transcript}</span>
              </p>
            )}
          </section>

          <section
            aria-label="Recent transactions"
            className="order-2 px-4 pb-6 pt-2 wide:order-1 wide:min-h-0 wide:flex-[3] wide:overflow-y-auto"
          >
            <h2 className="pb-1 pt-2 text-body-lg font-medium text-fg">Recent transactions</h2>
            <LedgerList highlightIds={highlightIds} source={source} />
          </section>
        </div>

        {sheetOpen && (
          <div
            id="bolbox-simulator"
            role="dialog"
            aria-modal="false"
            aria-label="Payment simulator"
            className="toast-in fixed inset-y-0 right-0 z-modal flex w-full max-w-md flex-col border-l border-line bg-card shadow-toast wide:absolute wide:max-w-none"
          >
            <div className="flex min-h-14 items-center justify-between border-b border-line px-4">
              <p className="text-body-lg font-medium">Simulator</p>
              <button ref={sheetClose} type="button" onClick={closeSheet} aria-label="Simulator band karein" className={iconButton}>
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {children ?? <p className="text-body text-muted">Simulator yahan dikhega.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
