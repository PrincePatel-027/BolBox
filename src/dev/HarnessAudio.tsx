// J's lane: audio sections (T3, T4). Append-only.
import { useState } from 'react';
import { playCautionChime, playConfirmChime, unlockAudio } from '../audio/chime';
import { loadVoices, speak } from '../audio/ttsEngine';
import type { Lang } from '../types';

// ---- T3: chimes and TTS engine ----

const HINDI_LINE = 'नमस्ते! एक सौ अस्सी रुपये मिले, जीपे, सुरेश कुमार।';
const HINGLISH_LINE = '180 rupaye mile — GPay, Suresh Kumar.';
const SUPPRESSED_LINE = 'Watchdog check.';
const LONG_LINE = [
  'Aaj dukaan mein bahut bheed thi aur kai log ek saath payment kar rahe the.',
  'Suresh Kumar ne GPay par ek sau assi rupaye bheje aur Priya Nair ne PhonePe par do sau pachaas.',
  'Uske baad Paytm par teen chhote payment aaye, aur BHIM par ek bada payment bhi aaya.',
  'Yeh line jaan-boojhkar lambi rakhi gayi hai taaki engine ise ek sau assi akshar par kaate.',
  'Agar yeh pura vaakya sunai de raha hai to kaatne ka niyam kaam nahi kar raha hai.',
].join(' ');

type Spoken = { text: string; voice: string; lang: string };

/** Runs fn while recording what speechSynthesis.speak() receives; can drop onend. */
async function withSpeakSpy(
  fn: () => Promise<void>,
  suppressOnEnd = false,
): Promise<Spoken | null> {
  const synth = (globalThis as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  if (!synth) {
    await fn();
    return null;
  }
  const original = synth.speak;
  let seen: Spoken | null = null;
  synth.speak = (u: SpeechSynthesisUtterance) => {
    seen = { text: u.text, voice: u.voice?.name ?? '(browser default)', lang: u.lang };
    if (suppressOnEnd) u.onend = null;
    original.call(synth, u);
  };
  try {
    await fn();
  } finally {
    synth.speak = original;
  }
  return seen;
}

function T3Section() {
  const [log, setLog] = useState<string[]>([]);
  const add = (line: string) => setLog((l) => [line, ...l].slice(0, 12));

  const run = (label: string, fn: () => Promise<void>) => async () => {
    const t0 = performance.now();
    try {
      await unlockAudio();
      await fn();
      add(`${label}: done in ${Math.round(performance.now() - t0)} ms`);
    } catch (e) {
      add(`${label}: ERROR ${(e as Error).message}`);
    }
  };

  const say = (label: string, text: string, lang: Lang, suppressOnEnd = false) =>
    run(label, async () => {
      const t0 = performance.now();
      const seen = await withSpeakSpy(() => speak(text, lang), suppressOnEnd);
      const ms = Math.round(performance.now() - t0);
      if (!seen) {
        add(`${label}: speechSynthesis missing, resolved at once`);
        return;
      }
      const watchdog = 2000 + 90 * seen.text.length;
      add(
        `${label}: ${text.length} chars in, ${seen.text.length} spoken, voice ${seen.voice} ` +
          `(${seen.lang}), ${ms} ms` + (suppressOnEnd ? `, watchdog window ${watchdog} ms` : ''),
      );
    });

  const listVoices = run('Load voices', async () => {
    const v = await loadVoices();
    const indian = v.filter((x) => /^(hi|en)[-_]IN$/i.test(x.lang));
    add(
      `Load voices: ${v.length} total; IN voices: ` +
        (indian.map((x) => `${x.name} (${x.lang}${x.localService ? ', local' : ''})`).join('; ') ||
          'none'),
    );
  });

  return (
    <div data-testid="harness-t3">
      <h3>T3 — chimes and TTS</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button onClick={run('Confirm chime', playConfirmChime)}>Confirm chime</button>
        <button onClick={run('Caution chime', playCautionChime)}>Caution chime</button>
        <button onClick={listVoices}>Load voices</button>
        <button onClick={say('Hindi line', HINDI_LINE, 'hi')}>Hindi line</button>
        <button onClick={say('Hinglish line', HINGLISH_LINE, 'hi')}>Romanised Hinglish line</button>
        <button onClick={say('400-char line', LONG_LINE, 'hi')}>
          400-char line (cut to 180)
        </button>
        <button onClick={say('Suppressed onend', SUPPRESSED_LINE, 'hi', true)}>
          Speak with onend suppressed
        </button>
      </div>
      <p>400-char line length: {LONG_LINE.length}</p>
      <ul data-testid="harness-t3-log">
        {log.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

export default function HarnessAudio() {
  return (
    <section>
      <h2>Audio</h2>
      <T3Section />
    </section>
  );
}
