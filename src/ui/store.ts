import { create } from 'zustand';
import type { PaletteId } from '../materials/palette';

export type InputMode = 'none' | 'microphone' | 'midi' | 'audio' | 'silent' | 'reference';
export type QualityLevel = 'auto' | 'exhibition' | 'high' | 'balanced' | 'low';

/**
 * Instrument settings that reach the render engine every time they change.
 * Everything here is wired — nothing decorative.
 */
export interface InstrumentSettings {
  /** Trail luminance ceiling. High restraint keeps the field quiet. */
  restraint: number;
  /** How much of the canvas the forms may claim. */
  negativeSpace: number;
  /** Silver rim / tarnish emphasis on struck matter. */
  metal: number;
  /** Warm tissue tint on the human voice. */
  blush: number;
  /** Weight of the darkness underneath everything. */
  charcoal: number;
  /** Breath of caught light on high voices. */
  porcelain: number;
  /** Tilts the field toward grounded mass (0) or rising filament (1). */
  earthSky: number;
  /** How long the pedal lets matter remember. */
  pedalMemory: number;
  /** Small living irregularity in every ink edge. */
  mutation: number;
  /** Which ink cabinet the field paints from. */
  palette: PaletteId;
}

interface AppState extends InstrumentSettings {
  stage: 'intro' | 'input' | 'live';
  inputMode: InputMode;
  panelOpen: boolean;
  uiHidden: boolean;
  frozen: boolean;
  paused: boolean;
  quality: QualityLevel;
  gain: number;
  sensitivity: number;
  seed: number;
  set: (patch: Partial<Omit<AppState, 'set'>>) => void;
}

export const useAppStore = create<AppState>((set) => ({
  stage: 'intro',
  inputMode: 'none',
  panelOpen: false,
  uiHidden: false,
  frozen: false,
  paused: false,
  quality: 'auto',
  gain: 1,
  sensitivity: 0.68,
  restraint: 0.62,
  negativeSpace: 0.4,
  metal: 0.58,
  blush: 0.48,
  charcoal: 0.54,
  porcelain: 0.62,
  earthSky: 0.55,
  pedalMemory: 0.72,
  mutation: 0.22,
  palette: 'fairytale',
  seed: 1937,
  set,
}));

export const selectSettings = (state: AppState): InstrumentSettings => ({
  restraint: state.restraint,
  negativeSpace: state.negativeSpace,
  metal: state.metal,
  blush: state.blush,
  charcoal: state.charcoal,
  porcelain: state.porcelain,
  earthSky: state.earthSky,
  pedalMemory: state.pedalMemory,
  mutation: state.mutation,
  palette: state.palette,
});
