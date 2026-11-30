# AGENTS.md — rules for the AI coding tool building BolBox

Read this file before writing any code. If a prompt and this file disagree, this file wins.
If a prompt asks for something this file forbids, say so and stop instead of building it.

## 1. What BolBox is

A browser app that runs on a shop owner's own phone. It speaks incoming UPI payments out
loud and answers spoken Hinglish questions about them, hands-free.

Example turn:
- Merchant says: "BolBox, abhi 180 aaya kya?"
- BolBox says: "Haan, 2 minute pehle Suresh Kumar se 180 rupaye GPay par mile."

Zero hardware. Payments from PhonePe, GPay, Paytm and BHIM land in one local ledger.

## 2. Stack (do not change it)

- React 19 + TypeScript + Vite
- Tailwind CSS for styling
- Dexie.js over IndexedDB for the ledger
- Web Speech API: `SpeechRecognition` for input, `speechSynthesis` for output
- Web Audio API oscillators for chimes (no audio files to fetch)
- Vitest for tests
- No backend, no server, no database, no auth
- Deploy target: Cloudflare Workers, static assets only (`wrangler.jsonc` serves the built `./dist`; `npm run build`, no secrets)

Install nothing else unless a task in `docs/TASKS.md` names the package.

## 3. The zero-key rule

`git clone` → `npm install` → `npm run dev` must give a fully working app with
**no `.env` file and no API keys**. The hackathon requires this.

- Never read `import.meta.env` for anything the app needs to work.
- Never add a required environment variable.
- Never commit a key, token or secret.
- `.env.example` exists only to say that no keys are needed.

## 4. The zero-LLM-in-money rule

No LLM, no AI model and no generative API may ever decide, phrase, round or total a
payment amount or a payment status.

Every answer about money is produced by:
1. a hand-written parser that extracts numbers and time windows from the transcript,
2. a direct IndexedDB query, and
3. a fixed string template filled with the values that came back.

If a query returns nothing, the app says it found nothing. It never guesses, never
estimates and never says "probably".

## 5. Read-only voice

Voice can only look things up and control the app's own audio. Voice must never move money.

Forbidden, even if asked: refunds, transfers, collect requests, payouts, editing an amount,
deleting a ledger row. Voice confirms intent, not identity — so there is no voice command
that changes money. Do not build one.

Allowed system controls by voice: mute, unmute, repeat, switch language.

## 6. The trigger word (mandatory)

A shop counter is noisy and customers talk. BolBox acts **only** on a transcript whose
first word is the trigger word. Everything else is dropped silently — no reply, no chime,
no error.

Accept these spellings (case-insensitive, after trimming punctuation). This list is the
`TRIGGERS` constant in `docs/INTENTS.md` §2 — keep the two identical:

```
"bolbox", "bol box", "bol-box", "bolboks", "ball box", "bol bax", "बोलबॉक्स", "बोल बॉक्स"
```

Rules:
- It is a plain text prefix check on the transcript. **No wake-word engine, no always-on
  keyword model, no extra library.** `transcript.trim().toLowerCase()` then compare.
- Strip the trigger word before parsing the rest of the sentence.
- A transcript that does not start with a trigger variant is ignored. Log it to the
  on-screen transcript strip as "ignored (no trigger word)" so a judge can see the gate work.
- Quick-Speak chips and the text box **do** need the trigger word too, so that the demo
  shows the same pipeline. Every chip label starts with "BolBox".

## 7. Honesty rules about payment status

These are product claims, not just code. Keep them exactly as written.

- **Do not claim BolBox can see failed or pending payments in production.** A merchant
  phone normally only gets a notification when a payment succeeds. There is no reliable
  signal for a failure.
- The production claim is: **"not in your ledger = not received."** That is the whole
  fraud check, and it is enough.
- The payment simulator may create a PENDING or FAILED row so the UI can be shown. Any
  such row and any UI that shows it must carry the label:
  **"Simulator only — needs bank/PSP webhook, post-hackathon."**
- There is no `CHECK_PENDING_FAILED` intent in this build. Do not add one.

## 8. Spoken reply rules

- Every spoken reply is **≤ 180 characters**. Chrome stalls silently on long utterances.
  Enforce it in code: if a template renders longer, cut at the last sentence boundary
  under 180.
- Amount-first for announcements: "180 rupaye mile — GPay, Suresh Kumar".
- Speak rupee amounts as numbers in words the voice already handles, never digit by digit.
- Replies come from `src/nlu/replyTemplates.ts` only. No reply string anywhere else.

## 9. Half-duplex audio gating

BolBox must never hear itself and answer itself.

- Call `recognition.abort()` **before** every chime and every utterance.
- After `utterance.onend` — or after the `speak()` watchdog fires, because Chrome drops
  `onend` — wait **350 ms** (`COOLDOWN_MS`) before restarting recognition. If any echo is
  heard during T16 step 3, raise that one constant to 500; it is marginal over Bluetooth,
  where `onend` can arrive before the last audio.
- One audio queue. Nothing plays while something else is playing.
- Payment announcements have priority over query replies.
- Mute is **not** part of this gate. Muting suppresses output only; recognition keeps
  running, which is the only way "BolBox, bolo" can unmute by voice. Nothing is playing
  while muted, so there is nothing for the mic to hear itself say.

## 10. File layout

Create exactly this. Do not invent new folders.

