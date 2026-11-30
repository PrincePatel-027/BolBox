import type { PaymentEvent, PspApp } from '../types';
import { istDayBounds } from './ledgerDb';

const MIN = 60_000;
const HOUR = 60 * MIN;

type Pinned = { rupees: number; psp: PspApp; payer: string; utr: string };

const VPA_HANDLE: Record<PspApp, string> = {
  GPay: 'okaxis',
  PhonePe: 'ybl',
  Paytm: 'paytm',
  BHIM: 'upi',
};

// ARCHITECTURE §7: the six query rows, pinned offsets from now.
const QUERY_ROWS: (Pinned & { offset: number })[] = [
  { rupees: 180, psp: 'GPay', payer: 'Suresh Kumar', offset: 2 * MIN, utr: '431215670411' },
  { rupees: 150, psp: 'PhonePe', payer: 'Ramesh Gupta', offset: 7 * MIN, utr: '431215672289' },
  { rupees: 150, psp: 'GPay', payer: 'Meena Devi', offset: 11 * MIN, utr: '431215673377' },
  { rupees: 250, psp: 'PhonePe', payer: 'Anita Verma', offset: 6 * MIN, utr: '431215674812' },
  { rupees: 120, psp: 'Paytm', payer: 'Priya Nair', offset: 1 * MIN, utr: '431215675903' },
  { rupees: 60, psp: 'BHIM', payer: 'Imran Shaikh', offset: 12 * MIN, utr: '431215676140' },
];

// The ten fillers, all older than 35 minutes. Clamped to 00:01 IST (D4).
const FILLER_ROWS: (Pinned & { offset: number })[] = [
  { rupees: 40, psp: 'GPay', payer: 'Shabana Qureshi', offset: 40 * MIN, utr: '431215681007' },
  { rupees: 110, psp: 'PhonePe', payer: 'Deepak Yadav', offset: 55 * MIN, utr: '431215681108' },
  { rupees: 30, psp: 'Paytm', payer: 'Lakshmi Iyer', offset: 70 * MIN, utr: '431215681209' },
  { rupees: 160, psp: 'GPay', payer: 'Harpreet Kaur', offset: 95 * MIN, utr: '431215681310' },
  { rupees: 220, psp: 'PhonePe', payer: 'Mohd Irfan', offset: 2 * HOUR + 10 * MIN, utr: '431215681411' },
  { rupees: 75, psp: 'BHIM', payer: 'Sunita Bisht', offset: 2 * HOUR + 45 * MIN, utr: '431215681512' },
  { rupees: 140, psp: 'GPay', payer: 'Vikas Chauhan', offset: 3 * HOUR + 20 * MIN, utr: '431215681613' },
  { rupees: 80, psp: 'Paytm', payer: 'Reena Das', offset: 4 * HOUR, utr: '431215681714' },
  { rupees: 260, psp: 'PhonePe', payer: 'Gopal Mehta', offset: 5 * HOUR, utr: '431215681815' },
  { rupees: 20, psp: 'GPay', payer: 'Farida Begum', offset: 6 * HOUR, utr: '431215681916' },
];

// R16.5: the two rows on the previous IST day, at fixed times of day.
const YESTERDAY_ROWS: (Pinned & { atOfDay: number })[] = [
  { rupees: 90, psp: 'PhonePe', payer: 'Kavita Rao', atOfDay: 11 * HOUR + 20 * MIN, utr: '430915671021' },
  { rupees: 310, psp: 'GPay', payer: 'Arun Pillai', atOfDay: 16 * HOUR + 45 * MIN, utr: '430915672064' },
];

function row(id: number, p: Pinned, timestamp: number): PaymentEvent {
  const first = p.payer.split(' ')[0].toLowerCase();
  return {
    event_id: `seed-${String(id).padStart(2, '0')}`,
    utr: p.utr,
    amount_paise: p.rupees * 100,
    payer_name: p.payer,
    payer_vpa_masked: `${first}***@${VPA_HANDLE[p.psp]}`,
    psp_app: p.psp,
    status: 'RECEIVED',
    source_trust: 'SIMULATED',
    timestamp_ist: timestamp,
    announced_at: null,
  };
}

/** The 18 pinned demo rows of ARCHITECTURE §7: 16 today (₹2,045), 2 yesterday. */
export function buildSeed(nowMs: number): PaymentEvent[] {
  const dayStart = istDayBounds(nowMs).start;
  const clampFloor = dayStart + MIN; // 00:01 IST today
  const yesterdayStart = dayStart - 24 * HOUR;
  let id = 0;
  return [
    ...QUERY_ROWS.map((p) => row(++id, p, nowMs - p.offset)),
    ...FILLER_ROWS.map((p) => row(++id, p, Math.min(nowMs, Math.max(nowMs - p.offset, clampFloor)))),
    ...YESTERDAY_ROWS.map((p) => row(++id, p, yesterdayStart + p.atOfDay)),
  ];
}
