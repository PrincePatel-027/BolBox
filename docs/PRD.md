# BolBox — PRD

Scaler × Wispr Flow "Build for Bharat", Round 2. Theme: Livelihoods and Small Business.
Team: 2 developers. Build window: one day. Submission: Monday 30 Nov 2026, 23:59 IST.

---

## 1. The problem (one page)

A shopkeeper takes UPI payments all day. The soundbox on the shelf shouts when money
arrives, and that is all it does. It cannot be asked anything.

Three things go wrong at the counter every day.

**The alert gets missed.** A bus goes past, two customers pay one after the other, or the
box is behind a sack of rice. The shopkeeper did not hear it. Now both hands are busy
weighing goods, so checking means stopping, wiping hands, unlocking the phone and
scrolling a payment app.

**The customer shows a screenshot.** A fake "payment successful" screen is easy to make
and looks exactly right. The shopkeeper has one honest way to check: look at their own
record. That means putting down the goods and scrolling, with a customer waiting and
getting annoyed. Many shopkeepers just let it go.

**The money is spread across apps.** Customers pay on PhonePe, GPay, Paytm and BHIM. The
soundbox belongs to one of them. The others are a notification that scrolled past.

The hardware answer to this exists and costs money. A talking soundbox is a device the
shop has to buy or rent, and it only knows the payments that came through its own company's
QR code.

**BolBox is the software answer.** It runs in the browser on the phone already sitting on
the counter. It announces payments out loud, and it answers spoken Hinglish questions about
them without being touched:

> "BolBox, abhi 180 aaya kya?"
> "Haan, 2 minute pehle Suresh Kumar se 180 rupaye GPay par mile."

> "BolBox, abhi 500 rupaye aaya kya?"
> "Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya."

Zero hardware. One ledger for every UPI app. No API key to run it.

---

## 2. Personas

### Ramesh — kirana shop owner (primary)
Runs a general store on a roadside. Takes 30–60 UPI payments a day across three apps.
Both hands are nearly always busy: weighing, packing, handling cash. His eyes are on the
customer, not the phone.

What he needs: to confirm a payment without touching anything, and to catch a fake
screenshot in about two seconds while the customer is still standing there.

What stops him today: every check costs him the thing he is holding.

### Sonu — evening helper at the counter
Minds the counter when Ramesh is away. He does **not** have the owner's bank app, and the
payment SMS goes to the owner's phone, not his.

What he needs: to verify a credit out loud from the shared counter phone, without calling
the owner every time.

What stops him today: he has no way to check at all, so he either trusts the customer or
phones the owner.

### The judge — Scaler / Wispr Flow reviewer
Opens the GitHub repo or the live link, probably on a laptop, maybe with no microphone, in
under three minutes.

What they need: `npm install && npm run dev` works with no keys; the voice flow is obviously
the main interaction and not a gimmick; the fraud check is visible; and there is a way to
try it without speaking.

What stops them today: hackathon voice demos that need a key, need a specific browser, or
turn out to be an LLM guessing about money.

---

## 3. P0 user stories

Each story has the check that proves it works. All of these ship in this build, except the
three sub-bullets marked **P1** below — those are the first things the cut list in
`docs/TASKS.md` drops if the day runs short.

### US-01 — Payments announce themselves
As Ramesh, when a payment arrives I hear a chime and a short spoken line, so I do not need
to look.

Acceptance:
- A simulated credit plays the chime **before** the spoken line
  "180 rupaye mile — GPay, Suresh Kumar", with no gap you would call a wait. If you need a
  number, read `turnaround_ms` off the row in `query_logs`.
- The row appears at the top of the ledger on screen at the same time.
- A duplicate `event_id` does not announce or insert twice.

### US-02 — Three payments in a rush do not collide
As Ramesh, when three customers pay in five seconds I hear all three, one after another.

Acceptance:
- The 3-payment rush scenario speaks ₹45, ₹275 and ₹95 in arrival order with no overlap,
  as three separate lines (three is below the 4+ coalescing threshold).
- Recognition is off for the whole announcement run, so BolBox never answers itself.
- All three rows are visible on the ledger.

