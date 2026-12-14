import { describe, expect, it } from 'vitest';
import { generateScene, panelSpecs } from '../src/audio/analysis/SyntheticScene';
import { StreamingAnalyzer } from '../src/audio/analysis/StreamingAnalyzer';
import { evaluateFrame, matchOnsets, summarizePitch, type EvaluatedFrame } from '../src/audio/analysis/Evaluation';

describe('independent analysis evaluation', () => {
  it('preserves seeded waveforms and known pitch/dropout truth', () => {
    const spec = { id: 'control', sampleRate: 16000, frequency: 220, kind: 'dropout' as const, seed: 9 };
    const scene = generateScene(spec); expect(scene.samples).toEqual(generateScene(spec).samples);
    expect(scene.onsetSamples).toEqual([1600, 8800]); expect(scene.truthFrequency[8000]).toBe(0); expect(scene.truthFrequency[3200]).toBe(220);
    expect(panelSpecs()).toHaveLength(63); expect(new Set(panelSpecs().map((item) => item.id)).size).toBe(63);
    expect(() => generateScene({ ...spec, seed: -1 })).toThrow();
  });
  it('scores a known sine, excludes mixed windows and detects a deliberately wrong octave', () => {
    const scene = generateScene({ id: 'sine', sampleRate: 16000, frequency: 220, kind: 'clean', seed: 1 });
    const analyzer = new StreamingAnalyzer(16000), rows: EvaluatedFrame[] = [];
    analyzer.push(scene.samples, (frame) => rows.push(evaluateFrame(scene, frame)));
    const metrics = summarizePitch(rows);
    expect(metrics.recall).toBe(1); expect(metrics.precision).toBe(1); expect(metrics.excludedTransitions).toBeGreaterThan(0);
    const voiced = rows.find((row) => row.eligibility === 'voiced')!;
    expect(summarizePitch([{ ...voiced, frequency: 440, cents: 1200, correct: false }])).toMatchObject({ correct: 0, octaveErrors: 1, recall: 0, precision: 0 });
  });
  it('matches onsets one-to-one and retains availability delay separately from label error', () => {
    const result = matchOnsets([.1, .5], [{ time: .11, available: .14 }, { time: .12, available: .15 }, { time: .51, available: .55 }]);
    expect(result.matchedCount).toBe(2); expect(result.precision).toBeCloseTo(2 / 3); expect(result.recall).toBe(1);
    expect(result.matches[0]!.errorMs).toBeCloseTo(10); expect(result.matches[0]!.delayMs).toBeCloseTo(40);
  });
});
