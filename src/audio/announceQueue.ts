import type { Lang } from '../types';
import { playCautionChime, playConfirmChime } from './chime';
import { speak } from './ttsEngine';

export type QueueItem = {
  kind: 'payment' | 'reply';
  text: string;
  lang: Lang;
  chime?: 'confirm' | 'caution' | null;
  paise?: number;
  eventId?: string;
  onDone?: () => void;
};

export interface QueueHooks {
  onItemStart(item: QueueItem): void;
  onItemEnd(item: QueueItem): void;
  onIdle(): void;
}

export interface Speaker { play(item: QueueItem): Promise<void> }

const COALESCE_WINDOW_MS = 6000;
const COALESCE_AT = 4; // four or more payments inside the window (design 4.4)

/** Only payments that carry paise count toward, and join, a coalesced line. */
const hasPaise = (item: QueueItem) => typeof item.paise === 'number';

/** One queued entry. parts = the original items it stands for (several when coalesced). */
type Entry = { item: QueueItem; at: number; parts: QueueItem[] };

/** Default speaker: the item's chime, then speak(). Never rejects. */
const defaultSpeaker: Speaker = {
  async play(item) {
    try {
      if (item.chime === 'confirm') await playConfirmChime();
      else if (item.chime === 'caution') await playCautionChime();
    } catch {
      // A chime failure must not stop the speech.
    }
    await speak(item.text, item.lang);
  },
};

// The coalesced line from docs/INTENTS.md 5 (hi) and design.md 6 (en). It lives here because
// design 4.4 has the queue build the merged item.
// shortcut: renders paise / 100 as a plain number; switch to a shared formatter if one lands.
function coalescedText(n: number, paise: number, lang: Lang): string {
  const total = paise / 100;
  return lang === 'en'
    ? `${n} more payments — ${total} rupees in all.`
    : `Aur ${n} payment aaye — kul ${total} rupaye.`;
}

/**
 * One audio queue (design.md 4.4). Payments play ahead of waiting replies; a playing item is
 * never preempted. Four or more payments with paise enqueued inside 6 s merge every waiting
 * payment with paise from that window into one "Aur {n} payment aaye" item.
 *
 * Hooks: onItemStart(item) once per played item. onItemEnd fires once per ORIGINAL item, so a
 * coalesced item ends with one onItemEnd per merged payment (each with its own eventId and
 * onDone). The queue never calls onDone itself; onItemEnd does that (design 5). onIdle fires
 * when the last item ends. clear() drops waiting items; the playing one finishes.
 */
export function createAnnounceQueue(opts: { speaker?: Speaker; hooks: QueueHooks }): {
  enqueue(item: QueueItem): void; isBusy(): boolean; onIdle(cb: () => void): void; clear(): void;
} {
  const speaker = opts.speaker ?? defaultSpeaker;
  const { hooks } = opts;
  const payments: Entry[] = [];
  const replies: Entry[] = [];
  const paymentTimes: number[] = [];
  const idleListeners: Array<() => void> = [];
  let playing: Entry | null = null;

  // A throwing hook must not freeze the queue for the rest of the shift.
  const safe = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      console.error('[announceQueue] callback threw', e);
    }
  };

  function next(): void {
    const entry = payments.shift() ?? replies.shift();
    if (!entry) {
      playing = null;
      safe(() => hooks.onIdle());
      for (const cb of idleListeners) {
        if (playing) break; // a callback enqueued something; the queue is busy again
        safe(cb);
      }
      return;
    }
    playing = entry;
    safe(() => hooks.onItemStart(entry.item));
    let played: Promise<void>;
    try {
      played = Promise.resolve(speaker.play(entry.item));
    } catch (e) {
      played = Promise.reject(e);
    }
    played
      .catch((e) => console.error('[announceQueue] speaker failed', e))
      .then(() => {
        for (const part of entry.parts) safe(() => hooks.onItemEnd(part));
        next();
      });
  }

  /** Merges waiting payments from the window with the new one. False if there is nothing to merge. */
  function coalesce(item: QueueItem, now: number): boolean {
    const idx: number[] = [];
    payments.forEach((e, i) => {
      if (e.at > now - COALESCE_WINDOW_MS && hasPaise(e.item)) idx.push(i);
    });
    const parts = [...idx.flatMap((i) => payments[i].parts), item];
    if (parts.length < 2) return false; // a lone payment is announced normally
    const at = idx.length ? idx[0] : payments.length;
    for (let k = idx.length - 1; k >= 0; k--) payments.splice(idx[k], 1);
    const paise = parts.reduce((sum, p) => sum + (p.paise ?? 0), 0);
    const lang = parts[0].lang;
    const merged: QueueItem = {
      kind: 'payment',
      text: coalescedText(parts.length, paise, lang),
      lang,
      chime: parts[0].chime ?? null,
      paise,
    };
    payments.splice(at, 0, { item: merged, at: now, parts });
    return true;
  }

  return {
    enqueue(item) {
      const now = Date.now();
      if (item.kind === 'payment' && !hasPaise(item)) {
        // No paise (a simulator PENDING/FAILED row): keeps payment priority, never counted or
        // merged, plays as its own line (docs/INTENTS.md: never fold PENDING or FAILED into a total).
        payments.push({ item, at: now, parts: [item] });
      } else if (item.kind === 'payment') {
        paymentTimes.push(now);
        while (paymentTimes.length && paymentTimes[0] <= now - COALESCE_WINDOW_MS) {
          paymentTimes.shift();
        }
        const merged = paymentTimes.length >= COALESCE_AT && coalesce(item, now);
        if (!merged) payments.push({ item, at: now, parts: [item] });
      } else {
        replies.push({ item, at: now, parts: [item] });
      }
      if (!playing) next();
    },
    isBusy() {
      return playing !== null || payments.length > 0 || replies.length > 0;
    },
    onIdle(cb) {
      idleListeners.push(cb);
    },
    clear() {
      payments.length = 0;
      replies.length = 0;
      paymentTimes.length = 0;
    },
  };
}
