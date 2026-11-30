import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentEvent } from '../types';
import {
  addEvent,
  allRows,
  findByPayer,
  istDayBounds,
  resetToSeed,
  subscribe,
  summary,
} from './ledgerDb';
import { buildSeed } from './seedKirana';

const MIN = 60_000;
// 14:00 IST on 30 Nov 2026 = 08:30 UTC.
const AT_1400_IST = Date.UTC(2026, 10, 30, 8, 30);
const AT_2358_IST = Date.UTC(2026, 10, 30, 18, 28);
const AT_0600_IST = Date.UTC(2026, 10, 30, 0, 30);
const MIDNIGHT_IST = Date.UTC(2026, 10, 29, 18, 30); // 00:00 IST, 30 Nov

function event(over: Partial<PaymentEvent>): PaymentEvent {
  return {
    event_id: 'test-1',
    utr: null,
    amount_paise: 45000,
    payer_name: 'Test Payer',
    payer_vpa_masked: 'test***@ybl',
    psp_app: 'PhonePe',
    status: 'RECEIVED',
    source_trust: 'SIMULATED',
    timestamp_ist: Date.now(),
    announced_at: null,
    ...over,
  };
}

describe('ledgerDb (T1, clock frozen at 14:00 IST)', () => {
  beforeEach(async () => {
    // Only Date is faked: fake-indexeddb schedules its own work on real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AT_1400_IST);
    await resetToSeed();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('addEvent rejects a duplicate event_id', async () => {
    const e = event({ event_id: 'dup-1' });
    expect(await addEvent(e)).toBe('inserted');
    expect(await addEvent({ ...e, amount_paise: 99900 })).toBe('duplicate');
    const rows = (await allRows(100)).filter((r) => r.event_id === 'dup-1');
    expect(rows).toHaveLength(1);
    expect(rows[0].amount_paise).toBe(45000);
  });

  it('summary excludes a PENDING row (#61)', async () => {
    const { start, end } = istDayBounds(Date.now());
    const before = await summary(start, end);
    await addEvent(event({ event_id: 'p-1', status: 'PENDING' }));
    await addEvent(event({ event_id: 'f-1', status: 'FAILED', amount_paise: 12000 }));
    expect(await summary(start, end)).toEqual(before);
    expect(before).toEqual({ count: 16, paise: 204500 });
  });

  it('summary at 23:58 IST still returns today', async () => {
    vi.setSystemTime(AT_2358_IST);
    await resetToSeed();
    const { start, end } = istDayBounds(Date.now());
    expect(start).toBe(MIDNIGHT_IST);
    expect(end).toBe(MIDNIGHT_IST + 24 * 60 * MIN - 1);
    expect(await summary(start, end)).toEqual({ count: 16, paise: 204500 });
  });

  it("findByPayer('sures') matches Suresh Kumar", async () => {
    const rows = await findByPayer('sures');
    expect(rows.map((r) => r.payer_name)).toEqual(['Suresh Kumar']);
    expect((await findByPayer('Suresh ji')).map((r) => r.payer_name)).toEqual(['Suresh Kumar']);
    expect(await findByPayer('rohit')).toEqual([]);
  });

  it('seed has 18 rows: 16 today totalling 2045 rupees, 2 yesterday', async () => {
    const rows = await allRows(100);
    expect(rows).toHaveLength(18);
    const { start, end } = istDayBounds(Date.now());
    const today = rows.filter((r) => r.timestamp_ist >= start && r.timestamp_ist <= end);
    const yesterday = rows.filter((r) => r.timestamp_ist < start && r.timestamp_ist >= start - 24 * 60 * MIN);
    expect(today).toHaveLength(16);
    expect(today.reduce((s, r) => s + r.amount_paise, 0)).toBe(204500);
    expect(yesterday.map((r) => [r.payer_name, r.amount_paise, r.utr])).toEqual([
      ['Arun Pillai', 31000, '430915672064'],
      ['Kavita Rao', 9000, '430915671021'],
    ]);
    expect(rows.every((r) => /\*\*\*@/.test(r.payer_vpa_masked) && r.source_trust === 'SIMULATED')).toBe(true);
  });

  it('seed: Priya Nair is the newest row', async () => {
    const [newest] = await allRows(1);
    expect(newest.payer_name).toBe('Priya Nair');
    expect(newest.amount_paise).toBe(12000);
  });

  it('seed: no 500 rupee row and no PENDING/FAILED row', async () => {
    const rows = await allRows(100);
    expect(rows.some((r) => r.amount_paise === 50000)).toBe(false);
    expect(rows.every((r) => r.status === 'RECEIVED')).toBe(true);
  });

  it('subscribe callback fires after addEvent', async () => {
    const cb = vi.fn();
    const off = subscribe(cb);
    await addEvent(event({ event_id: 'sub-1' }));
    expect(cb).toHaveBeenCalledTimes(1);
    await addEvent(event({ event_id: 'sub-1' })); // duplicate: no change, no callback
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    await addEvent(event({ event_id: 'sub-2' }));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('a filler clamps to 00:01 IST at a 06:00 IST clock without going into the future', () => {
    const rows = buildSeed(AT_0600_IST);
    const farida = rows.find((r) => r.payer_name === 'Farida Begum')!;
    expect(farida.timestamp_ist).toBe(MIDNIGHT_IST + MIN);
    const { start, end } = istDayBounds(AT_0600_IST);
    const today = rows.filter((r) => r.timestamp_ist >= start && r.timestamp_ist <= end);
    expect(today).toHaveLength(16);
    expect(rows.every((r) => r.timestamp_ist <= AT_0600_IST)).toBe(true);
    // Just after midnight the clamp floor is ahead of now; a row must not be in the future.
    const justAfter = buildSeed(MIDNIGHT_IST + 30_000);
    expect(justAfter.every((r) => r.timestamp_ist <= MIDNIGHT_IST + 30_000)).toBe(true);
  });
});
