// Pure signal -> game logic. No SDK, no DOM: unit-testable in Node.
//
// The SmartSpectra breathing trace (chest upperTrace) is an uncalibrated
// waveform. We never treat its absolute value as a measurement; we only
// use its shape: rising = inhaling, falling = exhaling. That shape drives
// the garden. Breathing rate / pulse / HRV are shown as live readouts.

export class BreathPhaseTracker {
  constructor({ smoothing = 0.25, deadband = 0.002 } = {}) {
    this.smoothing = smoothing;
    this.deadband = deadband;
    this.value = null;      // smoothed trace value
    this.min = Infinity;    // rolling range for normalisation
    this.max = -Infinity;
    this.phase = 'rest';    // 'inhale' | 'exhale' | 'rest'
    this.level = 0.5;       // normalised 0..1 position in the breath cycle
    this.breathCount = 0;
  }

  /** Feed one trace sample. Returns { phase, level, newBreath }. */
  push(sample) {
    if (!Number.isFinite(sample)) return { phase: this.phase, level: this.level, newBreath: false };
    const prev = this.value;
    this.value = prev === null ? sample : prev + this.smoothing * (sample - prev);

    // Slowly-decaying range so normalisation adapts to the person/camera.
    this.min = Math.min(this.value, this.min === Infinity ? this.value : this.min + 0.001 * (this.value - this.min));
    this.max = Math.max(this.value, this.max === -Infinity ? this.value : this.max + 0.001 * (this.value - this.max));
    const range = this.max - this.min;
    this.level = range > 1e-6 ? Math.min(1, Math.max(0, (this.value - this.min) / range)) : 0.5;

    let newBreath = false;
    if (prev !== null) {
      const delta = this.value - prev;
      const scale = Math.max(range, 1e-6);
      if (delta > this.deadband * scale) {
        if (this.phase === 'exhale' && this.level < 0.35) { newBreath = true; this.breathCount += 1; }
        this.phase = 'inhale';
      } else if (delta < -this.deadband * scale) {
        this.phase = 'exhale';
      }
    }
    return { phase: this.phase, level: this.level, newBreath };
  }
}

/** Guided-breathing target: 4s inhale, 6s exhale (a calm ~6 breaths/min). */
export function guidePhase(elapsedMs, inhaleMs = 4000, exhaleMs = 6000) {
  const t = elapsedMs % (inhaleMs + exhaleMs);
  if (t < inhaleMs) return { phase: 'inhale', progress: t / inhaleMs };
  return { phase: 'exhale', progress: (t - inhaleMs) / exhaleMs };
}

/**
 * Harmony score 0..1: how well the player's live breath phase matches the
 * guide. Resting/paused breath earns partial credit so the game never
 * punishes someone who needs a break.
 */
export function harmony(playerPhase, targetPhase) {
  if (playerPhase === targetPhase) return 1;
  if (playerPhase === 'rest') return 0.4;
  return 0;
}

export class GardenGame {
  constructor() {
    this.seeds = 0;          // star seeds collected
    this.blooms = 0;         // flowers bloomed (one per matched breath)
    this.harmonyAvg = 0;     // EMA of harmony
    this.streakMs = 0;       // current matched-phase streak
    this.level = 1;
  }

  /** Advance one tick. dtMs = frame delta, h = harmony() result. */
  tick(dtMs, h) {
    this.harmonyAvg += 0.02 * (h - this.harmonyAvg);
    this.streakMs = h >= 1 ? this.streakMs + dtMs : 0;
    // A seed every 5 seconds of sustained harmony.
    if (this.streakMs >= 5000) { this.seeds += 1; this.streakMs = 0; }
    this.level = 1 + Math.floor(this.seeds / 5);
    return { seeds: this.seeds, blooms: this.blooms, level: this.level, harmonyAvg: this.harmonyAvg };
  }

  onBreath(harmonyAvg) {
    if (harmonyAvg > 0.55) this.blooms += 1;
    return this.blooms;
  }
}

/** Extract the latest live signals from a decoded SmartSpectra metrics object. */
export function extractSignals(metrics) {
  const last = (arr) => (Array.isArray(arr) && arr.length ? arr[arr.length - 1] : undefined);
  const chest = last(metrics?.breathing?.upperTrace);
  const abdomen = last(metrics?.breathing?.lowerTrace);
  const rate = last(metrics?.breathing?.rate);
  const pulse = last(metrics?.cardio?.pulseRate);
  const hrv = last(metrics?.cardio?.hrv);
  const blink = last(metrics?.face?.blinking);
  const expression = last(metrics?.face?.expression);
  return {
    trace: chest?.value ?? abdomen?.value,
    breathingRate: rate?.value,
    pulseRate: pulse?.value,
    hrvRmssd: hrv?.rmssd,
    blinking: blink?.detected === true,
    expression: expression ?? null,
  };
}
