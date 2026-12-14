import { describe, expect, it } from 'vitest';
import { AudioNoteBridge } from '../src/audio/AudioNoteBridge';
import { StreamingAnalyzer, type AnalysisFrame } from '../src/audio/analysis/StreamingAnalyzer';

describe('visual note reconciliation', () => {
  it('uses measured MIDI pitch and reconstructs active state after lost transitions', () => {
    const calls: unknown[] = [], bridge = new AudioNoteBridge((note, velocity, time, held) => calls.push({ kind: 'on', note, velocity, time, held }), (note) => calls.push({ kind: 'off', note }));
    const analyzer = new StreamingAnalyzer(16000), frames: AnalysisFrame[] = [];
    analyzer.push(Float32Array.from({ length: 8000 }, (_, i) => .3 * Math.sin(2 * Math.PI * 440 * i / 16000)), (frame) => frames.push(frame));
    const stable = frames.at(-1)!; expect(stable.notes.events).toEqual([]);
    const frame = { analysis: stable, epoch: 1, droppedFrames: 4, rms: stable.rms };
    bridge.consume(frame, 1000, 1); bridge.consume(frame, 1010, 1);
    expect(calls).toHaveLength(1); expect(calls[0]).toMatchObject({ kind: 'on', note: 69, held: true });
    bridge.consume({ ...frame, epoch: 2 }, 1020, 1);
    expect(calls.slice(1)).toMatchObject([{ kind: 'off', note: 69 }, { kind: 'on', note: 69 }]);
    bridge.clear(); expect(calls.at(-1)).toEqual({ kind: 'off', note: 69 });
  });
});
