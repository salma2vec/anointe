import { describe, expect, it } from 'vitest';
import { NoteTracker } from '../src/audio/analysis/NoteTracker';
import type { PitchDecision } from '../src/audio/analysis/PitchDecision';
import { StreamingAnalyzer, type AnalysisFrame } from '../src/audio/analysis/StreamingAnalyzer';

const pitch = (frequency: number | null): PitchDecision => ({ status: frequency ? 'pitched' : 'silent', frequency, rawFrequency: frequency, confidence: frequency ? .99 : 0, periodicity: frequency ? .99 : 0, ambiguity: 0, competitorFrequency: null });
const clock = (i: number) => ({ index: i, startSample: i * 480, endSample: i * 480 + 2048, centerTime: i * .01 + .02, availableTime: i * .01 + .043 });
const onset = (i: number) => ({ triggered: false, flux: 0, threshold: .025, strength: 0, eventTime: null, availableTime: clock(i).availableTime });

describe('causal note state', () => {
  it('confirms attack, suppresses a one-frame octave error and releases after bounded uncertainty', () => {
    const tracker = new NoteTracker();
    expect(tracker.update(pitch(440), onset(0), clock(0)).events).toEqual([]);
    const attack = tracker.update(pitch(440), onset(1), clock(1));
    expect(attack.events[0]).toMatchObject({ kind: 'on', note: 69, eventTime: clock(0).centerTime, availableTime: clock(1).availableTime });
    expect(tracker.update(pitch(880), onset(2), clock(2)).events).toEqual([]);
    expect(tracker.update(pitch(440), onset(3), clock(3)).active?.note).toBe(69);
    for (let i = 4; i < 7; i += 1) expect(tracker.update(pitch(null), onset(i), clock(i)).events).toEqual([]);
    const release = tracker.update(pitch(null), onset(7), clock(7));
    expect(release.active).toBeNull(); expect(release.events[0]).toMatchObject({ kind: 'off', eventTime: clock(4).centerTime, availableTime: clock(7).availableTime });
  });
  it('emits an ordered off/on pair for a confirmed change and closes the final note', () => {
    const tracker = new NoteTracker();
    tracker.update(pitch(220), onset(0), clock(0)); tracker.update(pitch(220), onset(1), clock(1));
    tracker.update(pitch(330), onset(2), clock(2)); tracker.update(pitch(330), onset(3), clock(3));
    const change = tracker.update(pitch(330), onset(4), clock(4));
    expect(change.events.map((event) => event.kind)).toEqual(['off', 'on']);
    expect(change.events[1]?.note).toBe(64); expect(change.events[1]?.id).toBe(2);
    expect(tracker.finish(.2)[0]).toMatchObject({ kind: 'off', note: 64, eventTime: .2 });
    expect(tracker.finish(.2)).toEqual([]);
  });
  it('integrates complete streaming frames identically across chunk sizes', () => {
    const audio = Float32Array.from({ length: 12000 }, (_, i) => i < 8000 ? .3 * Math.sin(2 * Math.PI * 220 * i / 16000) : 0);
    const run = (sizes: number[]) => {
      const analyzer = new StreamingAnalyzer(16000), frames: AnalysisFrame[] = [];
      let index = 0, position = 0;
      while (position < audio.length) {
        const size = sizes[index++ % sizes.length]!;
        analyzer.push(audio.subarray(position, position + size), (frame) => frames.push(frame)); position += size;
      }
      expect(analyzer.finish()).toEqual([]); expect(() => analyzer.push(audio, () => undefined)).toThrow();
      return frames;
    };
    const frames = run([128]); expect(frames).toEqual(run([1, 303, 17, 2048]));
    const events = frames.flatMap((frame) => frame.notes.events);
    expect(events.map((event) => event.kind)).toEqual(['on', 'off']);
    expect(events[0]?.note).toBe(57);
    expect(frames.every((frame) => frame.clock.availableTime > frame.clock.centerTime)).toBe(true);
  });
});
