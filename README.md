# 🌙 Starlight Breath Garden

A hands-free breathing game powered by the **Presage SmartSpectra Node.js SDK**
(`@smartspectra/node-sdk`, Electron path). Your live breath — sensed through an
ordinary camera, no wearable, no touching the keyboard — wakes the stars,
blooms flowers, and keeps a sleepy black cat company.

- **Breathe in** → the sky brightens, stars wake, the cat's eyes open.
- **Breathe out** → petals drift, flowers open.
- **Follow the guide ring** (4 s in, 6 s out — a calm ~6 breaths/min) →
  harmony rises, you collect ⭐ star seeds, level up, and each matched
  breath permanently blooms a 🌸 flower.
- **Optional live signals:** blinking makes the cat blink with you;
  pulse drives a heartbeat lantern; HRV (RMSSD) and breathing rate are
  shown as live readouts.

Built for the DEV **Presage SmartSpectra SDK Challenge: Round Two**
(Best Game or Interactive Experience + Best Accessibility or Wellbeing Use).
General wellness only — not a medical device, no diagnosis or treatment claims.

## Why breathing as a controller?

Breathing is the one input almost everyone always has. For people who find
keyboards, mice, or touchscreens tiring or inaccessible — and for anyone who
wants a two-minute calm-down that doesn't ask them to tap, swipe, or "win" —
the camera becomes a gentle, zero-contact controller. The game never punishes
a pause: resting earns partial harmony, there is no fail state, text is large,
and a reduced-motion / high-contrast mode is built in.

## How the SmartSpectra integration works

| Piece | What it does |
| --- | --- |
| `main.js` | Electron main process. `bindSmartSpectraIpc(win)` from `@smartspectra/node-sdk/main`; camera permission granted video-only, only to the bundled `file://` page. |
| preload | `@smartspectra/node-sdk/preload` bridge, `contextIsolation: true`, `sandbox: true`. |
| `src/renderer.js` | `SmartSpectraSDK` from `@smartspectra/node-sdk/renderer`; requests `breathingMetrics` always, plus `faceMetrics` / `cardioMetrics` only if the player ticks those boxes. Handles `streamAvailable`, `validationStatus` (live positioning hints), `processingStatus`, `metrics`, `error`. |
| `src/game-logic.js` | Pure, unit-tested signal→game logic: `extractSignals()` reads the decoded protobuf (`breathing.upperTrace`, `breathing.rate`, `cardio.pulseRate`, `cardio.hrv[].rmssd`, `face.blinking`), `BreathPhaseTracker` turns the uncalibrated chest trace shape into inhale/exhale + level, `GardenGame` scores harmony against the guide. |
| `src/simulator.js` | Clearly-labelled UI preview only (permanent on-screen banner). No camera, not a measurement, never used for the demo. |

Notes from the official docs that shaped this design:

- The breathing bundle (`CHEST_BREATHING`, `ABDOMEN_BREATHING`,
  `BREATHING_RATE`) is the default and works on a free API key.
- Cardio outputs may require a key provisioned for cardio; that is why
  pulse/HRV is an opt-in toggle, off by default, with an in-app hint if the
  SDK reports a device-key error.
- `enableTelemetry: false` is set, opting this app out of SDK session
  telemetry.

## Setup

Prerequisites: Node.js ≥ 20 (24 LTS recommended), a webcam, and a free
Presage API key from <https://physiology.presagetech.com>.

```bash
git clone <this-repo>
cd starlight-breath-garden
npm install   # pulls @smartspectra/node-sdk + its per-platform native
              # runtime packages (large download, a few hundred MB — expected)
npm start     # bundles the renderer with esbuild, launches Electron
```

Then in the app:

1. Read the consent box and tick it (the Start button stays disabled until you do).
2. Paste your API key (kept in memory for the session only, never saved).
3. Optionally tick blinking / pulse+HRV.
4. **Start live breathing**, allow the camera, sit in good light with your
   face and chest in frame, and follow the guide ring.

No key yet? **Preview UI (simulated)** shows the garden moving with a fake
breath under a permanent "SIMULATED SIGNAL" banner — for looking, not measuring.

Troubleshooting: if Electron exits instantly in a VS Code terminal, clear
`ELECTRON_RUN_AS_NODE` (`env -u ELECTRON_RUN_AS_NODE npm start`). If start
fails with a cardio/device-key error, untick pulse + HRV and restart.

## Tests

```bash
npm test   # 7 unit tests: phase tracking, guide timing, harmony, scoring, signal extraction
```

## Consent and data handling

- The camera opens **only after** the player ticks an explicit consent box
  and presses Start. Consent is per session; closing the app ends it.
- Video is processed by the SmartSpectra SDK to derive breathing (and, only
  if ticked, blinking / pulse / HRV) signals. **This app does not record,
  store, upload, or share video or signals.** There is no account, no
  analytics, no backend, and nothing is written to disk.
- The API key is held in memory only and is never persisted or logged.
- SDK telemetry is disabled in code (`enableTelemetry: false`).
- Stopping releases the camera immediately; the preview stream is detached.
- No covert monitoring, no medical claims: a general-wellness game.

## License

MIT. SmartSpectra is a product of Presage Technologies; this is an
independent challenge entry, not affiliated with or endorsed by Presage.
