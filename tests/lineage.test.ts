import { describe, expect, it } from 'vitest';
import { LivingFormPool } from '../src/morphology/LivingFormPool';

describe('LivingFormPool', () => {
  it('deepens a repeated pitch instead of spawning a new form', () => {
    const pool = new LivingFormPool();
    const first = pool.strike(60, 0.5, 1);
    const energy = first.energy;
    const repeated = pool.strike(60, 0.7, 1);
    expect(repeated.id).toBe(first.id);
    expect(pool.forms).toHaveLength(1);
    expect(repeated.energy).toBeGreaterThan(energy);
  });
  it('keeps the population bounded', () => {
    const pool = new LivingFormPool();
    for (let i = 0; i < 200; i += 1) pool.strike(20 + i, 0.4, (i % 3) as 0 | 1 | 2);
    expect(pool.forms.length).toBeLessThanOrEqual(3);
  });
  it('tends one persistent body per register', () => {
    const pool = new LivingFormPool();
    pool.strike(36, 0.6, 0);
    pool.strike(55, 0.6, 1);
    pool.strike(84, 0.6, 2);
    pool.strike(89, 0.8, 2);
    expect(pool.forms.map((form) => form.force)).toEqual([0, 1, 2]);
  });
});
