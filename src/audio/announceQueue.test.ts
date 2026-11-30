import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnnounceQueue, type QueueHooks, type QueueItem, type Speaker } from './announceQueue';
import { playCautionChime, playConfirmChime, unlockAudio } from './chime';
import { cancel, loadVoices, setRate, speak } from './ttsEngine';

/** A speaker whose play() promise the test resolves by hand. */
function fakeSpeaker() {
  const played: QueueItem[] = [];
  const pending: Array<() => void> = [];
  const speaker: Speaker = {
    play(item) {
      played.push(item);
      return new Promise<void>((resolve) => pending.push(resolve));
    },
  };
  const finishCurrent = async () => {
    pending.shift()?.();
    await vi.advanceTimersByTimeAsync(0);
  };
  return { speaker, played, finishCurrent };
}

function recordingHooks(events: string[] = []): QueueHooks & { events: string[] } {
  return {
    events,
    onItemStart: (i) => events.push(`start:${i.eventId ?? i.text}`),
    onItemEnd: (i) => events.push(`end:${i.eventId ?? i.text}`),
    onIdle: () => events.push('idle'),
  };
}

const pay = (id: string, rupees: number, psp = 'GPay', payer = 'Suresh Kumar'): QueueItem => ({
  kind: 'payment',
  text: `${rupees} rupaye mile — ${psp}, ${payer}.`,
  lang: 'hi',
  chime: 'confirm',
  paise: rupees * 100,
  eventId: id,
});
const replyItem = (text: string): QueueItem => ({ kind: 'reply', text, lang: 'hi', chime: null });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-30T14:00:00+05:30'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('announceQueue (T4, fake speaker)', () => {
  it('three payments play as three items in arrival order', async () => {
    const f = fakeSpeaker();
    const q = createAnnounceQueue({ speaker: f.speaker, hooks: recordingHooks() });
    // The 3-payment rush: about 2.5 s apart, all inside 6 s.
    q.enqueue(pay('a', 145, 'PhonePe'));
    await vi.advanceTimersByTimeAsync(2500);
    q.enqueue(pay('b', 1275, 'GPay'));
    await vi.advanceTimersByTimeAsync(2500);
    q.enqueue(pay('c', 195, 'Paytm'));
    expect(f.played.map((i) => i.eventId)).toEqual(['a']);
    await f.finishCurrent();
    await f.finishCurrent();
    await f.finishCurrent();
    expect(f.played.map((i) => i.eventId)).toEqual(['a', 'b', 'c']);
    expect(f.played.map((i) => i.text)).toEqual([
      '145 rupaye mile — PhonePe, Suresh Kumar.',
      '1275 rupaye mile — GPay, Suresh Kumar.',
      '195 rupaye mile — Paytm, Suresh Kumar.',
    ]);
    expect(q.isBusy()).toBe(false);
  });

  it('a reply enqueued during a payment plays after it', async () => {
    const f = fakeSpeaker();
    const q = createAnnounceQueue({ speaker: f.speaker, hooks: recordingHooks() });
    q.enqueue(pay('a', 180));
    q.enqueue(replyItem('Aaj 16 payment mein 2045 rupaye aaye hain.'));
    q.enqueue(pay('b', 60)); // a payment goes ahead of the still-waiting reply
    expect(f.played).toHaveLength(1);
    await f.finishCurrent();
    await f.finishCurrent();
    q.enqueue(pay('c', 90)); // arrives while the reply plays: the reply is not cut off
    expect(f.played.map((i) => i.kind)).toEqual(['payment', 'payment', 'reply']);
    await f.finishCurrent();
    await f.finishCurrent();
    expect(f.played.map((i) => i.eventId ?? i.kind)).toEqual(['a', 'b', 'reply', 'c']);
  });

  it('five payments inside 6 s produce two spoken items (first, then the Aur 4 payment aaye line)', async () => {
    const f = fakeSpeaker();
    const hooks = recordingHooks();
    const q = createAnnounceQueue({ speaker: f.speaker, hooks });
    const rupees = [180, 145, 1275, 195, 60];
    for (const [i, r] of rupees.entries()) {
      q.enqueue(pay(`p${i}`, r));
      await vi.advanceTimersByTimeAsync(1000);
    }
    await f.finishCurrent();
    await f.finishCurrent();
    await f.finishCurrent(); // nothing left: a third item would show up here
    expect(f.played).toHaveLength(2);
    expect(f.played[0].eventId).toBe('p0');
    expect(f.played[1].text).toBe('Aur 4 payment aaye — kul 1675 rupaye.');
    expect(f.played[1].paise).toBe(167500);
    // Every merged row still gets its own onItemEnd, so each can be marked announced.
    expect(hooks.events.filter((e) => e.startsWith('end:'))).toEqual([
      'end:p0', 'end:p1', 'end:p2', 'end:p3', 'end:p4',
    ]);
  });

  it('a payment with no paise is never counted or merged into the Aur N payment aaye total', async () => {
    const f = fakeSpeaker();
    const hooks = recordingHooks();
    const q = createAnnounceQueue({ speaker: f.speaker, hooks });
    const pending: QueueItem = {
      kind: 'payment',
      text: '450 rupaye PENDING — BHIM, Deepa. Credit nahi hua. (Simulator — asli PSP webhook baad mein.)',
      lang: 'hi',
      chime: 'caution',
      eventId: 'p3',
    };
    const items = [pay('p0', 45, 'PhonePe', 'Asha'), pay('p1', 275), pay('p2', 95), pending, pay('p4', 10)];
    for (const item of items) {
      q.enqueue(item);
      await vi.advanceTimersByTimeAsync(1000);
    }
    for (let k = 0; k < 4; k++) await f.finishCurrent(); // a 4th item would show up here
    expect(f.played.map((i) => i.text)).toEqual([
      '45 rupaye mile — PhonePe, Asha.',
      'Aur 3 payment aaye — kul 380 rupaye.',
      '450 rupaye PENDING — BHIM, Deepa. Credit nahi hua. (Simulator — asli PSP webhook baad mein.)',
    ]);
    expect(f.played[1].paise).toBe(38000);
    expect(f.played[2]).toBe(pending); // own line, own text and caution chime
    const ends = hooks.events.filter((e) => e.startsWith('end:'));
    expect([...ends].sort()).toEqual(['end:p0', 'end:p1', 'end:p2', 'end:p3', 'end:p4']);
  });

  it('a payment with no paise plays ahead of a waiting reply', async () => {
    const f = fakeSpeaker();
    const q = createAnnounceQueue({ speaker: f.speaker, hooks: recordingHooks() });
    q.enqueue(pay('a', 45));
    q.enqueue(replyItem('BolBox chup.'));
    q.enqueue({ kind: 'payment', text: '450 rupaye FAILED.', lang: 'hi', chime: 'caution', eventId: 'f' });
    await f.finishCurrent();
    await f.finishCurrent();
    await f.finishCurrent();
    expect(f.played.map((i) => i.eventId ?? i.text)).toEqual(['a', 'f', 'BolBox chup.']);
  });

  it('a speaker that resolves only via the watchdog still advances the queue', async () => {
    // Default speaker (chime + real ttsEngine.speak) over a speechSynthesis that never fires onend.
    const spoken: string[] = [];
    let cancels = 0;
    class FakeUtterance {
      text: string; lang = ''; rate = 1; voice: unknown = null;
      onend: (() => void) | null = null; onerror: unknown = null;
      constructor(t: string) { this.text = t; }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
      speak: (u: FakeUtterance) => spoken.push(u.text),
      cancel: () => { cancels++; },
      getVoices: () => [],
      addEventListener() {},
      removeEventListener() {},
    });
    const hooks = recordingHooks();
    const q = createAnnounceQueue({ hooks });
    const first = '180 rupaye mile — GPay, Suresh Kumar.';
    q.enqueue({ ...pay('a', 180), chime: null });
    q.enqueue(replyItem('Haan.'));
    await vi.advanceTimersByTimeAsync(0);
    expect(spoken).toEqual([first]);
    await vi.advanceTimersByTimeAsync(2000 + 90 * first.length - 10);
    expect(spoken).toHaveLength(1); // still inside the watchdog window
    await vi.advanceTimersByTimeAsync(20);
    expect(spoken).toEqual([first, 'Haan.']);
    await vi.advanceTimersByTimeAsync(2000 + 90 * 'Haan.'.length + 10);
    expect(cancels).toBe(2);
    expect(hooks.events.at(-1)).toBe('idle');
    expect(q.isBusy()).toBe(false);
  });

  it('onItemStart, onItemEnd and onIdle fire in order', async () => {
    const f = fakeSpeaker();
    const hooks = recordingHooks();
    const q = createAnnounceQueue({ speaker: f.speaker, hooks });
    q.onIdle(() => hooks.events.push('idle-cb'));
    q.enqueue(pay('a', 180));
    q.enqueue(replyItem('Theek hai.'));
    expect(q.isBusy()).toBe(true);
    await f.finishCurrent();
    await f.finishCurrent();
    expect(hooks.events).toEqual([
      'start:a', 'end:a', 'start:Theek hai.', 'end:Theek hai.', 'idle', 'idle-cb',
    ]);
    expect(q.isBusy()).toBe(false);
  });

  it('clear() drops waiting items and lets the playing one finish', async () => {
    const f = fakeSpeaker();
    const hooks = recordingHooks();
    const q = createAnnounceQueue({ speaker: f.speaker, hooks });
    q.enqueue(pay('a', 180));
    q.enqueue(pay('b', 60));
    q.clear();
    await f.finishCurrent();
    expect(f.played.map((i) => i.eventId)).toEqual(['a']);
    expect(hooks.events).toEqual(['start:a', 'end:a', 'idle']);
  });

  it('a speaker that rejects does not freeze the queue', async () => {
    const played: string[] = [];
    const speaker: Speaker = {
      play: (i) => (played.push(i.text), Promise.reject(new Error('boom'))),
    };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const q = createAnnounceQueue({ speaker, hooks: recordingHooks() });
    q.enqueue(replyItem('one'));
    q.enqueue(replyItem('two'));
    await vi.advanceTimersByTimeAsync(0);
    expect(played).toEqual(['one', 'two']);
    expect(q.isBusy()).toBe(false);
    err.mockRestore();
  });
});

