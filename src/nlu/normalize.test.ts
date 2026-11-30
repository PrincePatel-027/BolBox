import { describe, it } from 'vitest';

describe('normalize (T6)', () => {
  describe('T6a digits, Devanagari keywords, commas', () => {
    it.todo('"१८०" -> 180');
    it.todo('"1,250" -> 1250');
    it.todo('"साठ रुपये" -> 60');
  });
  describe('T6b number words', () => {
    it.todo('"ek sau assi" -> 180 as one number');
    it.todo('"do sau pachaas" -> 250');
    it.todo('"pachas" -> 50');
    it.todo('"do hazaar" -> 2000');
  });
  describe('T6c fractions', () => {
    it.todo('"sava sau" -> 125');
    it.todo('"sava hazaar" -> 1250');
    it.todo('"dedh sau" -> 150');
    it.todo('"dedh hazaar" -> 1500');
    it.todo('"dhai sau" -> 250');
    it.todo('"dhai hazaar" -> 2500');
    it.todo('"saadhe teen sau" -> 350');
    it.todo('"saadhe char sau" -> 450');
    it.todo('"paune do sau" -> 175');
    it.todo('"paune paanch sau" -> 475');
    it.todo('"paune hazaar" -> 750');
  });
  describe('T6d time phrases', () => {
    it.todo('"abhi 180" -> 15-minute window');
    it.todo('"अभी 180" -> 15-minute window');
    it.todo('aaj bounds at a mocked 23:58 IST');
    it.todo('kal bounds at a mocked 23:58 IST');
    it.todo('"5 minute pehle dhai sau bheja tha" -> amount 250, not 5');
  });
});
