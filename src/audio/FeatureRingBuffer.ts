export const FEATURE_VERSION = 2;
export const FEATURE_COUNT = 51;
export const FEATURE_CAPACITY = 128;
const HEADER_BYTES = 16;
const DATA_OFFSET = HEADER_BYTES + FEATURE_CAPACITY * 4;
export const FEATURE_BUFFER_BYTES = DATA_OFFSET + FEATURE_CAPACITY * FEATURE_COUNT * 8;

export const enum FeatureIndex {
  Time, Rms, Peak, Centroid, Flux, Low, Mid, High, Onset, Sharpness, Zcr, Pitch,
  Version, Sequence, StartSample, EndSample, AvailableTime, SampleRate, Frequency,
  RawFrequency, Confidence, Periodicity, Ambiguity, PitchStatus, Clipping,
  ActiveNote, ActiveId, ActiveFrequency, ActiveStartedAt, OnsetTime, OnsetTriggered,
  EventCount, Event0Kind, Event0Note, Event0Id, Event0Time, Event0Frequency,
  Event0Confidence, Event0StartedAt, Event1Kind, Event1Note, Event1Id, Event1Time,
  Event1Frequency, Event1Confidence, Event1StartedAt, CompetitorFrequency,
  OnsetThreshold, ActiveConfidence, Epoch, InvalidSamples,
}

/** One producer + one consumer. Per-slot seqlocks reject overwritten/torn snapshots. */
export class FeatureRingBuffer {
  readonly buffer: SharedArrayBuffer;
  readonly sequences: Int32Array;
  readonly values: Float64Array;
  private readonly stamps: Int32Array;
  private readSequence: number;

  constructor(existing?: SharedArrayBuffer) {
    this.buffer = existing ?? new SharedArrayBuffer(FEATURE_BUFFER_BYTES);
    if (this.buffer.byteLength !== FEATURE_BUFFER_BYTES) throw new RangeError('Feature buffer layout mismatch');
    this.sequences = new Int32Array(this.buffer, 0, 4);
    this.stamps = new Int32Array(this.buffer, HEADER_BYTES, FEATURE_CAPACITY);
    this.values = new Float64Array(this.buffer, DATA_OFFSET);
    if (existing && Atomics.load(this.sequences, 0) !== FEATURE_VERSION) throw new RangeError('Feature buffer version mismatch');
    if (!existing) Atomics.store(this.sequences, 0, FEATURE_VERSION);
    this.readSequence = Atomics.load(this.sequences, 2) >>> 0;
  }

  write(features: Float64Array): void {
    if (features.length !== FEATURE_COUNT || features[FeatureIndex.Version] !== FEATURE_VERSION) throw new RangeError('Feature frame layout mismatch');
    for (const value of features) if (!Number.isFinite(value)) throw new RangeError('Feature frame must be finite');
    const current = Atomics.load(this.sequences, 1) >>> 0, next = (current + 1) >>> 0;
    const slot = current % FEATURE_CAPACITY, stamp = (next * 2) | 0;
    Atomics.store(this.stamps, slot, stamp | 1);
    this.values.set(features, slot * FEATURE_COUNT);
    Atomics.store(this.stamps, slot, stamp);
    Atomics.store(this.sequences, 1, next | 0);
  }

  readNext(target: Float64Array): { read: boolean; dropped: number } {
    if (target.length !== FEATURE_COUNT) throw new RangeError('Feature target layout mismatch');
    let dropped = 0;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const latest = Atomics.load(this.sequences, 1) >>> 0;
      const available = (latest - this.readSequence) >>> 0;
      if (!available) return { read: false, dropped };
      if (available > FEATURE_CAPACITY) { dropped += available - FEATURE_CAPACITY; this.readSequence = (latest - FEATURE_CAPACITY) >>> 0; }
      const next = (this.readSequence + 1) >>> 0, slot = this.readSequence % FEATURE_CAPACITY, expected = (next * 2) | 0;
      if (Atomics.load(this.stamps, slot) !== expected) continue;
      target.set(this.values.subarray(slot * FEATURE_COUNT, (slot + 1) * FEATURE_COUNT));
      if (Atomics.load(this.stamps, slot) !== expected) continue;
      this.readSequence = next; Atomics.store(this.sequences, 2, next | 0);
      return { read: true, dropped };
    }
    return { read: false, dropped };
  }
}
