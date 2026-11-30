# T0 + skeleton - done

Started Mon 30 Nov 2026, 15:34 IST. Commit `7b60951f3eb194a9d7a652e86c92af86a4e5c5c4` on `main`, message "T0 + skeleton".

## 1. Edits made

`.kiro/specs/bolbox/tasks.md`, F1-F5 from `docs/SPEC_CHECK.md`, nothing else:

- **F1** header: added the 21.5 h budget paragraph (Prince 12.5 h, J 11 h). T9 first checkbox: `en` map marked P1, cut item 3.
- **F2** removed T16 step 11 (wake lock); added the phone wake-lock check as the last T17 checkbox.
- **F3** T0 first line: the D1 package approval.
- **F4** checkpoint table: anchored to the deadline (Mon 30 Nov 2026, 23:59 IST) with start time 15:34 IST.
- **F5** T1: `logQuery`, `getPrefs`, `setPrefs` marked cut item 5.

`.kiro/specs/bolbox/design.md` §11: added **D20**, the harness split.

## 2. Packages (installed, from `npm ls --depth=0`)

Runtime: `react` 19.3.1, `react-dom` 19.3.1, `dexie` 4.4.7.
Dev: `typescript` 7.0.2, `vite` 8.4.0, `@vitejs/plugin-react` 6.3.0, `@types/react` 19.3.3, `@types/react-dom` 19.3.0, `tailwindcss` 3.4.19 (pinned `~3.4.19`), `postcss` 8.5.34, `autoprefixer` 10.7.1, `vitest` 5.1.2, `fake-indexeddb` 6.2.8.

Exactly the design.md §2 list. No `jsdom`, no `@types/node`.

## 3. Files created

Config: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts` (Vitest block, node env, `setupFiles`), `vitest.setup.ts`, `postcss.config.js`, `tailwind.config.js`, `index.html`, `.gitignore`.

`src/`: `main.tsx` (mounts `Harness` when `?dev` is present), `App.tsx` ("BolBox"), `types.ts` (design.md §3, frozen), `index.css`, `vite-env.d.ts`.

Skeleton (bodies throw `new Error('TODO Tn')`):

| File | Exports | Task |
|---|---|---|
| `adapters/PaymentEventAdapter.ts` | `PaymentEventAdapter` | T2 |
| `adapters/simulatorAdapter.ts` | `CustomPaymentForm`, `SimulatorAdapter`, `simulatorAdapter` | T2 |
| `data/ledgerDb.ts` | `istDayBounds`, `addEvent`, `findByAmount`, `findByPayer`, `lastReceived`, `summary`, `allRows`, `resetToSeed`, `markAnnounced`, `logQuery`, `getPrefs`, `setPrefs`, `payerNames`, `seedIfEmpty`, `subscribe` | T1 |
| `data/seedKirana.ts` | `buildSeed` | T1 |
| `audio/chime.ts` | `unlockAudio`, `playConfirmChime`, `playCautionChime` | T3 |
| `audio/ttsEngine.ts` | `loadVoices`, `speak`, `cancel`, `setRate` | T3 |
| `audio/announceQueue.ts` | `QueueItem`, `QueueHooks`, `Speaker`, `createAnnounceQueue` | T4 |
| `voice/trigger.ts` | `TRIGGERS` (real values, identical to AGENTS §6), `stripTrigger` | T5 |
| `voice/recognition.ts` | `Recognizer`, `isSupported`, `micLikelyBlocked`, `createRecognizer` | T10 |
| `voice/voiceStateMachine.ts` | `VoiceStateMachine`, `createVoiceStateMachine` | T10 |
| `nlu/normalize.ts` | `NormalizeResult`, `normalize` | T6 |
| `nlu/hinglishParser.ts` | `ParseResult`, `parse(raw, opts?)` | T7a |
| `nlu/intentResolver.ts` | `resolve(parsed, now)` | T8 |
| `nlu/replyTemplates.ts` | `reply(result, lang)` | T9 |

`COOLDOWN_MS = 350` and `MAX_REPLY_CHARS = 180` live in `types.ts`.

Components (design.md §4.7 props, placeholder `<div>`): `CounterMirror` (T11a), `LedgerList`, `StatePill` (T11b), `AlertBanner` (T12), `SimulatorDrawer` (T2), `FakeScreenshotModal` (T13), `QuickSpeak` (T14).

Harness: `dev/Harness.tsx` renders the heading plus `HarnessData`, `HarnessAudio`, `HarnessNlu`, `HarnessUi`, `HarnessVoice` (D20).

Tests, `it.todo` only: `data/ledgerDb.test.ts` (9), `audio/announceQueue.test.ts` (5), `voice/trigger.test.ts` (11), `voice/voiceStateMachine.test.ts` (6), `nlu/normalize.test.ts` (23), `nlu/hinglishParser.test.ts` (107: 7 T7a rules, 58 table rows, 42 T9 reply shapes), `nlu/replyTemplates.test.ts` (8).

## 4. Judgement calls

- **One `tsconfig.json`** instead of the Vite template's app/node split. A references-only root makes `npx tsc --noEmit` check nothing.
- **`findByAmount(paise, from, to)`** follows ARCHITECTURE §2 ("as documented" in design §4.1), not the `findByAmount(paise, window)` shorthand in design §4.6.
- **Props design.md does not spell out** (inferred, J may change them in their task): `SimulatorDrawer { adapter, onReset }`, `FakeScreenshotModal { open, onClose }`, `QuickSpeak { handleTranscript }`, `StatePill { voiceState, transcript }`, `LedgerList { highlightIds }`. State machine API follows docs/TASKS.md T10 (`start`, `handleTranscript`, `handlePaymentEvent`, `getState`, `onStateChange`) plus design §4.8's `onResult`.
- **No `.gitkeep` files**: every folder now has real files.
- **`nlu/intentResolver.test.ts` not created**: it is the eighth file (D11), not in AGENTS §10, and T8 creates it.
- No `.env`. Nothing reads `import.meta.env`.

## 5. Check results (each run once)

| Check | Result |
|---|---|
| `npm install` | added 119 packages, 0 vulnerabilities |
| `npx tsc --noEmit` | exit 0, no errors |
| `npx vitest run` | exit 0; 7 files skipped, 169 todo, 0 failed |

**Not run:** `npm run dev` and the browser checks (page shows "BolBox", `?dev=1` shows "BolBox dev harness", clean console). They were not in the requested list, so T0's own browser "done when" is still unverified.