### US-03 — Verify an amount by voice
As Ramesh, I ask about an amount and hear whether it came.

Acceptance:
- "BolBox, abhi 180 aaya kya?" → `VERIFY_AMOUNT`, amount 180, window 15 min → speaks the
  payer, the app and how long ago, and highlights that ledger row.
- "BolBox, 5 minute pehle dhai sau bheja tha" → amount 250, not 5 — the time phrase is
  never read as money.
- "BolBox, एक सौ अस्सी आया क्या" (Devanagari / Hindi words) resolves to 180.

### US-04 — Catch a fake screenshot
As Ramesh, when a customer shows me a success screen I ask BolBox and it tells me the money
is not there.

Acceptance:
- The simulator's fake-screenshot scenario shows a convincing customer-side ₹500 success
  screen and **credits nothing**.
- "BolBox, abhi 500 rupaye aaya kya?" plays the caution tone, shows a red
  **NOT RECEIVED — DO NOT RELEASE GOODS** banner, and speaks
  "Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya."
- The reply never says "maybe", "probably" or "pending" for an absent amount.

### US-05 — Verify who paid
As Ramesh, I ask whether a named customer paid.

Acceptance:
- "BolBox, Suresh ne kitna bheja?" → `VERIFY_PAYER` → speaks the amount, app and time.
- **(P1)** "Sures", "Suresh ji" and "Suresh bhai" all match the ledger row for Suresh Kumar
  — the loose-match step. Exact-token matching is the P0 floor.
- A name with no row speaks a plain not-found line.

### US-06 — Replay the one I missed
As Ramesh, I ask for the last payment again.

Acceptance:
- "BolBox, last payment dobara bolo" → `REPLAY_LAST` → speaks the most recent received
  payment and highlights its row.
- It replays from the ledger, not from a cached audio buffer.

### US-07 — Shift and per-app totals
As Ramesh, I ask what came in today, in total or for one app.

Acceptance:
- "BolBox, aaj subah se total kitna hua?" → `GET_SUMMARY`, period `today_ist` → count and
  rupee total of today's **RECEIVED** rows only.
- **(P1)** "BolBox, sirf PhonePe ka total batao" → same, filtered to
  `psp_app = 'PhonePe'`. The plain today total is the P0 floor.
- Totals are computed from `amount_paise` integers and match to the paisa.
- The day boundary is Asia/Kolkata midnight; a 23:58 IST clock still reports today.

### US-08 — Voice controls the app's audio
As Ramesh, I can quiet it or change the language by speaking.

Acceptance:
- "BolBox, chup ho jao" mutes; "BolBox, bolo" unmutes. Mute suppresses the **voice**, not
  the mic — recognition keeps running while muted, which is what makes unmuting by voice
  possible at all.
- "BolBox, phir se bolo" repeats the last reply.
- **(P1)** "BolBox, English mein bolo" switches the voice to en-IN. Mute, unmute and
  repeat are the P0 floor.
- No voice command exists that moves money.

### US-09 — Only act on the trigger word
As Ramesh, customer chatter at my counter is ignored.

Acceptance:
- "abhi 180 aaya kya" with no "BolBox" produces no chime, no reply and no error.
- The transcript strip shows it as ignored, so the gate is visible.
- "bol box", "bolbox" and "बोलबॉक्स" all pass the gate.

### US-10 — The screen is a mirror, not a chat
As Ramesh, I can glance once and see the state.

Acceptance:
- Top strip: today's total and count, app chips, language, mute state.
- Middle: voice state pill (Listening / Announcing / Thinking / Speaking / Cooldown /
  Muted) and the live transcript.
- Bottom: the ledger, newest first, with the matched row pulsing after a query.
- No chat bubbles anywhere.

### US-11 — Works without a microphone
As the judge, I can run the whole flow without speaking.

Acceptance:
- Quick-Speak chips (each starting with "BolBox") and one text box feed the exact same
  parser, ledger query and TTS path.
- In Brave or Firefox the app boots with no uncaught error and shows a "use Chrome for the
  mic, or use these chips" note.

### US-12 — Zero-key cold start
As the judge, I clone and run it.

