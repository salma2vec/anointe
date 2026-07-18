export const FEATURE_COUNT = 12;
export const FEATURE_CAPACITY = 128;

export const enum FeatureIndex {
  Time,
  Rms,
  Peak,
  Centroid,
  Flux,
  Low,
  Mid,
  High,
  Onset,
  Sharpness,
  Zcr,
  Pitch,
}

export class FeatureRingBuffer {
  readonly buffer: SharedArrayBuffer;
  readonly sequences: Int32Array;
  readonly values: Float32Array;

  constructor(existing?: SharedArrayBuffer) {
    this.buffer = existing ?? new SharedArrayBuffer(8 + FEATURE_CAPACITY * FEATURE_COUNT * 4);
    this.sequences = new Int32Array(this.buffer, 0, 2);
    this.values = new Float32Array(this.buffer, 8);
  }

  write(features: Float32Array): void {
    const sequence = Atomics.add(this.sequences, 0, 1);
    const slot = sequence % FEATURE_CAPACITY;
    this.values.set(features.subarray(0, FEATURE_COUNT), slot * FEATURE_COUNT);
    Atomics.store(this.sequences, 1, sequence + 1);
  }

  readLatest(target: Float32Array): boolean {
    const sequence = Atomics.load(this.sequences, 1);
    if (sequence === 0) return false;
    const slot = (sequence - 1) % FEATURE_CAPACITY;
    target.set(this.values.subarray(slot * FEATURE_COUNT, slot * FEATURE_COUNT + FEATURE_COUNT));
    return true;
  }
}
