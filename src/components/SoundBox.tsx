import type { Lang, PaymentEvent, ResolvedResult, VoiceState } from '../types';
import AlertBanner from './AlertBanner';
import { formatRupees } from './CounterMirror';
import { AppMark, GlobeIcon, SpeakerOffIcon, SpeakerOnIcon, StatusMark } from './icons';
import { relativeTime, SIMULATOR_NOTE } from './LedgerList';

export type SoundBoxProps = {
  voiceState: VoiceState;
  muted: boolean;
  lang: Lang;
  banner: ResolvedResult | null;
  shown: PaymentEvent | null;
  totals: { count: number; paise: number } | null;
  failed: boolean;
  now: number;
  todayStart: number;
  onToggleMute: () => void;
  onToggleLang: () => void;
};

type Ring = { word: string; tone: string; motion: string };

// Status light ring, mapped from the state machine state. Shape and word carry the state;
// colour is extra.
const RING: Record<VoiceState, Ring> = {
  BOOT_LOCKED: { word: 'Not started', tone: 'border-line', motion: '' },
  IDLE_LISTENING: { word: 'Listening', tone: 'border-accent', motion: 'ring-breathe' },
  ANNOUNCING_PAYMENT: { word: 'Announcing', tone: 'border-ok', motion: 'ring-pulse' },
  RESOLVING_LEDGER: { word: 'Thinking', tone: 'border-accent border-dashed', motion: 'ring-spin' },
  SPEAKING_RESPONSE: { word: 'Speaking', tone: 'border-accent', motion: 'ring-pulse' },
  COOLDOWN_GUARD: { word: 'Cooldown', tone: 'border-muted/60', motion: '' },
  MUTED: { word: 'Muted', tone: 'border-wait border-dotted', motion: '' },
  FALLBACK_TEXT_ONLY: { word: 'Text only', tone: 'border-muted/60', motion: '' },
};

function Grille({ voiceState }: { voiceState: VoiceState }) {
  const ring = RING[voiceState];
  return (
    <div className="relative aspect-square w-24 shrink-0 wide:w-[clamp(7rem,22vh,11rem)]" aria-hidden="true">
      <span className={`absolute inset-0 rounded-full border-4 ${ring.tone} ${ring.motion}`} />
      <span className="absolute inset-2 overflow-hidden rounded-full border border-line bg-bg text-muted">
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <defs>
            <pattern id="bolbox-grille" width="8" height="8" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="4" r="1.6" fill="currentColor" opacity="0.55" />
            </pattern>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#bolbox-grille)" />
        </svg>
      </span>
    </div>
  );
}

const deviceButton =
  'press inline-flex min-h-12 min-w-[7.5rem] items-center justify-center gap-2 rounded-full border border-line bg-card px-4 text-body font-medium text-fg shadow-card hover:bg-raised';

