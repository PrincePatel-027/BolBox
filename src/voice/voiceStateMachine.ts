import { COOLDOWN_MS, type Lang, type PaymentEvent, type ResolvedResult, type VoiceState } from '../types';
import { createAnnounceQueue, type QueueItem, type Speaker } from '../audio/announceQueue';
import { addEvent, getPrefs, logQuery, markAnnounced, payerNames, setPrefs } from '../data/ledgerDb';
import { parse } from '../nlu/hinglishParser';
import { resolve } from '../nlu/intentResolver';
import { announce, reply } from '../nlu/replyTemplates';
import { createRecognizer, isSupported, type Recognizer } from './recognition';

export type TranscriptSource = 'mic' | 'chip' | 'text';

export interface VoiceStateMachineDeps {
  recognizer?: Recognizer;
  speaker?: Speaker;
}

export interface VoiceStateMachine {
  start(): void;
  handleTranscript(raw: string, source: TranscriptSource): Promise<void>;
  handlePaymentEvent(e: PaymentEvent): Promise<void>;
  getState(): VoiceState;
  onStateChange(cb: (s: VoiceState) => void): () => void;
  onResult(cb: (result: ResolvedResult, replyText: string) => void): () => void;
  /** The transcript strip: interim and final text, "ignored (no trigger word)", mic errors. */
  onTranscript(cb: (line: string) => void): () => void;
  isMuted(): boolean;
}

const RESTART_BASE_MS = 250; // backoff after onend / no-speech, doubled per no-speech in a row
const RESTART_MAX_MS = 2000;
const NETWORK_ERRORS_TO_FALLBACK = 2;

