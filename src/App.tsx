import { useEffect, useRef, useState } from 'react';
import { simulatorAdapter } from './adapters/simulatorAdapter';
import { unlockAudio } from './audio/chime';
import { loadVoices } from './audio/ttsEngine';
import CounterMirror from './components/CounterMirror';
import FakeScreenshotModal from './components/FakeScreenshotModal';
import QuickSpeak from './components/QuickSpeak';
import SimulatorDrawer from './components/SimulatorDrawer';
import { resetToSeed, seedIfEmpty } from './data/ledgerDb';
import type { Lang, ResolvedResult, VoiceState } from './types';
import { isSupported, micLikelyBlocked } from './voice/recognition';
import { createVoiceStateMachine } from './voice/voiceStateMachine';

// One machine for the page. It owns the mic, the queue, mute and the voice state.
const machine = createVoiceStateMachine();
const micUnavailable = !isSupported() || micLikelyBlocked();

// Chrome on Android needs the first utterance inside a user gesture (design.md 4.8).
function warmUpSpeech() {
  if (typeof speechSynthesis === 'undefined') return;
  const u = new SpeechSynthesisUtterance('BolBox');
  u.volume = 0.01;
  speechSynthesis.speak(u);
}

// R17: keep the screen on during a shift. Missing or rejected API: just continue.
function requestWakeLock() {
  const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<unknown> } };
  if (!nav.wakeLock) return;
  const request = () => { nav.wakeLock?.request('screen').catch(() => {}); };
  request();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') request();
  });
}

function matchedIds(result: ResolvedResult): string[] {
  if (result.kind === 'AMOUNT_FOUND' || result.kind === 'PAYER_FOUND') return result.rows.map((r) => r.event_id);
  if (result.kind === 'LAST' && result.row) return [result.row.event_id];
  return [];
}

export default function App() {
  const [voiceState, setVoiceState] = useState<VoiceState>(machine.getState());
  const [transcript, setTranscript] = useState('');
  const [muted, setMuted] = useState(machine.isMuted());
  const [lang, setLang] = useState<Lang>('hi');
  const [banner, setBanner] = useState<ResolvedResult | null>(null);
  const [highlightIds, setHighlightIds] = useState<string[]>([]);
  const [screenshotOpen, setScreenshotOpen] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    const offState = machine.onStateChange((s) => { setVoiceState(s); setMuted(machine.isMuted()); });
    const offTranscript = machine.onTranscript(setTranscript);
    const offResult = machine.onResult((result) => {
      setBanner(result);
      setHighlightIds(matchedIds(result));
      setMuted(machine.isMuted());
    });
    const offScreenshot = simulatorAdapter.onScreenshot(() => setScreenshotOpen(true));
    return () => { offState(); offTranscript(); offResult(); offScreenshot(); };
  }, []);

  async function startShift() {
    if (started.current) return;
    started.current = true;
    // design.md 4.8, in order
    void unlockAudio().catch(() => {});
    void loadVoices().catch(() => {});
    warmUpSpeech();
    await seedIfEmpty().catch(() => {});
    requestWakeLock();
    simulatorAdapter.start((e) => { void machine.handlePaymentEvent(e); });
    machine.start();
  }

  // The header toggles go through the same voice-command path as speech.
  const onToggleMute = () => { void machine.handleTranscript(muted ? 'BolBox, bolo' : 'BolBox, chup ho jao', 'chip'); };
  const onToggleLang = () => {
    const next: Lang = lang === 'hi' ? 'en' : 'hi';
    setLang(next);
    void machine.handleTranscript(next === 'en' ? 'BolBox, English mein bolo' : 'BolBox, hindi mein bolo', 'chip');
  };

  if (voiceState === 'BOOT_LOCKED') {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-bg px-6 text-center text-fg">
        <p className="text-figure font-medium tracking-tight">BolBox</p>
        <p className="max-w-xs text-body text-muted">Har UPI payment bol kar batata hai. Shuru karne ke liye dabaiye.</p>
        <button
          type="button"
          onClick={() => { void startShift(); }}
          className="press min-h-12 rounded-full bg-accent px-8 text-body-lg font-medium text-card"
        >
          Start Counter Shift
        </button>
      </div>
    );
  }

  return (
    <>
      <CounterMirror
        voiceState={voiceState}
        transcript={transcript}
        muted={muted}
        lang={lang}
        highlightIds={highlightIds}
        banner={banner}
        onToggleMute={onToggleMute}
        onToggleLang={onToggleLang}
        ask={
          // R11.3: a mic denied or failing mid-shift (FALLBACK_TEXT_ONLY) shows the note too
          <QuickSpeak
            micUnavailable={micUnavailable || voiceState === 'FALLBACK_TEXT_ONLY'}
            voiceState={voiceState}
            handleTranscript={(t) => { void machine.handleTranscript(t, 'chip'); }}
          />
        }
      >
        <SimulatorDrawer adapter={simulatorAdapter} onReset={() => { void resetToSeed(); }} />
      </CounterMirror>
      <FakeScreenshotModal open={screenshotOpen} onClose={() => setScreenshotOpen(false)} />
    </>
  );
}
