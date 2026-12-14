import { FEATURE_COUNT, FEATURE_VERSION, FeatureIndex as F } from './FeatureRingBuffer';
import { PITCH_STATUSES } from './analysis/PitchDecision';
import type { AnalysisFrame } from './analysis/StreamingAnalyzer';
import type { NoteEvent } from './analysis/NoteTracker';

export function encodeFeatures(frame: AnalysisFrame, sampleRate: number, epoch: number, invalidSamples: number, target = new Float64Array(FEATURE_COUNT)): Float64Array {
  if (target.length !== FEATURE_COUNT) throw new RangeError('Feature target layout mismatch');
  target.fill(0);
  target[F.Time] = frame.clock.centerTime; target[F.Rms] = frame.rms; target[F.Peak] = frame.peak;
  target[F.Centroid] = frame.centroidHz / (sampleRate / 2); target[F.Flux] = frame.onset.flux;
  target[F.Low] = frame.low; target[F.Mid] = frame.mid; target[F.High] = frame.high;
  target[F.Onset] = frame.onset.strength; target[F.Sharpness] = Math.min(1, frame.peak / Math.max(frame.rms, .0001) * .2);
  target[F.Zcr] = frame.zcr; target[F.Pitch] = (frame.pitch.frequency ?? 0) / 2000;
  target[F.Version] = FEATURE_VERSION; target[F.Sequence] = frame.clock.index;
  target[F.StartSample] = frame.clock.startSample; target[F.EndSample] = frame.clock.endSample;
  target[F.AvailableTime] = frame.clock.availableTime; target[F.SampleRate] = sampleRate;
  target[F.Frequency] = frame.pitch.frequency ?? 0; target[F.RawFrequency] = frame.pitch.rawFrequency ?? 0;
  target[F.Confidence] = frame.pitch.confidence; target[F.Periodicity] = frame.pitch.periodicity;
  target[F.Ambiguity] = frame.pitch.ambiguity; target[F.PitchStatus] = PITCH_STATUSES.indexOf(frame.pitch.status);
  target[F.Clipping] = frame.clippingFraction;
  const active = frame.notes.active;
  target[F.ActiveNote] = active?.note ?? -1; target[F.ActiveId] = active?.id ?? 0;
  target[F.ActiveFrequency] = active?.frequency ?? 0; target[F.ActiveStartedAt] = active?.startedAt ?? 0;
  target[F.ActiveConfidence] = active?.confidence ?? 0;
  target[F.OnsetTime] = frame.onset.eventTime ?? -1; target[F.OnsetTriggered] = Number(frame.onset.triggered);
  if (frame.notes.events.length > 2) throw new RangeError('At most two note transitions fit one frame');
  target[F.EventCount] = frame.notes.events.length;
  frame.notes.events.forEach((event, i) => {
    const start = F.Event0Kind + i * 7;
    target[start] = event.kind === 'on' ? 1 : 2; target[start + 1] = event.note;
    target[start + 2] = event.id; target[start + 3] = event.eventTime; target[start + 4] = event.frequency;
    target[start + 5] = event.confidence; target[start + 6] = event.startedAt;
  });
  target[F.CompetitorFrequency] = frame.pitch.competitorFrequency ?? 0;
  target[F.OnsetThreshold] = frame.onset.threshold; target[F.Epoch] = epoch; target[F.InvalidSamples] = invalidSamples;
  return target;
}