```
.env.example
README.md
AGENTS.md
index.html
package.json
tsconfig.json
vite.config.ts
tailwind.config.js
docs/            (already written — read, do not edit)
src/
  main.tsx
  App.tsx
  types.ts                  shared types, written first, then frozen
  adapters/
    PaymentEventAdapter.ts  the interface
    simulatorAdapter.ts     the only implementation in this build
  data/
    ledgerDb.ts             Dexie schema + queries
    seedKirana.ts           seeded demo rows
  audio/
    chime.ts                Web Audio tones
    ttsEngine.ts            voice loading, speak(), 180-char cap
    announceQueue.ts        FIFO queue, payment priority
  voice/
    recognition.ts          SpeechRecognition wrapper + capability check
    trigger.ts              trigger-word prefix check
    voiceStateMachine.ts    the states and transitions
  nlu/
    normalize.ts            Devanagari digits and keywords, Hindi numbers, fractions
    hinglishParser.ts       transcript -> intent + slots
    intentResolver.ts       intent + slots -> ledger query -> result
    replyTemplates.ts       result -> spoken string
    hinglishParser.test.ts  the utterance table from docs/INTENTS.md
  dev/
    Harness.tsx             scratch harness, mounted by main.tsx at ?dev=1
  components/
    CounterMirror.tsx       main screen
    LedgerList.tsx          rows, highlight on match
    StatePill.tsx           voice state + transcript strip
    SimulatorDrawer.tsx     scenario buttons + custom form
    FakeScreenshotModal.tsx fake customer success screen
    QuickSpeak.tsx          chips + text box
    AlertBanner.tsx         NOT RECEIVED banner
```

Any module may have a sibling `*.test.ts` next to it. `docs/TASKS.md` asks for these seven:
`data/ledgerDb.test.ts`, `audio/announceQueue.test.ts`, `voice/trigger.test.ts`,
`voice/voiceStateMachine.test.ts`, `nlu/normalize.test.ts`, `nlu/hinglishParser.test.ts`,
`nlu/replyTemplates.test.ts`.

`src/dev/Harness.tsx` is how a task gets checked in a browser before `App.tsx` is filled in
(T15). `main.tsx` mounts it instead of `App.tsx` when the URL has `?dev=1`. It is
append-only: each task adds its own section, nobody edits another task's section, and
nothing in `src/` imports it. Never put a temporary test button in `App.tsx`.

### Ownership

Matches the lane table in `docs/TASKS.md`. Nobody edits a file in the other lane.

- **Prince:** `src/types.ts`, `src/main.tsx`, `src/voice/**`, `src/nlu/**`, config files.
- **J:** `src/data/**`, `src/adapters/**`, `src/audio/**`, `src/components/**`,
  `README.md`, `.env.example`.
- **Shared:** `src/App.tsx` (stubbed in T0, filled in T15 by both together) and
  `src/dev/Harness.tsx` (append-only, as above).

## 11. Naming that must match the docs

Use these exact strings. `docs/ARCHITECTURE.md` and `docs/INTENTS.md` depend on them.

- Intents: `VERIFY_AMOUNT`, `VERIFY_PAYER`, `REPLAY_LAST`, `GET_SUMMARY`, `SYSTEM_CONTROL`
- Also returned by the parser: `IGNORED_NO_TRIGGER`, `OUT_OF_SCOPE`
- Event fields: `event_id`, `utr`, `amount_paise`, `payer_name`, `payer_vpa_masked`,
  `psp_app`, `status`, `source_trust`, `timestamp_ist`, `announced_at`
- `psp_app`: `'PhonePe' | 'GPay' | 'Paytm' | 'BHIM'`
- `status`: `'RECEIVED' | 'PENDING' | 'FAILED'`
- `source_trust`: `'SIMULATED' | 'APP_NOTIFICATION' | 'VERIFIED_WEBHOOK'` (only
  `'SIMULATED'` is produced in this build)
- States: `BOOT_LOCKED`, `IDLE_LISTENING`, `ANNOUNCING_PAYMENT`, `RESOLVING_LEDGER`,
  `SPEAKING_RESPONSE`, `COOLDOWN_GUARD`, `MUTED`, `FALLBACK_TEXT_ONLY`

Money is stored in **paise as an integer**. Never store rupees as a float.

## 12. How to test

Run both before saying a task is done.

```
npx vitest run
npm run dev
```

Unit tests (Vitest) must cover:
- every row of the utterance table in `docs/INTENTS.md`
- the trigger-word negatives (no "BolBox" → `IGNORED_NO_TRIGGER`)
- Devanagari digits **and Devanagari number/time words** (`साठ`, `एक सौ अस्सी`, `अभी`),
  Hindi number words including the additive form `ek sau assi` = 180, and the
  `dedh/dhai/sava/paune/saadhe` forms
- "today" totals against an Asia/Kolkata day boundary, including a 23:58 IST clock
- an amount that is not in the ledger → not-received result, never a guess

Manual checks in **Chrome** (Brave and Firefox block speech recognition):
- click "Start Counter Shift", trigger the 3-payment rush, confirm all three announce in
  order with no self-triggered query
- speak a query while an announcement is playing and confirm the announcement finishes first
- say a sentence without "BolBox" and confirm nothing happens — then say one **with** it
  and confirm it still answers, which proves the mic restarted after the ignored sentence
- say "BolBox, chup ho jao" and then "BolBox, bolo", and confirm the second one unmutes
- run every Quick-Speak chip with the mic off

## 13. Things not to do

- Do not add a chat-bubble conversation view. The screen is a ledger mirror.
- Do not add a backend, a login, or an analytics SDK.
- Do not download a model at startup (no ONNX, no Whisper in the browser).
- Do not add a feature listed under "Later" in `docs/PRD.md`.
- Do not refactor files owned by the other developer; see the ownership column in
  `docs/TASKS.md`.
