import { analysisConfig, type AnalysisConfig } from './config';
import { RealSpectrum } from './RealSpectrum';

export interface PitchCandidate {
  frequency: number;
  lag: number;
  difference: number;
  periodicity: number;
}
export interface PitchObservation {
  candidate: PitchCandidate | null;
  candidates: PitchCandidate[];
  rms: number;
  peak: number;
  dc: number;
  clippingFraction: number;
  zcr: number;
  outsideRangeFrequency: number | null;
  /** Ephemeral Hann-windowed linear magnitude spectrum. Copy before retaining. */
  spectrum: Float64Array;
}

export class PitchEstimator {
  readonly config: AnalysisConfig;
  readonly difference: Float64Array;
  readonly normalizedDifference: Float64Array;
  private readonly fft: RealSpectrum;
  private readonly prefix: Float64Array;
  private readonly spectrum: Float64Array;
  private readonly hann: Float64Array;
  private readonly maxLag: number;

  constructor(config: AnalysisConfig) {
    this.config = analysisConfig(config.sampleRate, config);
    this.fft = new RealSpectrum(config.windowSize * 2);
    this.prefix = new Float64Array(config.windowSize + 1);
    this.maxLag = Math.ceil(config.sampleRate / config.fmin) + 1;
    this.difference = new Float64Array(this.maxLag + 1);
    this.normalizedDifference = new Float64Array(this.maxLag + 1);
    this.spectrum = new Float64Array(config.windowSize + 1);
    this.hann = Float64Array.from({ length: config.windowSize }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (config.windowSize - 1)));
  }

  analyze(samples: Float32Array): PitchObservation {
    const { windowSize: size, sampleRate, fmin, fmax, yinThreshold } = this.config;
    if (samples.length !== size) throw new RangeError('Pitch frame length must equal windowSize');
    let dc = 0, peak = 0, clipped = 0, crossings = 0;
    for (let i = 0; i < size; i += 1) {
      const value = samples[i]!;
      if (!Number.isFinite(value) || Math.abs(value) > 1e6) throw new RangeError('Pitch samples must be finite with magnitude <= 1e6');
      dc += value / size;
      peak = Math.max(peak, Math.abs(value));
      if (Math.abs(value) >= .999) clipped += 1;
    }
    this.fft.real.fill(0); this.fft.imaginary.fill(0); this.prefix[0] = 0;
    for (let i = 0; i < size; i += 1) {
      const value = samples[i]! - dc;
      this.fft.real[i] = value;
      this.prefix[i + 1] = this.prefix[i]! + value * value;
      if (i > 0 && (samples[i - 1]! - dc >= 0) !== (value >= 0)) crossings += 1;
    }
    const rms = Math.sqrt(this.prefix[size]! / size);
    this.fft.transform();
    for (let i = 0; i < this.fft.size; i += 1) {
      const power = this.fft.real[i]! ** 2 + this.fft.imaginary[i]! ** 2;
      this.fft.real[i] = power; this.fft.imaginary[i] = 0;
    }
    this.fft.transform(true);
    this.difference[0] = 0; this.normalizedDifference[0] = 1;
    let cumulative = 0;
    for (let lag = 1; lag <= this.maxLag; lag += 1) {
      // Sum of squared differences over the actual overlap, independently checked against a direct loop.
      const difference = Math.max(0, (this.prefix[size - lag]! + this.prefix[size]! - this.prefix[lag]! - 2 * this.fft.real[lag]!) / (size - lag));
      this.difference[lag] = difference; cumulative += difference;
      this.normalizedDifference[lag] = cumulative > 1e-24 ? difference * lag / cumulative : 1;
    }
    const minima: PitchCandidate[] = [];
    const minLag = Math.max(2, Math.floor(sampleRate / fmax));
    const maxLag = Math.ceil(sampleRate / fmin);
    let outsideRangeFrequency: number | null = null;
    for (let lag = 2; lag <= maxLag; lag += 1) {
      const left = this.normalizedDifference[lag - 1]!, center = this.normalizedDifference[lag]!, right = this.normalizedDifference[lag + 1]!;
      if (center > left || center >= right) continue;
      const curvature = left - 2 * center + right;
      const delta = curvature > 1e-15 ? Math.max(-.5, Math.min(.5, (left - right) / (2 * curvature))) : 0;
      const frequency = sampleRate / (lag + delta);
      const difference = Math.max(0, center - .25 * (left - right) * delta);
      // An above-band primitive period must not become an in-band subharmonic.
      if (frequency > fmax && difference < yinThreshold && outsideRangeFrequency === null) outsideRangeFrequency = frequency;
      if (lag < minLag || frequency < fmin || frequency > fmax) continue;
      minima.push({ frequency, lag: lag + delta, difference, periodicity: Math.max(0, Math.min(1, 1 - difference)) });
    }
    const first = minima.find((candidate) => candidate.difference < yinThreshold);
    const ordered = [...minima].sort((a, b) => a.difference - b.difference || b.frequency - a.frequency);
    const candidate = first ?? ordered[0] ?? null;
    const candidates = candidate ? [candidate, ...ordered.filter((value) => value !== candidate).slice(0, 7)] : [];
    // Onset features use a tapered spectrum; pitch differences keep the untapered signal.
    this.fft.real.fill(0); this.fft.imaginary.fill(0);
    let taperedMean = 0;
    for (let i = 0; i < size; i += 1) taperedMean += samples[i]! * this.hann[i]! * 2 / (size - 1);
    // Subtract the tapered mean. A rectangular-window mean injects phase-varying
    // low-frequency leakage into the Hann spectrum of a steady low tone.
    for (let i = 0; i < size; i += 1) this.fft.real[i] = (samples[i]! - taperedMean) * this.hann[i]!;
    this.fft.transform();
    for (let i = 0; i < this.spectrum.length; i += 1) this.spectrum[i] = Math.hypot(this.fft.real[i]!, this.fft.imaginary[i]!) * 2 / (size - 1);
    return { candidate, candidates, rms, peak, dc, clippingFraction: clipped / size, zcr: crossings / (size - 1), outsideRangeFrequency, spectrum: this.spectrum };
  }
}
