# BolBox

**A soundbox you can talk to, on the phone the shop already owns.**

Built for Scaler × Wispr Flow "Build for Bharat", Round 2 — Livelihoods and Small Business.

---

## What it is

A shopkeeper's soundbox announces incoming UPI payments and that is all it can do. You
cannot ask it anything. BolBox is the software version: it runs in the browser on the
phone already sitting on the counter, speaks every payment out loud, and answers spoken
Hinglish questions about them without being touched.

```
"BolBox, abhi 180 aaya kya?"
→ "Haan, 2 minute pehle Suresh Kumar se 180 rupaye GPay par mile."

"BolBox, abhi 500 rupaye aaya kya?"      (customer is showing a screenshot)
→ "Savdhaan! Pichle 15 minute mein 500 rupaye ka koi payment nahi aaya."
```

What makes it different from the talking soundboxes already on sale:

- **It catches the fake screenshot.** The one question a soundbox cannot answer is "did
  this actually arrive?" BolBox answers it from your own ledger, out loud, in two seconds,
  with the customer still standing there.
- **Zero hardware.** No device to buy or rent. It is a web page.
- **One ledger for every UPI app.** PhonePe, GPay, Paytm and BHIM in a single list,
  instead of one company's box knowing only its own QR code.
- **No AI anywhere near the money.** A hand-written parser reads the sentence, the local
  ledger answers it, and a fixed template speaks the answer. No model can round a
  "pending" into a "paid", because no model is in that path.

The main interaction is speaking. Both hands stay on the goods.

---

## Run it

```bash
git clone <this repo>
cd BolBox
npm install
npm run dev
```

Open the printed URL and click **Start Counter Shift**. That click is what lets the browser
play audio and use the microphone.

There is no `.env` to create, no key to get, no account to make, no server to start.

### Use Chrome

The microphone path uses the browser's built-in speech recognition. **Brave and Firefox
block it**, and Firefox on Android has no support at all.

- **Chrome (desktop or Android):** full voice, hands-free.
- **Anything else:** the app still boots cleanly and shows Quick-Speak chips plus a text
  box, which run the identical parser, ledger lookup and spoken reply. Nothing is
  unreachable, you just type instead of speak.

The demo video is recorded in Chrome for that reason.

### Live link

[bolbox.princepatelgg27.workers.dev](https://bolbox.princepatelgg27.workers.dev), on
Cloudflare Workers. Open it in Chrome.

Microphone access needs HTTPS, which the deployed link provides.

### Deploy

BolBox runs on Cloudflare Workers as static assets only, with no Worker code and no
secrets. `wrangler.jsonc` serves the built `./dist` folder and falls back to `index.html`
for any unknown path, so the single-page app loads from any URL.

```bash
npm run build
npx wrangler deploy
```

---

## Try it in 60 seconds

1. Click **Start Counter Shift**.
2. Open the simulator drawer and click **3-payment rush**. All three announce in order.
3. Say: *"BolBox, last payment dobara bolo"*.
4. Click **Fake screenshot**. A customer's "₹500 paid" screen appears. Say:
   *"BolBox, abhi 500 rupaye aaya kya?"* — caution tone, red banner, spoken warning.
5. Say a sentence **without** "BolBox" and watch it get ignored. That is the counter-noise
   gate.

No microphone? Every one of those queries is a chip in the Quick-Speak strip.

---

## The trigger word

A shop counter is loud and customers talk about amounts all day. BolBox only acts on a
sentence that **starts with "BolBox"**. Anything else is dropped silently and shown in the
transcript strip as ignored.

It accepts the spellings speech recognition actually returns: `bolbox`, `bol box`,
`ball box`, `बोलबॉक्स` and a few more. It is a text prefix check, not a wake-word engine —
no model, no extra download.

---

## What it does not claim

**BolBox cannot tell you a payment failed.** A merchant's phone normally only gets a
notification when money arrives, so a failure is invisible to any app in this position. We
will not pretend otherwise.

What it does claim, and keeps: **not in your ledger = not received.** That is the entire
fraud check, and for a fake screenshot it is the only check that matters.

The simulator has a pending/failed scenario so the interface can be shown. Everywhere it
appears it is labelled *"Simulator only — needs bank/PSP webhook, post-hackathon."*

---

## Where the payment data comes from

In this build, a simulator drawer — a real feed needs merchant onboarding we could not get
in a day. Everything behind it is shaped for production: events arrive through a
`PaymentEventAdapter` interface with real webhook field names (`utr`, `amount_paise`,
`psp_app`, `status`, `source_trust`), so a real source is a new adapter file and nothing
else changes.

The two real paths, both after the hackathon:

- **Android notification listener** — reads the payment notifications the shop's phone
  already receives from all four apps. Covers every UPI app on day one, tagged as lower
  trust on screen.
- **PSP / acquirer webhooks** (PhonePe Business static QR, Razorpay `qr_code.credited`,
  Setu) — signed proof of credit with a real UTR. This is also the only path that would
  make genuine pending and failed states visible.

---

## Stack

React 19 · TypeScript · Vite · Tailwind CSS · Dexie (IndexedDB) · Web Speech API
(recognition + synthesis) · Web Audio API for the chimes · Vitest.

No backend. No database server. No API keys. Deployed as static assets on Cloudflare
Workers (`wrangler.jsonc`).

### Tests

```bash
npx vitest run
```

Covers the parser against the full utterance table in `docs/INTENTS.md` (including the
trigger-word negatives, Devanagari digits, Hindi number words and the
`dedh`/`dhai`/`sava`/`paune`/`saadhe` forms), the IST day boundary at 23:58, and the
invariant that pending and failed rows never enter a total.

---

## Project docs

| File | What is in it |
|---|---|
| `AGENTS.md` | The rules the AI coding tool must follow. Read first. |
| `docs/PRD.md` | Problem, personas, user stories, demo script, judge objections. |
| `docs/ARCHITECTURE.md` | Modules, event type, voice state machine, folder layout. |
| `docs/INTENTS.md` | The parser spec and the full test-utterance table. |
| `docs/TASKS.md` | The ordered build plan, with task ownership. |

---

## Built with Wispr Flow

We dictated the task prompts to our AI coding tools with Wispr Flow instead of typing them,
then reviewed and tested what came back. The code itself was written by those tools from
the dictated prompts, against the rules in `AGENTS.md` and the specs in `docs/`.

Dictation made long, specific prompts cheap to give, so we gave more of them and broke the
work into smaller tasks. Hinglish product terms such as "dedh sau", "PhonePe" and "UTR"
sometimes needed a manual fix after dictation.

---

## No keys, no secrets

This repository contains no API key, no token and no credential, and the app needs none to
run. `.env.example` exists only to say so. Nothing in the code reads a required environment
variable.

The ledger, the query log and the preferences stay in IndexedDB on the device. Chrome's
speech recognition (and its network Hindi voice) are handled by the browser's speech
service, so audio and spoken text may leave the device through the browser. BolBox itself
has no server and sends nothing anywhere.

---

## Not in this build

Detecting failed payments in production, live PSP or bank linking, an Android app, cloud
speech with your own key, offline neural voices, khata/udhaar, inventory, GST invoices, and
any voice command that moves money. The last one is excluded on purpose and permanently:
voice proves intent, not identity.
