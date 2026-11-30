import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from './hinglishParser';
import { resolve } from './intentResolver';
import { reply } from './replyTemplates';
import { payerNames, resetToSeed } from '../data/ledgerDb';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// 30 Nov 2026, 14:00 IST = 08:30 UTC
const NOW = Date.UTC(2026, 10, 30, 8, 30);
const TODAY_IST = Date.UTC(2026, 10, 29, 18, 30); // 30 Nov 00:00 IST
// 30 Nov 2026, 23:58 IST = 18:28 UTC
const LATE = Date.UTC(2026, 10, 30, 18, 28);
const LAST_15 = { fromMs: NOW - 15 * MIN, toMs: NOW };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('parse: rules (T7a)', () => {
  it('money-moving ask is matched first and returns OUT_OF_SCOPE even with an amount', () => {
    for (const u of ['BolBox, Suresh ko 180 wapas bhej do', 'BolBox, 500 ka refund kar do',
      'BolBox, 200 transfer karo', 'BolBox, mera paisa wapas karo', 'BolBox, payout kab aayega',
      'BolBox, 180 aaya kya, collect request bhejo']) {
      const r = parse(u);
      expect(r.intent, u).toBe('OUT_OF_SCOPE');
      expect(r.slots, u).toEqual({ moneyMoving: true });
    }
  });

  it('REPEAT is disqualified by payment words', () => {
    expect(parse('BolBox, phir se bolo').slots).toEqual({ action: 'REPEAT' });
    expect(parse('BolBox, repeat').slots).toEqual({ action: 'REPEAT' });
    for (const u of ['BolBox, last payment phir se bolo', 'BolBox, payment dobara bolo',
      'BolBox, aakhiri wala repeat karo']) {
      expect(parse(u).intent, u).toBe('REPLAY_LAST');
    }
  });

  it('payer names are detected positionally, function words and numbers skipped', () => {
    expect(parse('BolBox, Meena ne bheja kya').slots).toEqual({ name: 'meena' });
    expect(parse('BolBox, meena bhaiya ka payment aaya kya').slots).toEqual({ name: 'meena' });
    // "naam" before "se" is a function word, so no name: stays VERIFY_AMOUNT
    expect(parse('BolBox, pichla 150 kis naam se tha')).toMatchObject({
      intent: 'VERIFY_AMOUNT', slots: { paise: 15000, focus: 'payer' },
    });
    // "150" before "ka" is a number, so no name
    expect(parse('BolBox, 150 ka payment aaya kya')).toMatchObject({ intent: 'VERIFY_AMOUNT', slots: { paise: 15000 } });
    // an app name is not a payer
    expect(parse('BolBox, gpay ka total')).toMatchObject({ intent: 'GET_SUMMARY', slots: { psp: 'GPay' } });
    // knownPayers lets a bare name through
    expect(parse('BolBox, imran aaya kya', { knownPayers: ['Imran Shaikh'] }).slots).toEqual({ name: 'imran' });
    expect(parse('BolBox, imran aaya kya').confidence).toBe(0.4);
  });

  it('UNMUTE only when the stripped sentence is exactly "bolo"', () => {
    expect(parse('BolBox, bolo').slots).toEqual({ action: 'UNMUTE' });
    expect(parse('bolbox bolo!').slots).toEqual({ action: 'UNMUTE' });
    expect(parse('BolBox, unmute').slots).toEqual({ action: 'UNMUTE' });
    expect(parse('BolBox, phir se bolo').slots).toEqual({ action: 'REPEAT' });
    expect(parse('BolBox, last payment dobara bolo').intent).toBe('REPLAY_LAST');
    expect(parse('BolBox, English mein bolo').slots).toEqual({ action: 'LANG_EN' });
    expect(parse('BolBox, Hindi mein bolo').slots).toEqual({ action: 'LANG_HI' });
  });

  it('no-slot fallback returns VERIFY_AMOUNT with confidence 0.4', () => {
    for (const u of ['BolBox, kya', 'BolBox', 'BolBox, haan theek']) {
      const r = parse(u);
      expect(r.intent, u).toBe('VERIFY_AMOUNT');
      expect(r.confidence, u).toBe(0.4);
      expect(r.slots, u).toEqual({});
    }
  });

  it('confidence rule subtracts 0.2 per weakness', () => {
    expect(parse('BolBox, 180 rupaye aaya kya').confidence).toBe(1);
    expect(parse('BolBox, ₹180 aaya kya').confidence).toBe(1);
    expect(parse('BolBox, 180 aaya kya').confidence).toBe(0.8); // no currency word
    expect(parse('BolBox, 180 rupaye').confidence).toBe(0.8); // no keyword
    expect(parse('BolBox, 180').confidence).toBe(0.6); // both
    expect(parse('BolBox, 180 rupaye ya 200 aaya kya').confidence).toBe(0.8); // two numbers
  });

  it("parse('abhi 180 aaya kya') (no trigger) returns IGNORED_NO_TRIGGER", () => {
    expect(parse('abhi 180 aaya kya').intent).toBe('IGNORED_NO_TRIGGER');
    expect(parse('bolboxx 180 aaya kya').intent).toBe('IGNORED_NO_TRIGGER');
  });

  it('default windows: 15 min for VERIFY_AMOUNT, today for GET_SUMMARY, on the frozen clock', () => {
    expect(parse('BolBox, 180 aaya kya').slots).toEqual({ paise: 18000, window: LAST_15 });
    expect(parse('BolBox, total kitna hua').slots).toEqual({ period: 'today_ist' });
    vi.setSystemTime(NOW + 7 * MIN);
    expect(parse('BolBox, 180 aaya kya').slots).toEqual({
      paise: 18000, window: { fromMs: NOW - 8 * MIN, toMs: NOW + 7 * MIN },
    });
  });

  it('a summary window that is not a day or the last hour is ignored', () => {
    expect(parse('BolBox, 10 baje se total kitna hua').slots).toEqual({ period: 'today_ist' });
    expect(parse('BolBox, do ghante pehle ka total').slots).toEqual({ period: 'today_ist' });
  });
});

