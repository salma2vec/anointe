export type SceneKind = 'clean' | 'noise10db' | 'missing-fundamental' | 'weak-fundamental' | 'dropout' | 'silence' | 'noise' | 'clipped' | 'pitch-step' | 'chirp' | 'out-of-range';
export interface SceneSpec { id: string; sampleRate: number; frequency: number; kind: SceneKind; seed: number }
export interface SyntheticScene {
  spec: SceneSpec;
  samples: Float32Array;
  truthFrequency: Float64Array;
  onsetSamples: number[];
  durationSeconds: number;
}

export function seededUniform(seed: number): () => number {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seed must be a uint32');
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return (state + .5) / 4294967296; };
}

export function generateScene(spec: SceneSpec): SyntheticScene {
  const kinds: readonly string[] = ['clean', 'noise10db', 'missing-fundamental', 'weak-fundamental', 'dropout', 'silence', 'noise', 'clipped', 'pitch-step', 'chirp', 'out-of-range'];
  if (!spec.id || spec.id.length > 120 || !kinds.includes(spec.kind) || !Number.isInteger(spec.sampleRate) || spec.sampleRate < 8000 || spec.sampleRate > 96000 || !Number.isFinite(spec.frequency) || spec.frequency < 30 || spec.frequency > spec.sampleRate / 4) throw new RangeError('Invalid synthetic scene');
  const uniform = seededUniform(spec.seed), durationSeconds = 1.2, size = Math.round(spec.sampleRate * durationSeconds);
  const samples = new Float32Array(size), truthFrequency = new Float64Array(size), onsetSamples: number[] = [];
  let phase = 0, previouslyActive = false;
  for (let i = 0; i < size; i += 1) {
    const time = i / spec.sampleRate;
    const active = time >= .1 && time < 1 && spec.kind !== 'silence' && spec.kind !== 'noise' && !(spec.kind === 'dropout' && time >= .45 && time < .55);
    let frequency = spec.kind === 'out-of-range' ? 1800 : spec.frequency;
    if (spec.kind === 'pitch-step' && time >= .55) frequency *= 1.5;
    if (spec.kind === 'chirp') frequency *= 2 ** ((time - .1) / .9 * .5);
    phase += 2 * Math.PI * frequency / spec.sampleRate;
    let value = 0;
    if (active) {
      truthFrequency[i] = frequency;
      if (!previouslyActive || (spec.kind === 'pitch-step' && i === Math.round(.55 * spec.sampleRate))) onsetSamples.push(i);
      const attack = Math.min(1, (time - (spec.kind === 'dropout' && time >= .55 ? .55 : .1)) / .005);
      const release = Math.min(1, (1 - time) / .005);
      const envelope = Math.max(0, Math.min(attack, release));
      if (spec.kind === 'missing-fundamental') value = .3 * Math.sin(2 * phase) + .2 * Math.sin(3 * phase);
      else if (spec.kind === 'weak-fundamental') value = .1 * Math.sin(phase) + .4 * Math.sin(2 * phase);
      else if (spec.kind === 'clipped') value = Math.max(-1, Math.min(1, 1.4 * Math.sin(phase)));
      else value = .3 * Math.sin(phase);
      value *= envelope;
    }
    if (spec.kind === 'noise10db' || spec.kind === 'noise') {
      const gaussian = Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
      value += gaussian * (spec.kind === 'noise10db' ? .3 / Math.sqrt(20) : .15);
    }
    samples[i] = value; previouslyActive = active;
  }
  return { spec: { ...spec }, samples, truthFrequency, onsetSamples, durationSeconds };
}

export function panelSpecs(): SceneSpec[] {
  const specs: SceneSpec[] = [];
  for (const sampleRate of [16000, 44100, 48000]) {
    for (const frequency of [110, 220, 440]) for (const kind of ['clean', 'noise10db', 'missing-fundamental', 'weak-fundamental', 'dropout'] as const) {
      specs.push({ id: `${sampleRate}-${frequency}-${kind}`, sampleRate, frequency, kind, seed: 20261215 + specs.length * 17 });
    }
    for (const kind of ['silence', 'noise', 'clipped', 'pitch-step', 'chirp', 'out-of-range'] as const) specs.push({ id: `${sampleRate}-220-${kind}`, sampleRate, frequency: 220, kind, seed: 20261215 + specs.length * 17 });
  }
  return specs;
}
