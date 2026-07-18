import { describe, expect, it } from 'vitest';
import { createInitialMusicalState } from '../src/music/MusicalState';
import { mapSynestheticGesture } from '../src/music/SynestheticMapper';

describe('SynestheticMapper', () => {
  it('blends several musical features into bounded gestures', () => {
    const state = createInitialMusicalState();
    Object.assign(state, {
      amplitude: 0.8,
      transient: 0.7,
      middleEnergy: 0.6,
      trebleEnergy: 0.4,
      pedal: 0.5,
      legato: 0.8,
      harmonicity: 0.7,
    });
    const gesture = mapSynestheticGesture(state);
    for (const value of Object.values(gesture)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(gesture.pressure).toBeGreaterThan(0.5);
    expect(gesture.warmth).toBeGreaterThan(0.5);
  });
});
