import type { Lang } from '../types';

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

export function createAnnounceQueue(opts: { speaker?: Speaker; hooks: QueueHooks }): {
  enqueue(item: QueueItem): void; isBusy(): boolean; onIdle(cb: () => void): void; clear(): void;
} {
  throw new Error('TODO T4');
}