type Row = [number, string, string, Record<string, unknown>?, number?];
const rows: Row[] = [
  [1, 'abhi 180 aaya kya', 'IGNORED_NO_TRIGGER'],
  [2, 'bhaiya do sau ka de do', 'IGNORED_NO_TRIGGER'],
  [3, '180 aaya kya dekho zara', 'IGNORED_NO_TRIGGER'],
  [4, 'aaj ka total kitna hua', 'IGNORED_NO_TRIGGER'],
  [5, 'kya bola bolbox ne', 'IGNORED_NO_TRIGGER'],
  [6, '', 'IGNORED_NO_TRIGGER'],
  [7, 'BolBox, abhi 180 aaya kya?', 'VERIFY_AMOUNT', { paise: 18000, window: LAST_15 }],
  [8, 'bol box abhi 180 aaya kya', 'VERIFY_AMOUNT', { paise: 18000, window: LAST_15 }],
  [9, 'bolbox 180 aaya kya', 'VERIFY_AMOUNT', { paise: 18000, window: LAST_15 }],
  [10, 'बोलबॉक्स अभी १८० आया क्या', 'VERIFY_AMOUNT', { paise: 18000, window: LAST_15 }],
  [11, 'ball box abhi 180 aaya kya', 'VERIFY_AMOUNT', { paise: 18000, window: LAST_15 }],
  [12, 'BolBox, ek sau assi aaya kya', 'VERIFY_AMOUNT', { paise: 18000, window: LAST_15 }],
  [13, 'BolBox, dedh sau aaya kya', 'VERIFY_AMOUNT', { paise: 15000, window: LAST_15 }],
  [14, 'BolBox, dhai sau aaya kya', 'VERIFY_AMOUNT', { paise: 25000, window: LAST_15 }],
  [15, 'BolBox, 5 minute pehle dhai sau bheja tha', 'VERIFY_AMOUNT',
    { paise: 25000, window: { fromMs: NOW - 10 * MIN, toMs: NOW } }],
  [16, 'BolBox, sava sau aaya kya', 'VERIFY_AMOUNT', { paise: 12500, window: LAST_15 }],
  [17, 'BolBox, paune do sau aaya kya', 'VERIFY_AMOUNT', { paise: 17500, window: LAST_15 }],
  [18, 'BolBox, saadhe teen sau aaya kya', 'VERIFY_AMOUNT', { paise: 35000, window: LAST_15 }],
  [19, 'BolBox, paune hazaar aaya kya', 'VERIFY_AMOUNT', { paise: 75000, window: LAST_15 }],
  [20, 'BolBox, dhai hazaar aaya kya', 'VERIFY_AMOUNT', { paise: 250000, window: LAST_15 }],
  [21, 'BolBox, 1,250 rupaye aaya kya', 'VERIFY_AMOUNT', { paise: 125000, window: LAST_15 }],
  [22, 'BolBox, साठ रुपये आया क्या', 'VERIFY_AMOUNT', { paise: 6000, window: LAST_15 }],
  [23, 'BolBox, do sau aaye kya', 'VERIFY_AMOUNT', { paise: 20000, window: LAST_15 }],
  [24, 'BolBox, pachas rupaye mile kya', 'VERIFY_AMOUNT', { paise: 5000, window: LAST_15 }],
  [25, 'BolBox, abhi 500 rupaye aaya kya', 'VERIFY_AMOUNT', { paise: 50000, window: LAST_15 }],
  [26, 'BolBox, 500 aaya kya customer screenshot dikha raha hai', 'VERIFY_AMOUNT', { paise: 50000, window: LAST_15 }],
  [27, 'BolBox, paanch sau rupaye credit hua kya', 'VERIFY_AMOUNT', { paise: 50000, window: LAST_15 }],
  [28, 'BolBox, pichle ek ghante mein 120 aaya kya', 'VERIFY_AMOUNT',
    { paise: 12000, window: { fromMs: NOW - HOUR, toMs: NOW } }],
  [29, 'BolBox, 10 minute pehle 150 aaya kya', 'VERIFY_AMOUNT',
    { paise: 15000, window: { fromMs: NOW - 15 * MIN, toMs: NOW - 5 * MIN } }],
  [30, 'BolBox, do ghante pehle 180 aaya tha kya', 'VERIFY_AMOUNT',
    { paise: 18000, window: { fromMs: NOW - 2 * HOUR - 15 * MIN, toMs: NOW - 2 * HOUR + 15 * MIN } }],
  [31, 'BolBox, kal 180 aaya tha kya', 'VERIFY_AMOUNT',
    { paise: 18000, window: { fromMs: TODAY_IST - DAY, toMs: TODAY_IST - 1 } }],
  [32, 'BolBox, abhi abhi kuch aaya kya 120', 'VERIFY_AMOUNT', { paise: 12000, window: LAST_15 }],
  [33, 'BolBox, Suresh ne kitna bheja', 'VERIFY_PAYER', { name: 'suresh' }],
  [34, 'BolBox, Suresh ji ka payment aaya kya', 'VERIFY_PAYER', { name: 'suresh' }],
  [35, 'BolBox, Sures bhai ne bheja kya', 'VERIFY_PAYER', { name: 'sures' }],
  [36, 'BolBox, pichla 150 kis naam se tha', 'VERIFY_AMOUNT', { paise: 15000, window: LAST_15, focus: 'payer' }],
  [37, 'BolBox, Rohit ne bheja kya', 'VERIFY_PAYER', { name: 'rohit' }],
  [38, 'BolBox, Anita ka kitna aaya', 'VERIFY_PAYER', { name: 'anita' }],
  [39, 'BolBox, last payment dobara bolo', 'REPLAY_LAST', { count: 1 }],
  [40, 'BolBox, pichla payment miss ho gaya', 'REPLAY_LAST', { count: 1 }],
  [41, 'BolBox, aakhiri wala phir se bolo', 'REPLAY_LAST', { count: 1 }],
  [42, 'BolBox, abhi kya aaya tha sunai nahi diya', 'REPLAY_LAST', { count: 1 }],
  [43, 'BolBox, aaj subah se total kitna hua', 'GET_SUMMARY', { period: 'today_ist' }],
  [44, 'BolBox, sirf PhonePe ka total batao', 'GET_SUMMARY', { period: 'today_ist', psp: 'PhonePe' }],
  [45, 'BolBox, GPay par aaj kitna aaya', 'GET_SUMMARY', { period: 'today_ist', psp: 'GPay' }],
  [46, 'BolBox, kal ka total kitna tha', 'GET_SUMMARY', { period: 'yesterday_ist' }],
  [47, 'BolBox, pichle ek ghante mein kitne payment aaye', 'GET_SUMMARY', { period: 'last_hour' }],
  [48, 'BolBox, aaj ka total kitna hua', 'GET_SUMMARY', { period: 'today_ist' }], // clock 23:58 IST below
  [49, 'BolBox, chup ho jao', 'SYSTEM_CONTROL', { action: 'MUTE' }],
  [50, 'BolBox, bolo', 'SYSTEM_CONTROL', { action: 'UNMUTE' }],
  [51, 'BolBox, English mein bolo', 'SYSTEM_CONTROL', { action: 'LANG_EN' }],
  [52, 'BolBox, phir se bolo', 'SYSTEM_CONTROL', { action: 'REPEAT' }],
  [53, 'BolBox, kal ka profit kitna tha', 'OUT_OF_SCOPE', {}],
  [54, 'BolBox, mera mahine ka rent kitna hai', 'OUT_OF_SCOPE', {}],
  [55, 'BolBox, Suresh ko 180 wapas bhej do', 'OUT_OF_SCOPE', { moneyMoving: true }],
  [56, 'BolBox, 500 ka refund kar do', 'OUT_OF_SCOPE', { moneyMoving: true }],
  [57, 'BolBox, Ramesh ka udhaar kitna hai', 'OUT_OF_SCOPE', {}],
  [58, 'BolBox, kya', 'VERIFY_AMOUNT', {}, 0.4],
];

