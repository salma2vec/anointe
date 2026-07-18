import { z } from 'zod';

export const presetSchema = z.object({
  name: z.string(),
  subtitle: z.string(),
  seed: z.number().int(),
  negativeSpace: z.number().min(0.25).max(0.55),
  visualRestraint: z.number().min(0).max(1),
  palette: z.array(z.string().regex(/^#[\da-f]{6}$/i)).min(5),
  biases: z.object({
    metal: z.number(),
    blush: z.number(),
    charcoal: z.number(),
    porcelain: z.number(),
  }),
});

export type PerformancePreset = z.infer<typeof presetSchema>;
