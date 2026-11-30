import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COOLDOWN_MS, type PaymentEvent, type VoiceState } from '../types';
import type { QueueItem, Speaker } from '../audio/announceQueue';
import { allRows, resetToSeed } from '../data/ledgerDb';
import type { Recognizer } from './recognition';
import { createVoiceStateMachine } from './voiceStateMachine';

const NOW = Date.UTC(2026, 10, 30, 8, 30); // 14:00 IST

class FakeRecognizer implements Recognizer {
  lang: 'hi-IN' | 'en-IN' = 'hi-IN';
  running = false;
  starts = 0;
  aborts = 0;
  onInterim: ((t: string) => void) | null = null;
  onFinal: ((t: string) => void) | null = null;
  onEnd: (() => void) | null = null;
  onError: ((c: string) => void) | null = null;
  start() { if (!this.running) { this.running = true; this.starts++; } }
  abort() { this.aborts++; this.end(); }
  isRunning() { return this.running; }
  end() { if (this.running) { this.running = false; this.onEnd?.(); } }
  say(t: string) { this.onFinal?.(t); }
}

/** Each play() waits until finish() is called. */
class FakeSpeaker implements Speaker {
  items: QueueItem[] = [];
  private pending: (() => void)[] = [];
  play(item: QueueItem) {
    this.items.push(item);
    return new Promise<void>((res) => this.pending.push(res));
  }
  finish() { this.pending.shift()?.(); }
}

function payment(over: Partial<PaymentEvent> = {}): PaymentEvent {
  return {
    event_id: `t-${Math.random()}`, utr: '431215699999', amount_paise: 18000, payer_name: 'Suresh Kumar',
    payer_vpa_masked: 'suresh***@okaxis', psp_app: 'GPay', status: 'RECEIVED',
    source_trust: 'SIMULATED', timestamp_ist: Date.now(), announced_at: null, ...over,
  };
}

// Real timers would let fake-indexeddb run; only Date and setTimeout are faked here.
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
// setImmediate is not faked and lets fake-indexeddb finish its work (Node global, no @types/node).
const realImmediate = (globalThis as unknown as { setImmediate: (fn: () => void) => void }).setImmediate;
async function until(cond: () => boolean, label: string) {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise<void>((r) => realImmediate(r));
  if (!cond()) throw new Error(`timed out waiting for ${label}`);
}

/** Finishes every queued item until the queue goes idle. */
async function drain(m: { getState(): VoiceState }) {
  for (let i = 0; i < 20 && m.getState() !== 'COOLDOWN_GUARD'; i++) {
    const n = speaker.items.length;
    speaker.finish();
    await until(() => speaker.items.length > n || m.getState() === 'COOLDOWN_GUARD', 'next item or idle');
  }
  await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
}

let rec: FakeRecognizer;
let speaker: FakeSpeaker;
let states: VoiceState[];

