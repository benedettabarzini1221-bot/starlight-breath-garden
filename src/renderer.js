// Starlight Breath Garden — renderer.
// Live path: Presage SmartSpectra Node SDK (Electron renderer entry).
// Breathing bundle is always requested (works on a free key); face and
// cardio bundles are opt-in toggles because cardio needs a key that is
// provisioned for cardio outputs.
import { SmartSpectraSDK } from '@smartspectra/node-sdk/renderer';
import { breathingMetrics, cardioMetrics, faceMetrics, decodeMetrics } from '@smartspectra/node-sdk';
import { BreathPhaseTracker, GardenGame, guidePhase, harmony, extractSignals } from './game-logic.js';
import { SimulatedBreath } from './simulator.js';

const $ = (id) => document.getElementById(id);
const els = {
  canvas: $('garden'), preview: $('preview'), hint: $('validationHint'),
  phase: $('phaseLabel'), guide: $('guideLabel'), status: $('status'),
  breathRate: $('breathRate'), pulseRate: $('pulseRate'), hrv: $('hrv'),
  seeds: $('seeds'), blooms: $('blooms'), level: $('level'), harmony: $('harmony'),
  consent: $('consentBox'), apiKey: $('apiKey'), face: $('faceToggle'),
  cardio: $('cardioToggle'), calm: $('calmToggle'),
  start: $('startBtn'), stop: $('stopBtn'), sim: $('simBtn'),
  simBanner: $('simBanner'), liveBanner: $('liveBanner'),
};
const ctx = els.canvas.getContext('2d');
const W = els.canvas.width, H = els.canvas.height;

const tracker = new BreathPhaseTracker();
const game = new GardenGame();
let sdk = null;
let mode = 'idle'; // 'idle' | 'live' | 'sim'
let sim = null;
let sessionStart = 0;
let lastFrame = performance.now();
let playerPhase = 'rest';
let breathLevel = 0.5;
let catBlinkUntil = 0;
let pulseBpm = null;
let reducedMotion = false;

// --- garden scene -------------------------------------------------------
const stars = Array.from({ length: 140 }, (_, i) => ({
  x: (i * 613) % W, y: (i * 389) % (H * 0.62), r: 0.8 + ((i * 37) % 10) / 6, tw: (i % 7) / 7,
}));
const flowers = Array.from({ length: 26 }, (_, i) => ({
  x: 30 + ((i * 331) % (W - 60)), y: H - 26 - ((i * 53) % 70),
  hue: [330, 45, 270, 200, 15][i % 5], size: 7 + (i % 4) * 2, open: 0,
}));
const petals = [];

function draw(now) {
  const guide = guidePhase(now - sessionStart);
  const glow = 0.35 + breathLevel * 0.65; // inhale = brighter sky
  ctx.clearRect(0, 0, W, H);

  // moon + guide ring (grows on guide-inhale, shrinks on guide-exhale)
  const ringR = 46 + (guide.phase === 'inhale' ? guide.progress : 1 - guide.progress) * 30;
  ctx.beginPath(); ctx.arc(W - 110, 96, ringR + 14, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,217,122,${0.25 + glow * 0.4})`; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(W - 110, 96, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#ffeec2'; ctx.fill();
  ctx.beginPath(); ctx.arc(W - 92, 84, 36, 0, Math.PI * 2);
  ctx.fillStyle = '#141c44'; ctx.fill();

  // stars wake as you inhale
  for (const s of stars) {
    const tw = reducedMotion ? 0.7 : 0.55 + 0.45 * Math.sin(now / 700 + s.tw * 9);
    ctx.globalAlpha = Math.min(1, glow * tw + (game.level - 1) * 0.05);
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // ground
  ctx.fillStyle = '#14351f';
  ctx.beginPath(); ctx.ellipse(W / 2, H + 60, W * 0.75, 150, 0, Math.PI, Math.PI * 2); ctx.fill();

  // flowers bloom with exhale + earned blooms
  flowers.forEach((f, i) => {
    const target = i < game.blooms ? 1 : Math.max(0, 1 - breathLevel) * 0.7;
    f.open += (target - f.open) * 0.04;
    if (f.open < 0.05) return;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + now / 4000;
      ctx.fillStyle = `hsl(${f.hue} 85% ${62 + f.open * 14}%)`;
      ctx.beginPath();
      ctx.ellipse(f.x + Math.cos(a) * f.size * f.open, f.y + Math.sin(a) * f.size * f.open,
        f.size * 0.62 * f.open, f.size * 0.38 * f.open, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2); ctx.fill();
  });

  // drifting petals on exhale
  if (playerPhase === 'exhale' && !reducedMotion && Math.random() < 0.25) {
    petals.push({ x: W / 2 + (Math.random() - 0.5) * 220, y: H - 150, vx: (Math.random() - 0.5) * 0.7, vy: -0.35 - Math.random() * 0.4, life: 1 });
  }
  for (let i = petals.length - 1; i >= 0; i--) {
    const p = petals[i]; p.x += p.vx; p.y += p.vy; p.life -= 0.006;
    if (p.life <= 0) { petals.splice(i, 1); continue; }
    ctx.globalAlpha = p.life * 0.85; ctx.fillStyle = '#ffb7d5';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 6, 3.4, p.x / 40, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawCat(now, glow);
  // heartbeat lantern (only when a live pulse is present)
  if (pulseBpm) {
    const beat = Math.pow(Math.max(0, Math.sin((now / 60000) * pulseBpm * Math.PI * 2)), 6);
    ctx.beginPath(); ctx.arc(86, 92, 20 + beat * 9, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,150,130,${0.35 + beat * 0.55})`; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('♥', 86, 98);
  }
}