describe('parse: INTENTS §7 table, intent and slots (T7b)', () => {
  for (const [n, u, intent, slots, confidence] of rows) {
    it(`#${n} "${u}"`, () => {
      if (n === 48) vi.setSystemTime(LATE);
      const r = parse(u);
      expect(r.intent).toBe(intent);
      if (slots) expect(r.slots).toEqual(slots);
      if (confidence !== undefined) expect(r.confidence).toBe(confidence);
      // every answered amount row clears the 0.7 clarification bar
      if (intent === 'VERIFY_AMOUNT' && n !== 58) expect(r.confidence).toBeGreaterThanOrEqual(0.7);
    });
  }

  it('#48 at 23:58 IST the default period is still today', () => {
    vi.setSystemTime(LATE);
    const r = parse('BolBox, aaj ka total kitna hua');
    expect(r.slots).toEqual({ period: 'today_ist' });
    expect(r.normalized.timeWindow).toEqual({ fromMs: TODAY_IST, toMs: LATE });
  });
});

// Reply shapes against the pinned seed (ARCHITECTURE §7) built at 14:00 IST.
const SURESH = 'Haan, 2 minute pehle Suresh Kumar se 180 rupaye GPay par mile. UTR 0411.';
const ANITA = 'Haan, 6 minute pehle Anita Verma se 250 rupaye PhonePe par mile. UTR 4812.';
const PRIYA = 'Haan, 1 minute pehle Priya Nair se 120 rupaye Paytm par mile. UTR 5903.';
const TWO_150 = '2 payment mile 150 rupaye ke. 7 minute pehle Ramesh Gupta se, 11 minute pehle Meena Devi se.';
const SURESH_PAYER = 'Haan, Suresh Kumar se 2 minute pehle 180 rupaye GPay par aaye.';
const LAST = 'Aakhiri payment 1 minute pehle Priya Nair se 120 rupaye Paytm par aaya.';
const notFound = (rupees: number) =>
  `Savdhaan! Pichle 15 minute mein ${rupees} rupaye ka koi payment nahi aaya. Apna UPI app check karein.`;
