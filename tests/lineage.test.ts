import { describe, expect, it } from 'vitest';
import { LivingFormPool, pitchToX } from '../src/morphology/LivingFormPool';

describe('LivingFormPool', () => {
  it('gives every distinct pitch its own form', () => {
    const pool = new LivingFormPool();
    pool.strike(60, 0.6, 1);
    pool.strike(64, 0.6, 1);
    pool.strike(67, 0.6, 2);
    expect(pool.forms).toHaveLength(3);
    const notes = pool.forms.map((form) => form.note).sort((a, b) => a - b);
    expect(notes).toEqual([60, 64, 67]);
  });
  it('deepens a repeated pitch instead of duplicating it', () => {
    const pool = new LivingFormPool();
    const first = pool.strike(60, 0.5, 1);
    pool.update(0.4, 0);
    const repeated = pool.strike(60, 0.7, 1);
    expect(repeated.id).toBe(first.id);
    expect(pool.forms).toHaveLength(1);
    expect(repeated.strikes).toBe(2);
    expect(repeated.energy).toBe(1);
  });
  it('maps pitch onto the horizontal axis in keyboard order', () => {
    expect(pitchToX(21)).toBeLessThan(pitchToX(60));
    expect(pitchToX(60)).toBeLessThan(pitchToX(108));
    expect(Math.abs(pitchToX(21))).toBeLessThanOrEqual(1);
    expect(Math.abs(pitchToX(108))).toBeLessThanOrEqual(1);
  });
  it('blooms while held and releases when the key lifts', () => {
    const pool = new LivingFormPool();
    const form = pool.strike(72, 0.6, 2, true);
    for (let i = 0; i < 60; i += 1) pool.update(1 / 60, 0);
    const bloomed = form.sustain;
    expect(bloomed).toBeGreaterThan(0.3);
    pool.release(72);
    expect(form.held).toBe(false);
    for (let i = 0; i < 60; i += 1) pool.update(1 / 60, 0);
    expect(form.sustain).toBeLessThan(bloomed);
    expect(form.release).toBeGreaterThan(0.9);
  });
  it('lets the pedal slow decay so matter remembers', () => {
    const dry = new LivingFormPool();
    const wet = new LivingFormPool();
    const dryForm = dry.strike(60, 0.8, 1, false);
    const wetForm = wet.strike(60, 0.8, 1, false);
    for (let i = 0; i < 180; i += 1) {
      dry.update(1 / 60, 0);
      wet.update(1 / 60, 1);
    }
    expect(wetForm.presence).toBeGreaterThan(dryForm.presence);
  });
  it('keeps the population bounded by recycling the faintest form', () => {
    const pool = new LivingFormPool(32);
    for (let i = 0; i < 200; i += 1) {
      pool.strike(21 + (i % 88), 0.4, (i % 3) as 0 | 1 | 2, false);
      pool.update(1 / 120, 0);
    }
    expect(pool.forms.length).toBeLessThanOrEqual(32);
  });
  it('reports the chord under the hands sorted by pitch', () => {
    const pool = new LivingFormPool();
    pool.strike(67, 0.6, 1, true);
    pool.strike(60, 0.6, 1, true);
    pool.strike(64, 0.6, 1, true);
    pool.strike(50, 0.6, 0, false);
    expect(pool.heldForms().map((form) => form.note)).toEqual([60, 64, 67]);
  });
  it('leans the run direction toward rising passages', () => {
    const pool = new LivingFormPool();
    for (let note = 48; note < 72; note += 4) pool.strike(note, 0.5, 1, false);
    expect(pool.runDirection).toBeGreaterThan(0.4);
  });
});