function drawCat(now, glow) {
  const x = W / 2, y = H - 128;
  const breathe = 1 + (breathLevel - 0.5) * 0.06; // cat breathes with you
  ctx.save(); ctx.translate(x, y); ctx.scale(breathe, breathe);
  ctx.fillStyle = '#15151f';
  ctx.beginPath(); ctx.ellipse(0, 26, 74, 44, 0, 0, Math.PI * 2); ctx.fill();      // body
  ctx.beginPath(); ctx.arc(0, -26, 44, 0, Math.PI * 2); ctx.fill();                 // head
  for (const s of [-1, 1]) {                                                        // ears
    ctx.beginPath();
    ctx.moveTo(s * 34, -52); ctx.lineTo(s * 44, -92); ctx.lineTo(s * 8, -64);
    ctx.closePath(); ctx.fill();
  }
  // tail curls higher as harmony grows
  ctx.strokeStyle = '#15151f'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(66, 44);
  ctx.quadraticCurveTo(126, 30, 118, -18 - game.harmonyAvg * 34); ctx.stroke();
  // crescent on forehead
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath(); ctx.arc(0, -48, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#15151f';
  ctx.beginPath(); ctx.arc(4, -51, 8, 0, Math.PI * 2); ctx.fill();
  // eyes: open wider on inhale; blink with the player (face bundle)
  const blinking = now < catBlinkUntil;
  const eyeOpen = blinking ? 0.08 : 0.35 + glow * 0.65;
  ctx.fillStyle = '#b8ffd9';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 17, -26, 6.5, 8.5 * eyeOpen, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffb7d5';
  ctx.beginPath(); ctx.ellipse(0, -12, 4.5, 3, 0, 0, Math.PI * 2); ctx.fill();     // nose
  ctx.restore();
}

// --- signal handling ----------------------------------------------------
function onSignals(sig, now) {
  if (sig.trace !== undefined) {
    const { phase, level, newBreath } = tracker.push(sig.trace);
    playerPhase = phase; breathLevel = level;
    if (newBreath) game.onBreath(game.harmonyAvg);
  }
  if (sig.breathingRate) els.breathRate.textContent = sig.breathingRate.toFixed(0);
  if (sig.pulseRate) { pulseBpm = sig.pulseRate; els.pulseRate.textContent = sig.pulseRate.toFixed(0); }
  if (sig.hrvRmssd) els.hrv.textContent = sig.hrvRmssd.toFixed(0);
  if (sig.blinking) catBlinkUntil = now + 220;
}

function loop(now) {
  const dt = Math.min(100, now - lastFrame); lastFrame = now;
  if (mode === 'sim' && sim) onSignals(sim.signals(now), now);
  if (mode !== 'idle') {
    const guide = guidePhase(now - sessionStart);
    const h = harmony(playerPhase, guide.phase);
    const s = game.tick(dt, h);
    els.seeds.textContent = s.seeds; els.blooms.textContent = s.blooms;
    els.level.textContent = s.level;
    els.harmony.textContent = `${Math.round(s.harmonyAvg * 100)}%`;
    els.phase.textContent = playerPhase === 'inhale' ? '🌬 Breathing in…' : playerPhase === 'exhale' ? '🍃 Breathing out…' : '…resting';
    els.guide.textContent = guide.phase === 'inhale' ? 'Guide: breathe in ↑' : 'Guide: breathe out ↓';
  }
  draw(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// --- controls -----------------------------------------------------------
function refreshStart() {
  els.start.disabled = !(els.consent.checked && els.apiKey.value.trim() && mode === 'idle');
}
els.consent.addEventListener('change', refreshStart);
els.apiKey.addEventListener('input', refreshStart);
els.calm.addEventListener('change', () => {
  reducedMotion = els.calm.checked;
  document.body.classList.toggle('calm', reducedMotion);
});

els.start.addEventListener('click', async () => {
  const requestedMetrics = [...breathingMetrics];
  if (els.face.checked) requestedMetrics.push(...faceMetrics);
  if (els.cardio.checked) requestedMetrics.push(...cardioMetrics);
  sdk = new SmartSpectraSDK({
    apiKey: els.apiKey.value.trim(),
    requestedMetrics,
    enableTelemetry: false, // opt out of SDK session telemetry in this app
  });
  sdk.on('streamAvailable', (stream) => { els.preview.srcObject = stream; });
  sdk.on('validationStatus', (code, ts, hint) => {
    els.hint.textContent = hint || 'Looking good — keep your face and chest in frame.';
  });
  sdk.on('processingStatus', (status) => {
    els.status.textContent = `SmartSpectra processing status: ${status}. Sit comfortably, face the camera in good light.`;
  });
  sdk.on('metrics', (buf) => {
    const metrics = decodeMetrics(buf);
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(metrics)) return;
    onSignals(extractSignals(metrics), performance.now());
  });
  sdk.on('error', (code, message, retryable) => {
    els.status.textContent = `SmartSpectra error ${code}: ${message}${retryable ? ' (retryable — check light/position and restart)' : ''}. If this mentions cardio/device keys, untick pulse + HRV and restart.`;
  });
  try {
    mode = 'live'; sessionStart = performance.now();
    els.liveBanner.hidden = false; els.simBanner.hidden = true;
    els.start.disabled = true; els.stop.disabled = false; els.sim.disabled = true;
    els.status.textContent = 'Starting live SmartSpectra session… allow the camera, then breathe naturally.';
    await sdk.start();
  } catch (err) {
    mode = 'idle'; els.liveBanner.hidden = true;
    els.stop.disabled = true; els.sim.disabled = false; refreshStart();
    els.status.textContent = `Could not start: ${err.message}. Check the API key and camera permission, then try again.`;
  }
});

async function stopAll() {
  if (sdk) { try { await sdk.stop(); } catch { /* already stopped */ } sdk.destroy(); sdk = null; }
  mode = 'idle'; sim = null; pulseBpm = null;
  els.preview.srcObject = null;
  els.liveBanner.hidden = true; els.simBanner.hidden = true;
  els.stop.disabled = true; els.sim.disabled = false;
  els.phase.textContent = 'Ready when you are'; els.guide.textContent = '';
  els.status.textContent = 'Stopped. Camera released; nothing was recorded or saved.';
  refreshStart();
}
els.stop.addEventListener('click', stopAll);

els.sim.addEventListener('click', () => {
  if (!els.consent.checked) {
    els.status.textContent = 'Tick the consent box first — even the preview asks, so the habit is clear. (Preview uses no camera.)';
    return;
  }
  mode = 'sim'; sim = new SimulatedBreath(); sessionStart = performance.now();
  els.simBanner.hidden = false; els.liveBanner.hidden = true;
  els.start.disabled = true; els.stop.disabled = false; els.sim.disabled = true;
  els.hint.textContent = 'Simulated preview: no camera, no measurement.';
  els.status.textContent = 'Previewing the garden with a simulated breath. For real play (and the demo video) paste an API key and use Start live breathing.';
});
