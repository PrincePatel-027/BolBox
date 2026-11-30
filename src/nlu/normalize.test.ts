import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalize } from './normalize';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// 30 Nov 2026, 14:00 IST = 08:30 UTC
const NOW = Date.UTC(2026, 10, 30, 8, 30);
const TODAY_IST = Date.UTC(2026, 10, 29, 18, 30); // 30 Nov 00:00 IST
// 30 Nov 2026, 23:58 IST = 18:28 UTC
const LATE = Date.UTC(2026, 10, 30, 18, 28);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('normalize (T6)', () => {
  describe('T6a digits, Devanagari keywords, commas', () => {
    it('"१८०" -> 180', () => {
      expect(normalize('१८०').numbers).toEqual([180]);
    });
    it('"1,250" -> 1250', () => {
      expect(normalize('1,250').numbers).toEqual([1250]);
      expect(normalize('12,500 rupaye').numbers).toEqual([12500]);
    });
    it('"साठ रुपये" -> 60', () => {
      const r = normalize('साठ रुपये आया क्या');
      expect(r.numbers).toEqual([60]);
      expect(r.text).toBe('60 rupaye आया क्या');
    });
    it('every Devanagari number word in INTENTS §3b-pre', () => {
      const words: [string, number][] = [
        ['एक', 1], ['दो', 2], ['तीन', 3], ['चार', 4], ['पाँच', 5], ['पांच', 5], ['छह', 6],
        ['सात', 7], ['आठ', 8], ['नौ', 9], ['दस', 10], ['बीस', 20], ['पच्चीस', 25], ['तीस', 30],
        ['चालीस', 40], ['पचास', 50], ['साठ', 60], ['सत्तर', 70], ['अस्सी', 80], ['नब्बे', 90],
        ['सौ', 100], ['हज़ार', 1000], ['हजार', 1000],
      ];
      for (const [w, v] of words) expect(normalize(`${w} रुपये`).numbers, w).toEqual([v]);
    });
    it('Devanagari rupee words map to rupaye', () => {
      for (const w of ['रुपये', 'रुपए', 'रुपया']) expect(normalize(`50 ${w}`).text, w).toBe('50 rupaye');
    });
    it('"एक सौ अस्सी" -> 180', () => {
      expect(normalize('एक सौ अस्सी').numbers).toEqual([180]);
    });
    it('₹ sign keeps the number', () => {
      expect(normalize('₹500 aaya').numbers).toEqual([500]);
    });
    it('unknown words are left alone and do not crash', () => {
      expect(normalize('xyz qwerty kuch bhi')).toEqual({ text: 'xyz qwerty kuch bhi', numbers: [], timeWindow: null });
    });
  });

  describe('T6b number words', () => {
    it('"ek sau assi" -> 180 as one number', () => {
      expect(normalize('ek sau assi aaya kya').numbers).toEqual([180]);
    });
    it('"do sau pachaas" -> 250', () => {
      expect(normalize('do sau pachaas').numbers).toEqual([250]);
    });
    it('"pachas" -> 50', () => {
      expect(normalize('pachas rupaye mile kya').numbers).toEqual([50]);
    });
    it('"do hazaar" -> 2000', () => {
      expect(normalize('do hazaar').numbers).toEqual([2000]);
    });
    it('multipliers: do sau 200, teen sau 300, paanch sau 500, ek hazaar das 1010', () => {
      expect(normalize('do sau aaye kya').numbers).toEqual([200]);
      expect(normalize('teen sau').numbers).toEqual([300]);
      expect(normalize('paanch sau rupaye credit hua kya').numbers).toEqual([500]);
      expect(normalize('ek hazaar das').numbers).toEqual([1010]);
    });
    it('additive rule also takes a digit after sau', () => {
      expect(normalize('ek sau 80').numbers).toEqual([180]);
    });
    it('every INTENTS §3c word and the R3.5 variants', () => {
      const words: [string, number][] = [
        ['ek', 1], ['do', 2], ['teen', 3], ['char', 4], ['chaar', 4], ['paanch', 5], ['panch', 5],
        ['chhe', 6], ['che', 6], ['saat', 7], ['aath', 8], ['nau', 9], ['das', 10], ['gyarah', 11],
        ['barah', 12], ['terah', 13], ['chaudah', 14], ['pandrah', 15], ['solah', 16], ['satrah', 17],
        ['atharah', 18], ['unnis', 19], ['bees', 20], ['pachees', 25], ['tees', 30], ['chalees', 40],
        ['pachaas', 50], ['pachas', 50], ['panchas', 50], ['saath', 60], ['sath', 60], ['sattar', 70],
        ['assi', 80], ['nabbe', 90], ['sau', 100], ['hazaar', 1000],
      ];
      for (const [w, v] of words) expect(normalize(`${w} rupaye`).numbers, w).toEqual([v]);
    });
    it('English number words', () => {
      const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
        'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
        'nineteen', 'twenty'];
      words.forEach((w, k) => expect(normalize(`${w} rupaye`).numbers, w).toEqual([k + 1]));
      expect(normalize('fifty rupaye').numbers).toEqual([50]);
      expect(normalize('two hundred').numbers).toEqual([200]);
      expect(normalize('five thousand').numbers).toEqual([5000]);
    });
    it('saath vs sau: saath before a number word is sau, otherwise 60', () => {
      expect(normalize('ek saath assi').numbers).toEqual([180]);
      expect(normalize('saath rupaye').numbers).toEqual([60]);
      expect(normalize('sath rupaye').numbers).toEqual([60]);
    });
    it('imperative "do" is not a number', () => {
      expect(normalize('suresh ko 180 wapas bhej do').numbers).toEqual([180]);
      expect(normalize('500 ka refund kar do').numbers).toEqual([500]);
    });
    it('a number tied to wala / number / percent is dropped', () => {
      expect(normalize('5 wala 180 aaya').numbers).toEqual([180]);
      expect(normalize('10 percent 180').numbers).toEqual([180]);
      expect(normalize('3 number 180').numbers).toEqual([180]);
    });
  });

  describe('T6c fractions', () => {
    const cases: [string, number][] = [
      ['sava sau', 125], ['sava hazaar', 1250], ['dedh sau', 150], ['dedh hazaar', 1500],
      ['dhai sau', 250], ['dhai hazaar', 2500], ['saadhe teen sau', 350], ['saadhe char sau', 450],
      ['paune do sau', 175], ['paune paanch sau', 475], ['paune hazaar', 750],
    ];
    for (const [phrase, v] of cases) {
      it(`"${phrase}" -> ${v}`, () => {
        expect(normalize(`${phrase} aaya kya`).numbers).toEqual([v]);
      });
    }
    it('spelling variants sadhe, saade, dhaai, derh', () => {
      expect(normalize('sadhe teen sau').numbers).toEqual([350]);
      expect(normalize('saade teen sau').numbers).toEqual([350]);
      expect(normalize('dhaai sau').numbers).toEqual([250]);
      expect(normalize('derh sau').numbers).toEqual([150]);
    });
    it('a fraction word with no unit after it is left alone', () => {
      expect(normalize('dhai').numbers).toEqual([]);
    });
  });

  describe('T6d time phrases', () => {
    const last15 = { fromMs: NOW - 15 * MIN, toMs: NOW };

    it('"abhi 180" -> 15-minute window', () => {
      expect(normalize('abhi 180 aaya kya')).toEqual({ text: '180 aaya kya', numbers: [180], timeWindow: last15 });
    });
    it('"अभी 180" -> 15-minute window', () => {
      expect(normalize('अभी १८० आया क्या')).toEqual({ text: '180 आया क्या', numbers: [180], timeWindow: last15 });
    });
    it('"abhi abhi" and "just now" -> 15-minute window', () => {
      expect(normalize('abhi abhi kuch aaya kya 120')).toEqual({ text: 'kuch aaya kya 120', numbers: [120], timeWindow: last15 });
      expect(normalize('just now 120').timeWindow).toEqual(last15);
    });
    it('no time phrase -> timeWindow null', () => {
      expect(normalize('180 aaya kya').timeWindow).toBeNull();
    });
    it('"N minute pehle" -> now - N min, ± 5 min', () => {
      expect(normalize('10 minute pehle 150 aaya kya').timeWindow).toEqual({ fromMs: NOW - 15 * MIN, toMs: NOW - 5 * MIN });
      expect(normalize('10 min pehle 150').timeWindow).toEqual({ fromMs: NOW - 15 * MIN, toMs: NOW - 5 * MIN });
    });
    it('"N ghante pehle" -> now - N h, ± 15 min', () => {
      const r = normalize('do ghante pehle 180 aaya tha kya');
      expect(r.numbers).toEqual([180]);
      expect(r.timeWindow).toEqual({ fromMs: NOW - 2 * HOUR - 15 * MIN, toMs: NOW - 2 * HOUR + 15 * MIN });
      expect(normalize('2 hour pehle 180').timeWindow).toEqual(r.timeWindow);
    });
    it('"pichle ek ghante" and "last one hour" -> last 60 minutes', () => {
      const r = normalize('pichle ek ghante mein 120 aaya kya');
      expect(r).toEqual({ text: '120 aaya kya', numbers: [120], timeWindow: { fromMs: NOW - HOUR, toMs: NOW } });
      expect(normalize('last one hour 120').timeWindow).toEqual({ fromMs: NOW - HOUR, toMs: NOW });
    });
    it('"pichle N minute" -> last N minutes', () => {
      expect(normalize('pichle 20 minute mein 120').timeWindow).toEqual({ fromMs: NOW - 20 * MIN, toMs: NOW });
    });
    it('"N baje" -> that hour today in IST, ± 30 min', () => {
      const at = TODAY_IST + 10 * HOUR;
      expect(normalize('10 baje 180 aaya').timeWindow).toEqual({ fromMs: at - 30 * MIN, toMs: at + 30 * MIN });
    });
    it('"aaj", "aaj subah se", "subah se", "today" -> IST midnight to now', () => {
      for (const p of ['aaj', 'aaj subah se', 'subah se', 'today']) {
        const r = normalize(`${p} total kitna hua`);
        expect(r.timeWindow, p).toEqual({ fromMs: TODAY_IST, toMs: NOW });
        expect(r.text, p).toBe('total kitna hua');
      }
    });
    it('"kal" -> the previous IST calendar day', () => {
      expect(normalize('kal 180 aaya tha kya').timeWindow).toEqual({ fromMs: TODAY_IST - DAY, toMs: TODAY_IST - 1 });
    });
    it('aaj bounds at a mocked 23:58 IST', () => {
      vi.setSystemTime(LATE);
      expect(normalize('aaj ka total kitna hua').timeWindow).toEqual({ fromMs: TODAY_IST, toMs: LATE });
    });
    it('kal bounds at a mocked 23:58 IST', () => {
      vi.setSystemTime(LATE);
      expect(normalize('kal ka total').timeWindow).toEqual({ fromMs: TODAY_IST - DAY, toMs: TODAY_IST - 1 });
    });
    it('aaj rolls over at IST midnight, not UTC midnight', () => {
      vi.setSystemTime(TODAY_IST + DAY + MIN); // 1 Dec 00:01 IST
      expect(normalize('aaj').timeWindow).toEqual({ fromMs: TODAY_IST + DAY, toMs: TODAY_IST + DAY + MIN });
    });
    it('"5 minute pehle dhai sau bheja tha" -> amount 250, not 5', () => {
      expect(normalize('5 minute pehle dhai sau bheja tha')).toEqual({
        text: '250 bheja tha',
        numbers: [250],
        timeWindow: { fromMs: NOW - 10 * MIN, toMs: NOW },
      });
    });
  });
});
