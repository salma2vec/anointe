/**
 * The ink cabinet. Every palette is a full temperament: twelve pitch-class
 * tints arranged on a circle (pitch classes are circular, so the ramp wraps),
 * three voice bases, a wet-ink highlight, a tension color for dissonant
 * ligatures, and three haze tints that breathe in the composite background.
 *
 * The player chooses the palette from the temper panel; both the WebGL and
 * the 2D fallback engines read from the same registry.
 */
export type Tint = readonly [number, number, number];

export type PaletteId = 'fairytale' | 'indigo' | 'ember' | 'verdigris' | 'porcelain';

export interface InkPalette {
  label: string;
  subtitle: string;
  pitchTints: readonly Tint[];
  voiceTints: readonly Tint[];
  highlight: Tint;
  tension: Tint;
  haze: readonly [Tint, Tint, Tint];
}

/** Sample a wrapped gradient through the anchors — pitch space is a circle. */
const ramp = (anchors: readonly Tint[], count = 12): Tint[] =>
  Array.from({ length: count }, (_, index) => {
    const t = (index / count) * anchors.length;
    const from = anchors[Math.floor(t) % anchors.length]!;
    const to = anchors[(Math.floor(t) + 1) % anchors.length]!;
    const f = t - Math.floor(t);
    return [
      from[0] + (to[0] - from[0]) * f,
      from[1] + (to[1] - from[1]) * f,
      from[2] + (to[2] - from[2]) * f,
    ] as const;
  });

export const PALETTES: Record<PaletteId, InkPalette> = {
  fairytale: {
    label: 'Fairytale',
    subtitle: 'Moss, Tin and Faraway Light',
    pitchTints: [
      [0.84, 0.83, 0.78], // C  silver
      [0.79, 0.64, 0.42], // C# gold
      [0.62, 0.68, 0.62], // D  moss
      [0.79, 0.56, 0.58], // D# blush
      [0.72, 0.64, 0.54], // E  bone
      [0.66, 0.47, 0.36], // F  umber
      [0.77, 0.48, 0.33], // F# ember
      [0.82, 0.72, 0.66], // G  porcelain rose
      [0.56, 0.61, 0.56], // G# deep moss
      [0.83, 0.68, 0.46], // A  bright gold
      [0.73, 0.51, 0.54], // A# rose ash
      [0.81, 0.78, 0.71], // B  ivory
    ],
    voiceTints: [
      [0.66, 0.42, 0.29],
      [0.79, 0.56, 0.58],
      [0.84, 0.83, 0.78],
    ],
    highlight: [0.84, 0.83, 0.78],
    tension: [0.77, 0.48, 0.33],
    haze: [
      [0.045, 0.028, 0.02],
      [0.02, 0.03, 0.024],
      [0.03, 0.03, 0.026],
    ],
  },
  indigo: {
    label: 'Indigo Wash',
    subtitle: 'Ink, Iron and River Stone',
    pitchTints: ramp([
      [0.14, 0.18, 0.36],
      [0.2, 0.32, 0.5],
      [0.38, 0.52, 0.68],
      [0.72, 0.78, 0.85],
      [0.3, 0.42, 0.6],
      [0.12, 0.24, 0.4],
    ]),
    voiceTints: [
      [0.16, 0.22, 0.36],
      [0.4, 0.5, 0.68],
      [0.78, 0.83, 0.9],
    ],
    highlight: [0.88, 0.89, 0.86],
    tension: [0.72, 0.3, 0.22],
    haze: [
      [0.018, 0.026, 0.048],
      [0.016, 0.03, 0.038],
      [0.026, 0.03, 0.038],
    ],
  },
  ember: {
    label: 'Ember Lacquer',
    subtitle: 'Lacquer, Flame and Bone',
    pitchTints: ramp([
      [0.4, 0.13, 0.1],
      [0.72, 0.28, 0.16],
      [0.85, 0.5, 0.24],
      [0.85, 0.66, 0.34],
      [0.88, 0.8, 0.68],
      [0.55, 0.2, 0.14],
    ]),
    voiceTints: [
      [0.42, 0.16, 0.12],
      [0.8, 0.36, 0.2],
      [0.9, 0.82, 0.66],
    ],
    highlight: [0.92, 0.86, 0.72],
    tension: [0.4, 0.48, 0.55],
    haze: [
      [0.055, 0.024, 0.014],
      [0.04, 0.022, 0.012],
      [0.042, 0.032, 0.02],
    ],
  },
  verdigris: {
    label: 'Verdigris',
    subtitle: 'Copper, Rain and Patina',
    pitchTints: ramp([
      [0.12, 0.3, 0.26],
      [0.28, 0.52, 0.46],
      [0.6, 0.74, 0.64],
      [0.82, 0.88, 0.78],
      [0.66, 0.46, 0.3],
      [0.2, 0.4, 0.34],
    ]),
    voiceTints: [
      [0.5, 0.34, 0.24],
      [0.3, 0.55, 0.48],
      [0.8, 0.88, 0.78],
    ],
    highlight: [0.86, 0.9, 0.82],
    tension: [0.72, 0.45, 0.28],
    haze: [
      [0.016, 0.036, 0.028],
      [0.02, 0.034, 0.022],
      [0.024, 0.036, 0.03],
    ],
  },
  porcelain: {
    label: 'Porcelain Night',
    subtitle: 'Ash, Pearl and One Gold Thread',
    pitchTints: ramp([
      [0.24, 0.23, 0.22],
      [0.45, 0.44, 0.42],
      [0.65, 0.64, 0.61],
      [0.88, 0.87, 0.83],
      [0.79, 0.64, 0.42],
      [0.35, 0.34, 0.33],
    ]),
    voiceTints: [
      [0.3, 0.29, 0.28],
      [0.55, 0.54, 0.52],
      [0.88, 0.87, 0.84],
    ],
    highlight: [0.93, 0.92, 0.88],
    tension: [0.79, 0.64, 0.42],
    haze: [
      [0.03, 0.03, 0.032],
      [0.026, 0.027, 0.03],
      [0.032, 0.032, 0.034],
    ],
  },
};

