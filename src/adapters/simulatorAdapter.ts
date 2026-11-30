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

export const simulatorAdapter: SimulatorAdapter = {
  sourceTrust: 'SIMULATED',
  start(onEvent: (e: PaymentEvent) => void): void {
    throw new Error('TODO T2');
  },
  stop(): void {
    throw new Error('TODO T2');
  },
  standardCredit(): void {
    throw new Error('TODO T2');
  },
  rush(): void {
    throw new Error('TODO T2');
  },
  fakeScreenshot(): void {
    throw new Error('TODO T2');
  },
  onScreenshot(cb: () => void): () => void {
    throw new Error('TODO T2');
  },
  pending(): void {
    throw new Error('TODO T2');
  },
  custom(form: CustomPaymentForm): void {
    throw new Error('TODO T2');
  },
};
