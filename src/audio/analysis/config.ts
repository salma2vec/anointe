export interface AnalysisConfig {
  sampleRate: number;
  windowSize: number;
  hopSize: number;
  fmin: number;
  fmax: number;
  minRms: number;
  yinThreshold: number;
  ambiguityMargin: number;
  maximumClippingFraction: number;
}

export function analysisConfig(sampleRate: number, patch: Partial<Omit<AnalysisConfig, 'sampleRate'>> = {}): AnalysisConfig {
  const fmin = patch.fmin ?? 65;
  const result: AnalysisConfig = {
    sampleRate,
    windowSize: 2 ** Math.ceil(Math.log2(2.5 * sampleRate / fmin)),
    hopSize: Math.round(sampleRate * .01),
    fmin,
    fmax: 1200,
    minRms: .0001,
    yinThreshold: .18,
    ambiguityMargin: .08,
    maximumClippingFraction: .02,
    ...patch,
  };
  const allowed = new Set(['sampleRate', 'windowSize', 'hopSize', 'fmin', 'fmax', 'minRms', 'yinThreshold', 'ambiguityMargin', 'maximumClippingFraction']);
  if (Object.keys(result).some((key) => !allowed.has(key)) || Object.values(result).some((value) => !Number.isFinite(value))) throw new RangeError('Analysis configuration must contain known finite values');
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000) throw new RangeError('Sample rate must be an integer in 8000..96000 Hz');
  if (result.fmin < 30 || result.fmax <= result.fmin || result.fmax > sampleRate / 4) throw new RangeError('Pitch range must satisfy 30 <= fmin < fmax <= sampleRate/4');
  const size = result.windowSize;
  if (!Number.isInteger(size) || size < 256 || size > 8192 || (size & (size - 1)) !== 0 || size < 2 * (Math.ceil(sampleRate / result.fmin) + 1)) throw new RangeError('Window must be a power of two in 256..8192 and contain two maximum lags');
  if (!Number.isInteger(result.hopSize) || result.hopSize < 1 || result.hopSize > size) throw new RangeError('Hop must be an integer in 1..windowSize');
  if (result.minRms <= 0 || result.minRms > 1 || result.yinThreshold <= 0 || result.yinThreshold >= 1 || result.ambiguityMargin < 0 || result.ambiguityMargin > 1 || result.maximumClippingFraction < 0 || result.maximumClippingFraction > 1) throw new RangeError('Invalid level, periodicity or ambiguity threshold');
  return Object.freeze(result);
}

export interface FrameClock {
  index: number;
  startSample: number;
  endSample: number;
  centerTime: number;
  availableTime: number;
}
