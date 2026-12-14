import { describe, expect, it } from 'vitest';
import { analysisConfig } from '../src/audio/analysis/config';
import { SampleWindow } from '../src/audio/analysis/SampleWindow';

describe('sample-clock windows', () => {
  it('preserves exact windows and timestamps across arbitrary chunk boundaries', () => {
    const config = analysisConfig(8000, { windowSize: 256, hopSize: 37 });
    const audio = Float32Array.from({ length: 1500 }, (_, i) => i / 1500);
    const run = (chunks: number[]) => {
      const stream = new SampleWindow(config), rows: unknown[] = [];
      let offset = 0, chunk = 0;
      while (offset < audio.length) {
        const size = chunks[chunk++ % chunks.length]!;
        stream.push(audio.subarray(offset, offset + size), (samples, clock) => rows.push({ ...clock, samples: Array.from(samples) }));
        offset += size;
      }
      return rows;
    };
    expect(run([1, 127, 13, 511])).toEqual(run([1500]));
    const first = run([128])[0] as { startSample: number; endSample: number; centerTime: number; availableTime: number; samples: number[] };
    expect(first.samples).toEqual(Array.from(audio.slice(0, 256)));
    expect(first).toMatchObject({ startSample: 0, endSample: 256, centerTime: 127.5 / 8000, availableTime: 256 / 8000 });
  });
  it('rejects a malformed chunk before advancing and resets at an explicit sample origin', () => {
    const stream = new SampleWindow(analysisConfig(8000, { windowSize: 256 }));
    expect(() => stream.push(new Float32Array([1, NaN]), () => undefined)).toThrow();
    expect(stream.consumedSamples).toBe(0);
    stream.reset(8000);
    const rows: number[] = [];
    stream.push(new Float32Array(256), (_, clock) => rows.push(clock.availableTime));
    expect(rows).toEqual([1.032]);
    expect(() => stream.reset(-1)).toThrow();
  });
  it('validates physical range, bounded storage and power-of-two windows', () => {
    for (const rate of [8000, 16000, 44100, 48000, 96000]) expect(analysisConfig(rate).windowSize).toBeLessThanOrEqual(4096);
    for (const patch of [{ fmin: 0 }, { fmax: 30000 }, { hopSize: 0 }, { windowSize: 2000 }, { minRms: NaN }, { windowSize: 256 }]) expect(() => analysisConfig(48000, patch)).toThrow();
    expect(() => analysisConfig(0)).toThrow();
  });
});
