import { MAX_REPLY_CHARS, type Lang } from '../types';

// speechSynthesis wrapper. Nothing here throws when speechSynthesis is missing (Vitest, Brave
// without voices): every call resolves or returns instead.

let voices: SpeechSynthesisVoice[] = [];
let rate = 1;

function getSynth(): SpeechSynthesis | null {
  const g = globalThis as unknown as { speechSynthesis?: SpeechSynthesis };
  return g.speechSynthesis ?? null;
}

function readVoices(synth: SpeechSynthesis): SpeechSynthesisVoice[] {
  try {
    return synth.getVoices() ?? [];
  } catch {
    return [];
  }
}

/** Resolves Chrome's voice list, which is [] on the first call, via voiceschanged or 1500 ms. */
export async function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = getSynth();
  if (!synth) return [];
  const now = readVoices(synth);
  if (now.length) {
    voices = now;
    return now;
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        synth.removeEventListener('voiceschanged', done);
      } catch {
        // ignore
      }
      voices = readVoices(synth);
      resolve(voices);
    };
    const timer = setTimeout(done, 1500);
    try {
      synth.addEventListener('voiceschanged', done);
    } catch {
      // No event support: the timer resolves.
    }
  });
}

/** hi: any hi-IN (local preferred), else en-IN, else the first voice. en: en-IN first. */
function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  const synth = getSynth();
  const list = voices.length ? voices : synth ? readVoices(synth) : [];
  const byTag = (tag: string) =>
    list.filter((v) => (v.lang ?? '').replace('_', '-').toLowerCase().startsWith(tag));
  const prefer = (arr: SpeechSynthesisVoice[]) => arr.find((v) => v.localService) ?? arr[0];
  const hi = byTag('hi-in');
  const en = byTag('en-in');
  for (const arr of lang === 'en' ? [en, hi] : [hi, en]) {
    if (arr.length) return prefer(arr);
  }
  return list[0] ?? null;
}

/** Cuts to MAX_REPLY_CHARS at the last sentence end under the cap (else last space). */
function capText(text: string): string {
  const t = text.trim();
  if (t.length <= MAX_REPLY_CHARS) return t;
  const head = t.slice(0, MAX_REPLY_CHARS);
  // A sentence end is . ! ? or the Devanagari danda, followed by a space or the end of head.
  let cut = -1;
  for (const m of head.matchAll(/[.!?\u0964](?=\s|$)/g)) cut = (m.index ?? -1) + 1;
  if (cut > 0) return head.slice(0, cut).trim();
  const space = head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head).trim();
}

/**
 * Speaks text (cut to 180 chars) and resolves on onend, or when the 2000 + 90 x length ms
 * watchdog fires (it calls speechSynthesis.cancel()). Resolves at once when speech is
 * unavailable. Rejects only on a real onerror; 'interrupted' and 'canceled' resolve.
 */
export async function speak(text: string, lang: Lang): Promise<void> {
  const synth = getSynth();
  const Utterance = (globalThis as unknown as {
    SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
  }).SpeechSynthesisUtterance;
  const spoken = capText(text);
  if (!synth || !Utterance || !spoken) return;

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(
      () =>
        settle(() => {
          try {
            synth.cancel();
          } catch {
            // ignore
          }
          resolve();
        }),
      2000 + 90 * spoken.length,
    );
    try {
      const u = new Utterance(spoken);
      const voice = pickVoice(lang);
      u.lang = voice?.lang ?? (lang === 'en' ? 'en-IN' : 'hi-IN');
      if (voice) u.voice = voice;
      u.rate = rate;
      u.onend = () => settle(resolve);
      u.onerror = (e) =>
        settle(() =>
          e.error === 'interrupted' || e.error === 'canceled'
            ? resolve()
            : reject(new Error(`speech error: ${e.error}`)),
        );
      synth.speak(u);
    } catch {
      settle(resolve);
    }
  });
}

/** Stops any utterance in progress. Used for mute only (design D5). */
export function cancel(): void {
  try {
    getSynth()?.cancel();
  } catch {
    // ignore
  }
}

/** Sets the speech rate for later utterances (Web Speech range 0.1 to 10). */
export function setRate(r: number): void {
  if (Number.isFinite(r)) rate = Math.min(10, Math.max(0.1, r));
}
