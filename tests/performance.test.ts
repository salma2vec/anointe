import { describe, expect, it } from 'vitest';
import { LivingFormPool } from '../src/morphology/LivingFormPool';

describe('realtime simulation budget', () => {
  it('updates a balanced population within the main-thread budget', () => {
    const pool = new LivingFormPool();
    for (let i = 0; i < 60; i += 1) pool.strike(24 + i, 0.7, (i % 3) as 0 | 1 | 2);
    const start = performance.now();
    for (let frame = 0; frame < 600; frame += 1) pool.update(1 / 60, 0.5);
    const average = (performance.now() - start) / 600;
    expect(average).toBeLessThan(5);
  });
});
