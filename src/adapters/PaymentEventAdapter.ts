import type { PaymentEvent, SourceTrust } from '../types';

export interface PaymentEventAdapter {
  start(onEvent: (e: PaymentEvent) => void): void;
  stop(): void;
  readonly sourceTrust: SourceTrust;
}
