# BolBox — Tasks

Same order, ids, lanes and estimates as `docs/TASKS.md` (21 tasks, 1,185 min = 19.75 h;
Prince 11.5 h, J 10.75 h including 150 min joint).

The spec adds work the pack's estimates do not carry: the `en` template map (§6), the eighth
test file, the R3.5 spelling variants, the wake lock, R20's README text and T16 step 11.
Budget **about 21.5 h, Prince 12.5 h and J 11 h**, not 19.75 h.

The prompt text for each task is in
`docs/TASKS.md`; this file adds the **requirement refs**, the **test that proves the task**,
and the **deltas from `design.md` §11** that change what the task builds.

Before each session paste: *"Read AGENTS.md, docs/ARCHITECTURE.md, docs/INTENTS.md and
.kiro/specs/bolbox/design.md first. Follow AGENTS.md; if my prompt conflicts with it, tell me
instead of building it."*

Rules for every task: run `npx vitest run` and `npm run dev` before calling it done; do not edit
a file in the other lane; do not add a package beyond `design.md` §2; do not touch `docs/`.

```
T0 ──┬─ Prince: T5 → T6 → T7a → T7b → T8 → T9 → T10 ─┐
     │                              ▲        ▲        ├─ T15 → T16 → T17 → T18
     └─ J:      T1 → T3 → T4 → T2 → T11a → T11b → T12 → T13 → T14 ─┘
                 └──────────┘ T1 unblocks T8, T4 unblocks T10
```

**J does T1, then T3 and T4, then T2.** Both of Prince's cross-lane dependencies then land in
J's first three hours.

---

## T0 — Scaffold and frozen types · Prince · 45 min · needs: —
The user approved deviation **D1** on 29 Nov 2026: `fake-indexeddb`, `postcss`, `autoprefixer`
and the `tailwindcss@3.4` pin are allowed in addition to the `AGENTS.md` §2 stack. No other
package.
- [ ] Vite + React 19 + TS project; install exactly the `design.md` §2 packages (Tailwind pinned
  to `tailwindcss@3`).
- [ ] Write `vitest.setup.ts`, `postcss.config.js`, `src/index.css`, `src/vite-env.d.ts`,
  `.gitignore`, and the Vitest block in `vite.config.ts`.
- [ ] `src/types.ts` per `design.md` §3 (adds `Lang`, `QueryLog`, `Preferences`,
  `moneyMoving?`, plus `COOLDOWN_MS = 350`, `MAX_REPLY_CHARS = 180`). Freeze it.
- [ ] Placeholder `App.tsx` ("BolBox"), `main.tsx` mounting `Harness` when `?dev` is present,
  `src/dev/Harness.tsx` with the heading and the append-only comment, empty folders with `.gitkeep`.
- [ ] No `.env`; nothing reads `import.meta.env`.

**Refs:** R12, R18.7, H1, H6.
**Test / done when:** `npm install && npm run dev` serves "BolBox" with a clean console;
`npx vitest run` exits cleanly with no tests; a `?dev=1` page shows "BolBox dev harness".

## T1 — Ledger DB and seed · J · 60 min · needs: T0
- [ ] `src/data/ledgerDb.ts` with the §4.1 function list, `istDayBounds`, inline Levenshtein.
- [ ] `src/data/seedKirana.ts` per §4.2: pinned rows, 00:01 IST clamp, pinned yesterday rows.
- [ ] `src/data/ledgerDb.test.ts`, clock frozen at 14:00 IST.