export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];

/** Dissonance per interval class (0..11 semitones) — highlight to tension. */
export const DISSONANCE: readonly number[] = [
  0, 0.9, 0.6, 0.25, 0.2, 0.15, 1, 0.05, 0.3, 0.25, 0.55, 0.85,
];

/** Per-palette 36-entry voice-x-pitch blend tables, built once on demand —
 * the render loop reads these every frame and must never allocate. */
const blendCache = new WeakMap<InkPalette, Tint[]>();
const blendTable = (palette: InkPalette): Tint[] => {
  let table = blendCache.get(palette);
  if (!table) {
    table = Array.from({ length: 36 }, (_, index) => {
      const base = palette.voiceTints[Math.floor(index / 12)] ?? palette.voiceTints[1]!;
      const pitch = palette.pitchTints[index % 12] ?? palette.pitchTints[0]!;
      return [
        base[0] * 0.62 + pitch[0] * 0.38,
        base[1] * 0.62 + pitch[1] * 0.38,
        base[2] * 0.62 + pitch[2] * 0.38,
      ] as const;
    });
    blendCache.set(palette, table);
  }
  return table;
};

/** Blend a voice base toward its pitch-class tint within a palette. */
export const formTint = (palette: InkPalette, voice: 0 | 1 | 2, pitchClass: number): Tint => {
  const table = blendTable(palette);
  return table[voice * 12 + (((pitchClass % 12) + 12) % 12)] ?? table[0]!;
};

export const tintToCss = (tint: Tint, alpha: number): string =>
  `rgba(${Math.round(tint[0] * 255)},${Math.round(tint[1] * 255)},${Math.round(tint[2] * 255)},${alpha.toFixed(3)})`;
