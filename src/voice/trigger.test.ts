import { describe, expect, it } from 'vitest';
import { stripTrigger } from './trigger';

describe('stripTrigger (T5, INTENTS §7 #1-#11)', () => {
  it('#1 "abhi 180 aaya kya" -> null', () => {
    expect(stripTrigger('abhi 180 aaya kya')).toBeNull();
  });
  it('#2 "bhaiya do sau ka de do" -> null', () => {
    expect(stripTrigger('bhaiya do sau ka de do')).toBeNull();
  });
  it('#3 "180 aaya kya dekho zara" -> null', () => {
    expect(stripTrigger('180 aaya kya dekho zara')).toBeNull();
  });
  it('#4 "aaj ka total kitna hua" -> null', () => {
    expect(stripTrigger('aaj ka total kitna hua')).toBeNull();
  });
  it('#5 "kya bola bolbox ne" (trigger not first) -> null', () => {
    expect(stripTrigger('kya bola bolbox ne')).toBeNull();
  });
  it('#6 "" (empty / silence) -> null', () => {
    expect(stripTrigger('')).toBeNull();
  });
  it('#7 "BolBox, abhi 180 aaya kya?" -> gate passes', () => {
    expect(stripTrigger('BolBox, abhi 180 aaya kya?')).toBe('abhi 180 aaya kya');
  });
  it('#8 "bol box abhi 180 aaya kya" -> gate passes', () => {
    expect(stripTrigger('bol box abhi 180 aaya kya')).toBe('abhi 180 aaya kya');
  });
  it('#9 "bolbox 180 aaya kya" -> gate passes', () => {
    expect(stripTrigger('bolbox 180 aaya kya')).toBe('180 aaya kya');
  });
  it('#10 "बोलबॉक्स अभी १८० आया क्या" -> gate passes', () => {
    expect(stripTrigger('बोलबॉक्स अभी १८० आया क्या')).toBe('अभी १८० आया क्या');
  });
  it('#11 "ball box abhi 180 aaya kya" (ASR drift) -> gate passes', () => {
    expect(stripTrigger('ball box abhi 180 aaya kya')).toBe('abhi 180 aaya kya');
  });
});