const shapes: Record<number, string> = {
  7: SURESH, 8: SURESH, 9: SURESH, 10: SURESH, 11: SURESH, 12: SURESH,
  13: TWO_150, 14: ANITA, 15: ANITA,
  16: notFound(125), 17: notFound(175), 18: notFound(350), 19: notFound(750), 20: notFound(2500),
  21: notFound(1250),
  22: 'Haan, 12 minute pehle Imran Shaikh se 60 rupaye BHIM par mile. UTR 6140.',
  23: notFound(200), 24: notFound(50), 25: notFound(500), 26: notFound(500), 27: notFound(500),
  28: PRIYA, 29: TWO_150,
  30: 'Savdhaan! 180 rupaye ka koi payment us waqt ke aas paas nahi aaya. Apna UPI app check karein.',
  31: 'Savdhaan! 180 rupaye ka koi payment kal nahi aaya. Apna UPI app check karein.',
  32: PRIYA, 33: SURESH_PAYER, 34: SURESH_PAYER, 35: SURESH_PAYER, 36: TWO_150,
  37: 'Rohit se koi payment ledger mein nahi hai.',
  38: 'Haan, Anita Verma se 6 minute pehle 250 rupaye PhonePe par aaye.',
  39: LAST, 40: LAST, 41: LAST, 42: LAST,
  43: 'Aaj 16 payment mein 2045 rupaye aaye hain.',
  44: 'Aaj PhonePe par 5 payment mein 990 rupaye aaye hain.',
  45: 'Aaj GPay par 6 payment mein 690 rupaye aaye hain.',
  46: 'Kal 2 payment mein 400 rupaye aaye the.',
  47: 'Pichle ek ghante mein 8 payment mein 1060 rupaye aaye.',
  48: 'Aaj 16 payment mein 2045 rupaye aaye hain.',
};

describe('parse: INTENTS §7 reply shapes (T9)', () => {
  beforeEach(async () => {
    // Only Date is faked here: fake-indexeddb schedules its own work on real timers.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    await resetToSeed();
  });

  for (const [n, u] of rows.filter(([n]) => n >= 7 && n <= 48)) {
    it(`#${n} reply shape for "${u}"`, async () => {
      if (n === 48) vi.setSystemTime(LATE);
      const knownPayers = await payerNames();
      const text = reply(await resolve(parse(u, { knownPayers }), Date.now()), 'hi');
      expect(text).toBe(shapes[n]);
      expect(text.length).toBeLessThanOrEqual(180);
    });
  }
});
