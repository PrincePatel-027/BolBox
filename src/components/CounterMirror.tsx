import { useEffect, useState, type ReactNode } from 'react';
import * as ledgerDb from '../data/ledgerDb';
import type { Lang, PaymentEvent, PspApp, ResolvedResult, VoiceState } from '../types';
import AlertBanner from './AlertBanner';
import { SpeakerOffIcon, SpeakerOnIcon, StatusMark } from './icons';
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

const toggle = 'press inline-flex min-h-12 items-center gap-2 rounded-lg border-2 border-ink px-3 text-base font-semibold';

function NewestPayment({ snap, failed, now, todayStart }: {
  snap: Snapshot | null; failed: boolean; now: number; todayStart: number;
}) {
  if (failed) {
    return <p className="text-lg font-semibold text-no">Ledger padh nahi paaye. Page reload karke dekhiye.</p>;
  }
  if (!snap) {
    return (
      <div aria-label="Ledger load ho raha hai">
        <div className="h-4 w-24 rounded bg-line" />
        <div className="mt-3 h-14 w-48 rounded bg-line" />
        <div className="mt-3 h-5 w-64 max-w-full rounded bg-line" />
      </div>
    );
  }
  const row = snap.newest;
  if (!row) {
    return (
      <>
        <p className="text-base font-semibold text-ink-soft">Sabse naya payment</p>
        <p className="mt-2 text-2xl font-bold">Abhi tak koi payment nahi aaya.</p>
      </>
    );
  }
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-base font-semibold text-ink-soft">Sabse naya payment</p>
        <StatusMark status={row.status} />
      </div>
      <p className="num-tag mt-1 text-7xl">{formatRupees(row.amount_paise)}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-lg">
        <span className="rounded border border-ink px-1.5 text-base font-semibold">{row.psp_app}</span>
        <span className="font-semibold">{row.payer_name}</span>
        <span className="text-ink-soft">{relativeTime(row.timestamp_ist, now, todayStart)}</span>
      </p>
      {row.status !== 'RECEIVED' && <p className="mt-1 text-sm font-semibold text-wait">{SIMULATOR_NOTE}</p>}
    </>
  );
}

export default function CounterMirror({
  voiceState, transcript, muted, lang, highlightIds, banner,
  onToggleMute, onToggleLang, source = ledgerDb, children,
}: CounterMirrorProps) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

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

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <div className="mx-auto max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8 lg:px-6">
        <main className="min-w-0 pb-28 lg:pb-8">
          <header className="flex items-center justify-between gap-3 px-4 pt-3">
            <p className="num-tag text-3xl">BolBox</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onToggleLang}
                className={toggle}
                aria-label={lang === 'hi' ? 'Language: Hindi. Switch to English' : 'Language: English. Switch to Hindi'}
              >
                {lang === 'hi' ? 'हिंदी' : 'English'}
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={muted}
                className={`${toggle} ${muted ? 'bg-wait-strong' : ''}`}
              >
                {muted ? <SpeakerOffIcon /> : <SpeakerOnIcon />}
                {muted ? 'Muted' : 'Sound on'}
              </button>
            </div>
          </header>

          <section aria-label="Sabse naya payment" className="relative mx-4 mt-3 min-h-[11rem]">
            <div className="h-full min-h-[11rem] rounded-xl bg-surface px-4 py-3">
              <NewestPayment snap={snap} failed={failed} now={now} todayStart={todayStart} />
            </div>
            <AlertBanner result={banner} />
          </section>

          <section aria-label="Aaj ka hisaab" className="mx-4 mt-4 border-y border-line py-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-base font-semibold text-ink-soft">Aaj ka total</p>
              <p className="text-base text-ink-soft">{snap ? `${snap.count} payment` : ''}</p>
            </div>
            <p className="num-tag mt-1 text-5xl">{snap ? formatRupees(snap.paise) : <span className="inline-block h-10 w-36 rounded bg-line align-middle" />}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
              {PSP_APPS.map((p) => (
                <div key={p} className="flex items-baseline justify-between gap-2 border-t border-line pt-1">
                  <dt className="text-sm font-semibold text-ink-soft">{p}</dt>
                  <dd className="text-base font-bold tabular-nums">{snap ? formatRupees(snap.perApp[p]) : '…'}</dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="px-4 py-2">
            <StatePill voiceState={voiceState} transcript={transcript} />
          </div>

          <section aria-label="Ledger" className="px-4">
            <LedgerList highlightIds={highlightIds} source={source} />
          </section>
        </main>

        {children && <aside className="px-4 pb-28 lg:px-0 lg:pb-8 lg:pt-3">{children}</aside>}
      </div>
    </div>
  );
}
