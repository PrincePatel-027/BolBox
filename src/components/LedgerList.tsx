import { useEffect, useState } from 'react';
import * as ledgerDb from '../data/ledgerDb';
import type { PaymentEvent } from '../types';
import { formatRupees, type LedgerSource } from './CounterMirror';
import { AppMark, StatusMark } from './icons';

// AGENTS.md §7, verbatim.
export const SIMULATOR_NOTE = 'Simulator only — needs bank/PSP webhook, post-hackathon.';

const MIN = 60_000;
const HOUR = 60 * MIN;
const PULSE_MS = 2000;

export type LedgerListProps = {
  highlightIds: string[];
  source?: LedgerSource;
};

function istClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

export function relativeTime(ts: number, now: number, todayStart: number): string {
  if (ts < todayStart) return `kal ${istClock(ts)}`;
  const mins = Math.floor((now - ts) / MIN);
  if (mins < 1) return 'abhi';
  if (mins < 60) return `${mins} minute pehle`;
  return `${Math.floor((now - ts) / HOUR)} ghante pehle`;
}

function LedgerRow({ row, now, todayStart, glowing }: {
  row: PaymentEvent; now: number; todayStart: number; glowing: boolean;
}) {
  const simulated = row.status !== 'RECEIVED';
  return (
    <li className={`row-in row-glow-base flex min-h-[72px] items-center gap-4 px-4 py-3 ${glowing ? 'row-glow' : ''}`}>
      <AppMark psp={row.psp_app} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body-lg font-medium text-fg">{row.payer_name}</p>
        <p className="truncate text-label text-muted">
          {relativeTime(row.timestamp_ist, now, todayStart)} · UTR {row.utr ? row.utr.slice(-4) : 'nahi'}
        </p>
        {simulated && <p className="mt-1 text-caption text-wait">{SIMULATOR_NOTE}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <p className="text-body-lg font-medium text-fg">{formatRupees(row.amount_paise)}</p>
        <StatusMark status={row.status} />
      </div>
    </li>
  );
}

function SkeletonRows() {
  return (
    <ul aria-label="Ledger load ho raha hai" className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex min-h-[72px] items-center gap-4 px-4 py-3">
          <span className="h-10 w-10 rounded-full bg-line" />
          <span className="flex-1">
            <span className="block h-4 w-32 rounded-full bg-line" />
            <span className="mt-2 block h-3 w-24 rounded-full bg-line" />
          </span>
          <span className="h-4 w-16 rounded-full bg-line" />
        </li>
      ))}
    </ul>
  );
}

export default function LedgerList({ highlightIds, source = ledgerDb }: LedgerListProps) {
  const [rows, setRows] = useState<PaymentEvent[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [now, setNow] = useState(() => Date.now());
  const [glowing, setGlowing] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      source.allRows(100).then((r) => {
        if (!alive) return;
        setRows([...r].sort((a, b) => b.timestamp_ist - a.timestamp_ist));
        setNow(Date.now());
        setStatus('ready');
      }).catch(() => { if (alive) setStatus('error'); });
    };
    refresh();
    const unsubscribe = source.subscribe(refresh);
    return () => { alive = false; unsubscribe(); };
  }, [source]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (highlightIds.length === 0) return;
    setGlowing(highlightIds);
    const t = setTimeout(() => setGlowing([]), PULSE_MS);
    return () => clearTimeout(t);
  }, [highlightIds]);

  if (status === 'loading') return <SkeletonRows />;
  if (status === 'error') {
    return (
      <p role="alert" className="rounded-card border border-no/40 bg-card px-4 py-4 text-body text-no">
        Ledger padh nahi paaye. Page reload karke dekhiye.
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="rounded-card border border-line bg-card px-4 py-8 text-center">
        <p className="text-body-lg font-medium text-fg">Abhi tak koi payment nahi</p>
        <p className="mt-1 text-body text-muted">Naya payment aate hi yahan dikhega aur bola jayega.</p>
      </div>
    );
  }

  const { start: todayStart } = source.istDayBounds(now);
  const today = rows.filter((r) => r.timestamp_ist >= todayStart);
  const earlier = rows.filter((r) => r.timestamp_ist < todayStart);

  const section = (title: string, list: PaymentEvent[]) => list.length > 0 && (
    <section aria-label={title}>
      <h2 className="sticky top-14 z-sticky bg-bg py-2 text-label font-medium text-muted">
        {title} · {list.length}
      </h2>
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card shadow-card">
        {list.map((r) => (
          <LedgerRow key={r.event_id} row={r} now={now} todayStart={todayStart} glowing={glowing.includes(r.event_id)} />
        ))}
      </ul>
    </section>
  );

  return (
    <div className="flex flex-col gap-4">
      {section('Aaj', today)}
      {section('Pehle', earlier)}
    </div>
  );
}
