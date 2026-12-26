// UI-preview simulator. This is NOT a live signal and is never presented
// as one: the UI shows a permanent "SIMULATED SIGNAL — UI PREVIEW ONLY"
// banner while it runs. It exists so anyone can see the garden move
// before pasting an API key, and so the game logic can be developed
// without a camera. The demo video and real play use the live SDK only.
export class SimulatedBreath {
  constructor() { this.t0 = performance.now(); }
  /** Returns a fake trace sample shaped like a slow breath. */
  sample(now = performance.now()) {
    const t = (now - this.t0) / 1000;
    // 10s breath cycle with a little wobble, roughly guide-shaped.
    return Math.sin((t / 10) * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5 + Math.sin(t * 1.7) * 0.02;
  }
  signals(now = performance.now()) {
    return { trace: this.sample(now), breathingRate: 6, pulseRate: undefined, hrvRmssd: undefined, blinking: false, expression: null };
  }
}
