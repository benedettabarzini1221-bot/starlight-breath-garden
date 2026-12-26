import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BreathPhaseTracker, GardenGame, guidePhase, harmony, extractSignals } from '../src/game-logic.js';

test('tracker detects inhale/exhale from a sine breath trace', () => {
  const t = new BreathPhaseTracker();
  let phases = new Set();
  for (let i = 0; i < 600; i++) {
    const v = Math.sin((i / 100) * Math.PI * 2) * 0.5 + 0.5;
    phases.add(t.push(v).phase);
  }
  assert.ok(phases.has('inhale') && phases.has('exhale'));
  assert.ok(t.breathCount >= 3, `expected several breaths, got ${t.breathCount}`);
});

test('tracker ignores non-finite samples', () => {
  const t = new BreathPhaseTracker();
  t.push(0.5);
  assert.equal(t.push(NaN).phase, 'rest');
  assert.equal(t.push(undefined).phase, 'rest');
});

test('guide is 4s in / 6s out', () => {
  assert.equal(guidePhase(0).phase, 'inhale');
  assert.equal(guidePhase(3999).phase, 'inhale');
  assert.equal(guidePhase(4000).phase, 'exhale');
  assert.equal(guidePhase(9999).phase, 'exhale');
  assert.equal(guidePhase(10000).phase, 'inhale');
});

test('harmony rewards matching, partially credits rest', () => {
  assert.equal(harmony('inhale', 'inhale'), 1);
  assert.equal(harmony('rest', 'inhale'), 0.4);
  assert.equal(harmony('exhale', 'inhale'), 0);
});

test('game awards seeds for sustained harmony and levels up', () => {
  const g = new GardenGame();
  for (let i = 0; i < 260; i++) g.tick(100, 1); // 26s matched
  assert.ok(g.seeds >= 5);
  assert.ok(g.level >= 2);
  assert.ok(g.harmonyAvg > 0.9);
});

test('extractSignals reads latest SmartSpectra fields', () => {
  const sig = extractSignals({
    breathing: { upperTrace: [{ value: 0.1 }, { value: 0.42 }], rate: [{ value: 7.2 }] },
    cardio: { pulseRate: [{ value: 68 }], hrv: [{ rmssd: 41 }] },
    face: { blinking: [{ detected: true }] },
  });
  assert.equal(sig.trace, 0.42);
  assert.equal(sig.breathingRate, 7.2);
  assert.equal(sig.pulseRate, 68);
  assert.equal(sig.hrvRmssd, 41);
  assert.equal(sig.blinking, true);
});

test('extractSignals tolerates empty payload', () => {
  const sig = extractSignals({});
  assert.equal(sig.trace, undefined);
  assert.equal(sig.blinking, false);
});