describe('chime and ttsEngine (T3) without Web APIs', () => {
  it('never throw when AudioContext and speechSynthesis are missing', async () => {
    await expect(unlockAudio()).resolves.toBeUndefined();
    await expect(playConfirmChime()).resolves.toBeUndefined();
    await expect(playCautionChime()).resolves.toBeUndefined();
    await expect(loadVoices()).resolves.toEqual([]);
    await expect(speak('Haan.', 'hi')).resolves.toBeUndefined();
    expect(() => cancel()).not.toThrow();
    expect(() => setRate(1.2)).not.toThrow();
  });

  it('speak() cuts a long line to 180 chars at a sentence end and picks a hi-IN voice', async () => {
    const seen: Array<{ text: string; lang: string }> = [];
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string; lang = ''; rate = 1; voice: unknown = null;
      onend: (() => void) | null = null; onerror: unknown = null;
      constructor(t: string) { this.text = t; }
    });
    vi.stubGlobal('speechSynthesis', {
      speak: (u: { text: string; lang: string; onend: () => void }) => {
        seen.push({ text: u.text, lang: u.lang });
        u.onend();
      },
      cancel() {},
      getVoices: () => [
        { name: 'US', lang: 'en-US', localService: true },
        { name: 'Google हिन्दी', lang: 'hi-IN', localService: false },
      ],
      addEventListener() {},
      removeEventListener() {},
    });
    await speak('Pehla vaakya hai. '.repeat(30), 'hi');
    expect(seen[0].text.length).toBeLessThanOrEqual(180);
    expect(seen[0].text.endsWith('hai.')).toBe(true);
    expect(seen[0].lang).toBe('hi-IN');
  });
});
