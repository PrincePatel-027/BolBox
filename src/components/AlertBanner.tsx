import { useEffect, useState } from 'react';
import type { PaymentEvent, ResolvedResult, TimeWindow } from '../types';
import { formatRupees } from './CounterMirror';
import { CrossIcon, ClockIcon, TickIcon } from './icons';
import { relativeTime, SIMULATOR_NOTE } from './LedgerList';

export type AlertBannerProps = {
  result: ResolvedResult | null;
};

const DISMISS_MS = 8000;
const DAY = 24 * 60 * 60_000;
const IST_OFFSET = 330 * 60_000;

type Alert =
  | { kind: 'not_found'; paise: number; window: TimeWindow }
  | { kind: 'simulated'; row: PaymentEvent }
  | { kind: 'received'; rows: PaymentEvent[] };

function toAlert(result: ResolvedResult | null): Alert | null {
  if (!result) return null;
  if (result.kind === 'AMOUNT_NOT_FOUND') return { kind: 'not_found', paise: result.paise, window: result.window };
  if (result.kind === 'AMOUNT_FOUND' && result.rows.length > 0) {
    const row = result.rows[0];
    if (row.status !== 'RECEIVED') return { kind: 'simulated', row };
    return { kind: 'received', rows: result.rows.filter((r) => r.status === 'RECEIVED') };
  }
  return null;
}

function istDayStart(ms: number): number {
  return Math.floor((ms + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
}

function istTime(ms: number): string {
  const time = new Date(ms).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  return ms < istDayStart(Date.now()) ? `kal ${time}` : time;
}

// Rendered inside CounterMirror's newest-payment box (position: relative). It overlays that
// box and may extend below it, so showing or clearing it never moves the page.
export default function AlertBanner({ result }: AlertBannerProps) {
  const [alert, setAlert] = useState<Alert | null>(null);

  useEffect(() => {
    const next = toAlert(result);
    setAlert(next);
    if (!next) return;
    const t = setTimeout(() => setAlert(null), DISMISS_MS);
    return () => clearTimeout(t);
  }, [result]);

  const now = Date.now();

  return (
    <div aria-live="assertive" className="pointer-events-none absolute inset-x-0 top-0 z-banner flex min-h-full flex-col">
      {alert?.kind === 'not_found' && (
        <div role="alert" className="pointer-events-auto flex-1 rounded-xl bg-no px-4 py-3 text-surface">
          <p className="flex items-start gap-2 text-xl font-extrabold uppercase leading-tight">
            <CrossIcon className="mt-0.5 h-6 w-6 shrink-0" />
            NOT RECEIVED — DO NOT RELEASE GOODS
          </p>
          <p className="num-tag mt-2 text-6xl">{formatRupees(alert.paise)}</p>
          <p className="mt-1 text-base font-medium">
            {istTime(alert.window.fromMs)} – {istTime(alert.window.toMs)} IST
          </p>
        </div>
      )}
      {alert?.kind === 'simulated' && (
        <div role="alert" className="pointer-events-auto flex-1 rounded-xl bg-wait-strong px-4 py-3 text-ink">
          <p className="flex items-start gap-2 text-xl font-extrabold uppercase leading-tight">
            {alert.row.status === 'FAILED'
              ? <CrossIcon className="mt-0.5 h-6 w-6 shrink-0" />
              : <ClockIcon className="mt-0.5 h-6 w-6 shrink-0" />}
            {alert.row.status}: not credited. Hold the goods.
          </p>
          <p className="num-tag mt-2 text-6xl">{formatRupees(alert.row.amount_paise)}</p>
          <p className="mt-1 text-base font-semibold">{alert.row.psp_app} · {alert.row.payer_name}</p>
          <p className="mt-1 text-base font-semibold">{SIMULATOR_NOTE}</p>
        </div>
      )}
      {alert?.kind === 'received' && (
        <div role="status" className="pointer-events-auto flex-1 rounded-xl bg-got px-4 py-3 text-surface">
          <p className="flex items-center gap-2 text-2xl font-extrabold uppercase leading-tight">
            <TickIcon className="h-7 w-7 shrink-0" />
            AAYA
            {alert.rows.length > 1 && <span className="text-lg font-bold normal-case">· {alert.rows.length} payment mile</span>}
          </p>
          <p className="num-tag mt-2 text-6xl">{formatRupees(alert.rows[0].amount_paise)}</p>
          <p className="mt-1 text-base font-semibold">
            {alert.rows[0].psp_app} · {alert.rows[0].payer_name} · {relativeTime(alert.rows[0].timestamp_ist, now, istDayStart(now))}
          </p>
        </div>
      )}
    </div>
  );
}
