# BolBox UI spec: payment-app polish, dark and light

Replaces the "UI design pass" look (heavy weights, condensed numerals, loud status fills).
Reference feel: GPay, PhonePe, BHIM, CRED. Calm, premium, easy on the eyes.

## Scene

A shop owner glances at a phone on the counter, from arm's length, in daylight or under a
tube light, and sometimes at night with the shop lights off. So both themes are first class.
The default follows `prefers-color-scheme`; a header toggle overrides it for the session
(React state on `<html data-theme>`, nothing stored).

## Palette (CSS variables in `src/index.css`, Tailwind tokens in `tailwind.config.js`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F6F6F8` | `#0B0B0F` | page |
| `card` | `#FFFFFF` | `#15151B` | cards, tab bar, rail |
| `raised` | `#FBFBFD` | `#1E1E26` | toast, dock, pressed and selected surfaces |
| `line` | `#E6E6EB` | `#2A2A33` | 1 px hairlines |
| `fg` | `#121217` | `#F2F2F5` | primary text |
| `muted` | `#5E5E6A` (5.9:1 on bg) | `#9A9AA6` (6.0:1 on raised) | secondary text |
| `accent` | `#2B6F8A` | `#6FB3CC` | the one brand accent: active tab, focus ring, primary button, match glow |
| `ok` | `#2F7D4F` | `#6FC08E` | RECEIVED tick chip |
| `wait` | `#9A6A12` | `#E0B25C` | PENDING clock chip, simulator label |
| `no` | `#B43C35` | `#EE7A72` | FAILED cross chip, NOT RECEIVED card |
| `spoof` | `#1DA851` | `#1DA851` | fake-screenshot tick only |

Status colour appears only on small elements: a 12 % tinted icon chip plus the word, a
1 px border, a text line. Never a full-row fill or a full-width slab. The NOT RECEIVED toast
is the one exception in strength: a card with a `no` border, a 8 % `no` tint and `no`
headline text, on top of everything, so it stays the most prominent thing on screen.

Shadows: light uses a very soft two-layer card shadow; dark uses layered surfaces and
hairlines instead of shadows. No gradients, glass, blobs or emoji.

## Type

Inter (`font-feature-settings: "tnum"`) with Noto Sans Devanagari, one Google Fonts link,
`display=swap`, fallback `system-ui, "Noto Sans Devanagari", sans-serif`.
Weights 400, 500, 600 only.

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `hero` | 52 / 56 | 500 | newest payment amount, toast amount |
| `figure` | 32 / 38 | 500 | today's total |
| `title` | 20 / 28 | 600 | wordmark, toast headline |
| `body-lg` | 16 / 24 | 500 | payer names, row amounts |
| `body` | 15 / 22 | 400 | body text |
| `label` | 13 / 18 | 500 | section labels, meta, tab labels |
| `caption` | 12 / 16 | 400 | honesty labels in rows, small meta |

Hierarchy comes from size and the `fg` / `muted` tone, never from bold.

## Spacing and shape

8 px grid: 8, 16, 24, 32, 48. Cards are 20 px radius, inner elements 12 px, chips full
round. Touch targets at least 48 px. Header 56 px, tab bar 64 px plus the safe area.
Content max width 768 px.

## Navigation (inside `CounterMirror`)

Phones: a bottom tab bar. Desktop (`lg`): a slim 80 px side rail. Four tabs:

| Tab | Shows |
|---|---|
| Home | voice state and transcript; hero card "Sabse naya payment" (amount, app mark, payer, time, status); today's total and count; per-app summary row (four monograms with today's amounts) |
| Payments | `LedgerList`: Aaj and Pehle sections with sticky headers, one card per section, hairline-divided rows |
| Simulator | the existing `children` slot, where `SimulatorDrawer` goes (that file is not edited) |
| More | language, sound and theme rows, plus a one-line note that payments come from the simulator |

The header (wordmark, mute, theme) stays on every tab. The Quick-Speak dock sits above the
tab bar on phones and inline on desktop. Inactive tabs stay mounted and hidden, so the ledger
subscription, the match glow and the drawer state survive a tab switch.

App marks: neutral circular monograms, Pe (PhonePe), G (GPay), P (Paytm), B (BHIM), on the
`line` tone with `muted` text. No brand logos.

## Alerts

`AlertBanner` is a toast card sliding down from the top (220 ms), max 448 px wide, with a
close button, 8 s auto-dismiss, replaced by the next result. Variants:
NOT RECEIVED (red, strongest), simulated PENDING/FAILED match (amber, with the AGENTS §7
label), AAYA (green, RECEIVED matches only).

## Motion

150 to 250 ms ease-out (`cubic-bezier(0.25, 1, 0.5, 1)`) on transform, opacity, box-shadow
and background only. New rows fade in. The 2 s match highlight is a soft accent glow that
fades out. Under `prefers-reduced-motion` everything is static and the glow is a plain ring.

## Icons

`src/components/icons.tsx`: 24 px grid, 1.5 px stroke, round caps and joins, inline SVG.
Tick, clock, cross, speaker on and off, chevron, home, payments, simulator, more, sun,
moon, globe, close.

## Kept exact

Every props interface, the AGENTS §7 label, "NOT RECEIVED — DO NOT RELEASE GOODS", the six
chip labels, "demo spoof screen", 48 px targets, visible focus rings.
