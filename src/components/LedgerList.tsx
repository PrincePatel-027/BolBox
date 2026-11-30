import { useEffect, useState } from 'react';
import * as ledgerDb from '../data/ledgerDb';
import type { PaymentEvent, PspApp, TxnStatus } from '../types';
import { formatRupees, type LedgerSource } from './CounterMirror';

// AGENTS.md §7, verbatim.
export const SIMULATOR_NOTE = 'Simulator only — needs bank/PSP webhook, post-hackathon.';

const MIN = 60_000;
const HOUR = 60 * MIN;
const PULSE_MS = 2000;

export type LedgerListProps = {
  highlightIds: string[];
  source?: LedgerSource;
};

const APP_BADGE: Record<PspApp, string> = {
  PhonePe: 'bg-violet-100 text-violet-900',
  GPay: 'bg-blue-100 text-blue-900',
  Paytm: 'bg-sky-100 text-sky-900',
  BHIM: 'bg-orange-100 text-orange-900',
};

const STATUS_BADGE: Record<TxnStatus, string> = {
  RECEIVED: 'bg-emerald-100 text-emerald-900',
  PENDING: 'bg-amber-200 text-amber-950',
  FAILED: 'bg-red-200 text-red-950',
};

function istClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function relativeTime(ts: number, now: number, todayStart: number): string {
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
    <li
      className={`rounded-xl border px-3 py-3 ${
        simulated ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white'
      } ${pulsing ? 'ring-4 ring-emerald-500 motion-safe:animate-pulse' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-3xl font-bold tabular-nums leading-none">{formatRupees(row.amount_paise)}</p>
          <p className="mt-1 truncate text-base font-medium">{row.payer_name}</p>
          <p className="truncate text-xs text-slate-600">{row.payer_vpa_masked}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-right">
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${APP_BADGE[row.psp_app]}`}>{row.psp_app}</span>
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_BADGE[row.status]}`}>{row.status}</span>
          <span className="text-sm text-slate-700">{relativeTime(row.timestamp_ist, now, todayStart)}</span>
          <span className="text-xs tabular-nums text-slate-600">UTR {row.utr ? `••${row.utr.slice(-4)}` : '—'}</span>
        </div>
      </div>
      {simulated && <p className="mt-2 text-sm font-semibold text-amber-950">{SIMULATOR_NOTE}</p>}
    </li>
  );
}

export default function LedgerList({ highlightIds, source = ledgerDb }: LedgerListProps) {
  const [rows, setRows] = useState<PaymentEvent[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [pulsing, setPulsing] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      source.allRows(100).then((r) => {
        if (!alive) return;
        setRows([...r].sort((a, b) => b.timestamp_ist - a.timestamp_ist));
        setNow(Date.now());
      }).catch(() => {});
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

  const { start: todayStart } = source.istDayBounds(now);
  const today = rows.filter((r) => r.timestamp_ist >= todayStart);
  const earlier = rows.filter((r) => r.timestamp_ist < todayStart);

  if (rows.length === 0) {
    return <p className="rounded-xl bg-white p-4 text-base text-slate-700">Abhi tak koi payment nahi.</p>;
  }

  const group = (title: string, list: PaymentEvent[]) => list.length > 0 && (
    <div>
      <h2 className="mb-2 mt-4 text-sm font-bold uppercase tracking-wide text-slate-600">
        {title} · {list.length}
      </h2>
      <ul className="flex flex-col gap-2">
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