**Refs:** R1.3, R7.2, R7.4, R5.4, R12.2, R16.3–16.5, H7, D4, D7.
**Test / done when:** `npx vitest run` passes: duplicate `event_id` rejected; `summary` excludes
a PENDING row (#61); `summary` at 23:58 IST still returns today; `findByPayer('sures')` matches
Suresh Kumar; seed = 18 rows, 16 today totalling ₹2,045, 2 yesterday, Priya Nair newest, no
₹500 and no PENDING/FAILED row. Plus: `subscribe` callback fires after `addEvent`, and a
filler clamps to 00:01 IST at a 06:00 IST clock without going into the future.

`logQuery`, `getPrefs` and `setPrefs` are **cut item 5**: if T1 runs over 60 minutes, make
preferences a plain in-memory object and let `logQuery` be a no-op. Everything else in 4.1
is needed by T8 or T15.

## T3 — Chimes and TTS engine · J · 60 min · needs: T0
- [ ] `chime.ts`: `unlockAudio`, `playConfirmChime`, `playCautionChime`.
- [ ] `ttsEngine.ts`: `loadVoices`, `speak` (180-char cut, `2000 + 90 × length` watchdog),
  `cancel`, `setRate`; never throws without `speechSynthesis`.
- [ ] Harness section: both chimes, a Hindi line, a 400-char line, a suppressed-`onend` button.
  No test button in `App.tsx`.

**Refs:** R18.1–18.4, R19.1, R2.5.
**Test / done when:** at `?dev=1` in Chrome both chimes play, a Hindi line speaks, the 400-char
string is spoken after being cut to ≤ 180, and the suppressed-`onend` button resolves inside its
watchdog window. Also **listen** to a romanised Hinglish line and note the voice used.

## T4 — Announce queue · J · 60 min · needs: T3
- [ ] `announceQueue.ts` with `QueueItem`, `QueueHooks`, `Speaker`, `createAnnounceQueue`,
  `enqueue/isBusy/onIdle/clear` exactly as `design.md` §4.4, including the coalescing rule.
- [ ] `audio/announceQueue.test.ts` with a fake speaker.

**Refs:** R2.1, R2.3–R2.5, R13.7, D9.
**Test / done when:** four tests pass — three payments play as three items in arrival order;
a reply enqueued during a payment plays after it; five payments inside 6 s produce two spoken
items (the first, then `Aur 4 payment aaye — kul … rupaye.`); a speaker that resolves only via
the watchdog still advances the queue. Plus: `onItemStart`/`onItemEnd`/`onIdle` fire in order.

## T2 — Adapter and simulator drawer · J · 45 min · needs: T1
- [ ] `PaymentEventAdapter.ts`, `simulatorAdapter.ts` (scenarios 1–5, fresh UUID, `SIMULATED`).
- [ ] Scenario 3 emits no event. Scenario 4 (P1) prints the exact simulator line.
- [ ] `SimulatorDrawer.tsx`: one large button per scenario, custom form (P1), "Reset Demo Shift".
- [ ] Harness section wired to the real adapter and ledger.

**Refs:** R16.1, R16.2, R15.1, R12.3.
**Test / done when:** at `?dev=1`, "Standard credit" adds a ₹180 GPay row to IndexedDB; two clicks
add two rows with distinct ids; "Fake screenshot" adds nothing; "Reset Demo Shift" restores the
18 seed rows.

## T5 — Trigger word · Prince · 45 min · needs: T0
- [ ] `src/voice/trigger.ts`: `TRIGGERS` (identical to `AGENTS` §6), `stripTrigger`.
- [ ] `src/voice/trigger.test.ts`.

**Refs:** R9.1–R9.5, H3.
**Test / done when:** all 11 rows (#1–#11) pass, including #5 (trigger mid-sentence → `null`).

## T6 — Normaliser · Prince · 150 min · needs: T0
Four sub-steps, run the tests after each (prompts in `docs/TASKS.md` T6a–T6d).
- [ ] **T6a** digits `०-९`, Devanagari keyword map, Indian commas.
- [ ] **T6b** number words with `sau`/`hazaar`, additive rule, `saath`-vs-`sau` rule, plus the
  spelling variants in R3.5 (`pachas`, …).
- [ ] **T6c** fractions `sava dedh dhai paune saadhe` with variants.
- [ ] **T6d** time phrases removed before amount extraction; windows from a fixed +05:30 offset;
  `abhi` = 15 minutes.
- [ ] `src/nlu/normalize.test.ts`.

**Refs:** R3.2–R3.6, R7.2.
**Test / done when:** `१८०`→180; `1,250`→1250; `साठ रुपये`→60; `ek sau assi`→180 as one number;
`do sau pachaas`→250; `pachas`→50; `do hazaar`→2000; every fraction row; `abhi 180` → 15-min
window; `अभी 180` same; `aaj`/`kal` bounds at a mocked 23:58 IST; and `5 minute pehle dhai sau
bheja tha` → amount **250**, not 5.

## T7a — Parser: intent rules · Prince · 60 min · needs: T5, T6
- [ ] `hinglishParser.ts`: `parse(raw, opts?: { knownPayers? })`; owns the gate.
- [ ] Money-moving rule first; `REPEAT` disqualified by payment words; positional names;
  `UNMUTE` only when the sentence is `bolo`; 0.4-confidence fallback; confidence rule.
- [ ] About ten rules-level cases in `hinglishParser.test.ts`.

**Refs:** R5.1, R5.2, R5.5, R6.1, R8.4, R9.3, R14.2–R14.4, D8.
**Test / done when:** those cases pass and `parse('abhi 180 aaya kya')` (no trigger) returns
`IGNORED_NO_TRIGGER`.

## T7b — Parser: the §7 table · Prince · 60 min · needs: T7a
- [ ] Extend `hinglishParser.test.ts` with **every** row #1–#58, asserting intent and slots only;
  ledger-dependent rows use a fixed fixture.
- [ ] Fix the parser, never the table.

**Refs:** R3, R4, R5, R6, R7, R8, R9, R14.
**Test / done when:** every row passes on intent and slots, especially #36 (`VERIFY_AMOUNT`,
`focus: 'payer'`), #41 (`REPLAY_LAST`), #55/#56 (`OUT_OF_SCOPE`), #58 (confidence 0.4).

## T8 — Intent resolver · Prince · 60 min · needs: T1, T7b
- [ ] `intentResolver.ts`: `resolve(parsed, now)` per `design.md` §4.6.
- [ ] `src/nlu/intentResolver.test.ts` (new file, D11).

**Refs:** R3.1, R3.7, R4.2, R5.6, R6, R7, R14.5, R14.6, R15.
**Test / done when:** an amount with no match → `AMOUNT_NOT_FOUND`; a PENDING match returns the
row with `status: 'PENDING'`; summary over a fixture with one PENDING and one FAILED row equals the
fixture without them (#61); the same query twice returns identical `event_id`s (#62); `kal`
summary uses yesterday's IST bounds.

## T9 — Reply templates · Prince · 45 min · needs: T8
- [ ] `replyTemplates.ts`: `reply(result, lang)`; the `hi` map from `design.md` §6 - **the `en`
  map is P1 and is cut item 3; author it only if T9 is reached on schedule**; period-matched summaries; multi-payer `PAYER_FOUND`; the FAILED template with the note;
  `AMOUNT_NOT_FOUND` wording chosen from the window; 180-char cut.
- [ ] `replyTemplates.test.ts`; extend `hinglishParser.test.ts` with reply-shape assertions for
  rows #7–#48 (rows #46 and #47 use the period-matched wording).

**Refs:** R4.3, R4.4, R7.3, R8.5, R15.2, R19.
**Test / done when:** every rendered template ≤ 180 chars (#59); no PENDING/FAILED without the note
(#60); the trailing-window reply reads exactly
`Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya. Apna UPI app check karein.`;
the three not-found variants match #25, #30, #31; `kal` summary says `Kal …`, not `Aaj …`; no
template contains "probably", "lagta hai", "maybe", "around".

## T10 — Recognition and state machine · Prince · 75 min · needs: T4, T9
- [ ] `recognition.ts` (`continuous: true`, `interimResults: true`, `isRunning` guard, backoff,
  `micLikelyBlocked`, error callbacks).
- [ ] `voiceStateMachine.ts` per `design.md` §5, built on J's `createAnnounceQueue`.
- [ ] Harness section: **mic smoke** — say "BolBox, …", show the raw transcript and whether
  `stripTrigger` accepted it.
- [ ] `voiceStateMachine.test.ts` with a fake recogniser and fake speaker.

**Refs:** R1, R2, R8, R9.6, R11.3, R13, R18, D5, D14–D16.
**Test / done when:** four tests pass — untriggered transcript leaves `IDLE_LISTENING` and restarts
the recogniser; a voice mute reaches `MUTED` with the recogniser still running; `BolBox, bolo`
returns `MUTED` → `IDLE_LISTENING`; a speaker whose `onend` never fires still reaches
`COOLDOWN_GUARD` via the watchdog. Plus: a payment in `MUTED` is inserted silently; a chip during
an announcement queues its reply behind it. **Browser:** the mic smoke section hears "BolBox"
(note which spelling Chrome returns).

## T11a — Counter mirror shell · J · 45 min · needs: T1
- [ ] `CounterMirror.tsx` with props from `design.md` §4.7; top strip, middle slot, bottom slot.
- [ ] Harness section against the seeded ledger.

**Refs:** R10.1, R10.5, R10.7.
**Test / done when:** at `?dev=1` and 360 px wide, nothing needs horizontal scrolling, the top strip
reads count 16 and ₹2,045, and nothing looks like a chat.

## T11b — Ledger row and state pill · J · 45 min · needs: T11a
- [ ] `LedgerList.tsx`, `StatePill.tsx`; mount in the two slots.

**Refs:** R10.2–R10.4, R10.6, R15.1.
**Test / done when:** at `?dev=1` the ledger shows the 18 seed rows (16 today, 2 yesterday), Suresh
Kumar's row shows UTR last-4 `0411`, a highlighted id pulses for about 2 s, and the pill shows the
state passed as a prop.

## T12 — Alert banner · J · 45 min · needs: T11b
- [ ] `AlertBanner.tsx`: red `AMOUNT_NOT_FOUND`, amber `PENDING` with the simulator note,
  `aria-live="assertive"`, 8 s auto-dismiss or on next result. Mounted in `CounterMirror` via a prop.
- [ ] Harness section with two hand-built results.

**Refs:** R4.2, R4.6, R4.7, R15.1.
**Test / done when:** at `?dev=1` the red banner shows the amount and window, the amber one shows the
note, and both clear after 8 s or on the next click. The live ₹500 voice query is T16 step 5.

## T13 — Fake-screenshot modal · J · 60 min · needs: T11a
- [ ] `FakeScreenshotModal.tsx`: convincing "₹500 Paid Successfully" screen, "demo spoof screen"
  tag, closes on tap, no focus trap, no pointer-event blocking outside its own handler.
- [ ] Harness section with an open button.

**Refs:** R4.1, R4.5.
**Test / done when:** at `?dev=1` it opens over the mirror, closes on a tap, shows the tag, and the
IndexedDB row count is the same before and after.

## T14 — Quick-Speak chips and text box · J · 45 min · needs: T11a
- [ ] `QuickSpeak.tsx`: six verbatim chips + text input, both calling `handleTranscript`.
- [ ] Expanded with the Chrome note when `isSupported()` is false **or** `micLikelyBlocked()`.
- [ ] Harness section with a spy prop.

**Refs:** R11.1, R11.2, R11.4, R9.5.
**Test / done when:** at `?dev=1` each chip and the text box call the spy with the exact label text,
trigger word included; in Brave the strip is expanded with the note and there is no uncaught console
error. (Spoken replies from chips are T16 step 8.)

## T15 — Wire it together · Prince + J, one machine · 45 min · needs: T10, T14
- [ ] `App.tsx`: boot in `BOOT_LOCKED`; the click handler order in `design.md` §4.8, including
  the near-zero warm-up utterance and the wake lock.
- [ ] Render `CounterMirror`, `SimulatorDrawer`, `QuickSpeak`, `AlertBanner`, `FakeScreenshotModal`.
- [ ] Wire adapter → `handlePaymentEvent`; chips/text/mic → `handleTranscript`; results → banner and
  highlight. Add nothing new.

**Refs:** R1, R2, R4, R10, R11, R17, R18.5.
**Test / done when:** from a hard refresh, in one unbroken run: click Start, hear the 3-payment rush
in order, ask a chip query and hear the right reply, trigger the fake screenshot and get the red banner.

## T16 — Verification pass · both · 60 min · needs: T15
Run once, in order; write down what fails; re-run only the failures.
- [ ] 1. `npx vitest run` — all eight test files pass.
- [ ] 2. Clean clone, no `.env`: `npm install && npm run dev` boots in < 30 s, clean console.
- [ ] 3. Echo test in Chrome at 80% volume: 10 consecutive payments, zero self-triggered queries; then
  the 3-payment rush. If any echo, set `COOLDOWN_MS` to 500.
- [ ] 4. Three counter-style sentences without "BolBox" → nothing; then one with it → answers.
- [ ] 5. Fraud: fake screenshot, ask about ₹500 → caution tone, red banner, spoken warning.
- [ ] 6. Out loud: "BolBox, 6 minute pehle dhai sau aaya tha kya?" → amount 250.
- [ ] 7. Totals: ask today's total, add a PENDING row, ask again → total unchanged.
- [ ] 8. Mic off: run all six chips and hear the right reply; then "BolBox, chup ho jao" and
  "BolBox, bolo" → the second unmutes by voice. **Announcement-then-query check is done by a chip
  or the text box during a rush** (D12), not by voice.
- [ ] 9. Brave: boots clean, note shown, chips work.
- [ ] 10. Grep the repo for `FAILED` and `PENDING`; every user-facing occurrence carries the note.

**Refs:** R2, R4, R8, R9, R11, R13, R15, R17, R21.

## T17 — README and deploy · J · 30 min · needs: T16
- [ ] README "Built with Wispr Flow", honest and short.
- [ ] Replace "Nothing is uploaded anywhere" and the "Everything stays on the device" wording
  with the R20 text.
- [ ] Confirm quickstart commands and that `.env.example` says no keys are needed.
- [ ] Deploy to Vercel as a static Vite build; put the HTTPS link in the README.
- [ ] On the live link on a phone: start a shift and confirm the screen does not sleep (R17).
  If the API is missing the app must simply continue.

**Refs:** R12.4, R20, R21.4–R21.5, D17.
**Test / done when:** the live link loads on a phone in Chrome, the mic prompt appears, and one chip
query speaks aloud.

## T18 — Demo rehearsal and recording · both · 45 min · needs: T17
- [ ] Rehearse `docs/PRD.md` §5 twice, then record in Chrome at 1080p with system audio and mic.
- [ ] Lead with the fraud catch. Hands off the keyboard for the voice segment.
- [ ] Speak no market figure from `PRD` §7 unless verified.

**Refs:** R21.6.
**Test / done when:** recording < 3:00, the fraud catch is audible and visible, and no unverified
number is spoken.

---

## Time checkpoints (hours from the start of T0)

Deadline **Mon 30 Nov 2026, 23:59 IST**. Write the real T0 start time here: Mon 30 Nov 2026,
15:34 IST. The hour column is hours from that time. About 21.5 h of work across two people in
parallel needs roughly 12.5 h of wall clock, so anything past hour 13 on one lane means applying
the cut list, not working longer.

| By hour | Expected state | If behind |
|---|---|---|
| 4 | J: T1, T3, T4 merged, T2 started. Prince: T0, T5, T6 done. | Prince starts T7a on whatever T6 has; leave `en`-template and fraction edge cases as `TODO`. |
| 6 | Prince: T7b done. J: T2, T11a done. | Apply cut item 1 (scenario 4) now. |
| 9 | Prince: T10 done. J: T14 done. | Apply cut items 2–4 (per-app totals, language switch, loose name match). |
| 12 | T15 wired; T16 started. | Run T16 steps 1, 3, 4, 5, 8 only; cut items 5–6 (`query_logs`, custom form). |
| 15 | T17 deployed. | Deploy the last green commit. |
| 17 | T18 recorded. | Record once; skip the second rehearsal. |

**Keep no matter what:** announcements with the queue (T3, T4), the trigger word (T5), `VERIFY_AMOUNT`
including the not-found path (T6–T9), the ledger mirror with the red banner (T11a, T11b, T12).

Cut order, from `docs/TASKS.md`: (1) scenario 4 pending/failed row; (2) per-app summary
filtering; (3) language switching; (4) loose name matching; (5) `query_logs` and telemetry;
(6) custom payment form.
