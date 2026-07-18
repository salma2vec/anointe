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
    expect(pool.forms.length).toBeLessThanOrEqual(60);
  });
});
