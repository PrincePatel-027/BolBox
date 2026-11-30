import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_REPLY_CHARS, type Lang, type PaymentEvent, type ResolvedResult } from '../types';
import { announce, reply } from './replyTemplates';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 30, 8, 30); // 14:00 IST
const TODAY_IST = Date.UTC(2026, 10, 29, 18, 30);

function row(over: Partial<PaymentEvent>): PaymentEvent {
  return {
    event_id: 'e-1', utr: '431215670411', amount_paise: 18000, payer_name: 'Suresh Kumar',
    payer_vpa_masked: 'suresh***@okaxis', psp_app: 'GPay', status: 'RECEIVED',
    source_trust: 'SIMULATED', timestamp_ist: NOW - 2 * MIN, announced_at: null, ...over,
  };
}

const LONG = 'Ananthapadmanabhan Venkatasubramanian Raghunathan Iyengar Srinivasaraghavan';
const pending = row({ status: 'PENDING', amount_paise: 45000 });
const failed = row({ status: 'FAILED', amount_paise: 45000 });

// One of every result shape, plus long-name rows that push a template over the cap.
const results: ResolvedResult[] = [
  { kind: 'AMOUNT_FOUND', rows: [row({})] },
  { kind: 'AMOUNT_FOUND', rows: [row({ utr: null })] },
  { kind: 'AMOUNT_FOUND', rows: [row({}), row({ event_id: 'e-2', payer_name: 'Meena Devi' })] },
  { kind: 'AMOUNT_FOUND', rows: [row({ payer_name: LONG }), row({ event_id: 'e-2', payer_name: LONG })] },
  { kind: 'AMOUNT_FOUND', rows: [pending] },
  { kind: 'AMOUNT_FOUND', rows: [failed] },
  { kind: 'AMOUNT_NOT_FOUND', paise: 50000, window: { fromMs: NOW - 15 * MIN, toMs: NOW } },
  { kind: 'AMOUNT_NOT_FOUND', paise: 18000, window: { fromMs: NOW - 2 * HOUR - 15 * MIN, toMs: NOW - 2 * HOUR + 15 * MIN } },
  { kind: 'AMOUNT_NOT_FOUND', paise: 18000, window: { fromMs: TODAY_IST - DAY, toMs: TODAY_IST - 1 } },
  { kind: 'AMOUNT_NOT_FOUND', paise: 18000, window: { fromMs: TODAY_IST, toMs: NOW } },
  { kind: 'PAYER_FOUND', rows: [row({})] },
  { kind: 'PAYER_FOUND', rows: [row({}), row({ event_id: 'e-2', payer_name: 'Suresh Yadav', amount_paise: 5000 })] },
  { kind: 'PAYER_FOUND', rows: [row({ payer_name: LONG }), row({ event_id: 'e-2', payer_name: `${LONG} Jr` })] },
  { kind: 'PAYER_NOT_FOUND', name: 'rohit' },
  { kind: 'LAST', row: row({ payer_name: 'Priya Nair', psp_app: 'Paytm', amount_paise: 12000, timestamp_ist: NOW - MIN }) },
  { kind: 'LAST' },
  { kind: 'SUMMARY', count: 16, paise: 204500, period: 'today_ist' },
  { kind: 'SUMMARY', count: 5, paise: 99000, psp: 'PhonePe', period: 'today_ist' },
  { kind: 'SUMMARY', count: 0, paise: 0, period: 'today_ist' },
  { kind: 'SUMMARY', count: 2, paise: 40000, period: 'yesterday_ist' },
  { kind: 'SUMMARY', count: 1, paise: 31000, psp: 'GPay', period: 'yesterday_ist' },
  { kind: 'SUMMARY', count: 0, paise: 0, period: 'yesterday_ist' },
  { kind: 'SUMMARY', count: 8, paise: 106000, period: 'last_hour' },
  { kind: 'SUMMARY', count: 3, paise: 1050, psp: 'Paytm', period: 'last_hour' },
  { kind: 'SUMMARY', count: 0, paise: 0, period: 'last_hour' },
  { kind: 'CONTROL_DONE', action: 'MUTE' },
  { kind: 'CONTROL_DONE', action: 'UNMUTE' },
  { kind: 'CONTROL_DONE', action: 'REPEAT' },
  { kind: 'CONTROL_DONE', action: 'LANG_EN' },
  { kind: 'CONTROL_DONE', action: 'LANG_HI' },
  { kind: 'NEED_CLARIFY', reason: 'no amount' },
  { kind: 'OUT_OF_SCOPE' },
  { kind: 'OUT_OF_SCOPE', moneyMoving: true },
];
const langs: Lang[] = ['hi', 'en'];
const all = () => [
  ...langs.flatMap((l) => results.map((r) => reply(r, l))),
  ...langs.flatMap((l) => [row({}), row({ payer_name: LONG }), pending, failed].map((e) => announce(e, l))),
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('replyTemplates (T9)', () => {
  it('every rendered template is <= 180 chars (#59)', () => {
    for (const s of all()) expect(s.length, s).toBeLessThanOrEqual(MAX_REPLY_CHARS);
    // the long-name rows really were cut, at a sentence end
    const cut = reply(results[3], 'hi');
    expect(cut.endsWith('.')).toBe(true);
  });

  it('no PENDING/FAILED wording without the simulator note (#60)', () => {
    for (const s of all()) {
      if (/PENDING|FAILED/.test(s)) expect(s, s).toMatch(/Simulator/);
    }
    expect(reply(results[4], 'hi')).toBe(
      '450 rupaye abhi PENDING hai, credit nahi hua. Saamaan rok lijiye. (Simulator — asli PSP webhook baad mein.)');
    expect(reply(results[5], 'en')).toBe(
      '450 rupees FAILED, not credited. Hold the goods. (Simulator only — needs bank/PSP webhook, post-hackathon.)');
  });

  it('trailing-window not-found reply reads exactly the Pichle 15 minute 500 rupaye line', () => {
    expect(reply(results[6], 'hi')).toBe(
      'Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya. Apna UPI app check karein.');
  });

  it('not-found trailing variant matches #25', () => {
    expect(reply(results[6], 'hi')).toMatch(/^Savdhaan! Pichle 15 minute mein 500 rupaye/);
    expect(reply(results[6], 'en')).toBe('Warning! No payment of 500 rupees in the last 15 minutes. Check your UPI app.');
  });

  it('not-found offset variant matches #30', () => {
    expect(reply(results[7], 'hi')).toBe(
      'Savdhaan! 180 rupaye ka koi payment us waqt ke aas paas nahi aaya. Apna UPI app check karein.');
  });

  it('not-found day variant matches #31', () => {
    expect(reply(results[8], 'hi')).toBe('Savdhaan! 180 rupaye ka koi payment kal nahi aaya. Apna UPI app check karein.');
    expect(reply(results[9], 'hi')).toBe('Savdhaan! 180 rupaye ka koi payment aaj nahi aaya. Apna UPI app check karein.');
  });

  it('kal summary says Kal, not Aaj', () => {
    expect(reply(results[19], 'hi')).toBe('Kal 2 payment mein 400 rupaye aaye the.');
    expect(reply(results[21], 'hi')).toBe('Kal koi payment nahi aaya.');
    expect(reply(results[22], 'hi')).toBe('Pichle ek ghante mein 8 payment mein 1060 rupaye aaye.');
    expect(reply(results[16], 'hi')).toBe('Aaj 16 payment mein 2045 rupaye aaye hain.');
    for (const s of [reply(results[19], 'hi'), reply(results[20], 'hi')]) expect(s).not.toMatch(/Aaj/);
  });

  it('no template contains "probably", "lagta hai", "maybe" or "around"', () => {
    for (const s of all()) expect(s, s).not.toMatch(/probably|lagta hai|maybe|around/i);
  });

  it('amounts, minutes and UTR follow R19.3', () => {
    expect(reply(results[0], 'hi')).toBe('Haan, 2 minute pehle Suresh Kumar se 180 rupaye GPay par mile. UTR 0411.');
    expect(reply(results[1], 'hi')).toBe('Haan, 2 minute pehle Suresh Kumar se 180 rupaye GPay par mile.');
    expect(reply(results[23], 'hi')).toContain('10.50 rupaye');
    // minimum 1 minute
    expect(reply({ kind: 'LAST', row: row({ timestamp_ist: NOW - 5_000 }) }, 'hi')).toContain(' 1 minute pehle');
    expect(reply(results[11], 'hi')).toBe(
      '2 naam mile. 2 minute pehle Suresh Kumar se 180 rupaye, 2 minute pehle Suresh Yadav se 50 rupaye.');
    expect(reply(results[13], 'hi')).toBe('Rohit se koi payment ledger mein nahi hai.');
  });

  it('announcements are amount first, and a simulator status is never "mile"', () => {
    expect(announce(row({}), 'hi')).toBe('180 rupaye mile — GPay, Suresh Kumar.');
    expect(announce(pending, 'hi')).not.toMatch(/mile/);
    expect(announce(pending, 'hi')).toMatch(/PENDING.*Simulator/);
  });
});