Acceptance:
- `npm install && npm run dev` with no `.env` boots a working app in under 30 seconds with
  a clean console.
- The seeded ledger is present and timestamped relative to the current clock.
- "Reset Demo Shift" restores the seed.

---

## 4. Out of scope for this build

Say "not in this build" if a judge asks. These are the roadmap, not gaps.

| Not building | Why not now |
|---|---|
| Detecting failed / pending payments in production | A merchant phone only reliably gets a success notification. Real failure state needs a bank or PSP webhook. |
| Live PSP or bank linking, OAuth, webhooks | Needs merchant onboarding and a server. |
| Android app with a notification listener | Needs a store release and per-OEM battery setup. |
| BYOK cloud speech (Sarvam, Groq) | Needs a key; the repo must run without one. |
| Offline neural TTS (Piper WASM) | 30–60 MB per voice; slows the judge's first load. |
| Khata / udhaar, inventory, GST invoices | A different product. |
| Any voice-initiated refund or transfer | Voice proves intent, not identity. Deliberately excluded. |
| Login, accounts, cloud sync | Everything stays on the device. |

---

## 5. Three-minute demo script

Record in Chrome on a laptop (Brave and Firefox block speech recognition). Capture system
audio and the mic. Keep hands visibly off the keyboard during the voice part.

**0:00–0:20 — the problem, shown not told.**
"Your soundbox shouts at you. You cannot ask it anything." Hold up a phone with a fake
"₹500 paid" screenshot. "A customer shows you this. How do you check, with both hands full?"

**0:20–0:40 — zero setup.**
Show the terminal: `npm install && npm run dev`. Point at the absent `.env`. Click
**Start Counter Shift**. Say the line: "no keys, no hardware, runs on the phone the shop
already owns."

**0:40–1:10 — the fraud catch (lead with this).**
Click the fake-screenshot scenario. The screen shows the customer's fake success page; the
ledger does not move. Speak, hands off:

> "BolBox, abhi 500 rupaye aaya kya?"

Caution tone, red **NOT RECEIVED — DO NOT RELEASE GOODS** banner, and the spoken warning.
Say the line: "not in your ledger means not received. That is the whole check, and it is
honest."

**1:10–1:45 — multi-app rush and replay.**
Trigger the 3-payment rush: PhonePe, GPay and Paytm announce one after another into one
ledger. Then:

> "BolBox, last payment dobara bolo"

It replays the last credit of the rush, the ₹95 Paytm one. Say the line: "four UPI apps,
one ledger, one phone."

**1:45–2:20 — real Hinglish, and no AI guessing.**
> "BolBox, 6 minute pehle dhai sau aaya tha kya?"

Point at the transcript: it took 250 as the amount and ignored "6 minute". Then:

> "BolBox, aaj subah se total kitna hua?"

Say the line: "no LLM touches this. A parser reads the sentence, the ledger answers, a
template speaks it. It cannot round a number it never computed."

**2:20–2:40 — the trigger word.**
Talk at the counter like a customer: "bhaiya 200 ka de do, 180 aaya kya dekho." Nothing
happens. Point at the transcript strip showing it ignored. Then the same thing with
"BolBox" in front, and it answers.

**2:40–3:00 — close.**
Show the Quick-Speak chips for mic-less judges. One line on where it goes: Android
notification listener for day-one multi-app reach, PSP webhooks for signed proof of credit.
End on: "zero hardware, every UPI app, on the phone they already own."

---

## 6. Pitch points and judge objections

### The three things to lead with
1. **It catches the fake screenshot.** Software that answers the one counter question a
   soundbox cannot: "did this actually arrive?"
2. **One ledger across PhonePe, GPay, Paytm and BHIM**, on the phone the shop already owns.
   Zero hardware, zero rent.
3. **No LLM anywhere near the money.** Parser → ledger → template. The status it speaks is
   the status that is stored.

