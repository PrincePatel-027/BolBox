import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentEvent } from '../types';
import { addEvent, resetToSeed } from '../data/ledgerDb';
import { parse } from './hinglishParser';
import { resolve } from './intentResolver';

const MIN = 60_000;
// 30 Nov 2026, 14:00 IST = 08:30 UTC
const NOW = Date.UTC(2026, 10, 30, 8, 30);
const LATE = Date.UTC(2026, 10, 30, 18, 28); // 23:58 IST
const TODAY_IST = Date.UTC(2026, 10, 29, 18, 30);

function event(over: Partial<PaymentEvent>): PaymentEvent {
  return {
    event_id: 'x-1', utr: null, amount_paise: 45000, payer_name: 'Test Payer',
    payer_vpa_masked: 'test***@ybl', psp_app: 'PhonePe', status: 'RECEIVED',
    source_trust: 'SIMULATED', timestamp_ist: Date.now() - MIN, announced_at: null, ...over,
  };
}

async function ask(u: string) {
  return resolve(parse(u), Date.now());
}

describe('intentResolver (T8, seeded ledger at 14:00 IST)', () => {
  beforeEach(async () => {
    // Only Date is faked: fake-indexeddb schedules its own work on real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    await resetToSeed();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('an amount with no match -> AMOUNT_NOT_FOUND with the paise and window', async () => {
    expect(await ask('BolBox, abhi 500 rupaye aaya kya')).toEqual({
      kind: 'AMOUNT_NOT_FOUND', paise: 50000, window: { fromMs: NOW - 15 * MIN, toMs: NOW },
    });
    // #30: the ₹180 row is 2 min old, outside the 2-hour offset window
    expect((await ask('BolBox, do ghante pehle 180 aaya tha kya')).kind).toBe('AMOUNT_NOT_FOUND');
    // #31: yesterday has only ₹90 and ₹310
    expect((await ask('BolBox, kal 180 aaya tha kya')).kind).toBe('AMOUNT_NOT_FOUND');
  });

  it('a found amount returns the RECEIVED rows newest first', async () => {
    const one = await ask('BolBox, abhi 180 aaya kya?');
    expect(one.kind).toBe('AMOUNT_FOUND');
    if (one.kind === 'AMOUNT_FOUND') expect(one.rows.map((r) => r.payer_name)).toEqual(['Suresh Kumar']);
    const two = await ask('BolBox, dedh sau aaya kya');
    if (two.kind !== 'AMOUNT_FOUND') throw new Error(two.kind);
    expect(two.rows.map((r) => r.payer_name)).toEqual(['Ramesh Gupta', 'Meena Devi']);
    // #15: amount 250 in [now-10m, now] is Anita Verma
    const r15 = await ask('BolBox, 5 minute pehle dhai sau bheja tha');
    if (r15.kind !== 'AMOUNT_FOUND') throw new Error(r15.kind);
    expect(r15.rows[0].payer_name).toBe('Anita Verma');
  });

  it('a PENDING match returns the row with status PENDING', async () => {
    await addEvent(event({ event_id: 'p-1', status: 'PENDING' }));
    const r = await ask('BolBox, 450 rupaye aaya kya');
    expect(r).toMatchObject({ kind: 'AMOUNT_FOUND', rows: [{ event_id: 'p-1', status: 'PENDING' }] });
  });

  it('a RECEIVED row wins over a PENDING row of the same amount', async () => {
    await addEvent(event({ event_id: 'p-1', status: 'PENDING', timestamp_ist: NOW - MIN }));
    await addEvent(event({ event_id: 'r-1', status: 'RECEIVED', timestamp_ist: NOW - 3 * MIN }));
    const r = await ask('BolBox, 450 rupaye aaya kya');
    if (r.kind !== 'AMOUNT_FOUND') throw new Error(r.kind);
    expect(r.rows.map((x) => x.event_id)).toEqual(['r-1']);
  });

  it('#61 summary with one PENDING and one FAILED row equals the summary without them', async () => {
    const before = await ask('BolBox, aaj ka total kitna hua');
    expect(before).toEqual({ kind: 'SUMMARY', count: 16, paise: 204500, period: 'today_ist' });
    await addEvent(event({ event_id: 'p-1', status: 'PENDING' }));
    await addEvent(event({ event_id: 'f-1', status: 'FAILED', amount_paise: 99900 }));
    expect(await ask('BolBox, aaj ka total kitna hua')).toEqual(before);
  });

  it('#62 the same query twice returns identical event_ids', async () => {
    const a = await ask('BolBox, dedh sau aaya kya');
    const b = await ask('BolBox, dedh sau aaya kya');
    if (a.kind !== 'AMOUNT_FOUND' || b.kind !== 'AMOUNT_FOUND') throw new Error('not found');
    expect(b.rows.map((r) => r.event_id)).toEqual(a.rows.map((r) => r.event_id));
    expect(b.rows.map((r) => r.amount_paise)).toEqual(a.rows.map((r) => r.amount_paise));
  });

  it("kal summary uses yesterday's IST bounds", async () => {
    expect(await ask('BolBox, kal ka total kitna tha')).toEqual({
      kind: 'SUMMARY', count: 2, paise: 40000, period: 'yesterday_ist',
    });
    // a row at 23:59:59.999 yesterday counts; one at 00:00 today does not
    await addEvent(event({ event_id: 'y-edge', timestamp_ist: TODAY_IST - 1, amount_paise: 100 }));
    await addEvent(event({ event_id: 't-edge', timestamp_ist: TODAY_IST, amount_paise: 100 }));
    expect(await ask('BolBox, kal ka total kitna tha')).toMatchObject({ count: 3, paise: 40100 });
  });

  it('#48 at 23:58 IST today still means today', async () => {
    vi.setSystemTime(LATE);
    expect(await ask('BolBox, aaj ka total kitna hua')).toMatchObject({ count: 16, paise: 204500 });
  });

  it('per-app and last-hour summaries', async () => {
    expect(await ask('BolBox, sirf PhonePe ka total batao')).toMatchObject({ psp: 'PhonePe', period: 'today_ist' });
    // last hour: the six query rows (1-12 min) and the 40 and 55 min fillers
    expect(await ask('BolBox, pichle ek ghante mein kitne payment aaye')).toEqual({
      kind: 'SUMMARY', count: 8, paise: 106000, period: 'last_hour',
    });
  });

  it('payer, replay, control and refusal results', async () => {
    const p = await ask('BolBox, Suresh ne kitna bheja');
    expect(p).toMatchObject({ kind: 'PAYER_FOUND', rows: [{ payer_name: 'Suresh Kumar' }] });
    expect(await ask('BolBox, Rohit ne bheja kya')).toEqual({ kind: 'PAYER_NOT_FOUND', name: 'rohit' });
    expect(await ask('BolBox, last payment dobara bolo')).toMatchObject({ kind: 'LAST', row: { payer_name: 'Priya Nair' } });
    expect(await ask('BolBox, chup ho jao')).toEqual({ kind: 'CONTROL_DONE', action: 'MUTE' });
    expect(await ask('BolBox, 500 ka refund kar do')).toEqual({ kind: 'OUT_OF_SCOPE', moneyMoving: true });
    expect(await ask('BolBox, kal ka profit kitna tha')).toEqual({ kind: 'OUT_OF_SCOPE' });
  });

  it('no amount or confidence below 0.7 -> NEED_CLARIFY, never a number', async () => {
    expect((await ask('BolBox, kya')).kind).toBe('NEED_CLARIFY');
    expect((await ask('BolBox, 180')).kind).toBe('NEED_CLARIFY'); // confidence 0.6
  });
});
