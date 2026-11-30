import type { Intent, Period, PspApp, TimeWindow } from '../types';
import { normalize, type NormalizeResult } from './normalize';
import { stripTrigger } from '../voice/trigger';

export type ParseResult = {
  intent: Intent;
  slots: Record<string, unknown>;
  confidence: number;
  normalized: NormalizeResult;
  normalizedText: string;
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const IST_OFFSET = 330 * MIN;
const DEFAULT_AMOUNT_WINDOW = 15 * MIN;

// INTENTS §4. Phrases are matched on whole words of the trigger-stripped sentence.
const MONEY_MOVING = ['refund', 'wapas bhej', 'wapas bhejo', 'paisa wapas', 'paise wapas', 'transfer',
  'bhej do', 'payout', 'collect request'];
const LEDGER_OUT_OF_SCOPE = ['profit', 'rent', 'udhaar', 'udhar', 'stock', 'gst', 'kharcha', 'mahine ka', 'mahine'];

const LANG_EN = ['english mein', 'english me', 'switch to english', 'in english'];
const LANG_HI = ['hindi mein', 'hindi me', 'switch to hindi', 'in hindi'];
const MUTE = ['chup', 'mute', 'band karo'];
const UNMUTE = ['unmute', 'shuru karo'];
const REPEAT = ['phir se bolo', 'fir se bolo', 'dobara bolo', 'repeat'];
// The payment / last-payment words: they disqualify REPEAT and mark REPLAY_LAST (INTENTS §4).
const PAYMENT_WORDS = ['payment', 'aaya', 'credit', 'paisa', 'aakhiri', 'pichla', 'last'];

const REPLAY_SUBJECT = ['last payment', 'aakhiri', 'pichla payment'];
const REPLAY_COMBINER = ['dobara', 'phir se', 'fir se', 'repeat', 'bolo', 'kya tha'];
const REPLAY_ALONE = ['miss ho gaya', 'miss hua', 'sunai nahi diya', 'sunai nahi aaya'];

const SUMMARY_ALWAYS = ['total', 'collection', 'sab milakar', 'kul'];
const SUMMARY_KITNA = ['kitna hua', 'kitna aaya', 'kitne aaye', 'kitne payment'];

const PAYER_ASK = ['kis naam se', 'kisne bheja', 'kis ne bheja', 'ne kitna', 'ne bheja'];
const FOCUS_PAYER = ['kis naam se', 'kisne', 'kis ne'];

const AMOUNT_KEYWORDS = ['aaya', 'aaye', 'aayi', 'aya', 'aa gaya', 'mila', 'mile', 'mili', 'bheja', 'bheji',
  'credit', 'received', 'aaya kya', 'आया', 'आए', 'आये', 'मिला', 'मिले', 'भेजा'];
const PAYER_KEYWORDS = ['bheja', 'bheji', 'kitna', 'aaya', 'aaye', 'mila', 'mile', 'payment', 'diya'];
const CURRENCY = new Set(['rupaye', 'rupaiye', 'rupay', 'rupee', 'rupees', 'rs', 'rupiya', 'rupya']);

const HONORIFICS = new Set(['ji', 'bhai', 'bhaiya', 'madam', 'sir']);
const POSTPOSITIONS = new Set(['ne', 'ka', 'ki', 'ko', 'se']);
// INTENTS §4 function words, plus words that sit before ka/se in valid queries.
const NOT_A_NAME = new Set([
  'kis', 'kaun', 'naam', 'kya', 'kitna', 'kitne', 'mera', 'apna', 'is', 'us', 'yeh', 'woh', 'mahine',
  'aaj', 'kal', 'abhi', 'subah', 'shaam', 'pehle', 'baad', 'phir', 'fir', 'wala', 'wale', 'wali',
  'payment', 'total', 'sirf', 'aakhiri', 'pichla', 'pichle', 'last', 'din', 'ghante', 'minute',
  'rupaye', 'paisa', 'paise', 'customer', 'koi', 'kisi', 'sab', 'unka', 'iska', 'uska',
  'phonepe', 'gpay', 'paytm', 'bhim', 'google', 'pay', 'pe',
]);

const PSP: [RegExp, PspApp][] = [
  [/(?:^| )(?:phonepe|phone pe)(?= |$)/, 'PhonePe'],
  [/(?:^| )(?:gpay|g pay|google pay)(?= |$)/, 'GPay'],
  [/(?:^| )paytm(?= |$)/, 'Paytm'],
  [/(?:^| )bhim(?= |$)/, 'BHIM'],
];

function words(s: string): string {
  return s.replace(/[?!।,;:.'"()₹]/g, ' ').split(/\s+/).filter(Boolean).join(' ');
}

function has(text: string, phrases: string[]): boolean {
  const padded = ` ${text} `;
  return phrases.some((p) => padded.includes(` ${p} `));
}

function detectPsp(text: string): PspApp | undefined {
  for (const [re, app] of PSP) if (re.test(text)) return app;
  return undefined;
}

function isNameToken(t: string): boolean {
  return /^[\p{L}\p{M}]+$/u.test(t) && t.length > 1 && !NOT_A_NAME.has(t) && !POSTPOSITIONS.has(t);
}

function detectName(tokens: string[], knownPayers: string[] | undefined): string | null {
  for (let i = 1; i < tokens.length; i++) {
    if (POSTPOSITIONS.has(tokens[i]) && isNameToken(tokens[i - 1])) return tokens[i - 1];
  }
  if (knownPayers && knownPayers.length) {
    const known = new Set(knownPayers.flatMap((p) => p.toLowerCase().split(/\s+/)).filter(Boolean));
    for (const t of tokens) if (isNameToken(t) && known.has(t)) return t;
  }
  return null;
}

function istDayStart(ms: number): number {
  return Math.floor((ms + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
}

// GET_SUMMARY keeps only a day or the last hour; any other window is ignored (INTENTS §4).
function periodOf(w: TimeWindow | null, now: number): Period {
  if (!w) return 'today_ist';
  // trailing hour only: "10 baje" is also 60 min wide but ends in the past or future.
  // Tolerance: normalize() read Date.now() a moment before parse() did.
  if (w.toMs - w.fromMs === HOUR && Math.abs(w.toMs - now) < 1000) return 'last_hour';
  // kal = [dayStart - 24h, dayStart - 1], checked before aaj, whose start is also a day start
  if (w.toMs + 1 === istDayStart(w.toMs + 1) && w.toMs + 1 - w.fromMs === DAY) return 'yesterday_ist';
  return 'today_ist';
}

function result(intent: Intent, slots: Record<string, unknown>, confidence: number, n: NormalizeResult): ParseResult {
  return { intent, slots, confidence, normalized: n, normalizedText: n.text };
}

export function parse(raw: string, opts?: { knownPayers?: string[] }): ParseResult {
  const stripped = stripTrigger(raw);
  if (stripped === null) {
    return result('IGNORED_NO_TRIGGER', {}, 1, { text: '', numbers: [], timeWindow: null });
  }

  const n = normalize(stripped);
  // normalize() reads Date.now(); read the same clock here for the default window.
  const now = Date.now();
  const s = words(stripped);
  const tokens = n.text.split(/\s+/).filter((t) => t && !HONORIFICS.has(t));

  if (has(s, MONEY_MOVING)) return result('OUT_OF_SCOPE', { moneyMoving: true }, 1, n);
  if (has(s, LEDGER_OUT_OF_SCOPE)) return result('OUT_OF_SCOPE', {}, 1, n);

  if (has(s, LANG_EN)) return result('SYSTEM_CONTROL', { action: 'LANG_EN' }, 1, n);
  if (has(s, LANG_HI)) return result('SYSTEM_CONTROL', { action: 'LANG_HI' }, 1, n);
  if (has(s, MUTE)) return result('SYSTEM_CONTROL', { action: 'MUTE' }, 1, n);
  if (s === 'bolo' || has(s, UNMUTE)) return result('SYSTEM_CONTROL', { action: 'UNMUTE' }, 1, n);
  const paymentWord = has(s, PAYMENT_WORDS);
  if (has(s, REPEAT) && !paymentWord) return result('SYSTEM_CONTROL', { action: 'REPEAT' }, 1, n);

  const amount = n.numbers.length > 0;
  if (
    (has(s, REPLAY_SUBJECT) && has(s, REPLAY_COMBINER)) ||
    has(s, REPLAY_ALONE) ||
    (has(s, REPEAT) && paymentWord && !amount)
  ) {
    return result('REPLAY_LAST', { count: 1 }, 1, n);
  }

  const name = detectName(tokens, opts?.knownPayers);
  const psp = detectPsp(s);

  if (has(s, SUMMARY_ALWAYS) || (!name && has(s, SUMMARY_KITNA))) {
    const slots: Record<string, unknown> = { period: periodOf(n.timeWindow, now) };
    if (psp) slots.psp = psp;
    return result('GET_SUMMARY', slots, 1, n);
  }

  if (name && (!amount || has(s, PAYER_ASK))) {
    const slots: Record<string, unknown> = { name };
    if (n.timeWindow) slots.window = n.timeWindow;
    return result('VERIFY_PAYER', slots, has(s, PAYER_KEYWORDS) ? 1 : 0.8, n);
  }

  if (amount) {
    const first = n.numbers[0];
    const slots: Record<string, unknown> = {
      paise: first * 100,
      window: n.timeWindow ?? { fromMs: now - DEFAULT_AMOUNT_WINDOW, toMs: now },
    };
    if (psp) slots.psp = psp;
    if (has(s, FOCUS_PAYER)) slots.focus = 'payer';

    let confidence = 1;
    if (!has(s, AMOUNT_KEYWORDS) && !slots.focus) confidence -= 0.2;
    const left = n.text.split(/\s+/);
    const after = left[left.indexOf(String(first)) + 1];
    if (!(after && CURRENCY.has(after)) && !stripped.includes('₹')) confidence -= 0.2;
    if (new Set(n.numbers).size > 1) confidence -= 0.2;
    return result('VERIFY_AMOUNT', slots, Math.round(confidence * 10) / 10, n);
  }

  // INTENTS §4 no-slot fallback: the resolver turns this into NEED_CLARIFY.
  return result('VERIFY_AMOUNT', {}, 0.4, n);
}