### Objection: "Paytm AI Soundbox and ToneTag eKosha already do two-way voice."
Correct, and we do not claim to be first. Both are **devices you buy and a single
company's rails**. Paytm's talks about Paytm payments; ToneTag's ships through partner
banks. BolBox is software on a phone the shop already has, and it covers every UPI app at
once. The wedge is zero hardware plus multi-app, not "first to talk".
*(Paytm AI Soundbox launched Oct 2025, listed around ₹2,800 upfront or ₹199/month + GST;
ToneTag eKosha unveiled Jul 2026, roughly 30,000–35,000 conversational units — **verify
before using**.)*

### Objection: "Why not just glance at the phone?"
Because glancing costs the shopkeeper the thing in their hands and the customer's
attention. The phone is also locked, the app is one of four, and the helper does not have
the owner's bank app at all. The point is not that checking is impossible — it is that
checking is expensive enough that shopkeepers skip it, which is exactly what a fake
screenshot relies on.

### Objection: "Where does the real payment data come from? This is a simulator."
Honest answer: in this build, a simulator, because a real feed needs merchant onboarding we
cannot get in a day. Everything behind the simulator is production shaped — events arrive
through a `PaymentEventAdapter` interface with real webhook field names (`utr`,
`amount_paise`, `psp_app`, `status`, `source_trust`). Two real paths plug into the same
interface with no change to the ledger, parser or voice layer:
- **Android notification listener** — reads the payment notifications the shop's phone
  already gets from all four apps. Day-one multi-app reach, tagged `APP_NOTIFICATION`.
- **PSP / acquirer webhooks** (PhonePe Business static QR, Razorpay `qr_code.credited`,
  Setu) — signed proof of credit with a UTR, tagged `VERIFIED_WEBHOOK`. This is also what
  would make real pending and failed states visible.

### Objection: "Can it tell me a payment failed?"
No, and we will not claim it. A merchant phone mostly only gets notified on success, so a
failure is invisible to any app in our position. Our claim is the one we can keep: **not in
your ledger = not received.** The simulator has a pending/failed row so you can see the UI,
and it is labelled "simulator only — needs bank/PSP webhook, post-hackathon" in the app and
in these docs.

### Objection: "Does speech recognition actually work in Hinglish?"
Not perfectly, which is why none of the money logic trusts the transcript's shape. The
parser normalises Devanagari digits, Hindi number words, and the `dedh / dhai / sava /
paune / saadhe` forms, strips time phrases before looking for an amount, and matches payer
names loosely. If it cannot extract a confident amount it asks once rather than guessing.

### Objection: "Will it answer itself when it speaks?"
Recognition is aborted before any chime or utterance and restarted 350 ms after it ends.
There is one audio queue. The demo's 3-payment rush is the proof.

### Objection: "It only works in Chrome."
The mic path does. Brave and Firefox block speech recognition, so the app detects that at
boot and shows chips and a text box that run the identical parser, ledger and voice-output
path. Nothing crashes, and every feature stays reachable.

---

## 7. Market figures — verify before using

Every number below came from the source feasibility document. **Verify each one before it
goes in the deck or the video.** Do not say any of them on camera unverified.

| Claim | Status |
|---|---|
| About 20 billion UPI transactions worth about Rs 25 lakh crore in August 2025 (Wikipedia, citing NPCI) | sourced |
| App share Sep 2026: PhonePe 45.57%, GPay 32.23%, Paytm 8.1% | verify before using |
| Roughly 2 crore physical soundboxes deployed in India | verify before using |
| Legacy soundbox rental ₹100–125/month + 18% GST | verify before using |
| Paytm AI Soundbox: Oct 2025, 11 languages, ~₹2,800 upfront / ₹199+GST monthly | verify before using |
| ToneTag eKosha: Jul 2026, ~30,000–35,000 conversational units | verify before using |
| Kerala, Sep 2026: ₹16,000 of silver taken using a fake GPay screen | verify before using |
| NPCI UPI Vyapaar Saksham: ₹750 per soundbox to acquiring banks, Nov 2026 | verify before using |
| Hinglish ASR word error rate spans ~27%–70% across engines | verify before using |

Safer framing if a number cannot be checked in time: "UPI is at tens of billions of
transactions a month and soundboxes are in crores of shops" — directionally true and not a
figure anyone will challenge.
