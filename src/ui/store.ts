import { create } from 'zustand';

export type InputMode = 'none' | 'microphone' | 'midi' | 'audio' | 'silent';
export type QualityLevel = 'exhibition' | 'high' | 'balanced' | 'low';

interface AppState {
  stage: 'intro' | 'input' | 'live';
  inputMode: InputMode;
  panelOpen: boolean;
  uiHidden: boolean;
  frozen: boolean;
  paused: boolean;
  recording: boolean;
  quality: QualityLevel;
  gain: number;
  sensitivity: number;
  restraint: number;
  negativeSpace: number;
  metal: number;
  blush: number;
  charcoal: number;
  porcelain: number;
  marineMath: number;
  earthSky: number;
  pedalMemory: number;
  mutation: number;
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
  recording: false,
  quality: 'balanced',
  gain: 1,
  sensitivity: 0.68,
  restraint: 0.68,
  negativeSpace: 0.43,
  metal: 0.58,
  blush: 0.42,
  charcoal: 0.54,
  porcelain: 0.62,
  marineMath: 0.42,
  earthSky: 0.58,
  pedalMemory: 0.72,
  mutation: 0.18,
  seed: 1937,
  set,
}));
