import type { PaymentEvent, Preferences, PspApp, QueryLog } from '../types';

export function istDayBounds(nowMs: number): { start: number; end: number } {
  throw new Error('TODO T1');
}

export async function addEvent(e: PaymentEvent): Promise<'inserted' | 'duplicate'> {
  throw new Error('TODO T1');
}

export async function findByAmount(paise: number, from: number, to: number): Promise<PaymentEvent[]> {
  throw new Error('TODO T1');
}

export async function findByPayer(name: string): Promise<PaymentEvent[]> {
  throw new Error('TODO T1');
}

export async function lastReceived(): Promise<PaymentEvent | undefined> {
  throw new Error('TODO T1');
}

export async function summary(from: number, to: number, psp?: PspApp): Promise<{ count: number; paise: number }> {
  throw new Error('TODO T1');
}

export async function allRows(limit: number): Promise<PaymentEvent[]> {
  throw new Error('TODO T1');
}

export async function resetToSeed(): Promise<void> {
  throw new Error('TODO T1');
}

export async function markAnnounced(event_id: string, at: number): Promise<void> {
  throw new Error('TODO T1');
}

export async function logQuery(q: QueryLog): Promise<void> {
  throw new Error('TODO T1');
}

export async function getPrefs(): Promise<Preferences> {
  throw new Error('TODO T1');
}

export async function setPrefs(p: Partial<Preferences>): Promise<void> {
  throw new Error('TODO T1');
}

export async function payerNames(): Promise<string[]> {
  throw new Error('TODO T1');
}

export async function seedIfEmpty(nowMs?: number): Promise<void> {
  throw new Error('TODO T1');
}

export function subscribe(cb: () => void): () => void {
  throw new Error('TODO T1');
}
