import { describe, it } from 'vitest';

describe('parse: rules (T7a)', () => {
  it.todo('money-moving ask is matched first and returns OUT_OF_SCOPE even with an amount');
  it.todo('REPEAT is disqualified by payment words');
  it.todo('payer names are detected positionally, function words and numbers skipped');
  it.todo('UNMUTE only when the stripped sentence is exactly "bolo"');
  it.todo('no-slot fallback returns VERIFY_AMOUNT with confidence 0.4');
  it.todo('confidence rule subtracts 0.2 per weakness');
  it.todo("parse('abhi 180 aaya kya') (no trigger) returns IGNORED_NO_TRIGGER");
});

const rows: [number, string][] = [
  [1, 'abhi 180 aaya kya'],
  [2, 'bhaiya do sau ka de do'],
  [3, '180 aaya kya dekho zara'],
  [4, 'aaj ka total kitna hua'],
  [5, 'kya bola bolbox ne'],
  [6, ''],
  [7, 'BolBox, abhi 180 aaya kya?'],
  [8, 'bol box abhi 180 aaya kya'],
  [9, 'bolbox 180 aaya kya'],
  [10, 'बोलबॉक्स अभी १८० आया क्या'],
  [11, 'ball box abhi 180 aaya kya'],
  [12, 'BolBox, ek sau assi aaya kya'],
  [13, 'BolBox, dedh sau aaya kya'],
  [14, 'BolBox, dhai sau aaya kya'],
  [15, 'BolBox, 5 minute pehle dhai sau bheja tha'],
  [16, 'BolBox, sava sau aaya kya'],
  [17, 'BolBox, paune do sau aaya kya'],
  [18, 'BolBox, saadhe teen sau aaya kya'],
  [19, 'BolBox, paune hazaar aaya kya'],
  [20, 'BolBox, dhai hazaar aaya kya'],
  [21, 'BolBox, 1,250 rupaye aaya kya'],
  [22, 'BolBox, साठ रुपये आया क्या'],
  [23, 'BolBox, do sau aaye kya'],
  [24, 'BolBox, pachas rupaye mile kya'],
  [25, 'BolBox, abhi 500 rupaye aaya kya'],
  [26, 'BolBox, 500 aaya kya customer screenshot dikha raha hai'],
  [27, 'BolBox, paanch sau rupaye credit hua kya'],
  [28, 'BolBox, pichle ek ghante mein 120 aaya kya'],
  [29, 'BolBox, 10 minute pehle 150 aaya kya'],
  [30, 'BolBox, do ghante pehle 180 aaya tha kya'],
  [31, 'BolBox, kal 180 aaya tha kya'],
  [32, 'BolBox, abhi abhi kuch aaya kya 120'],
  [33, 'BolBox, Suresh ne kitna bheja'],
  [34, 'BolBox, Suresh ji ka payment aaya kya'],
  [35, 'BolBox, Sures bhai ne bheja kya'],
  [36, 'BolBox, pichla 150 kis naam se tha'],
  [37, 'BolBox, Rohit ne bheja kya'],
  [38, 'BolBox, Anita ka kitna aaya'],
  [39, 'BolBox, last payment dobara bolo'],
  [40, 'BolBox, pichla payment miss ho gaya'],
  [41, 'BolBox, aakhiri wala phir se bolo'],
  [42, 'BolBox, abhi kya aaya tha sunai nahi diya'],
  [43, 'BolBox, aaj subah se total kitna hua'],
  [44, 'BolBox, sirf PhonePe ka total batao'],
  [45, 'BolBox, GPay par aaj kitna aaya'],
  [46, 'BolBox, kal ka total kitna tha'],
  [47, 'BolBox, pichle ek ghante mein kitne payment aaye'],
  [48, 'BolBox, aaj ka total kitna hua (at 23:58 IST)'],
  [49, 'BolBox, chup ho jao'],
  [50, 'BolBox, bolo'],
  [51, 'BolBox, English mein bolo'],
  [52, 'BolBox, phir se bolo'],
  [53, 'BolBox, kal ka profit kitna tha'],
  [54, 'BolBox, mera mahine ka rent kitna hai'],
  [55, 'BolBox, Suresh ko 180 wapas bhej do'],
  [56, 'BolBox, 500 ka refund kar do'],
  [57, 'BolBox, Ramesh ka udhaar kitna hai'],
  [58, 'BolBox, kya'],
];

describe('parse: INTENTS §7 table, intent and slots (T7b)', () => {
  for (const [n, u] of rows) it.todo(`#${n} "${u}"`);
});

describe('parse: INTENTS §7 reply shapes (T9)', () => {
  for (const [n, u] of rows.filter(([n]) => n >= 7 && n <= 48)) it.todo(`#${n} reply shape for "${u}"`);
});
