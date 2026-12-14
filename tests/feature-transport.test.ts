import { describe, expect, it } from 'vitest';
import { FeatureRingBuffer, FEATURE_COUNT, FEATURE_CAPACITY, FEATURE_VERSION, FeatureIndex as F } from '../src/audio/FeatureRingBuffer';
import { encodeFeatures, decodeFeatures } from '../src/audio/FeatureCodec';
import { StreamingAnalyzer, type AnalysisFrame } from '../src/audio/analysis/StreamingAnalyzer';

describe('versioned feature transport', () => {
  const payload = (value: number) => { const result = new Float64Array(FEATURE_COUNT); result[F.Version] = FEATURE_VERSION; result[F.Time] = value; return result; };
  it('drains every frame in order and reports bounded-buffer overruns', () => {
    const producer = new FeatureRingBuffer(), consumer = new FeatureRingBuffer(producer.buffer), target = new Float64Array(FEATURE_COUNT);
    for (let i = 0; i < FEATURE_CAPACITY + 12; i += 1) producer.write(payload(i));
    const first = consumer.readNext(target);
    expect(first).toEqual({ read: true, dropped: 12 }); expect(target[F.Time]).toBe(12);
    for (let i = 13; i < FEATURE_CAPACITY + 12; i += 1) { expect(consumer.readNext(target)).toEqual({ read: true, dropped: 0 }); expect(target[F.Time]).toBe(i); }
    expect(consumer.readNext(target).read).toBe(false);
  });
  it('handles uint32 sequence wrap and rejects an in-progress slot', () => {
    const producer = new FeatureRingBuffer();
    Atomics.store(producer.sequences, 1, -2); Atomics.store(producer.sequences, 2, -2);
    const consumer = new FeatureRingBuffer(producer.buffer), target = new Float64Array(FEATURE_COUNT);
    for (const value of [1, 2, 3]) producer.write(payload(value));
    for (const value of [1, 2, 3]) { expect(consumer.readNext(target).read).toBe(true); expect(target[F.Time]).toBe(value); }
    const fresh = new FeatureRingBuffer(), reader = new FeatureRingBuffer(fresh.buffer);
    fresh.write(payload(42));
    const stamps = new Int32Array(fresh.buffer, 16, FEATURE_CAPACITY); Atomics.store(stamps, 0, 3);
    expect(reader.readNext(target).read).toBe(false);
    Atomics.store(stamps, 0, 2); expect(reader.readNext(target).read).toBe(true); expect(target[F.Time]).toBe(42);
  });
  it('round-trips sample clocks, uncertainty and note transitions without float32 loss', () => {
    const analyzer = new StreamingAnalyzer(48000), rows: AnalysisFrame[] = [];
    analyzer.reset(48000 * 3600 * 12);
    analyzer.push(Float32Array.from({ length: 4000 }, (_, i) => .3 * Math.sin(2 * Math.PI * 440 * i / 48000)), (frame) => rows.push(frame));
    const frame = rows.find((row) => row.notes.events.length)!;
    const encoded = encodeFeatures(frame, 48000, 7, 3), decoded = decodeFeatures(encoded);
    expect(decoded).toMatchObject({ sampleRate: 48000, epoch: 7, invalidSamples: 3 });
    expect(decoded.analysis.clock).toEqual(frame.clock);
    expect(decoded.analysis.notes).toEqual(frame.notes);
    expect(decoded.analysis.pitch).toEqual(frame.pitch);
    encoded[F.AvailableTime] = encoded[F.AvailableTime]! + .1; expect(() => decodeFeatures(encoded)).toThrow();
  });
  it('rejects mismatched layouts, versions, invalid scores and malformed events', () => {
    expect(() => new FeatureRingBuffer(new SharedArrayBuffer(8))).toThrow();
    const ring = new FeatureRingBuffer(); expect(() => ring.write(new Float64Array(FEATURE_COUNT))).toThrow();
    expect(() => ring.readNext(new Float64Array(1))).toThrow();
    const analyzer = new StreamingAnalyzer(16000), rows: AnalysisFrame[] = [];
    analyzer.push(Float32Array.from({ length: 2000 }, (_, i) => .2 * Math.sin(2 * Math.PI * 220 * i / 16000)), (frame) => rows.push(frame));
    const source = encodeFeatures(rows.find((row) => row.notes.events.length)!, 16000, 1, 0);
    for (const [field, value] of [[F.Confidence, 2], [F.PitchStatus, 99], [F.PitchStatus, 0], [F.EventCount, 3], [F.Event0Id, 0], [F.Version, 1], [F.Rms, NaN], [F.Rms, -1], [F.OnsetTriggered, 3], [F.ActiveId, 0]]) {
      const changed = source.slice(); changed[field!] = value!; expect(() => decodeFeatures(changed)).toThrow();
    }
  });
});
