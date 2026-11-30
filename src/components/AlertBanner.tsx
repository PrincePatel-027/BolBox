import { useEffect, useState, type ReactNode } from 'react';
import type { PaymentEvent, ResolvedResult, TimeWindow } from '../types';
import { formatRupees } from './CounterMirror';
import { AppMark, CloseIcon, ClockIcon, CrossIcon, TickIcon } from './icons';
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

function Chip({ tone, children }: { tone: 'no' | 'wait' | 'ok'; children: ReactNode }) {
  const cls = { no: 'bg-no/10 text-no', wait: 'bg-wait/10 text-wait', ok: 'bg-ok/10 text-ok' }[tone];
  return <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${cls}`}>{children}</span>;
}

// A toast card that slides down from the top of the viewport. It overlays the page,
// so showing or clearing it never moves anything.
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
  const close = (
    <button
      type="button"
      onClick={() => setAlert(null)}
      aria-label="Band karein"
      className="press -mr-2 -mt-1 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line/60"
    >
      <CloseIcon className="h-5 w-5" />
    </button>
  );

  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 top-0 z-toast flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+8px)]"
    >
      {alert?.kind === 'not_found' && (
        <div role="alert" className="toast-in pointer-events-auto w-full max-w-md rounded-card border-2 border-no bg-raised p-4 shadow-toast">
          <div className="rounded-inner bg-no/10 p-4">
            <div className="flex items-start gap-3">
              <Chip tone="no"><CrossIcon /></Chip>
              <p className="flex-1 pt-1.5 text-title font-semibold text-no">NOT RECEIVED — DO NOT RELEASE GOODS</p>
              {close}
            </div>
            <p className="mt-4 text-hero font-medium text-fg">{formatRupees(alert.paise)}</p>
            <p className="mt-1 text-body text-muted">
              {istTime(alert.window.fromMs)} – {istTime(alert.window.toMs)} IST
            </p>
          </div>
        </div>
      )}

      {alert?.kind === 'simulated' && (
        <div role="alert" className="toast-in pointer-events-auto w-full max-w-md rounded-card border border-wait/50 bg-raised p-4 shadow-toast">
          <div className="flex items-start gap-3">
            <Chip tone="wait">{alert.row.status === 'FAILED' ? <CrossIcon /> : <ClockIcon />}</Chip>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-body-lg font-semibold text-wait">{alert.row.status}: not credited</p>
              <p className="text-body text-muted">Hold the goods.</p>
            </div>
            {close}
          </div>
          <p className="mt-4 text-figure font-medium text-fg">{formatRupees(alert.row.amount_paise)}</p>
          <p className="mt-1 flex items-center gap-2 text-body text-muted">
            <AppMark psp={alert.row.psp_app} size="sm" />
            {alert.row.payer_name}
          </p>
          <p className="mt-3 border-t border-line pt-3 text-label text-wait">{SIMULATOR_NOTE}</p>
        </div>
      )}

      {alert?.kind === 'received' && (
        <div role="status" className="toast-in pointer-events-auto w-full max-w-md rounded-card border border-line bg-raised p-4 shadow-toast">
          <div className="flex items-start gap-3">
            <Chip tone="ok"><TickIcon /></Chip>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-body-lg font-semibold text-ok">AAYA</p>
              {alert.rows.length > 1 && <p className="text-body text-muted">{alert.rows.length} payment mile</p>}
            </div>
            {close}
          </div>
          <p className="mt-4 text-figure font-medium text-fg">{formatRupees(alert.rows[0].amount_paise)}</p>
          <p className="mt-1 flex items-center gap-2 text-body text-muted">
            <AppMark psp={alert.rows[0].psp_app} size="sm" />
            {alert.rows[0].payer_name} · {relativeTime(alert.rows[0].timestamp_ist, now, istDayStart(now))}
          </p>
        </div>
      )}
    </div>
  );
}
