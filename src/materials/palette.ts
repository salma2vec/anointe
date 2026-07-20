/**
 * The fairytale gamut shared by the WebGL2 and 2D engines.
 * Charcoal bears weight, blush keeps warmth, porcelain holds breath,
 * silver is caught light — never white.
 */
export type Tint = readonly [number, number, number];

/** Twelve pitch-class tints — every pitch class owns a color inside the gamut. */
export const PITCH_TINTS: readonly Tint[] = [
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
];

/** Voice bases: earth is umber ember, human is blush, sky is silver. */
export const VOICE_TINTS: readonly Tint[] = [
  [0.66, 0.42, 0.29],
  [0.79, 0.56, 0.58],
  [0.84, 0.83, 0.78],
];

/** Dissonance per interval class (0..11 semitones) — silver to ember. */
export const DISSONANCE: readonly number[] = [
  0, 0.9, 0.6, 0.25, 0.2, 0.15, 1, 0.05, 0.3, 0.25, 0.55, 0.85,
];

/**
 * Blend a voice base toward its pitch-class tint. All 36 combinations are
 * precomputed — the render loop reads these every frame for every form and
 * must never allocate.
 */
const TINT_TABLE: readonly Tint[] = Array.from({ length: 36 }, (_, index) => {
  const base = VOICE_TINTS[Math.floor(index / 12)]!;
  const pitch = PITCH_TINTS[index % 12]!;
  return [
    base[0] * 0.62 + pitch[0] * 0.38,
    base[1] * 0.62 + pitch[1] * 0.38,
    base[2] * 0.62 + pitch[2] * 0.38,
  ] as const;
});

export const formTint = (voice: 0 | 1 | 2, pitchClass: number): Tint =>
  TINT_TABLE[voice * 12 + (((pitchClass % 12) + 12) % 12)] ?? TINT_TABLE[0]!;

export const tintToCss = (tint: Tint, alpha: number): string =>
  `rgba(${Math.round(tint[0] * 255)},${Math.round(tint[1] * 255)},${Math.round(tint[2] * 255)},${alpha.toFixed(3)})`;
