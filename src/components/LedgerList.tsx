import { useEffect, useState } from 'react';
import * as ledgerDb from '../data/ledgerDb';
import type { PaymentEvent } from '../types';
import { formatRupees, type LedgerSource } from './CounterMirror';
import { StatusMark } from './icons';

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

function LedgerRow({ row, now, todayStart, pulsing }: {
  row: PaymentEvent; now: number; todayStart: number; pulsing: boolean;
}) {
  const simulated = row.status !== 'RECEIVED';
  return (
    <li className={`relative px-3 py-3 ${simulated ? 'bg-wait-tint' : ''} ${pulsing ? 'row-pulse' : ''}`}>
      {pulsing && <span aria-hidden="true" className="row-flash pointer-events-none absolute inset-0" />}
      <div className="relative flex items-start justify-between gap-3">
        <p className="num-tag text-[2.5rem]">{formatRupees(row.amount_paise)}</p>
        <StatusMark status={row.status} />
      </div>
      <p className="relative mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-ink-soft">
        <span className="rounded border border-ink px-1.5 text-sm font-semibold text-ink">{row.psp_app}</span>
        <span className="font-semibold text-ink">{row.payer_name}</span>
        <span>{relativeTime(row.timestamp_ist, now, todayStart)}</span>
      </p>
      <p className="relative mt-0.5 text-sm tabular-nums text-ink-mute">
        UTR {row.utr ? row.utr.slice(-4) : 'nahi'} · {row.payer_vpa_masked}
      </p>
      {simulated && <p className="relative mt-2 text-sm font-semibold text-wait">{SIMULATOR_NOTE}</p>}
    </li>
  );
}

function SkeletonRows() {
  return (
    <ul aria-label="Ledger load ho raha hai" className="divide-y divide-line border-y border-line">
      {[0, 1, 2].map((i) => (
        <li key={i} className="px-3 py-3">
          <div className="h-9 w-32 rounded bg-line" />
          <div className="mt-2 h-4 w-56 max-w-full rounded bg-line" />
        </li>
      ))}
    </ul>
  );
}

export default function LedgerList({ highlightIds, source = ledgerDb }: LedgerListProps) {
  const [rows, setRows] = useState<PaymentEvent[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [now, setNow] = useState(() => Date.now());
  const [pulsing, setPulsing] = useState<string[]>([]);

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
    setPulsing(highlightIds);
    const t = setTimeout(() => setPulsing([]), PULSE_MS);
    return () => clearTimeout(t);
  }, [highlightIds]);

  if (status === 'loading') return <SkeletonRows />;
  if (status === 'error') {
    return (
      <p role="alert" className="rounded-md bg-no-tint px-3 py-3 text-base font-semibold text-no">
        Ledger padh nahi paaye. Page reload karke dekhiye.
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="px-3 py-6 text-base text-ink-soft">
        Abhi tak koi payment nahi. Naya payment aate hi yahan dikhega aur bola jayega.
      </p>
    );
  }

  const { start: todayStart } = source.istDayBounds(now);
  const today = rows.filter((r) => r.timestamp_ist >= todayStart);
  const earlier = rows.filter((r) => r.timestamp_ist < todayStart);

  const group = (title: string, list: PaymentEvent[]) => list.length > 0 && (
    <div>
      <h2 className="mb-1 mt-5 text-base font-semibold text-ink-soft">{title} · {list.length}</h2>
      <ul className="divide-y divide-line border-y border-line">
        {list.map((r) => (
          <LedgerRow key={r.event_id} row={r} now={now} todayStart={todayStart} pulsing={pulsing.includes(r.event_id)} />
        ))}
      </ul>
    </div>
  );

  return (
    <div>
      {group('Aaj', today)}
      {group('Pehle', earlier)}
    </div>
  );
}
