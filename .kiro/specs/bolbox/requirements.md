# BolBox — Requirements

Hackathon first draft. Due Mon 30 Nov 2026, 23:59 IST. Two developers (Prince, J).

**Source of truth, in this order:** `AGENTS.md`, then `docs/PRD.md`, `docs/ARCHITECTURE.md`,
`docs/INTENTS.md`, `docs/TASKS.md`, then `docs/REVIEW.md` / `docs/FIXES_APPLIED.md`.
The `docs/` files are read-only. Where this spec differs from them, the difference is
listed in `design.md` §11 (Deviations register) and was approved by the user on
29 Nov 2026.

Priority tags: **P0** ships. **P1** is cut first, in the order in `docs/TASKS.md` "If you run
out of time".

---

## 0. Hard rules (apply to every requirement)

| # | Rule | Source |
|---|---|---|
| H1 | `git clone` → `npm install` → `npm run dev` runs everything. No `.env`, no API key, no backend. Nothing reads `import.meta.env` for anything the app needs. | AGENTS §3 |
| H2 | No LLM, model or generative API ever decides, phrases, rounds or totals an amount or status. Path is: hand-written parser → IndexedDB query → fixed template. | AGENTS §4 |
| H3 | BolBox acts only on a transcript whose first word is a trigger variant. Everything else is dropped silently. | AGENTS §6 |
| H4 | Voice is read-only. No refund, transfer, collect request, payout, amount edit or row delete by voice. Allowed: mute, unmute, repeat, switch language. | AGENTS §5 |
| H5 | BolBox never claims to see FAILED or PENDING payments in production. Simulator rows carry the label **"Simulator only — needs bank/PSP webhook, post-hackathon."** There is no `CHECK_PENDING_FAILED` intent. | AGENTS §7 |
| H6 | Stack: React 19, TypeScript, Vite, Tailwind, Dexie/IndexedDB, Web Speech API, Web Audio, Vitest. Static Vercel deploy. | AGENTS §2 |
| H7 | Money is an integer number of paise. No rupee floats stored or summed. | AGENTS §11 |

---

## R1 — Payments announce themselves (PRD US-01, P0)

**User story:** As Ramesh, when a payment arrives I hear a chime and a short spoken line, so
I do not need to look.

1. WHEN a `PaymentEvent` with an unseen `event_id` arrives and the app is not muted, THE
   system SHALL insert it into the ledger, play the confirm chime, and then speak
   `{amt} rupaye mile — {psp}, {payer}.` The chime SHALL start before the speech.
2. WHEN the row is inserted, THE ledger on screen SHALL show it at the top.
3. WHEN an event arrives whose `event_id` already exists, THE system SHALL NOT insert it and
   SHALL NOT announce it (`addEvent` returns `'duplicate'`).
4. WHEN an announcement finishes (or its watchdog fires), THE system SHALL set the row's
   `announced_at`.
5. WHILE the app is muted, THE system SHALL still insert the row and show it on screen, and
   SHALL play no chime and no speech. `announced_at` stays `null`.

## R2 — Payments in a rush do not collide (US-02, P0)

**User story:** As Ramesh, when three customers pay within five seconds I hear all three, one
after another.

1. WHEN the 3-payment rush runs (₹45 PhonePe, ₹275 GPay, ₹95 Paytm over about 5 seconds),
   THE system SHALL speak three separate lines in arrival order with no overlap.
2. WHILE any chime or utterance is playing, THE microphone SHALL be off (see R13).
3. WHEN more than three payments arrive within 6 seconds (four or more), THE system SHALL
   speak the first normally and then one line `Aur {n} payment aaye — kul {total} rupaye.`
   for the rest. Every row SHALL still appear on the ledger.
4. WHEN a payment arrives during a spoken reply, THE reply SHALL finish and the payment SHALL
   play next. A reply SHALL NOT start while a payment is announcing. A payment SHALL play
   ahead of any reply that is still queued.
