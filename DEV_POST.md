---
title: "Starlight Breath Garden: a hands-free game your breath controls (SmartSpectra SDK)"
published: false
tags: presagechallenge, javascript, electron, wellness
---

<!-- Submission template sections for the Presage SmartSpectra SDK Challenge: Round Two.
     Replace the two TODO links (repo + demo video) before publishing. Keep #presagechallenge. -->

## What I Built

**Starlight Breath Garden** is a hands-free game where your live breath —
sensed through an ordinary camera by the Presage SmartSpectra SDK — is the
only controller.

A sleepy black cat sits in a night garden. Breathe in and the sky brightens,
stars wake, and the cat's eyes open. Breathe out and petals drift while
flowers open. A soft guide ring breathes at a calm pace (4 seconds in,
6 seconds out); when your real breath follows it, harmony rises, you collect
star seeds, level up, and every matched breath permanently blooms a flower.
There is no fail state and no timer pressure — resting still earns partial
harmony, because a wellbeing game should never punish a pause.

Optional live signals deepen the companionship: blink and the cat blinks with
you; your pulse drives a small heartbeat lantern; breathing rate and HRV
(RMSSD) appear as live readouts next to the garden.

I built it for two ideas at once: a game that feels a little magical because
the input is your own body, and an accessibility/wellbeing tool for people
for whom keyboards, mice, and touchscreens are tiring or out of reach.
Breathing is the one input almost everyone always has with them.

**Prize Categories:** Best Game or Interactive Experience; Best Accessibility
or Wellbeing Use.

**Demo video:** TODO — paste public video link here (live SmartSpectra
signal, consent flow shown, no simulated mode).

**Code repository:** TODO — paste public GitHub repo link here.

## How I Used the SmartSpectra SDK

Electron + `@smartspectra/node-sdk` (v3.5.x), following the official Node.js /
Electron docs:

- **Main process** (`main.js`): `bindSmartSpectraIpc(win)` from
  `@smartspectra/node-sdk/main`, the SDK preload bridge, `contextIsolation`
  and `sandbox` on. Camera permission is granted video-only and only to the
  bundled local page — the microphone is never requested.
- **Renderer** (`src/renderer.js`): `SmartSpectraSDK` from
  `@smartspectra/node-sdk/renderer`. I always request `breathingMetrics`
  (chest/abdomen trace + breathing rate — the default bundle, works on a free
  key) and add `faceMetrics` (blinking) or `cardioMetrics` (pulse rate, HRV)
  only when the player ticks those opt-in boxes, since cardio outputs can
  require a specially provisioned key. That keeps the game playable for
  everyone while still showcasing the extra live signals.
- **Events**: `streamAvailable` feeds the camera preview, `validationStatus`
  hints ("move closer", lighting, …) are shown live so players can fix their
  setup, `processingStatus` and `error` are surfaced in plain language, and
  each `metrics` buffer is decoded with `decodeMetrics`.
- **Signal → game** (`src/game-logic.js`, pure and unit-tested): the chest
  breathing trace is uncalibrated, so I never treat its absolute value as a
  measurement — only its shape. A smoothing tracker with an adaptive range
  turns rising/falling into inhale/exhale plus a 0–1 breath level, which
  drives sky brightness, flower opening, petal drift, and the cat's own
  breathing. Harmony scoring compares the live phase with the guide ring.
  `extractSignals()` reads `breathing.upperTrace`, `breathing.rate`,
  `cardio.pulseRate`, `cardio.hrv[].rmssd`, and `face.blinking` from the
  decoded payload.
- **Honest preview mode**: a "Preview UI (simulated)" button lets anyone see
  the garden move before getting an API key. It runs under a permanent
  on-screen banner — "SIMULATED SIGNAL — UI PREVIEW ONLY · NOT A LIVE
  MEASUREMENT" — uses no camera, and is never used in the demo video. Real
  play shows a green "LIVE — SmartSpectra SDK signal" banner instead.

Setup is in the repo README: `npm install`, `npm start`, tick consent, paste
a free API key from physiology.presagetech.com, breathe. `npm test` runs the
game-logic unit tests.

## Consent and Data Handling

- **Explicit, per-session consent.** The camera cannot open until the player
  reads the consent panel, ticks "I understand and consent to camera-based
  breathing sensing for this session," pastes their own API key, and presses
  Start. Closing the app ends the session and the consent with it.
- **What is sensed:** breathing trace and rate by default. Blinking and
  pulse/HRV are sensed **only** if the player ticks those separate opt-in
  boxes before starting.
- **No storage, no sharing, no backend.** This app does not record, store,
  upload, or share video or derived signals. There is no account system, no
  analytics, and nothing is written to disk. Signals exist only in memory to
  animate the garden and are gone when the app closes — so there is nothing
  to retain or delete.
- **API key handling:** held in memory for the session only; never persisted,
  logged, or committed to the repo.
- **SDK telemetry:** disabled in code (`enableTelemetry: false`), opting this
  app out of SmartSpectra session-summary telemetry.
- **Stopping:** the Stop button stops the SDK session and releases the camera
  immediately; the preview stream is detached.
- **No covert monitoring, no medical claims.** The camera preview is always
  visible while sensing, the LIVE banner is always on screen, and this is a
  general-wellness game — it does not diagnose, treat, or make medical
  decisions. SmartSpectra SDK metrics are for general wellness and
  informational purposes.

## What I Learned

Designing around an uncalibrated waveform was the fun part: once I stopped
wanting absolute numbers and listened to the *shape* of the breath, the game
design fell out naturally — inhale brightens, exhale blooms. The SDK's
validation hints turned out to be a UX feature, not an error path: showing
them live teaches players how to sit for a good signal in seconds. And making
cardio/face opt-in (instead of required) kept the first-run experience
working on a free key while still rewarding players who enable more signals.
