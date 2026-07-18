import type { MusicalState, SynestheticGesture } from './MusicalState';

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Blended, non-literal mappings: each material quality has multiple musical causes. */
export function mapSynestheticGesture(state: MusicalState): SynestheticGesture {
  const highness = state.trebleEnergy * 0.7 + state.spectralCentroid * 0.3;
  const grounded = state.bassEnergy * 0.72 + state.pedal * 0.28;
  const density = clamp(state.chordDensity / 8);

  return {
    pressure: clamp(state.amplitude * 0.58 + state.transient * 0.32 + grounded * 0.1),
    buoyancy: clamp(highness * 0.58 + state.harmonicity * 0.22 + (1 - density) * 0.2),
    warmth: clamp(state.middleEnergy * 0.55 + state.harmonicity * 0.18 + state.legato * 0.27),
    brittleness: clamp(state.transient * 0.4 + state.staccato * 0.38 + highness * 0.22),
    viscosity: clamp(state.pedal * 0.54 + state.legato * 0.31 + grounded * 0.15),
    luminosity: clamp(highness * 0.5 + state.harmonicity * 0.34 + (1 - state.roughness) * 0.16),
    porosity: clamp(state.spectralFlux * 0.42 + state.staccato * 0.3 + (1 - density) * 0.28),
    metallicity: clamp(highness * 0.46 + state.transient * 0.22 + state.roughness * 0.32),
    bodilyPresence: clamp(state.middleEnergy * 0.53 + density * 0.27 + state.legato * 0.2),
    verticalImpulse: clamp(highness * 0.62 + state.transient * 0.26 + state.phraseTension * 0.12),
    lateralSpread: clamp(state.middleEnergy * 0.43 + density * 0.32 + state.pedal * 0.25),
    curvature: clamp(state.legato * 0.52 + state.harmonicity * 0.25 + (1 - state.staccato) * 0.23),
    intimacy: clamp(state.middleEnergy * 0.38 + (1 - state.amplitude) * 0.28 + state.legato * 0.34),
  };
}