/** design.md §5. The only module that owns the mic, the queue, `muted` and the state. */
export function createVoiceStateMachine(deps: VoiceStateMachineDeps = {}): VoiceStateMachine {
  const rec = deps.recognizer ?? createRecognizer();
  let textOnly = deps.recognizer ? false : !isSupported();
  let state: VoiceState = 'BOOT_LOCKED';
  let muted = false;
  let lang: Lang = 'hi';
  let lastReply: string | null = null;
  let muteToken = 0;
  let pendingMute = 0; // token of the MUTE whose confirmation is queued or playing, else 0
  let cooldownTimer: ReturnType<typeof setTimeout> | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let noSpeechStreak = 0;
  let networkErrors = 0;

  const stateCbs = new Set<(s: VoiceState) => void>();
  const resultCbs = new Set<(r: ResolvedResult, t: string) => void>();
  const transcriptCbs = new Set<(line: string) => void>();

  function emit<A extends unknown[]>(cbs: Set<(...a: A) => void>, ...args: A) {
    for (const cb of [...cbs]) {
      try { cb(...args); } catch (err) { console.error('[voiceStateMachine] listener threw', err); }
    }
  }
  function setState(s: VoiceState) {
    if (s === state) return;
    state = s;
    emit(stateCbs, s);
  }
  const strip = (line: string) => emit(transcriptCbs, line);
  const listeningState = (): VoiceState => (textOnly ? 'FALLBACK_TEXT_ONLY' : muted ? 'MUTED' : 'IDLE_LISTENING');

  function clearTimers() {
    if (cooldownTimer) clearTimeout(cooldownTimer);
    if (restartTimer) clearTimeout(restartTimer);
    cooldownTimer = restartTimer = null;
  }

  // Half-duplex gate (AGENTS §9): mic off while anything plays, back on COOLDOWN_MS after.
  const queue = createAnnounceQueue({
    speaker: deps.speaker,
    hooks: {
      onItemStart(item) {
        clearTimers();
        // every ledger row, RECEIVED or simulator PENDING/FAILED, is a 'payment' item with an eventId
        setState(item.kind === 'payment' ? 'ANNOUNCING_PAYMENT' : 'SPEAKING_RESPONSE');
        rec.abort(); // before the chime and the utterance; the speaker starts after this hook
      },
      onItemEnd(item) {
        if (item.eventId) {
          markAnnounced(item.eventId, Date.now()).catch((err) => console.error('[voiceStateMachine] markAnnounced', err));
        }
        item.onDone?.();
      },
      onIdle() {
        setState('COOLDOWN_GUARD');
        cooldownTimer = setTimeout(() => {
          cooldownTimer = null;
          setState(listeningState());
          if (!textOnly) rec.start();
        }, COOLDOWN_MS);
      },
    },
  });

  function scheduleRestart() {
    if (textOnly || restartTimer) return;
    const delay = Math.min(RESTART_MAX_MS, RESTART_BASE_MS * 2 ** Math.min(noSpeechStreak, 3));
    restartTimer = setTimeout(() => {
      restartTimer = null;
      // never in COOLDOWN_GUARD or while an item plays: the cooldown timer owns that restart
      if ((state === 'IDLE_LISTENING' || state === 'MUTED') && !rec.isRunning()) rec.start();
    }, delay);
  }

  function fallBackToText() {
    textOnly = true;
    if (restartTimer) clearTimeout(restartTimer);
    restartTimer = null;
    rec.abort();
    if (state === 'IDLE_LISTENING' || state === 'MUTED') setState('FALLBACK_TEXT_ONLY');
  }

  rec.onInterim = (text) => strip(text);
  rec.onFinal = (text) => {
    noSpeechStreak = 0;
    networkErrors = 0;
    void machine.handleTranscript(text, 'mic');
  };
  rec.onError = (code) => {
    if (code === 'no-speech') {
      noSpeechStreak++;
      return;
    }
    strip(`mic error: ${code}`);
    if (code === 'network') {
      if (++networkErrors >= NETWORK_ERRORS_TO_FALLBACK) fallBackToText();
    } else if (code === 'service-not-allowed' || code === 'not-allowed') {
      fallBackToText();
    }
  };
  rec.onEnd = () => {
    if ((state === 'IDLE_LISTENING' || state === 'MUTED') && !rec.isRunning()) scheduleRestart();
  };

  function enqueueReply(text: string, extra: Partial<QueueItem> = {}) {
    queue.enqueue({ kind: 'reply', text, lang, chime: null, ...extra });
  }

  const machine: VoiceStateMachine = {
    start() {
      if (state !== 'BOOT_LOCKED') return;
      setState(listeningState());
      if (!textOnly) rec.start();
      getPrefs()
        .then((p) => {
          lang = p.language_mode;
          rec.lang = lang === 'en' ? 'en-IN' : 'hi-IN';
        })
        .catch(() => { /* defaults stay */ });
    },

    async handleTranscript(raw, source) {
      if (state === 'BOOT_LOCKED') return;
      const started = Date.now();
      const knownPayers = await payerNames().catch(() => [] as string[]);
      const parsed = parse(raw, { knownPayers });

      if (parsed.intent === 'IGNORED_NO_TRIGGER') {
        // no sound, no state change; the recogniser's own onEnd brings the mic back
        strip(`${raw} — ignored (no trigger word)`);
        return;
      }
      strip(raw);

      const action = parsed.intent === 'SYSTEM_CONTROL' ? parsed.slots.action : undefined;
      if (muted) {
        if (action !== 'UNMUTE') return; // R8.3: shown in the strip, no output
        muted = false;
        void setPrefs({ muted: false }).catch(() => {});
        const result: ResolvedResult = { kind: 'CONTROL_DONE', action: 'UNMUTE' };
        const text = reply(result, lang);
        if (state === 'MUTED') setState('IDLE_LISTENING');
        enqueueReply(text);
        emit(resultCbs, result, text);
        return;
      }

      const before = state;
      if (state === 'IDLE_LISTENING' || state === 'FALLBACK_TEXT_ONLY') setState('RESOLVING_LEDGER');
      let result: ResolvedResult;
      try {
        result = await resolve(parsed, Date.now());
      } catch (err) {
        // design §8: a status line in the strip, never a spoken guess
        console.error('[voiceStateMachine] resolve failed', err);
        strip('ledger error: could not read the ledger');
        if (state === 'RESOLVING_LEDGER') setState(before);
        return;
      }

      let text: string;
      let onDone: (() => void) | undefined;
      if (result.kind === 'CONTROL_DONE' && result.action === 'REPEAT') {
        text = lastReply ?? reply(result, lang);
      } else {
        if (result.kind === 'CONTROL_DONE' && (result.action === 'LANG_EN' || result.action === 'LANG_HI')) {
          lang = result.action === 'LANG_EN' ? 'en' : 'hi';
          rec.lang = lang === 'en' ? 'en-IN' : 'hi-IN';
          void setPrefs({ language_mode: lang }).catch(() => {});
        }
        text = reply(result, lang);
        lastReply = text;
      }
      if (result.kind === 'CONTROL_DONE' && result.action === 'MUTE') {
        // D14: speak the confirmation, then mute. When mute takes effect, drop everything still
        // waiting (R8.2, R1.5): a payment that arrived during the confirmation is in the ledger
        // but is never chimed or spoken, and its announced_at stays null.
        const token = ++muteToken;
        pendingMute = token;
        onDone = () => {
          if (pendingMute !== token) return; // an UNMUTE arrived before the mute took effect
          pendingMute = 0;
          muted = true;
          queue.clear();
          void setPrefs({ muted: true }).catch(() => {});
        };
      } else if (result.kind === 'CONTROL_DONE' && result.action === 'UNMUTE') {
        pendingMute = 0; // cancels a MUTE whose confirmation has not finished yet
      }

      enqueueReply(text, { chime: result.kind === 'AMOUNT_NOT_FOUND' ? 'caution' : null, onDone });
      emit(resultCbs, result, text);

      const matched = result.kind === 'AMOUNT_FOUND' || result.kind === 'PAYER_FOUND'
        ? result.rows.map((r) => r.event_id)
        : result.kind === 'LAST' && result.row ? [result.row.event_id] : [];
      logQuery({
        query_id: globalThis.crypto?.randomUUID?.() ?? `q-${started}-${Math.random()}`,
        timestamp_ist: started,
        raw_transcript: `${source}: ${raw}`,
        intent: parsed.intent,
        slots_json: JSON.stringify(parsed.slots),
        matched_event_ids: matched,
        reply_text: text,
        turnaround_ms: Date.now() - started,
      }).catch(() => { /* cut item 5: query_logs is best effort */ });
    },

    async handlePaymentEvent(e) {
      if (state === 'BOOT_LOCKED') return;
      let inserted: 'inserted' | 'duplicate';
      try {
        inserted = await addEvent(e);
      } catch (err) {
        console.error('[voiceStateMachine] addEvent failed', err);
        strip('ledger error: payment not saved');
        return;
      }
      if (inserted !== 'inserted' || muted) return; // MUTED: inserted silently, announced_at stays null
      const received = e.status === 'RECEIVED';
      // INTENTS §6 / AGENTS §7: a PENDING or FAILED row never joins the coalesced
      // "Aur {n} payment aaye — kul …" total. It stays a 'payment' item, so it keeps payment
      // priority over queued replies (R2.4) and plays before a waiting MUTE line (R8.2), but it
      // carries no paise: the queue counts and merges only items with paise. Its own line has the note.
      queue.enqueue({
        kind: 'payment',
        text: announce(e, lang),
        lang,
        chime: received ? 'confirm' : 'caution',
        paise: received ? e.amount_paise : undefined,
        eventId: e.event_id,
      });
    },

    getState: () => state,
    onStateChange(cb) {
      stateCbs.add(cb);
      return () => { stateCbs.delete(cb); };
    },
    onResult(cb) {
      resultCbs.add(cb);
      return () => { resultCbs.delete(cb); };
    },
    onTranscript(cb) {
      transcriptCbs.add(cb);
      return () => { transcriptCbs.delete(cb); };
    },
    isMuted: () => muted,
  };
  return machine;
}
