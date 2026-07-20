import { describe, expect, it } from 'vitest';
import { LivingFormPool } from '../src/morphology/LivingFormPool';

describe('realtime simulation budget', () => {
  it('updates a full population within the main-thread budget', () => {
    const pool = new LivingFormPool(128);
    for (let i = 0; i < 128; i += 1)
      pool.strike(21 + (i % 88), 0.7, (i % 3) as 0 | 1 | 2, i % 2 === 0);
    const start = performance.now();
    for (let frame = 0; frame < 600; frame += 1) pool.update(1 / 60, 0.5);
    const average = (performance.now() - start) / 600;
    expect(average).toBeLessThan(5);
  });
  it('strikes without allocating unbounded state', () => {
    const pool = new LivingFormPool(64);
    for (let i = 0; i < 5000; i += 1) {
      pool.strike(21 + (i % 88), 0.6, (i % 3) as 0 | 1 | 2, false);
      if (i % 4 === 0) pool.update(1 / 60, 0.2);
    }
    expect(pool.forms.length).toBeLessThanOrEqual(64);
  });
});
