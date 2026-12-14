import { analysisConfig, type AnalysisConfig, type FrameClock } from './config';

/** Fixed storage. The callback's ordered samples are valid only until the next frame. */
export class SampleWindow {
  readonly config: AnalysisConfig;
  private readonly ring: Float32Array;
  private readonly ordered: Float32Array;
  private cursor = 0;
  private nextEnd = 0;
  private consumed = 0;
  private frameIndex = 0;

  constructor(config: AnalysisConfig) {
    this.config = analysisConfig(config.sampleRate, config);
    this.ring = new Float32Array(config.windowSize);
    this.ordered = new Float32Array(config.windowSize);
    this.reset();
  }

  reset(startSample = 0): void {
    if (!Number.isSafeInteger(startSample) || startSample < 0 || startSample > Number.MAX_SAFE_INTEGER - this.config.windowSize) throw new RangeError('Invalid start sample');
    this.cursor = 0;
    this.consumed = startSample;
    this.nextEnd = startSample + this.config.windowSize;
    this.frameIndex = 0;
    this.ring.fill(0);
  }

  get consumedSamples(): number { return this.consumed; }

  push(samples: Float32Array, emit: (samples: Float32Array, clock: FrameClock) => void): void {
    if (samples.length > 1_048_576 || this.consumed + samples.length > Number.MAX_SAFE_INTEGER - this.config.windowSize) throw new RangeError('Audio chunk or sample clock exceeds limit');
    for (const value of samples) if (!Number.isFinite(value) || Math.abs(value) > 1e6) throw new RangeError('Audio samples must be finite with magnitude <= 1e6');
    const { windowSize, hopSize, sampleRate } = this.config;
    for (const value of samples) {
      this.ring[this.cursor] = value;
      this.cursor = (this.cursor + 1) % windowSize;
      this.consumed += 1;
      if (this.consumed !== this.nextEnd) continue;
      this.ordered.set(this.ring.subarray(this.cursor));
      this.ordered.set(this.ring.subarray(0, this.cursor), windowSize - this.cursor);
      const endSample = this.consumed, startSample = endSample - windowSize;
      const clock = { index: this.frameIndex++, startSample, endSample, centerTime: (startSample + endSample - 1) / (2 * sampleRate), availableTime: endSample / sampleRate };
      this.nextEnd += hopSize;
      emit(this.ordered, clock);
    }
  }
}
