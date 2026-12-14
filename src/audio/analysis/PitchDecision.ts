import type { AnalysisConfig } from './config';
import type { PitchObservation } from './PitchEstimator';

export type PitchStatus = 'silent' | 'unpitched' | 'pitched' | 'ambiguous' | 'clipped' | 'outside-range';
export const PITCH_STATUSES: readonly PitchStatus[] = ['silent', 'unpitched', 'pitched', 'ambiguous', 'clipped', 'outside-range'];
export interface PitchDecision {
  status: PitchStatus;
  frequency: number | null;
  rawFrequency: number | null;
  /** Heuristic periodicity/competition score. Not a calibrated probability. */
  confidence: number;
  periodicity: number;
  ambiguity: number;
  competitorFrequency: number | null;
}

export function decidePitch(observation: PitchObservation, config: AnalysisConfig): PitchDecision {
  const candidate = observation.candidate;
  const result: PitchDecision = { status: 'unpitched', frequency: null, rawFrequency: candidate?.frequency ?? null, confidence: 0, periodicity: candidate?.periodicity ?? 0, ambiguity: 0, competitorFrequency: null };
  if (observation.rms < config.minRms) return { ...result, status: 'silent' };
  if (observation.clippingFraction > config.maximumClippingFraction) return { ...result, status: 'clipped' };
  if (observation.outsideRangeFrequency !== null) return { ...result, status: 'outside-range', rawFrequency: observation.outsideRangeFrequency };
  if (!candidate || candidate.difference >= config.yinThreshold) return result;
  for (const other of observation.candidates) {
    if (other === candidate) continue;
    const ratio = candidate.frequency / other.frequency;
    const integer = Math.round(ratio);
    const isSubharmonic = integer >= 2 && Math.abs(ratio / integer - 1) < .015;
    let ambiguity = 0;
    if (isSubharmonic) {
      // Exact integer multiples of a pure period are not independent alternatives.
      // A materially deeper long-period dip is evidence of an octave/harmonic conflict.
      if (candidate.difference > .03 && candidate.difference - other.difference > .03) ambiguity = Math.min(1, (candidate.difference - other.difference) / Math.max(config.ambiguityMargin, .001));
    } else if (config.ambiguityMargin > 0) {
      ambiguity = Math.max(0, 1 - Math.max(0, other.difference - candidate.difference) / config.ambiguityMargin);
    }
    if (ambiguity > result.ambiguity) { result.ambiguity = ambiguity; result.competitorFrequency = other.frequency; }
  }
  result.confidence = candidate.periodicity * (1 - .7 * result.ambiguity);
  result.status = result.ambiguity >= .5 ? 'ambiguous' : 'pitched';
  result.frequency = result.status === 'pitched' ? candidate.frequency : null;
  return result;
}

export function frequencyToMidi(frequency: number): number {
  if (!Number.isFinite(frequency) || frequency <= 0) throw new RangeError('Frequency must be finite and positive');
  return 69 + 12 * Math.log2(frequency / 440);
}
