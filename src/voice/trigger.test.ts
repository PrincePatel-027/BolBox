import { describe, it } from 'vitest';

describe('stripTrigger (T5, INTENTS §7 #1-#11)', () => {
  it.todo('#1 "abhi 180 aaya kya" -> null');
  it.todo('#2 "bhaiya do sau ka de do" -> null');
  it.todo('#3 "180 aaya kya dekho zara" -> null');
  it.todo('#4 "aaj ka total kitna hua" -> null');
  it.todo('#5 "kya bola bolbox ne" (trigger not first) -> null');
  it.todo('#6 "" (empty / silence) -> null');
  it.todo('#7 "BolBox, abhi 180 aaya kya?" -> gate passes');
  it.todo('#8 "bol box abhi 180 aaya kya" -> gate passes');
  it.todo('#9 "bolbox 180 aaya kya" -> gate passes');
  it.todo('#10 "बोलबॉक्स अभी १८० आया क्या" -> gate passes');
  it.todo('#11 "ball box abhi 180 aaya kya" (ASR drift) -> gate passes');
});
