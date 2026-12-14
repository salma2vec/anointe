import type { AnalysisFrame } from './StreamingAnalyzer';
import type { SyntheticScene } from './SyntheticScene';

export type Eligibility = 'voiced' | 'unvoiced' | 'transition';
export interface EvaluatedFrame {
  index: number; centerTime: number; availableTime: number; eligibility: Eligibility;
  truth: number; frequency: number | null; rawFrequency: number | null; confidence: number; status: string;
  cents: number | null; correct: boolean; baselineFrequency: number | null; baselineCents: number | null;
  onsetTime: number | null; onsetAvailable: number | null;
}
export interface PitchMetrics {
  voiced: number; unvoiced: number; excludedTransitions: number; accepted: number; correct: number;
  falseVoiced: number; octaveErrors: number; precision: number | null; recall: number | null;
  f1: number | null; falseVoicedRate: number | null; medianAbsoluteCents: number | null;
}
const ratio = (numerator: number, denominator: number): number | null => denominator ? numerator / denominator : null;
const median = (values: number[]): number | null => {
  if (!values.length) return null;
  values.sort((a, b) => a - b); const index = Math.floor(values.length / 2);
  return values.length % 2 ? values[index]! : (values[index - 1]! + values[index]!) / 2;
};

/** Independent per-sample truth and zero-crossing baseline; no estimator internals. */
export function evaluateFrame(scene: SyntheticScene, frame: AnalysisFrame): EvaluatedFrame {
  const { startSample, endSample } = frame.clock;
  if (startSample < 0 || endSample > scene.samples.length || endSample <= startSample) throw new RangeError('Evaluation frame outside source');
  let minimum = Infinity, maximum = 0, zeros = 0, mean = 0;
  for (let i = startSample; i < endSample; i += 1) {
    const truth = scene.truthFrequency[i]!;
    if (truth === 0) zeros += 1; else { minimum = Math.min(minimum, truth); maximum = Math.max(maximum, truth); }
    mean += scene.samples[i]! / (endSample - startSample);
  }
  const length = endSample - startSample;
  const eligibility: Eligibility = zeros === length ? 'unvoiced' : zeros || 1200 * Math.log2(maximum / minimum) > 50 ? 'transition' : 'voiced';
  const truth = scene.truthFrequency[Math.floor((startSample + endSample - 1) / 2)]!;
  let crossings = 0, square = 0;
  for (let i = startSample; i < endSample; i += 1) {
    const value = scene.samples[i]! - mean; square += value * value;
    if (i > startSample && (value >= 0) !== (scene.samples[i - 1]! - mean >= 0)) crossings += 1;
  }
  const baseline = crossings * scene.spec.sampleRate / (2 * (length - 1));
  const baselineFrequency = Math.sqrt(square / length) >= .0001 && baseline >= 65 && baseline <= 1200 ? baseline : null;
  const frequency = frame.pitch.frequency;
  const cents = frequency && truth ? 1200 * Math.log2(frequency / truth) : null;
  return { index: frame.clock.index, centerTime: frame.clock.centerTime, availableTime: frame.clock.availableTime, eligibility, truth, frequency, rawFrequency: frame.pitch.rawFrequency, confidence: frame.pitch.confidence, status: frame.pitch.status, cents,
    correct: eligibility === 'voiced' && cents !== null && Math.abs(cents) <= 50,
    baselineFrequency, baselineCents: baselineFrequency && truth ? 1200 * Math.log2(baselineFrequency / truth) : null,
    onsetTime: frame.onset.triggered ? frame.onset.eventTime : null, onsetAvailable: frame.onset.triggered ? frame.onset.availableTime : null };
}

export function summarizePitch(rows: EvaluatedFrame[], baseline = false): PitchMetrics {
  const eligible = rows.filter((row) => row.eligibility !== 'transition');
  const voiced = eligible.filter((row) => row.eligibility === 'voiced').length, unvoiced = eligible.length - voiced;
  let accepted = 0, correct = 0, falseVoiced = 0, octaveErrors = 0;
  const errors: number[] = [];
  for (const row of eligible) {
    const frequency = baseline ? row.baselineFrequency : row.frequency, cents = baseline ? row.baselineCents : row.cents;
    if (frequency === null) continue;
    accepted += 1;
    if (row.eligibility === 'unvoiced') falseVoiced += 1;
    else if (cents !== null) {
      errors.push(Math.abs(cents));
      if (Math.abs(cents) <= 50) correct += 1;
      if (Math.abs(Math.abs(cents) - 1200) <= 50) octaveErrors += 1;
    }
  }
  return { voiced, unvoiced, excludedTransitions: rows.length - eligible.length, accepted, correct, falseVoiced, octaveErrors,
    precision: ratio(correct, accepted), recall: ratio(correct, voiced), f1: ratio(2 * correct, voiced + accepted), falseVoicedRate: ratio(falseVoiced, unvoiced), medianAbsoluteCents: median(errors) };
}

export function matchOnsets(truthTimes: number[], predicted: { time: number; available: number }[], toleranceSeconds = .05) {
  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0) throw new RangeError('Onset tolerance must be nonnegative');
  const used = new Set<number>(), matches: { truth: number; estimate: number; available: number; errorMs: number; delayMs: number }[] = [];
  for (const item of [...predicted].sort((a, b) => a.time - b.time)) {
    if (!Number.isFinite(item.time) || !Number.isFinite(item.available) || item.available < item.time) throw new RangeError('Malformed predicted onset');
    let best = -1, distance = Infinity;
    truthTimes.forEach((truth, index) => { const delta = Math.abs(item.time - truth); if (!used.has(index) && delta <= toleranceSeconds && delta < distance) { best = index; distance = delta; } });
    if (best >= 0) { used.add(best); const truth = truthTimes[best]!; matches.push({ truth, estimate: item.time, available: item.available, errorMs: (item.time - truth) * 1000, delayMs: (item.available - truth) * 1000 }); }
  }
  return { truthCount: truthTimes.length, predictedCount: predicted.length, matchedCount: matches.length, precision: ratio(matches.length, predicted.length), recall: ratio(matches.length, truthTimes.length), matches };
}