function setup(withSpeaker = true) {
  rec = new FakeRecognizer();
  speaker = new FakeSpeaker();
  const m = createVoiceStateMachine({ recognizer: rec, speaker: withSpeaker ? speaker : undefined });
  states = [];
  m.onStateChange((s) => states.push(s));
  m.start();
  return m;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(NOW);
  await resetToSeed();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('voiceStateMachine (T10, fake recogniser and fake speaker)', () => {
  it('an untriggered transcript leaves IDLE_LISTENING and restarts the recogniser', async () => {
    const m = setup();
    const lines: string[] = [];
    m.onTranscript((l) => lines.push(l));
    expect(m.getState()).toBe('IDLE_LISTENING');
    expect(rec.starts).toBe(1);

    await m.handleTranscript('abhi 180 aaya kya', 'mic');
    expect(m.getState()).toBe('IDLE_LISTENING');
    expect(speaker.items).toHaveLength(0);
    expect(lines).toContain('abhi 180 aaya kya — ignored (no trigger word)');

    rec.end(); // Chrome ends the session; the machine brings the mic back
    await tick(1000);
    expect(rec.starts).toBe(2);
    expect(rec.isRunning()).toBe(true);
  });

  it('a voice mute reaches MUTED with the recogniser still running', async () => {
    const m = setup();
    await m.handleTranscript('BolBox, chup ho jao', 'mic');
    expect(m.getState()).toBe('SPEAKING_RESPONSE');
    expect(rec.isRunning()).toBe(false); // gated while speaking
    expect(speaker.items[0].text).toBe('BolBox chup. Phir bolne ke liye bolo BolBox bolo.');
    expect(m.isMuted()).toBe(false); // confirmation first, then mute (D14)

    speaker.finish();
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    expect(m.isMuted()).toBe(true);
    await tick(COOLDOWN_MS);
    expect(m.getState()).toBe('MUTED');
    expect(rec.isRunning()).toBe(true);

    // a muted query shows in the strip and plays nothing
    await m.handleTranscript('BolBox, aaj ka total kitna hua', 'mic');
    expect(speaker.items).toHaveLength(1);
    expect(m.getState()).toBe('MUTED');
  });

  it('"BolBox, bolo" returns MUTED -> IDLE_LISTENING', async () => {
    const m = setup();
    await m.handleTranscript('BolBox, chup ho jao', 'mic');
    speaker.finish();
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    await tick(COOLDOWN_MS);
    expect(m.getState()).toBe('MUTED');

    await m.handleTranscript('BolBox, bolo', 'mic');
    expect(m.isMuted()).toBe(false);
    expect(speaker.items[1].text).toBe('Theek hai.');
    speaker.finish();
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    await tick(COOLDOWN_MS);
    expect(m.getState()).toBe('IDLE_LISTENING');
    expect(rec.isRunning()).toBe(true);
  });

  it('a speaker whose onend never fires still reaches COOLDOWN_GUARD via the watchdog', async () => {
    // Real queue + real ttsEngine.speak(); speechSynthesis never calls onend.
    const cancel = vi.fn();
    vi.stubGlobal('speechSynthesis', { speak: () => {}, cancel, getVoices: () => [] });
    vi.stubGlobal('SpeechSynthesisUtterance', class { onend = null; onerror = null; constructor(public text: string) {} });
    const m = setup(false);
    await m.handleTranscript('BolBox, abhi 500 rupaye aaya kya', 'mic');
    await until(() => m.getState() === 'SPEAKING_RESPONSE', 'speaking');
    const text = 'Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya. Apna UPI app check karein.';
    await tick(2000 + 90 * text.length);
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    expect(cancel).toHaveBeenCalled();
    await tick(COOLDOWN_MS);
    expect(m.getState()).toBe('IDLE_LISTENING');
    expect(rec.isRunning()).toBe(true);
  });

  it('a payment in MUTED is inserted silently', async () => {
    const m = setup();
    await m.handleTranscript('BolBox, chup ho jao', 'mic');
    speaker.finish();
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    await tick(COOLDOWN_MS);

    const e = payment({ event_id: 'muted-1' });
    await m.handlePaymentEvent(e);
    expect(speaker.items).toHaveLength(1); // only the mute confirmation
    expect(m.getState()).toBe('MUTED');
    const stored = (await allRows(100)).find((r) => r.event_id === 'muted-1');
    expect(stored?.announced_at).toBeNull();
  });

  it('a chip during an announcement queues its reply behind it', async () => {
    const m = setup();
    await m.handlePaymentEvent(payment({ event_id: 'pay-1' }));
    expect(m.getState()).toBe('ANNOUNCING_PAYMENT');
    expect(speaker.items[0]).toMatchObject({ kind: 'payment', text: '180 rupaye mile — GPay, Suresh Kumar.', chime: 'confirm' });
    expect(rec.isRunning()).toBe(false);

    await m.handleTranscript('BolBox, aaj ka total kitna hua', 'chip');
    expect(m.getState()).toBe('ANNOUNCING_PAYMENT'); // state left alone
    expect(speaker.items).toHaveLength(1); // the reply waits

    speaker.finish();
    await until(() => speaker.items.length === 2, 'reply');
    expect(speaker.items[1]).toMatchObject({ kind: 'reply', text: 'Aaj 17 payment mein 2225 rupaye aaye hain.' });
    expect(m.getState()).toBe('SPEAKING_RESPONSE');
    const row = (await allRows(100)).find((r) => r.event_id === 'pay-1');
    expect(row?.announced_at).toBe(NOW);

    speaker.finish();
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    expect(rec.isRunning()).toBe(false); // still gated during cooldown
    await tick(COOLDOWN_MS);
    expect(m.getState()).toBe('IDLE_LISTENING');
  });

  it('a not-found reply carries the caution chime; REPEAT says the last reply again', async () => {
    const m = setup();
    const results: string[] = [];
    m.onResult((r) => results.push(r.kind));
    await m.handleTranscript('BolBox, abhi 500 rupaye aaya kya', 'text');
    expect(speaker.items[0].chime).toBe('caution');
    expect(results).toEqual(['AMOUNT_NOT_FOUND']);
    speaker.finish();
    await m.handleTranscript('BolBox, phir se bolo', 'text');
    await until(() => speaker.items.length === 2, 'repeat');
    expect(speaker.items[1].text).toBe(speaker.items[0].text);
  });

  it('a no-speech end restarts the recogniser only after the backoff', async () => {
    setup();
    expect(rec.starts).toBe(1);
    rec.onError?.('no-speech');
    rec.end();
    await tick(499); // one no-speech in a row: 250 ms x 2
    expect(rec.starts).toBe(1);
    await tick(1);
    expect(rec.starts).toBe(2);

    // a second no-speech in a row doubles the backoff to 1000 ms
    rec.onError?.('no-speech');
    rec.end();
    await tick(999);
    expect(rec.starts).toBe(2);
    await tick(1);
    expect(rec.starts).toBe(3);

    // a heard sentence resets the streak: back to 500 ms
    rec.say('kuch bhi');
    await until(() => true, 'flush');
    rec.onError?.('no-speech');
    rec.end();
    await tick(499);
    expect(rec.starts).toBe(3);
    await tick(1);
    expect(rec.starts).toBe(4);
  });

  it('a no-speech end never restarts the mic while an item plays or in COOLDOWN_GUARD', async () => {
    const m = setup();
    // a restart already pending when the payment starts is cancelled by the gate
    rec.onError?.('no-speech');
    rec.end();
    await m.handlePaymentEvent(payment({ event_id: 'gate-1' }));
    expect(m.getState()).toBe('ANNOUNCING_PAYMENT');
    rec.onError?.('no-speech');
    rec.onEnd?.();
    await tick(5000); // well past any backoff; the item is still playing
    expect(rec.starts).toBe(1);
    expect(rec.isRunning()).toBe(false);

    speaker.finish();
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    rec.onError?.('no-speech');
    rec.onEnd?.();
    await tick(COOLDOWN_MS - 1);
    expect(rec.starts).toBe(1); // the cooldown timer owns this restart
    await tick(1);
    expect(m.getState()).toBe('IDLE_LISTENING');
    expect(rec.starts).toBe(2);
    await tick(5000);
    expect(rec.starts).toBe(2); // exactly one restart, no stray backoff start
  });

  it('a PENDING row in a 5-payment burst never joins the spoken total and keeps its note', async () => {
    const m = setup();
    const burst: [string, number, PaymentEvent['status']][] = [
      ['b-1', 18000, 'RECEIVED'], ['b-2', 4500, 'RECEIVED'], ['b-3', 27500, 'RECEIVED'],
      ['b-4', 45000, 'PENDING'], ['b-5', 9500, 'RECEIVED'],
    ];
    for (const [id, paise, status] of burst) {
      await m.handlePaymentEvent(payment({ event_id: id, amount_paise: paise, status, utr: status === 'RECEIVED' ? '431215699999' : null }));
    }
    await drain(m);
    const texts = speaker.items.map((x) => x.text);
    expect(texts[0]).toBe('180 rupaye mile — GPay, Suresh Kumar.');
    // the received rows waiting behind the first are merged without the ₹450: 45 + 275 + 95
    expect(texts).toContain('Aur 3 payment aaye — kul 415 rupaye.');
    const pending = speaker.items.filter((x) => /PENDING/.test(x.text));
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ kind: 'payment', chime: 'caution', eventId: 'b-4', paise: undefined });
    expect(pending[0].text).toMatch(/^450 rupaye PENDING — .*Simulator/);
    for (const t of texts.filter((x) => x !== pending[0].text)) expect(t).not.toMatch(/450|PENDING/);
    expect(speaker.items).toHaveLength(3);

    const rows = await allRows(100);
    for (const [id] of burst) expect(rows.find((r) => r.event_id === id)?.announced_at, id).toBe(NOW);
  });

  it('(h) a PENDING row arriving while a user reply waits plays before that reply (R2.4)', async () => {
    const m = setup();
    await m.handlePaymentEvent(payment({ event_id: 'h-1', amount_paise: 4500 }));
    await m.handleTranscript('BolBox, aaj ka total kitna hua', 'chip'); // queued behind h-1
    await m.handlePaymentEvent(payment({ event_id: 'h-2', amount_paise: 45000, status: 'PENDING', utr: null }));
    await drain(m);
    expect(speaker.items.map((x) => x.eventId ?? x.kind)).toEqual(['h-1', 'h-2', 'reply']);
    expect(speaker.items[1].text).toMatch(/PENDING.*Simulator/);
    const rows = await allRows(100);
    for (const id of ['h-1', 'h-2']) expect(rows.find((r) => r.event_id === id)?.announced_at, id).toBe(NOW);
  });

  it('(j) a PENDING row arriving while the MUTE line waits plays first, unmuted; nothing plays once muted (R8.2)', async () => {
    const m = setup();
    const mutedAtPlay: boolean[] = [];
    const play = speaker.play.bind(speaker);
    speaker.play = (item) => { mutedAtPlay.push(m.isMuted()); return play(item); };

    await m.handlePaymentEvent(payment({ event_id: 'j-1', amount_paise: 4500 }));
    await m.handleTranscript('BolBox, chup ho jao', 'chip'); // MUTE confirmation queued behind j-1
    await m.handlePaymentEvent(payment({ event_id: 'j-2', amount_paise: 45000, status: 'PENDING', utr: null }));
    await drain(m);
    expect(speaker.items.map((x) => x.eventId ?? x.kind)).toEqual(['j-1', 'j-2', 'reply']);
    expect(speaker.items[2].text).toBe('BolBox chup. Phir bolne ke liye bolo BolBox bolo.');
    expect(mutedAtPlay).toEqual([false, false, false]);
    expect(m.isMuted()).toBe(true);

    // once muted, neither a PENDING nor a RECEIVED row makes a sound
    await m.handlePaymentEvent(payment({ event_id: 'j-3', amount_paise: 45000, status: 'PENDING', utr: null }));
    await m.handlePaymentEvent(payment({ event_id: 'j-4', amount_paise: 4500 }));
    await tick(5000);
    expect(speaker.items).toHaveLength(3);
    const rows = await allRows(100);
    for (const id of ['j-1', 'j-2']) expect(rows.find((r) => r.event_id === id)?.announced_at, id).toBe(NOW);
    for (const id of ['j-3', 'j-4']) expect(rows.find((r) => r.event_id === id)?.announced_at, id).toBeNull(); // R1.5
  });

  for (const status of ['PENDING', 'RECEIVED'] as const) {
    it(`(n-${status[0]}) a ${status} row arriving while the MUTE line plays is never played (R8.2, R1.5)`, async () => {
      const m = setup();
      const mutedAtPlay: boolean[] = [];
      const play = speaker.play.bind(speaker);
      speaker.play = (item) => { mutedAtPlay.push(m.isMuted()); return play(item); };

      await m.handleTranscript('BolBox, chup ho jao', 'chip');
      expect(speaker.items).toHaveLength(1); // the mute line is playing
      await m.handlePaymentEvent(payment({
        event_id: 'n-1', amount_paise: 45000, status, utr: status === 'RECEIVED' ? '431215699999' : null,
      }));
      await m.handleTranscript('BolBox, aaj ka total kitna hua', 'chip'); // a reply waiting too
      speaker.finish();
      await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
      await tick(5000);
      expect(m.isMuted()).toBe(true);
      expect(m.getState()).toBe('MUTED');
      expect(speaker.items).toHaveLength(1);
      expect(mutedAtPlay).toEqual([false]);
      const row = (await allRows(100)).find((r) => r.event_id === 'n-1');
      expect(row).toBeDefined(); // still in the ledger
      expect(row?.announced_at).toBeNull();
    });
  }

  it('MUTE then UNMUTE right after: the unmute line still plays and the app ends unmuted', async () => {
    const m = setup();
    await m.handleTranscript('BolBox, chup ho jao', 'chip');
    await m.handleTranscript('BolBox, bolo', 'chip'); // before the mute line has finished
    await m.handlePaymentEvent(payment({ event_id: 'u-1', amount_paise: 4500 }));
    await drain(m);
    expect(speaker.items.map((x) => x.eventId ?? x.text)).toEqual([
      'BolBox chup. Phir bolne ke liye bolo BolBox bolo.', 'u-1', 'Theek hai.',
    ]);
    expect(m.isMuted()).toBe(false);
    await tick(COOLDOWN_MS);
    expect(m.getState()).toBe('IDLE_LISTENING');
    expect((await allRows(100)).find((r) => r.event_id === 'u-1')?.announced_at).toBe(NOW);
  });

  it('two network errors fall back to text only, and chips still answer', async () => {
    const m = setup();
    rec.onError?.('network');
    expect(m.getState()).toBe('IDLE_LISTENING');
    rec.onError?.('network');
    expect(m.getState()).toBe('FALLBACK_TEXT_ONLY');
    await m.handleTranscript('BolBox, last payment dobara bolo', 'chip');
    expect(speaker.items[0].text).toBe('Aakhiri payment 1 minute pehle Priya Nair se 120 rupaye Paytm par aaya.');
    speaker.finish();
    await until(() => m.getState() === 'COOLDOWN_GUARD', 'cooldown');
    await tick(COOLDOWN_MS);
    expect(m.getState()).toBe('FALLBACK_TEXT_ONLY');
    expect(rec.isRunning()).toBe(false);
  });
});
