export interface ActiveNote {
  note: number;
  velocity: number;
  startedAt: number;
  channel: number;
}

export type MusicalMode = 'major' | 'minor' | 'modal' | 'ambiguous';

export interface MusicalState {
  audioTime: number;
  activeNotes: ActiveNote[];
  pitchClasses: Uint8Array;
  bassEnergy: number;
  middleEnergy: number;
  trebleEnergy: number;
  amplitude: number;
  transient: number;
  spectralCentroid: number;
  spectralFlux: number;
  harmonicity: number;
  roughness: number;
  chordDensity: number;
  pedal: number;
  legato: number;
  staccato: number;
  tempo: number | null;
  tonalCenter: number | null;
  mode: MusicalMode;
  phraseTension: number;
  phraseBoundary: number;
  silenceDuration: number;
}

export interface SynestheticGesture {
  pressure: number;
  buoyancy: number;
  warmth: number;
  brittleness: number;
  viscosity: number;
  luminosity: number;
  porosity: number;
  metallicity: number;
  bodilyPresence: number;
  verticalImpulse: number;
  lateralSpread: number;
  curvature: number;
  intimacy: number;
}

export type VisualVoice =
  'earth-accompaniment' | 'human-harmony' | 'sky-melody' | 'ornament' | 'pedal-memory';

export const createInitialMusicalState = (): MusicalState => ({
  audioTime: 0,
  activeNotes: [],
  pitchClasses: new Uint8Array(12),
  bassEnergy: 0,
  middleEnergy: 0,
  trebleEnergy: 0,
  amplitude: 0,
  transient: 0,
  spectralCentroid: 0,
  spectralFlux: 0,
  harmonicity: 0,
  roughness: 0,
  chordDensity: 0,
  pedal: 0,
  legato: 0,
  staccato: 0,
  tempo: null,
  tonalCenter: null,
  mode: 'ambiguous',
  phraseTension: 0,
  phraseBoundary: 0,
  silenceDuration: 0,
});