export function decodeFeatures(values: Float64Array): { analysis: AnalysisFrame; sampleRate: number; epoch: number; invalidSamples: number } {
  if (values.length !== FEATURE_COUNT || values[F.Version] !== FEATURE_VERSION || Array.from(values).some((value) => !Number.isFinite(value))) throw new RangeError('Malformed feature frame');
  for (const field of [F.Sequence, F.StartSample, F.EndSample, F.SampleRate, F.ActiveId, F.EventCount, F.Epoch, F.InvalidSamples]) if (!Number.isSafeInteger(values[field]) || values[field]! < 0) throw new RangeError('Feature counters must be nonnegative safe integers');
  if (values[F.SampleRate]! < 8000 || values[F.SampleRate]! > 96000 || values[F.EndSample]! <= values[F.StartSample]! || values[F.EventCount]! > 2) throw new RangeError('Invalid feature clock or transition count');
  const status = PITCH_STATUSES[values[F.PitchStatus]!];
  if (!status || !Number.isInteger(values[F.PitchStatus])) throw new RangeError('Unknown pitch status');
  for (const field of [F.Confidence, F.Periodicity, F.Ambiguity, F.Clipping, F.ActiveConfidence]) if (values[field]! < 0 || values[field]! > 1) throw new RangeError('Feature score outside 0..1');
  const sampleRate = values[F.SampleRate]!, startSample = values[F.StartSample]!, endSample = values[F.EndSample]!, availableTime = values[F.AvailableTime]!;
  if (Math.abs(availableTime - endSample / sampleRate) > 1e-9 || Math.abs(values[F.Time]! - (startSample + endSample - 1) / (2 * sampleRate)) > 1e-9) throw new RangeError('Inconsistent feature timestamps');
  const events: NoteEvent[] = [];
  for (let i = 0; i < values[F.EventCount]!; i += 1) {
    const start = F.Event0Kind + i * 7, kind = values[start]!;
    if ((kind !== 1 && kind !== 2) || !Number.isInteger(values[start + 1]) || !Number.isSafeInteger(values[start + 2]) || values[start + 2]! <= 0 || values[start + 3]! > availableTime || values[start + 4]! <= 0 || values[start + 5]! < 0 || values[start + 5]! > 1 || values[start + 6]! > values[start + 3]!) throw new RangeError('Malformed note transition');
    events.push({ kind: kind === 1 ? 'on' : 'off', note: values[start + 1]!, id: values[start + 2]!, eventTime: values[start + 3]!, frequency: values[start + 4]!, confidence: values[start + 5]!, startedAt: values[start + 6]!, availableTime });
  }
  const active = values[F.ActiveId]! > 0 ? { id: values[F.ActiveId]!, note: values[F.ActiveNote]!, frequency: values[F.ActiveFrequency]!, confidence: values[F.ActiveConfidence]!, startedAt: values[F.ActiveStartedAt]! } : null;
  if (active && (!Number.isInteger(active.note) || active.frequency <= 0 || active.startedAt > availableTime)) throw new RangeError('Malformed active note');
  if ((status === 'pitched') !== (values[F.Frequency]! > 0) || values[F.Frequency]! < 0) throw new RangeError('Pitch status and frequency disagree');
  for (const field of [F.Rms, F.Peak, F.Flux, F.Low, F.Mid, F.High, F.RawFrequency, F.CompetitorFrequency, F.OnsetThreshold]) if (values[field]! < 0) throw new RangeError('Negative magnitude or frequency');
  if (values[F.OnsetTriggered] !== 0 && values[F.OnsetTriggered] !== 1) throw new RangeError('Invalid onset flag');
  if (values[F.OnsetTriggered] === 1 ? values[F.OnsetTime]! < 0 || values[F.OnsetTime]! > values[F.Time]! || values[F.Onset]! <= 0 : values[F.OnsetTime] !== -1 || values[F.Onset] !== 0) throw new RangeError('Inconsistent onset metadata');
  if (!active && (values[F.ActiveNote] !== -1 || values[F.ActiveFrequency] !== 0 || values[F.ActiveStartedAt] !== 0 || values[F.ActiveConfidence] !== 0)) throw new RangeError('Inactive note retains active metadata');
  if (events.some((event) => event.eventTime < 0 || event.startedAt < 0 || (event.kind === 'on' && event.eventTime !== event.startedAt))) throw new RangeError('Inconsistent note onset timestamp');
  const lastEvent = events.at(-1);
  if (lastEvent?.kind === 'on' && (active?.id !== lastEvent.id || active.note !== lastEvent.note)) throw new RangeError('Final note transition disagrees with active state');
  if (lastEvent?.kind === 'off' && active?.id === lastEvent.id) throw new RangeError('Released note is still active');
  return { sampleRate, epoch: values[F.Epoch]!, invalidSamples: values[F.InvalidSamples]!, analysis: {
    clock: { index: values[F.Sequence]!, startSample, endSample, centerTime: values[F.Time]!, availableTime },
    pitch: { status, frequency: values[F.Frequency]! || null, rawFrequency: values[F.RawFrequency]! || null, confidence: values[F.Confidence]!, periodicity: values[F.Periodicity]!, ambiguity: values[F.Ambiguity]!, competitorFrequency: values[F.CompetitorFrequency]! || null },
    onset: { flux: values[F.Flux]!, threshold: values[F.OnsetThreshold]!, triggered: values[F.OnsetTriggered] === 1, strength: values[F.Onset]!, eventTime: values[F.OnsetTime]! < 0 ? null : values[F.OnsetTime]!, availableTime },
    notes: { active, events }, rms: values[F.Rms]!, peak: values[F.Peak]!, clippingFraction: values[F.Clipping]!, zcr: values[F.Zcr]!, centroidHz: values[F.Centroid]! * sampleRate / 2,
    low: values[F.Low]!, mid: values[F.Mid]!, high: values[F.High]!,
  } };
}
