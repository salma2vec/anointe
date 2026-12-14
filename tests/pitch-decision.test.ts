import { describe, expect, it } from 'vitest';
import { analysisConfig } from '../src/audio/analysis/config';
import { PitchEstimator } from '../src/audio/analysis/PitchEstimator';
import { decidePitch, frequencyToMidi } from '../src/audio/analysis/PitchDecision';

describe('pitch uncertainty decisions', () => {
  const config = analysisConfig(48000);
  const run = (fn: (time: number, index: number) => number) => {
    const observation = new PitchEstimator(config).analyze(Float32Array.from({ length: config.windowSize }, (_, i) => fn(i / 48000, i)));
    return decidePitch(observation, config);
  };
  it('accepts a pure tone and a missing-fundamental harmonic series', () => {
    const tone = run((t) => .4 * Math.sin(2 * Math.PI * 440 * t));
    expect(tone.status).toBe('pitched'); expect(tone.frequency).toBeCloseTo(440, 0); expect(tone.confidence).toBeGreaterThan(.99);
    const harmonic = run((t) => .3 * Math.sin(2 * Math.PI * 220 * t) + .2 * Math.sin(2 * Math.PI * 330 * t));
    expect(harmonic.status).toBe('pitched'); expect(harmonic.frequency).toBeCloseTo(110, 0);
    expect(frequencyToMidi(440)).toBe(69);
  });
  it('does not manufacture pitch from silence, DC or seeded noise', () => {
    expect(run(() => 0).status).toBe('silent'); expect(run(() => .3).status).toBe('silent');
    let seed = 71;
    const noise = run(() => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed / 2 ** 32 - .5) * .5; });
    expect(noise.status).toBe('unpitched'); expect(noise.frequency).toBeNull();
  });
  it('reports clipping and rejects above-range folding to an in-range subharmonic', () => {
    expect(run((t) => 1.3 * Math.sin(2 * Math.PI * 440 * t)).status).toBe('clipped');
    const high = run((t) => .4 * Math.sin(2 * Math.PI * 1800 * t));
    expect(high.status).toBe('outside-range'); expect(high.frequency).toBeNull();
  });
  it('exposes a strong octave competitor rather than a falsely certain pitch', () => {
    const result = run((t) => .1 * Math.sin(2 * Math.PI * 220 * t) + .4 * Math.sin(2 * Math.PI * 440 * t));
    expect(result.status).toBe('ambiguous'); expect(result.frequency).toBeNull();
    expect(result.competitorFrequency).not.toBeNull(); expect(result.ambiguity).toBeGreaterThan(.5);
    expect(result.confidence).toBeLessThan(.6);
  });
});