// The software soundbox: grille with status ring, a display, and two physical buttons.
export default function SoundBox({
  voiceState, muted, lang, banner, shown, totals, failed, now, todayStart, onToggleMute, onToggleLang,
}: SoundBoxProps) {
  const ring = RING[voiceState];
  const muteLabel = muted ? 'Muted. Unmute BolBox' : 'Sound on. Mute BolBox';
  const langLabel = lang === 'hi' ? 'Language Hindi. Switch to English' : 'Language English. Switch to Hindi';
  const MuteIcon = muted ? SpeakerOffIcon : SpeakerOnIcon;
  const phoneButton = 'press inline-flex h-12 w-12 items-center justify-center rounded-full border border-line bg-card text-fg';
  return (
    <div className="w-full max-w-[34rem] rounded-[1.75rem] border border-line bg-raised p-3 shadow-card wide:rounded-[2.5rem] wide:p-6 wide:shadow-toast">
      {/* Phone: one slim row with a small grille, the state word and icon buttons */}
      <div className="mb-3 flex items-center gap-3 wide:hidden">
        <span className="relative inline-flex h-12 w-12 shrink-0" aria-hidden="true">
          <span className={`absolute inset-0 rounded-full border-[3px] ${ring.tone} ${ring.motion}`} />
          <span className="absolute inset-1.5 rounded-full border border-line bg-bg" />
        </span>
        <p className="min-w-0 flex-1 truncate text-body font-medium text-fg">{ring.word}</p>
        <button type="button" onClick={onToggleMute} aria-pressed={muted} aria-label={muteLabel} className={`${phoneButton} ${muted ? 'text-wait' : ''}`}>
          <MuteIcon className="h-5 w-5" />
        </button>
        <button type="button" onClick={onToggleLang} aria-label={langLabel} className={`${phoneButton} text-label font-medium`}>
          {lang === 'hi' ? 'हि' : 'En'}
        </button>
      </div>

      <div className="wide:flex wide:flex-col wide:items-center wide:gap-6">
        <span className="hidden wide:block"><Grille voiceState={voiceState} /></span>

        <div
          aria-live="polite"
          aria-label="BolBox display"
          className="relative min-h-[8.5rem] min-w-0 rounded-inner border border-line bg-card p-4 wide:min-h-[13rem] wide:w-full"
        >
          <p className="hidden items-center gap-2 text-label font-medium text-muted wide:flex">
            <span className={`h-2 w-2 rounded-full border-2 ${ring.tone}`} aria-hidden="true" />
            {ring.word}
          </p>
          <span className="sr-only wide:hidden">{ring.word}</span>

          {failed && <p className="mt-3 text-body text-no">Ledger padh nahi paaye. Page reload karke dekhiye.</p>}
          {!failed && !shown && (
            <p className="mt-3 text-body-lg font-medium text-fg">
              {totals ? 'Abhi tak koi payment nahi aaya' : 'Ledger load ho raha hai'}
            </p>
          )}
          {!failed && shown && (
            <>
              <div className="flex items-center justify-between gap-3 wide:mt-2">
                <p className="text-figure font-medium tracking-tight text-fg wide:text-hero">{formatRupees(shown.amount_paise)}</p>
                <StatusMark status={shown.status} />
              </div>
              <p className="mt-1 flex min-w-0 items-center gap-2 text-body text-muted">
                <AppMark psp={shown.psp_app} size="sm" />
                <span className="truncate">
                  <span className="text-fg">{shown.payer_name}</span> · {shown.psp_app} · {relativeTime(shown.timestamp_ist, now, todayStart)}
                </span>
              </p>
              {shown.status !== 'RECEIVED' && <p className="mt-1 text-caption text-wait">{SIMULATOR_NOTE}</p>}
            </>
          )}

          {totals && (
            <p className="mt-3 border-t border-line pt-2 text-label text-muted">
              Aaj: <span className="font-medium text-fg">{formatRupees(totals.paise)}</span> · {totals.count} payment
            </p>
          )}

          <AlertBanner result={banner} />
        </div>
      </div>

      <div className="mt-6 hidden flex-wrap justify-center gap-3 wide:flex">
        <button
          type="button"
          onClick={onToggleMute}
          aria-pressed={muted}
          aria-label={muted ? 'Muted. Unmute BolBox' : 'Sound on. Mute BolBox'}
          className={`${deviceButton} ${muted ? 'text-wait' : ''}`}
        >
          {muted ? <SpeakerOffIcon className="h-5 w-5" /> : <SpeakerOnIcon className="h-5 w-5" />}
          {muted ? 'Muted' : 'Sound on'}
        </button>
        <button
          type="button"
          onClick={onToggleLang}
          aria-label={lang === 'hi' ? 'Language Hindi. Switch to English' : 'Language English. Switch to Hindi'}
          className={deviceButton}
        >
          <GlobeIcon className="h-5 w-5" />
          {lang === 'hi' ? 'हिंदी' : 'English'}
        </button>
      </div>
    </div>
  );
}
