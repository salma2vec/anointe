import { describe, expect, it } from 'vitest';
import { analysisConfig } from '../src/audio/analysis/config';
import { PitchEstimator } from '../src/audio/analysis/PitchEstimator';
import { RealSpectrum } from '../src/audio/analysis/RealSpectrum';

describe('FFT pitch primitives', () => {
  it('matches an independent complex DFT and inverse', () => {
    const fft = new RealSpectrum(32);
    const input = Float64Array.from({ length: 32 }, (_, i) => Math.sin(i * 1.37) + i / 40);
    fft.real.set(input); fft.transform();
    for (let k = 0; k < 32; k += 1) {
      let re = 0, im = 0;
      for (let i = 0; i < 32; i += 1) { re += input[i]! * Math.cos(2 * Math.PI * k * i / 32); im -= input[i]! * Math.sin(2 * Math.PI * k * i / 32); }
      expect(fft.real[k]).toBeCloseTo(re, 10); expect(fft.imaginary[k]).toBeCloseTo(im, 10);
    }
    fft.transform(true);
    input.forEach((value, i) => expect(fft.real[i]).toBeCloseTo(value, 12));
  });
  it('matches direct squared differences at every retained lag', () => {
    const config = analysisConfig(8000, { windowSize: 256 });
    const input = Float32Array.from({ length: 256 }, (_, i) => .2 + .3 * Math.sin(i * .71) + .1 * Math.cos(i * 1.43));
    const estimator = new PitchEstimator(config); estimator.analyze(input);
    let cumulative = 0;
    for (let lag = 1; lag < estimator.difference.length; lag += 1) {
      let sum = 0;
      for (let i = 0; i < input.length - lag; i += 1) sum += (input[i]! - input[i + lag]!) ** 2;
      sum /= input.length - lag; cumulative += sum;
      expect(estimator.difference[lag]).toBeCloseTo(sum, 11);
      expect(estimator.normalizedDifference[lag]).toBeCloseTo(sum * lag / cumulative, 10);
    }
  });
  it('resolves known sinusoids across sample rates without integer-lag quantization', () => {
    for (const sampleRate of [16000, 44100, 48000, 96000]) {
      const config = analysisConfig(sampleRate), estimator = new PitchEstimator(config);
      for (const frequency of [73.4, 110, 220, 440, 987.77]) {
        const audio = Float32Array.from({ length: config.windowSize }, (_, i) => .1 + .4 * Math.sin(2 * Math.PI * frequency * i / sampleRate));
        const result = estimator.analyze(audio);
        expect(result.candidate).not.toBeNull();
        const cents = 1200 * Math.log2(result.candidate!.frequency / frequency);
        expect(Math.abs(cents)).toBeLessThan(4);
        expect(result.candidate!.periodicity).toBeGreaterThan(.99);
        expect(result.candidates.length).toBeLessThanOrEqual(8);
      }
    }
  });
  it('keeps silence finite and rejects malformed or mismatched input', () => {
    const config = analysisConfig(48000), estimator = new PitchEstimator(config);
    const silence = estimator.analyze(new Float32Array(config.windowSize));
    expect(silence.candidate).toBeNull(); expect(silence.rms).toBe(0);
    expect(Array.from(estimator.normalizedDifference).every(Number.isFinite)).toBe(true);
    expect(() => estimator.analyze(new Float32Array(2))).toThrow();
    const invalid = new Float32Array(config.windowSize); invalid[3] = Infinity;
    expect(() => estimator.analyze(invalid)).toThrow();
  });
});
