import type { PerformancePreset } from './schema';

export const fairytalePreset: PerformancePreset = {
  name: 'Fairytale',
  subtitle: 'Moss, Tin and Faraway Light',
  seed: 1937,
  negativeSpace: 0.43,
  visualRestraint: 0.68,
  palette: ['#171515', '#211B1C', '#C89DA0', '#C99A82', '#D9D3C8', '#A8A7A3', '#9EAEA4', '#9BA4C0'],
  biases: { metal: 0.58, blush: 0.42, charcoal: 0.54, porcelain: 0.62 },
};
