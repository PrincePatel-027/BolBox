import type { TimeWindow } from '../types';

export type NormalizeResult = {
  text: string;
  numbers: number[];
  timeWindow: TimeWindow | null;
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const IST_OFFSET = 330 * MIN;

const DEV_DIGITS = '०१२३४५६७८९';

// INTENTS §3b-pre
const DEV_WORDS: [string, string][] = [
  ['एक', 'ek'], ['दो', 'do'], ['तीन', 'teen'], ['चार', 'char'], ['पाँच', 'paanch'],
  ['पांच', 'paanch'], ['छह', 'chhe'], ['सात', 'saat'], ['आठ', 'aath'], ['नौ', 'nau'],
  ['दस', 'das'], ['बीस', 'bees'], ['पच्चीस', 'pachees'], ['तीस', 'tees'], ['चालीस', 'chalees'],
  ['पचास', 'pachaas'], ['साठ', 'saath'], ['सत्तर', 'sattar'], ['अस्सी', 'assi'], ['नब्बे', 'nabbe'],
  ['सौ', 'sau'], ['हज़ार', 'hazaar'], ['हजार', 'hazaar'],
  ['अभी', 'abhi'], ['आज', 'aaj'], ['कल', 'kal'],
  ['रुपये', 'rupaye'], ['रुपए', 'rupaye'], ['रुपया', 'rupaye'],
];

// INTENTS §3c plus R3.5 spelling variants and the English words
const UNITS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7,
  aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, pachees: 25, tees: 30,
  chalees: 40, pachaas: 50, pachas: 50, panchas: 50, sattar: 70, assi: 80, nabbe: 90,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, fifty: 50,
};
const MULTIPLIERS: Record<string, number> = { sau: 100, hundred: 100, hazaar: 1000, thousand: 1000 };
const SAATH = new Set(['saath', 'sath']);

// INTENTS §3d
const FRACTIONS: Record<string, string> = {
  sava: 'sava', dedh: 'dedh', derh: 'dedh', dhai: 'dhai', dhaai: 'dhai',
  saadhe: 'saadhe', sadhe: 'saadhe', saade: 'saadhe', paune: 'paune',
};

// `do` is also the imperative "give/do" (bhej do, kar do); count it only before these
const DO_CONTEXT = new Set([
  'minute', 'minutes', 'min', 'mins', 'ghante', 'ghanta', 'hour', 'hours', 'baje',
  'rupaye', 'rupee', 'rupees', 'rs', 'payment',
]);

const DROP_UNITS = new Set(['wala', 'wale', 'wali', 'number', 'percent']);

type Token =
  | { type: 'unit'; v: number }
  | { type: 'mult'; v: number }
  | { type: 'frac'; f: string };

function isDigits(t: string): boolean {
  return /^\d+$/.test(t);
}

function isNumberWord(t: string | undefined): boolean {
  if (!t) return false;
  return isDigits(t) || t in UNITS || t in MULTIPLIERS || t in FRACTIONS || SAATH.has(t);
}

function classify(tokens: string[], j: number): Token | null {
  const tok = tokens[j];
  const next = tokens[j + 1];
  if (tok === undefined) return null;
  if (SAATH.has(tok)) return isNumberWord(next) ? { type: 'mult', v: 100 } : { type: 'unit', v: 60 };
  if (tok in MULTIPLIERS) return { type: 'mult', v: MULTIPLIERS[tok] };
  if (tok in FRACTIONS) return { type: 'frac', f: FRACTIONS[tok] };
  if (isDigits(tok)) return { type: 'unit', v: Number(tok) };
  if (tok === 'do' && !(isNumberWord(next) || (next !== undefined && DO_CONTEXT.has(next)))) return null;
  if (tok in UNITS) return { type: 'unit', v: UNITS[tok] };
  return null;
}

