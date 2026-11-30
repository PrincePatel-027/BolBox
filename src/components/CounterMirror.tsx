import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import * as ledgerDb from '../data/ledgerDb';
import type { Lang, PaymentEvent, PspApp, ResolvedResult, VoiceState } from '../types';
import AlertBanner from './AlertBanner';
import {
  AppMark, GlobeIcon, HomeIcon, MoonIcon, MoreIcon, PaymentsIcon, SimulatorIcon,
  SpeakerOffIcon, SpeakerOnIcon, StatusMark, SunIcon,
} from './icons';
import LedgerList, { relativeTime, SIMULATOR_NOTE } from './LedgerList';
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

type Snapshot = {
  count: number;
  paise: number;
  perApp: Record<PspApp, number>;
  newest: PaymentEvent | null;
};

type Tab = 'home' | 'payments' | 'simulator' | 'more';
type Theme = 'light' | 'dark';

const TABS: { id: Tab; label: string; Icon: (p: { className?: string }) => ReactElement }[] = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'payments', label: 'Payments', Icon: PaymentsIcon },
  { id: 'simulator', label: 'Simulator', Icon: SimulatorIcon },
  { id: 'more', label: 'More', Icon: MoreIcon },
];

const iconButton = 'press inline-flex h-12 w-12 items-center justify-center rounded-full text-fg hover:bg-line/60';
const card = 'rounded-card border border-line bg-card shadow-card';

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

function Skeleton({ className }: { className: string }) {
  return <span className={`block rounded-full bg-line ${className}`} />;
}