5. THE system SHALL play only one chime or utterance at a time.

## R3 — Verify an amount by voice (US-03, P0)

**User story:** As Ramesh, I ask about an amount and hear whether it came.

1. WHEN the transcript passes the trigger gate and normalises to a single amount, THE system
   SHALL return `VERIFY_AMOUNT` with `paise` and a `window`, query `findByAmount`, and speak
   the matching reply from `docs/INTENTS.md` §5. Rows #7–#11 and #28–#32 SHALL pass.
2. THE default window for `VERIFY_AMOUNT` SHALL be the last 15 minutes. `abhi` SHALL give the
   same 15 minutes.
3. WHEN the transcript contains a time phrase (`N minute pehle`, `N ghante pehle`, `aaj`,
   `kal`, `N baje`, `pichle …`), THE normaliser SHALL extract it, set `timeWindow`, and delete
   it from the text before extracting the amount. Row #15 SHALL yield 25000 paise, not 5.
4. THE normaliser SHALL handle, in this order: Devanagari digits; the Devanagari keyword map
   (`INTENTS` §3b-pre); Indian comma grouping; number words with the additive rule
   (`ek sau assi` = 180 as one number, `do sau pachaas` = 250, `do hazaar` = 2000); and the
   fraction forms `sava`, `dedh`, `dhai`, `paune`, `saadhe` (rows #12–#24).
5. THE number-word table SHALL contain every word in `INTENTS` §3c **plus** the spelling
   variants `pachas`, `panchas`, `saath/sath`, `dhaai`, `derh`, `sadhe`, `saade`. Words
   outside the table are left alone and do not crash the parser.
6. `साठ रुपये` SHALL give 6000 paise and `एक सौ अस्सी` SHALL give 18000 paise (#22, US-03).
7. WHEN two or more rows match, THE reply SHALL state the count and name the two most recent.
8. WHEN a row is matched, THE ledger SHALL highlight (pulse) it for about 2 seconds.
9. Parser confidence below 0.7 SHALL produce one short clarification and no number.

## R4 — Catch a fake screenshot (US-04, P0)

**User story:** As Ramesh, when a customer shows me a success screen I ask BolBox and it tells
me the money is not there.

1. WHEN the fake-screenshot scenario runs, THE system SHALL show a customer-side
   "₹500 Paid Successfully" overlay tagged "demo spoof screen" and SHALL write nothing to the
   ledger (row count unchanged).
2. WHEN the merchant asks about an amount with no matching row in the window (#25–#27), THE
   system SHALL play the caution chime, show the red banner
   **NOT RECEIVED — DO NOT RELEASE GOODS** with the amount and window, and speak
   `Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya. Apna UPI app check karein.`
3. THE `AMOUNT_NOT_FOUND` wording SHALL be chosen from the window: trailing window
   (`window.toMs` is now and span ≤ 60 min) uses `Pichle {mins} minute mein`; `aaj`/`kal` uses
   the `{day}` form; any other window uses `us waqt ke aas paas`. Rows #30 and #31 SHALL use
   the offset-window and day-window forms.
4. A not-found reply SHALL NOT contain "maybe", "probably", "pending", "lagta hai" or "around".
5. WHILE the fake-screenshot overlay is open, THE voice pipeline SHALL keep working and the
   overlay SHALL NOT trap focus or block pointer events outside its own close handler.
6. THE banner SHALL be `aria-live="assertive"` and SHALL dismiss after 8 seconds or on the
   next query.
7. WHEN a matching row is `PENDING`, THE banner SHALL show an amber variant carrying the
   simulator label.

## R5 — Verify who paid (US-05)

**User story:** As Ramesh, I ask whether a named customer paid.

1. **(P0)** WHEN a name is present and no amount is, THE parser SHALL return `VERIFY_PAYER`
   with `name`, detected **positionally** (the token before `ne/ka/ki/ko/se`, skipping numbers
   and the function-word list) or from the `knownPayers` argument. Capitalisation SHALL NOT be
   used. Rows #33, #34, #37, #38 SHALL pass.
2. **(P0)** `ji`, `bhai`, `bhaiya`, `madam`, `sir` SHALL be stripped before matching.
3. **(P0)** WHEN no row matches, THE system SHALL speak `{name} se koi payment ledger mein
   nahi hai.` (#37).
4. **(P1)** `findByPayer` SHALL apply the 4-step loose match: honorific strip, exact token,
   4+ character prefix, Levenshtein ≤ 2 (#35). Exact-token matching is the P0 floor.
5. WHEN `kis naam se` / `kisne` accompanies an amount, THE intent SHALL stay `VERIFY_AMOUNT`
   with `focus: 'payer'` (#36).
6. WHEN the matched rows all belong to one payer, THE reply SHALL use the single-payer
   template with the newest row. WHEN they belong to two or more payers, THE reply SHALL name
   the two most recent (design §6).

## R6 — Replay the one I missed (US-06, P0)

1. WHEN the sentence is `last payment dobara bolo`, `aakhiri wala phir se bolo`,
   `pichla payment miss ho gaya` or `abhi kya aaya tha sunai nahi diya`, THE intent SHALL be
   `REPLAY_LAST` (#39–#42), not `SYSTEM_CONTROL.REPEAT`.
2. THE reply SHALL come from `lastReceived()` in the ledger, never from cached audio, and SHALL
   highlight that row.
3. WHEN the ledger has no `RECEIVED` row, THE system SHALL speak `Abhi tak koi payment nahi aaya.`

## R7 — Shift and per-app totals (US-07)

1. **(P0)** WHEN the merchant asks for a total, THE system SHALL return `GET_SUMMARY` and speak
   the count and rupee total of **RECEIVED** rows only, computed from `amount_paise` integers
   (#43, #46, #47).
2. **(P0)** Day boundaries SHALL be Asia/Kolkata (fixed +05:30), not the browser timezone. At
   a clock of 23:58 IST, "today" SHALL still be today (#48).
3. **(P0)** THE spoken period SHALL match the period asked: `Aaj …`, `Kal …`, or
   `Pichle ek ghante mein …` (design §6). A window that is not a day or the last hour SHALL be
   ignored and `period` stays `today_ist`.
4. **(P0)** `PENDING` and `FAILED` rows SHALL never enter a total. A fixture with one of each
   SHALL give the same total as the fixture without them (invariant #61).
5. **(P1)** WHEN an app name is present, THE total SHALL be filtered to that `psp_app`
   (#44, #45).
6. `kitna aaya` / `kitne payment` SHALL count as summary keywords only when no payer name is
   present (#38 vs #45).

## R8 — Voice controls the app's audio (US-08)

1. **(P0)** `chup ho jao` SHALL mute (#49). THE confirmation SHALL be spoken first, then the app
   becomes muted.
2. **(P0)** WHILE muted, THE system SHALL suppress output only (no chime, no speech). THE
   recogniser SHALL keep running and restarting.
3. **(P0)** WHILE muted, a transcript whose parse is `SYSTEM_CONTROL` with action `UNMUTE`
   (`bolo` as the whole sentence, `unmute`, `shuru karo`) SHALL unmute, speak `Theek hai.`, and
   return to `IDLE_LISTENING` (#50). Any other trigger-prefixed transcript while muted SHALL show
   in the transcript strip and produce no output.
4. **(P0)** `phir se bolo` SHALL repeat the previous reply verbatim (#52). It SHALL NOT fire when
   the sentence carries a payment word (`payment`, `aaya`, `credit`, `paisa`, `aakhiri`,
   `pichla`, `last`).
5. **(P1)** `English mein bolo` SHALL set voice and `recognition.lang` to `en-IN` and reply
   `Switched to Indian English.` (#51). `Hindi mein baat karunga.` for `LANG_HI`. THE `en`
   template map SHALL be authored (design §6) for every reply.
6. A mute / unmute button on screen SHALL do the same as the voice command.
7. No voice command that moves money SHALL exist (see R14).

## R9 — Only act on the trigger word (US-09, P0)

1. THE accepted triggers SHALL be exactly the `TRIGGERS` constant in `AGENTS` §6 / `INTENTS` §2,
   matched as a case-insensitive prefix after trimming punctuation. No wake-word engine.
2. WHEN a transcript does not start with a trigger (#1–#6, including #5 where the trigger is
   not first), THE system SHALL produce no chime, no reply and no error, and SHALL show
   `ignored (no trigger word)` in the transcript strip.
3. `parse()` SHALL own the gate and return `IGNORED_NO_TRIGGER`. No other module checks it.
4. `bol box`, `bolbox`, `बोलबॉक्स`, `ball box` SHALL pass (#8, #10, #11).
5. Chips and the text box SHALL need the trigger word too; every chip label starts with "BolBox".
6. AFTER an ignored transcript, THE microphone SHALL restart and a following triggered sentence
   SHALL still be answered.

## R10 — The screen is a mirror, not a chat (US-10, P0)

1. TOP strip: today's count and total, the four app chips, language toggle, mute toggle.
2. MIDDLE: the voice-state pill (Listening / Announcing / Thinking / Speaking / Cooldown /
   Muted) with `aria-live="polite"`, and the live transcript line.
3. BOTTOM: the ledger, newest first. Each row has the amount in large tabular numerals, app
   badge, status badge, relative time (`2 minute pehle`), and the last 4 of the UTR.
4. THE matched row SHALL pulse after a query.
5. NO chat bubbles anywhere. Rupee numerals ≥ 24 px, contrast ≥ 4.5:1, usable at 360 px and
   1280 px with no horizontal scroll.
6. A `PENDING` / `FAILED` row SHALL show the simulator label.
7. THE components SHALL read from `ledgerDb` and re-read when it changes.

## R11 — Works without a microphone (US-11, P0)

1. SIX chips (labels verbatim from `TASKS` T14) and one text box SHALL call the same
   `handleTranscript(text)` the mic calls. No second code path.
2. WHEN `recognition.isSupported()` is false, or the browser is Brave, THE Quick-Speak strip
   SHALL be expanded by default with a non-blocking note: "Mic needs Chrome. Brave and Firefox
   block speech recognition — use these instead."
3. WHEN recognition reports `network` or `service-not-allowed` (what Brave does, because it
   still exposes the constructor), THE app SHALL go to `FALLBACK_TEXT_ONLY` with the same note.
4. In Brave and Firefox the app SHALL boot with no uncaught error.
5. IN `FALLBACK_TEXT_ONLY`, announcements and replies SHALL still play (output does not need the
   mic).

## R12 — Zero-key cold start (US-12, P0)

1. `npm install && npm run dev` with no `.env` SHALL boot a working app in under 30 seconds with
   a clean console.
2. THE seed SHALL be present and timestamped relative to `Date.now()` (see R16).
3. "Reset Demo Shift" SHALL clear the stores and re-seed.
4. `.env.example` SHALL say no keys are needed, and nothing SHALL read a required env variable.

## R13 — Half-duplex audio gating (AGENTS §9, P0)

1. THE system SHALL call `recognition.abort()` before every chime and utterance.
2. AFTER an utterance ends — or after the `speak()` watchdog fires — THE system SHALL wait
   `COOLDOWN_MS` (350 ms, one constant; raise to 500 if echo is heard in T16 step 3) before
   restarting recognition.
3. WHILE muted, THE recogniser SHALL keep running. Mute is not part of the gate.
4. A single `isRunning` flag SHALL guard `recognition.start()` (no `InvalidStateError`).
5. `continuous: true` and `interimResults: true`; only final results are parsed.
6. WHEN recognition ends or reports `no-speech` in `IDLE_LISTENING` or `MUTED`, THE system SHALL
   restart it with a small backoff, and give up (→ `FALLBACK_TEXT_ONLY`) after repeated
   `network` errors.
7. WHEN a chip or text-box query arrives while an announcement is playing, THE reply SHALL queue
   behind the announcement.

## R14 — No LLM in money; voice read-only (P0)

1. NO module SHALL call an LLM, embedding model or network API. The parser is keyword and regex.
2. A money-moving ask (`refund`, `wapas bhej`, `paisa wapas`, `transfer`, `bhej do`, `payout`,
   `collect request`) SHALL be matched before every other rule and return `OUT_OF_SCOPE`, even
   when it carries an amount (#55, #56). Reply: `Main paisa bhej ya wapas nahi kar sakta. Sirf
   payment check kar sakta hoon.`
3. `profit`, `rent`, `udhaar`, `stock`, `GST`, `mahine ka` SHALL return `OUT_OF_SCOPE` with the
   ledger-refusal reply (#53, #54, #57).
4. A gated transcript with no amount, name or keyword SHALL return `VERIFY_AMOUNT` with
   `confidence: 0.4`, resolved to `NEED_CLARIFY` and `Kitne rupaye? Phir se boliye.` (#58).
5. WHEN an amount is not in the ledger, THE system SHALL say so. It SHALL never guess, estimate
   or round.
6. THE same utterance against an unchanged ledger SHALL return identical amounts and matched
   `event_id`s (invariant #62).

## R15 — Honesty about status (P0)

1. A `PENDING` or `FAILED` row SHALL be spoken and shown verbatim, with the simulator label, in
   every surface: ledger row, banner, spoken template.
2. A `PENDING`/`FAILED` template SHALL never be spoken without the simulator note (invariant
   #60), including the `FAILED` template reachable through the custom form.
3. Absent from the ledger SHALL always be worded "koi payment nahi aaya", never "failed".
4. THE production claim SHALL be only: "not in your ledger = not received."
5. T16 SHALL grep the repo for `FAILED` and `PENDING` and confirm each user-facing occurrence
   carries the note.

## R16 — Simulator and seed (P0 except where marked)

1. THE `PaymentEventAdapter` interface SHALL match `ARCHITECTURE` §2. `simulatorAdapter` is the
   only implementation, emitting `source_trust: 'SIMULATED'` with a fresh `crypto.randomUUID()`
   `event_id`.
2. SCENARIOS: (1) standard ₹180 GPay Suresh Kumar; (2) 3-payment rush ₹45/₹275/₹95; (3) fake
   screenshot — raises a UI flag only, emits no event; (4) **(P1, cut first)** ₹450 PENDING row
   with the label; (5) **(P1, cut sixth)** custom form (amount, payer, app, status). Plus
   "Reset Demo Shift".
3. THE seed SHALL be the 18 pinned rows of `ARCHITECTURE` §7: 16 today totalling ₹2,045 and 2
   yesterday, no `PENDING`/`FAILED`, no ₹500 row anywhere, every row with a masked VPA, and
   Priya Nair's ₹120 the newest.
4. FILLER rows SHALL be clamped to **00:01 IST** (not 08:15), so the counts hold whenever the app
   starts between about 00:40 and 23:59 IST. Tests SHALL freeze the clock at 14:00 IST.
5. THE two yesterday rows SHALL be ₹90 PhonePe Kavita Rao (UTR `430915671021`) at 11:20 IST
   and ₹310 GPay Arun Pillai (UTR `430915672064`) at 16:45 IST, both on the previous IST day.

## R17 — Keep the counter phone awake (new, approved)

1. WHEN "Start Counter Shift" is clicked, THE app SHALL request a screen wake lock
   (`navigator.wakeLock.request('screen')`) and re-request it when the tab becomes visible.
2. WHEN the API is missing or rejects, THE app SHALL continue with no error.
3. No package is added for this.

## R18 — Chrome behaviour the build must handle (P0)

1. `loadVoices()` SHALL resolve through `voiceschanged` with a 1500 ms fallback.
2. VOICE choice: any `hi-IN` voice (prefer `localService`), else `en-IN`, else the first. A local
   voice SHALL NOT be required.
3. `speak()` SHALL cap text at 180 characters at the last sentence boundary, and race `onend`
   against a `2000 + 90 × text.length` ms watchdog that calls `speechSynthesis.cancel()` and
   resolves.
4. `speak()` SHALL resolve immediately and never throw when `speechSynthesis` is missing.
5. IN the "Start Counter Shift" click handler THE app SHALL `unlockAudio()`, `loadVoices()`, speak
   a one-word near-zero-volume warm-up utterance, seed if empty, start the adapter, start the
   state machine, and request the wake lock.
6. THE app SHALL work on localhost and the HTTPS Vercel link. Phone checks use the Vercel link;
   an `http://<LAN IP>` page has no mic and is out of scope.
7. A smoke section in the dev harness SHALL let a developer say "BolBox, …" and see the raw
   transcript, so the invented trigger word is checked early (T10), not first at T16.

## R19 — Reply rules (AGENTS §8, P0)

1. EVERY spoken reply SHALL be ≤ 180 characters, enforced in code by cutting at the last sentence
   boundary under the cap (invariant #59).
2. ALL reply strings SHALL live in `src/nlu/replyTemplates.ts`.
3. AMOUNT-first for announcements. `{amt}` and `{total}` render from `amount_paise / 100`;
   `{mins}` is floored whole minutes, minimum 1; the `UTR {utr4}` clause is dropped when `utr` is
   null.
4. NO template says "probably", "lagta hai", "maybe" or "around".

## R20 — Privacy wording (new, approved)

1. README and docs SHALL say: the ledger, query log and preferences stay in IndexedDB on the
   device; Chrome's speech recognition (and its network Hindi voice) are handled by the browser's
   speech service, so audio and spoken text may leave the device through the browser.
2. THE README line "Nothing is uploaded anywhere" SHALL be replaced in T17.

## R21 — Delivery (P0)

1. Vitest suites: `data/ledgerDb`, `audio/announceQueue`, `voice/trigger`, `voice/voiceStateMachine`,
   `nlu/normalize`, `nlu/hinglishParser`, `nlu/intentResolver`, `nlu/replyTemplates` (eight
   files; the docs said six or seven). Every §7 row, every trigger negative, Devanagari digits
   and words, `ek sau assi` = 180, the fraction forms, 23:58 IST, and the not-found case are
   covered.
2. `npx vitest run` and `npm run dev` pass before any task is called done.
3. Manual checks in Chrome only (`AGENTS` §12 with the correction in design §11, D12).
4. Deployed to Vercel as a static build, HTTPS link in README, one chip query spoken on a phone.
5. README "Built with Wispr Flow" section filled in honestly (T17).
6. 3-minute demo recorded per `PRD` §5; no unverified market figure spoken.

---

## Traceability

| PRD story | Requirement | INTENTS §7 rows |
|---|---|---|
| US-01 | R1 | — |
| US-02 | R2 | — |
| US-03 | R3 | #7–#15, #22, #28–#32 |
| US-04 | R4 | #16–#21, #23–#27, #30, #31 |
| US-05 | R5 | #33–#38 |
| US-06 | R6 | #39–#42 |
| US-07 | R7 | #43–#48 |
| US-08 | R8 | #49–#52 |
| US-09 | R9 | #1–#6, #8, #10, #11 |
| US-10 | R10 | — |
| US-11 | R11 | — |
| US-12 | R12, R16 | — |
| (AGENTS §9) | R13, R18 | — |
| (AGENTS §4,5,7) | R14, R15 | #53–#58, #59–#62 |
