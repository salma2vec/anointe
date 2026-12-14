import type { FrameClock } from './config';

export interface OnsetResult {
  flux: number;
  threshold: number;
  triggered: boolean;
  strength: number;
  eventTime: number | null;
  availableTime: number;
}
interface Peak { flux: number; threshold: number; rms: number; time: number; rising: boolean }
const median = (values: number[]): number => {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
};

/** One-hop delayed peak confirmation with a threshold computed from past frames only. */
export class OnsetDetector {
  private readonly previousSpectrum: Float64Array;
  private readonly history: number[] = [];
  private previous: Peak | null = null;
  private olderFlux = 0;
  private lastOnset = -Infinity;
  private lastAvailable = -Infinity;

  constructor(bins: number, private readonly minRms = .0001, private readonly refractorySeconds = .07) {
    if (!Number.isInteger(bins) || bins < 2 || bins > 8193 || !Number.isFinite(minRms) || minRms <= 0 || !Number.isFinite(refractorySeconds) || refractorySeconds < 0 || refractorySeconds > 2) throw new RangeError('Invalid onset configuration');
    this.previousSpectrum = new Float64Array(bins);
  }
  reset(): void {
    this.previousSpectrum.fill(0); this.history.length = 0; this.previous = null;
    this.olderFlux = 0; this.lastOnset = -Infinity; this.lastAvailable = -Infinity;
  }

  update(spectrum: Float64Array, rms: number, clock: FrameClock): OnsetResult {
    if (spectrum.length !== this.previousSpectrum.length || !Number.isFinite(rms) || rms < 0 || !Number.isFinite(clock.centerTime) || !Number.isFinite(clock.availableTime) || clock.availableTime < clock.centerTime || clock.availableTime <= this.lastAvailable) throw new RangeError('Invalid onset frame or nonmonotone sample clock');
    for (const value of spectrum) if (!Number.isFinite(value) || value < 0) throw new RangeError('Spectrum must be finite and nonnegative');
    let increase = 0, energy = 0;
    for (let i = 1; i < spectrum.length; i += 1) {
      const value = spectrum[i]!;
      increase += Math.max(0, value - this.previousSpectrum[i]!) ** 2;
      energy += value * value;
    }
    const flux = rms >= this.minRms ? Math.sqrt(increase) / (Math.sqrt(energy) + .00001) : 0;
    const center = median([...this.history]);
    const deviation = median(this.history.map((value) => Math.abs(value - center)));
    const threshold = center + 3 * deviation + .025;
    const previous = this.previous;
    const triggered = previous !== null && previous.rising && previous.rms >= this.minRms && previous.flux > previous.threshold && previous.flux >= this.olderFlux && previous.flux > flux && previous.time - this.lastOnset >= this.refractorySeconds;
    const eventTime = triggered ? previous.time : null;
    const strength = triggered ? Math.min(1, (previous.flux - previous.threshold) / Math.max(.1, previous.threshold)) : 0;
    if (triggered) this.lastOnset = previous.time;
    this.olderFlux = previous?.flux ?? 0;
    // A small spectral fluctuation needs a material level rise; a strong spectral
    // change can mark a new pitch at similar level. Both reject falling tails.
    this.previous = { flux, threshold, rms, time: clock.centerTime, rising: previous === null || rms >= previous.rms * 1.06 || (flux >= .35 && rms >= previous.rms * .98) };
    this.previousSpectrum.set(spectrum);
    this.history.push(flux); if (this.history.length > 31) this.history.shift();
    this.lastAvailable = clock.availableTime;
    return { flux, threshold, triggered, strength, eventTime, availableTime: clock.availableTime };
  }
}