function HomeTab({ snap, failed, now, todayStart }: {
  snap: Snapshot | null; failed: boolean; now: number; todayStart: number;
}) {
  if (failed) {
    return (
      <p role="alert" className="rounded-card border border-no/40 bg-card px-4 py-4 text-body text-no">
        Ledger padh nahi paaye. Page reload karke dekhiye.
      </p>
    );
  }
  const row = snap?.newest ?? null;
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Sabse naya payment" className={`${card} p-6`}>
        <div className="flex items-center justify-between gap-4">
          <p className="text-label font-medium text-muted">Sabse naya payment</p>
          {row && <StatusMark status={row.status} />}
        </div>
        {!snap && (
          <div aria-label="Ledger load ho raha hai" className="mt-4">
            <Skeleton className="h-12 w-44" />
            <Skeleton className="mt-4 h-4 w-56 max-w-full" />
          </div>
        )}
        {snap && !row && (
          <>
            <p className="mt-4 text-title font-medium text-fg">Abhi tak koi payment nahi aaya</p>
            <p className="mt-1 text-body text-muted">Naya payment aate hi yahan dikhega aur bola jayega.</p>
          </>
        )}
        {row && (
          <>
            <p className="mt-2 text-hero font-medium tracking-tight text-fg">{formatRupees(row.amount_paise)}</p>
            <div className="mt-4 flex items-center gap-3">
              <AppMark psp={row.psp_app} />
              <div className="min-w-0">
                <p className="truncate text-body-lg font-medium text-fg">{row.payer_name}</p>
                <p className="text-label text-muted">
                  {row.psp_app} · {relativeTime(row.timestamp_ist, now, todayStart)}
                </p>
              </div>
            </div>
            {row.status !== 'RECEIVED' && (
              <p className="mt-4 border-t border-line pt-4 text-label text-wait">{SIMULATOR_NOTE}</p>
            )}
          </>
        )}
      </section>

      <section aria-label="Aaj ka hisaab" className={card}>
        <div className="flex items-end justify-between gap-4 p-6 pb-4">
          <div>
            <p className="text-label font-medium text-muted">Aaj ka total</p>
            {snap ? (
              <p className="mt-1 text-figure font-medium tracking-tight text-fg">{formatRupees(snap.paise)}</p>
            ) : (
              <Skeleton className="mt-2 h-8 w-32" />
            )}
          </div>
          <p className="pb-1 text-body text-muted">{snap ? `${snap.count} payment` : ''}</p>
        </div>
        <ul className="grid grid-cols-4 border-t border-line">
          {PSP_APPS.map((p) => (
            <li key={p} className="flex flex-col items-center gap-2 px-1 py-4">
              <AppMark psp={p} size="sm" />
              <span className="text-caption text-muted">{p}</span>
              <span className="text-label font-medium text-fg">{snap ? formatRupees(snap.perApp[p]) : '…'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function SettingRow({ icon, label, value, onClick, pressed }: {
  icon: ReactNode; label: string; value: string; onClick: () => void; pressed?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={pressed}
        className="press flex min-h-14 w-full items-center gap-4 px-4 text-left hover:bg-line/40"
      >
        <span className="text-muted">{icon}</span>
        <span className="flex-1 text-body-lg text-fg">{label}</span>
        <span className="text-body text-muted">{value}</span>
      </button>
    </li>
  );
}

export default function CounterMirror({
  voiceState, transcript, muted, lang, highlightIds, banner,
  onToggleMute, onToggleLang, source = ledgerDb, children,
}: CounterMirrorProps) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<Tab>('home');
  const [theme, toggleTheme] = useTheme();

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const t = Date.now();
      const { start } = source.istDayBounds(t);
      const [all, rows, ...apps] = await Promise.all([
        source.summary(start, t),
        source.allRows(100),
        ...PSP_APPS.map((p) => source.summary(start, t, p)),
      ]);
      if (!alive) return;
      const perApp = {} as Record<PspApp, number>;
      PSP_APPS.forEach((p, i) => { perApp[p] = apps[i].paise; });
      const newest = rows.reduce<PaymentEvent | null>(
        (best, r) => (!best || r.timestamp_ist > best.timestamp_ist ? r : best), null);
      setSnap({ count: all.count, paise: all.paise, perApp, newest });
      setNow(t);
      setFailed(false);
    };
    refresh().catch(() => { if (alive) setFailed(true); });
    const unsubscribe = source.subscribe(() => { refresh().catch(() => { if (alive) setFailed(true); }); });
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => { alive = false; unsubscribe(); clearInterval(tick); };
  }, [source]);

  const todayStart = source.istDayBounds(now).start;
  const ThemeIcon = theme === 'dark' ? SunIcon : MoonIcon;

  const tabButton = (t: (typeof TABS)[number], layout: 'bar' | 'rail') => {
    const active = tab === t.id;
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => setTab(t.id)}
        aria-current={active ? 'page' : undefined}
        className={`press flex min-h-12 flex-col items-center justify-center gap-1 rounded-inner text-caption font-medium ${
          layout === 'rail' ? 'w-16 py-2' : 'flex-1 py-1'
        } ${active ? 'text-accent' : 'text-muted hover:text-fg'}`}
      >
        <span className={`inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ease-out ${active ? 'bg-accent/10' : ''}`}>
          <t.Icon />
        </span>
        {t.label}
      </button>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-bg text-fg lg:flex">
      <nav aria-label="Sections" className="sticky top-0 z-nav hidden h-[100dvh] w-20 shrink-0 flex-col items-center gap-2 border-r border-line bg-card py-4 lg:flex">
        <p className="mb-4 text-label font-semibold text-fg">BolBox</p>
        {TABS.map((t) => tabButton(t, 'rail'))}
      </nav>

      <div className="flex min-h-[100dvh] min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-header flex h-14 items-center justify-between gap-2 border-b border-line bg-bg px-4">
          <p className="text-title font-semibold tracking-tight lg:invisible">BolBox</p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? 'Muted. Unmute' : 'Sound on. Mute'}
              className={`${iconButton} ${muted ? 'text-wait' : ''}`}
            >
              {muted ? <SpeakerOffIcon /> : <SpeakerOnIcon />}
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

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-40 pt-4 lg:pb-12">
          {tab !== 'simulator' && tab !== 'more' && (
            <div className="mb-4">
              <StatePill voiceState={voiceState} transcript={transcript} />
            </div>
          )}

          <div hidden={tab !== 'home'}>
            <HomeTab snap={snap} failed={failed} now={now} todayStart={todayStart} />
          </div>

          <div hidden={tab !== 'payments'}>
            <LedgerList highlightIds={highlightIds} source={source} />
          </div>

          <div hidden={tab !== 'simulator'}>
            {children ?? (
              <p className={`${card} px-4 py-8 text-center text-body text-muted`}>Simulator yahan dikhega.</p>
            )}
          </div>

          <div hidden={tab !== 'more'}>
            <ul className={`${card} divide-y divide-line overflow-hidden`}>
              <SettingRow icon={<GlobeIcon />} label="Language" value={lang === 'hi' ? 'हिंदी' : 'English'} onClick={onToggleLang} />
              <SettingRow
                icon={muted ? <SpeakerOffIcon /> : <SpeakerOnIcon />}
                label="Sound"
                value={muted ? 'Muted' : 'On'}
                onClick={onToggleMute}
                pressed={muted}
              />
              <SettingRow icon={<ThemeIcon />} label="Theme" value={theme === 'dark' ? 'Dark' : 'Light'} onClick={toggleTheme} />
            </ul>
            <p className="mt-4 px-2 text-label text-muted">
              Is build mein payment simulator se aate hain. BolBox sirf aaye hue payment padhta hai, paisa bhejta nahi.
            </p>
          </div>
        </main>

        <nav
          aria-label="Sections"
          className="sticky bottom-0 z-nav flex h-[calc(4rem+env(safe-area-inset-bottom))] items-start border-t border-line bg-card px-2 pb-[env(safe-area-inset-bottom)] pt-2 lg:hidden"
        >
          {TABS.map((t) => tabButton(t, 'bar'))}
        </nav>
      </div>

      <AlertBanner result={banner} />
    </div>
  );
}
