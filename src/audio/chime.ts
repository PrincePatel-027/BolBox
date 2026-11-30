// Web Audio chimes built from oscillators. No audio files, no fetch.
// Every function resolves and never throws, even with no AudioContext (Vitest, old browsers).

type Note = { freq: number; start: number; dur: number; type: OscillatorType };

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const g = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

/** Creates the shared AudioContext and resumes it. Call from a user gesture. */
export async function unlockAudio(): Promise<void> {
  const c = getContext();
  if (!c) return;
  try {
    if (c.state === 'suspended') await c.resume();
  } catch {
    // A blocked resume is not fatal: the chimes still resolve on their timer.
  }
}

function playNotes(notes: Note[]): Promise<void> {
  const c = getContext();
  if (!c) return Promise.resolve();
  const totalSec = Math.max(...notes.map((n) => n.start + n.dur));
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    // onended does not fire while the context is suspended, so a timer also resolves.
    const timer = setTimeout(finish, totalSec * 1000 + 100);
    try {
      const t0 = c.currentTime + 0.01;
      notes.forEach((n, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.freq, t0 + n.start);
        // Short attack and decay so the tone does not click.
        gain.gain.setValueAtTime(0.0001, t0 + n.start);
        gain.gain.exponentialRampToValueAtTime(0.3, t0 + n.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.start + n.dur);
        osc.connect(gain).connect(c.destination);
        if (i === notes.length - 1) {
          osc.onended = () => {
            clearTimeout(timer);
            finish();
          };
        }
        osc.start(t0 + n.start);
        osc.stop(t0 + n.start + n.dur + 0.02);
      });
    } catch {
      clearTimeout(timer);
      finish();
    }
  });
}

/** Short two-note rise, for a received payment. Resolves when the tone ends. */
export async function playConfirmChime(): Promise<void> {
  return playNotes([
    { freq: 880, start: 0, dur: 0.14, type: 'sine' },
    { freq: 1318.5, start: 0.12, dur: 0.22, type: 'sine' },
  ]);
}

/** One low tone, for a not-received or warning reply. Resolves when the tone ends. */
export async function playCautionChime(): Promise<void> {
  return playNotes([{ freq: 220, start: 0, dur: 0.5, type: 'triangle' }]);
}
