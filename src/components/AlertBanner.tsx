import { useEffect, useState } from 'react';
import type { PaymentEvent, ResolvedResult, TimeWindow } from '../types';
import { formatRupees } from './CounterMirror';
import { SIMULATOR_NOTE } from './LedgerList';

export type AlertBannerProps = {
  result: ResolvedResult | null;
};

const DISMISS_MS = 8000;
const DAY = 24 * 60 * 60_000;
const IST_OFFSET = 330 * 60_000;

type Alert =
  | { kind: 'not_found'; paise: number; window: TimeWindow }
  | { kind: 'simulated'; row: PaymentEvent };

function toAlert(result: ResolvedResult | null): Alert | null {
  if (!result) return null;
  if (result.kind === 'AMOUNT_NOT_FOUND') return { kind: 'not_found', paise: result.paise, window: result.window };
  if (result.kind === 'AMOUNT_FOUND') {
    const row = result.rows[0];
    if (row && row.status !== 'RECEIVED') return { kind: 'simulated', row };
  }
  return null;
}

function istTime(ms: number): string {
  const time = new Date(ms).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const todayStart = Math.floor((Date.now() + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
  return ms < todayStart ? `kal ${time}` : time;
}

export default function AlertBanner({ result }: AlertBannerProps) {
  const [alert, setAlert] = useState<Alert | null>(null);

  useEffect(() => {
    const next = toAlert(result);
    setAlert(next);
    if (!next) return;
    const t = setTimeout(() => setAlert(null), DISMISS_MS);
    return () => clearTimeout(t);
  }, [result]);

  return (
    <div aria-live="assertive" className="sticky top-0 z-40">
      {alert?.kind === 'not_found' && (
        <div className="bg-red-700 px-4 py-4 text-white" role="alert">
          <p className="text-xl font-extrabold uppercase leading-tight tracking-wide">
            NOT RECEIVED — DO NOT RELEASE GOODS
          </p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{formatRupees(alert.paise)}</p>
          <p className="text-base font-medium text-red-100">
            {istTime(alert.window.fromMs)} – {istTime(alert.window.toMs)} IST
          </p>
        </div>
      )}
      {alert?.kind === 'simulated' && (
        <div className="bg-amber-400 px-4 py-4 text-slate-950" role="alert">
          <p className="text-xl font-extrabold uppercase leading-tight tracking-wide">
            {alert.row.status} — NOT CREDITED, HOLD THE GOODS
          </p>
          <p className="mt-1 text-3xl font-bold tabular-nums">
            {formatRupees(alert.row.amount_paise)} · {alert.row.psp_app}
          </p>
          <p className="text-base font-semibold">{SIMULATOR_NOTE}</p>
        </div>
      )}
    </div>
  );
}
