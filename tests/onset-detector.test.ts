import { describe, expect, it } from 'vitest';
import { OnsetDetector } from '../src/audio/analysis/OnsetDetector';
import { analysisConfig } from '../src/audio/analysis/config';
import { SampleWindow } from '../src/audio/analysis/SampleWindow';
import { PitchEstimator } from '../src/audio/analysis/PitchEstimator';
import { StreamingAnalyzer } from '../src/audio/analysis/StreamingAnalyzer';
import { generateScene } from '../src/audio/analysis/SyntheticScene';

const clock = (i: number) => ({ index: i, startSample: i * 480, endSample: i * 480 + 2048, centerTime: i * .01 + .02, availableTime: i * .01 + .043 });
describe('causal onset detector', () => {
  it('confirms a past peak only after a later frame arrives and obeys refractory time', () => {
    const detector = new OnsetDetector(3);
    for (let i = 0; i < 6; i += 1) expect(detector.update(new Float64Array(3), 0, clock(i)).triggered).toBe(false);
    expect(detector.update(new Float64Array([0, .5, .2]), .3, clock(6)).triggered).toBe(false);
    const onset = detector.update(new Float64Array([0, .5, .2]), .3, clock(7));
    expect(onset.triggered).toBe(true); expect(onset.eventTime).toBe(clock(6).centerTime); expect(onset.availableTime).toBe(clock(7).availableTime);
    detector.update(new Float64Array([0, 1, .4]), .6, clock(8));
    expect(detector.update(new Float64Array([0, 1, .4]), .6, clock(9)).triggered).toBe(false);
  });
  it('does not repeatedly trigger on a stable sinusoid', () => {
    const config = analysisConfig(48000), framer = new SampleWindow(config), estimator = new PitchEstimator(config), detector = new OnsetDetector(config.windowSize + 1);
    const times: number[] = [];
    framer.push(Float32Array.from({ length: 48000 }, (_, i) => .3 * Math.sin(2 * Math.PI * 233.08 * i / 48000)), (samples, time) => {
      const observation = estimator.analyze(samples), onset = detector.update(observation.spectrum, observation.rms, time);
      if (onset.triggered) times.push(onset.eventTime!);
    });
    expect(times.length).toBe(1);
  });
  it('validates before changing state and reset clears temporal history', () => {
    const detector = new OnsetDetector(3);
    expect(() => detector.update(new Float64Array([0, NaN, 0]), .1, clock(0))).toThrow();
    detector.update(new Float64Array([0, .5, 0]), .2, clock(0));
    expect(() => detector.update(new Float64Array(3), 0, clock(0))).toThrow();
    detector.reset();
    expect(detector.update(new Float64Array(3), 0, clock(0)).triggered).toBe(false);
  });
  it('does not retrigger low steady tones after an attack at any retained sample rate', () => {
    for (const sampleRate of [16000, 44100, 48000]) for (const frequency of [110, 220, 440]) {
      const scene = generateScene({ id: 'phase-control', sampleRate, frequency, kind: 'clean', seed: 1 });
      const detector = new StreamingAnalyzer(sampleRate), onsets: number[] = [], notes: string[] = [];
      detector.push(scene.samples, (frame) => { if (frame.onset.triggered) onsets.push(frame.onset.eventTime!); notes.push(...frame.notes.events.map((event) => event.kind)); });
      expect(onsets, `${sampleRate} Hz / ${frequency} Hz`).toHaveLength(1);
      expect(notes).toEqual(['on', 'off']);
    }
  });
});