function readNumber(tokens: string[], i: number): { value: number; end: number } | null {
  let j = i;
  let total = 0;
  let unit: number | null = null;
  let frac: string | null = null;
  let usedMult = false;
  let end = i;

  while (j < tokens.length) {
    const c = classify(tokens, j);
    if (!c) break;
    if (c.type === 'frac') {
      if (frac !== null || unit !== null) break;
      frac = c.f;
      j++;
      continue;
    }
    if (c.type === 'unit') {
      if (unit !== null) break;
      const after = classify(tokens, j + 1);
      if (usedMult && frac === null && (!after || after.type !== 'mult')) {
        if (c.v >= 1 && c.v <= 99) {
          total += c.v;
          end = j + 1;
        }
        break;
      }
      unit = c.v;
      j++;
      continue;
    }
    let factor: number;
    if (frac === 'sava') factor = (unit ?? 1) + 0.25;
    else if (frac === 'dedh') factor = 1.5;
    else if (frac === 'dhai') factor = 2.5;
    else if (frac === 'saadhe') {
      if (unit === null) break;
      factor = unit + 0.5;
    } else if (frac === 'paune') factor = unit === null ? 0.75 : unit - 0.25;
    else factor = unit ?? 1;
    total += factor * c.v;
    usedMult = true;
    unit = null;
    frac = null;
    j++;
    end = j;
  }

  if (usedMult) return { value: Math.round(total), end };
  const first = classify(tokens, i);
  if (first && first.type === 'unit') return { value: first.v, end: i + 1 };
  return null;
}

function istDayStart(nowMs: number): number {
  return Math.floor((nowMs + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
}

// INTENTS §3e, most specific first
const TIME_RULES: [RegExp, (n: number, now: number) => TimeWindow][] = [
  [/(?<=\s)(?:pichle|last) (\d+) (?:ghante|ghanta|ghanton|hour|hours)(?: (?:mein|me|se))?(?=\s)/,
    (n, now) => ({ fromMs: now - n * HOUR, toMs: now })],
  [/(?<=\s)(?:pichle|last) (\d+) (?:minute|minutes|min|mins)(?: (?:mein|me|se))?(?=\s)/,
    (n, now) => ({ fromMs: now - n * MIN, toMs: now })],
  [/(?<=\s)(\d+) (?:minute|minutes|min|mins) (?:pehle|pahle|ago)(?=\s)/,
    (n, now) => ({ fromMs: now - n * MIN - 5 * MIN, toMs: now - n * MIN + 5 * MIN })],
  [/(?<=\s)(\d+) (?:ghante|ghanta|hour|hours) (?:pehle|pahle|ago)(?=\s)/,
    (n, now) => ({ fromMs: now - n * HOUR - 15 * MIN, toMs: now - n * HOUR + 15 * MIN })],
  [/(?<=\s)(\d+) baje(?=\s)/,
    (n, now) => {
      const at = istDayStart(now) + n * HOUR;
      return { fromMs: at - 30 * MIN, toMs: at + 30 * MIN };
    }],
  [/(?<=\s)(?:aaj subah se|subah se|aaj|today)(?=\s)/,
    (_n, now) => ({ fromMs: istDayStart(now), toMs: now })],
  [/(?<=\s)(?:abhi abhi|abhi|just now)(?=\s)/,
    (_n, now) => ({ fromMs: now - 15 * MIN, toMs: now })],
  [/(?<=\s)kal(?=\s)/,
    (_n, now) => ({ fromMs: istDayStart(now) - DAY, toMs: istDayStart(now) - 1 })],
];

export function normalize(text: string): NormalizeResult {
  let s = text.toLowerCase();
  s = s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
  for (const [dev, lat] of DEV_WORDS) {
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{M}])${dev}(?![\\p{L}\\p{M}])`, 'gu'), lat);
  }
  s = s.replace(/(\d),(?=\d)/g, '$1');
  s = s.replace(/₹/g, ' ');
  s = s.replace(/[?!।,;:"'()]/g, ' ').replace(/(?<!\d)\.|\.(?!\d)/g, ' ');

  const tokens = s.split(/\s+/).filter(Boolean);
  const resolved: string[] = [];
  for (let i = 0; i < tokens.length;) {
    const n = readNumber(tokens, i);
    if (n) {
      resolved.push(String(n.value));
      i = n.end;
    } else {
      resolved.push(tokens[i]);
      i++;
    }
  }

  const now = Date.now();
  let rest = ` ${resolved.join(' ')} `;
  let timeWindow: TimeWindow | null = null;
  for (const [re, toWindow] of TIME_RULES) {
    const m = re.exec(rest);
    if (!m) continue;
    if (timeWindow === null) timeWindow = toWindow(Number(m[1] ?? 0), now);
    rest = rest.slice(0, m.index) + rest.slice(m.index + m[0].length);
  }

  const left = rest.split(/\s+/).filter(Boolean);
  const numbers: number[] = [];
  left.forEach((t, k) => {
    if (isDigits(t) && !DROP_UNITS.has(left[k + 1] ?? '')) numbers.push(Number(t));
  });

  return { text: left.join(' '), numbers, timeWindow };
}
