import type { PaymentEvent, PspApp, TxnStatus } from '../types';
import type { PaymentEventAdapter } from './PaymentEventAdapter';

export type CustomPaymentForm = {
  rupees: number;
  payer_name: string;
  psp_app: PspApp;
  status: TxnStatus;
};

export interface SimulatorAdapter extends PaymentEventAdapter {
  readonly sourceTrust: 'SIMULATED';
  standardCredit(): void;
  rush(): void;
  fakeScreenshot(): void;
  onScreenshot(cb: () => void): () => void;
  pending(): void;
  custom(form: CustomPaymentForm): void;
}

const RUSH_GAP_MS = 2500;

const VPA_HANDLE: Record<PspApp, string> = {
  GPay: 'okaxis',
  PhonePe: 'ybl',
  Paytm: 'paytm',
  BHIM: 'upi',
};

let onEventCb: ((e: PaymentEvent) => void) | null = null;
let timers: ReturnType<typeof setTimeout>[] = [];
const screenshotListeners = new Set<() => void>();

function randomUtr(): string {
  const digits = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(digits, (d) => String(d % 10)).join('');
}

function makeEvent(rupees: number, payer: string, psp: PspApp, status: TxnStatus): PaymentEvent {
  const first = payer.trim().split(/\s+/)[0].toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || 'payer';
  return {
    event_id: crypto.randomUUID(),
    // No credit means no bank reference (ARCHITECTURE §3).
    utr: status === 'RECEIVED' ? randomUtr() : null,
    amount_paise: Math.round(rupees * 100),
    payer_name: payer.trim(),
    payer_vpa_masked: `${first}***@${VPA_HANDLE[psp]}`,
    psp_app: psp,
    status,
    source_trust: 'SIMULATED',
    timestamp_ist: Date.now(),
    announced_at: null,
  };
}

function emit(e: PaymentEvent): void {
  if (!onEventCb) {
    console.warn('simulatorAdapter: not started, event dropped', e.event_id);
    return;
  }
  onEventCb(e);
}

export const simulatorAdapter: SimulatorAdapter = {
  sourceTrust: 'SIMULATED',
  start(onEvent: (e: PaymentEvent) => void): void {
    onEventCb = onEvent;
  },
  stop(): void {
    onEventCb = null;
    timers.forEach(clearTimeout);
    timers = [];
  },
  // Scenario 1.
  standardCredit(): void {
    emit(makeEvent(180, 'Suresh Kumar', 'GPay', 'RECEIVED'));
  },
  // Scenario 2: none of these amounts is in the seed (ARCHITECTURE §6).
  rush(): void {
    const rush: [number, string, PspApp][] = [
      [45, 'Ajay Singh', 'PhonePe'],
      [275, 'Pooja Sharma', 'GPay'],
      [95, 'Karan Malhotra', 'Paytm'],
    ];
    rush.forEach(([rupees, payer, psp], i) => {
      const t = setTimeout(() => {
        timers = timers.filter((x) => x !== t);
        emit(makeEvent(rupees, payer, psp, 'RECEIVED'));
      }, i * RUSH_GAP_MS);
      timers.push(t);
    });
  },
  // Scenario 3: raises the UI flag only. Emits no event and writes nothing.
  fakeScreenshot(): void {
    for (const cb of [...screenshotListeners]) cb();
  },
  onScreenshot(cb: () => void): () => void {
    screenshotListeners.add(cb);
    return () => {
      screenshotListeners.delete(cb);
    };
  },
  // Scenario 4 (P1): simulator-only PENDING row.
  pending(): void {
    emit(makeEvent(450, 'Neha Joshi', 'PhonePe', 'PENDING'));
  },
  // Scenario 5 (P1).
  custom(form: CustomPaymentForm): void {
    if (!Number.isFinite(form.rupees) || form.rupees <= 0) throw new Error('Amount must be more than 0 rupees');
    if (!form.payer_name.trim()) throw new Error('Payer name is required');
    emit(makeEvent(form.rupees, form.payer_name, form.psp_app, form.status));
  },
};
