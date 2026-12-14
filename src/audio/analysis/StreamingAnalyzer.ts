import { analysisConfig, type AnalysisConfig, type FrameClock } from './config';
import { SampleWindow } from './SampleWindow';
import { PitchEstimator } from './PitchEstimator';
import { decidePitch, type PitchDecision } from './PitchDecision';
import { OnsetDetector, type OnsetResult } from './OnsetDetector';
import { NoteTracker, type NoteEvent, type NoteState } from './NoteTracker';

export interface AnalysisFrame {
  clock: FrameClock;
  pitch: PitchDecision;
  onset: OnsetResult;
  notes: NoteState;
  rms: number;
  peak: number;
  clippingFraction: number;
  zcr: number;
  centroidHz: number;
  low: number;
  mid: number;
  high: number;
}

export class StreamingAnalyzer {
  readonly config: AnalysisConfig;
  private readonly windows: SampleWindow;
  private readonly estimator: PitchEstimator;
  private readonly onset: OnsetDetector;
  private readonly notes = new NoteTracker();
  private ended = false;

  constructor(sampleRate: number, patch: Partial<Omit<AnalysisConfig, 'sampleRate'>> = {}) {
    this.config = analysisConfig(sampleRate, patch);
    this.windows = new SampleWindow(this.config);
    this.estimator = new PitchEstimator(this.config);
    this.onset = new OnsetDetector(this.config.windowSize + 1, this.config.minRms);
  }
  reset(startSample = 0): void {
    this.windows.reset(startSample); this.onset.reset(); this.notes.reset(); this.ended = false;
  }
  push(samples: Float32Array, emit: (frame: AnalysisFrame) => void): void {
    if (this.ended) throw new Error('Stream ended; reset before adding audio');
    this.windows.push(samples, (window, clock) => {
      const observation = this.estimator.analyze(window), pitch = decidePitch(observation, this.config);
      const onset = this.onset.update(observation.spectrum, observation.rms, clock);
      const notes = this.notes.update(pitch, onset, clock);
      let low = 0, mid = 0, high = 0, power = 0, weighted = 0;
      for (let i = 1; i < observation.spectrum.length; i += 1) {
        const frequency = i * this.config.sampleRate / (this.config.windowSize * 2);
        const energy = observation.spectrum[i]! ** 2;
        power += energy; weighted += energy * frequency;
        if (frequency < 250) low += energy; else if (frequency < 2000) mid += energy; else high += energy;
      }
      emit({ clock, pitch, onset, notes, rms: observation.rms, peak: observation.peak, clippingFraction: observation.clippingFraction, zcr: observation.zcr, centroidHz: power > 1e-20 ? weighted / power : 0, low: Math.sqrt(low), mid: Math.sqrt(mid), high: Math.sqrt(high) });
    });
  }
  finish(): NoteEvent[] {
    if (this.ended) return [];
    this.ended = true;
    return this.notes.finish(this.windows.consumedSamples / this.config.sampleRate);
  }
}
