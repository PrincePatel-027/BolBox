import type { Lang } from '../types';

export async function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  throw new Error('TODO T3');
}

export async function speak(text: string, lang: Lang): Promise<void> {
  throw new Error('TODO T3');
}

export function cancel(): void {
  throw new Error('TODO T3');
}

export function setRate(rate: number): void {
  throw new Error('TODO T3');
}
