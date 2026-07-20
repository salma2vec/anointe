/**
 * The living score. Every sounded note owns one form whose geometry is the
 * note itself: horizontal position is pitch, size is velocity, petal count is
 * pitch class, bloom is how long the key stays held, and decay is what the
 * pedal permits. Re-striking a pitch deepens its existing lineage instead of
 * scattering duplicates, so repeated notes read as strengthening matter.
 *
 * The pool is allocation-stable: forms are recycled in place once the
 * population reaches capacity (the faintest unheld form yields), so a long
 * performance never grows the heap.
 */
export type Voice = 0 | 1 | 2;

export interface LivingForm {
  id: number;
  note: number;
  pitchClass: number;
  voice: Voice;
  /** Field position: x is the pitch axis (-1..1), y the voice band. */
  x: number;
  y: number;
  /** Radius target in field units, set by velocity and deepened by re-strikes. */
  radius: number;
  velocity: number;
  /** Seconds since the lineage first sounded. */
  age: number;
  /** Seconds since the most recent strike. */
  sinceStrike: number;
  /** Bloom accumulated while the key is held (0..~1.4). */
  sustain: number;
  /** Seconds since the key was released; 0 while held. */
  release: number;
  held: boolean;
  /** Strike excitement — the attack flash. Decays quickly. */
  energy: number;
  /** What the pedal lets the form remember. */
  memory: number;
  strikes: number;
  /** Interval tension against the previous note in the same voice (0..1). */
  tension: number;
  /** Overall visibility, computed each update — the shader's life signal. */
  presence: number;
  seed: number;
}

const PITCH_LOW = 21;
const PITCH_RANGE = 87;
const VOICE_BANDS: readonly number[] = [-0.46, -0.02, 0.4];

export const pitchToX = (note: number): number => {
  const clamped = Math.max(PITCH_LOW, Math.min(PITCH_LOW + PITCH_RANGE, note));
  return (((clamped - PITCH_LOW) / PITCH_RANGE) * 2 - 1) * 0.86;
};

const hash = (value: number): number => {
  const s = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class LivingFormPool {
  readonly forms: LivingForm[] = [];
  /** Melodic run direction, -1 falling to 1 rising. Drives the trail wind. */
  runDirection = 0;
  /** Recent strike density (0..1). Fast passages push this toward 1. */
  pulse = 0;
  private nextId = 1;
  private previousNote: [number, number, number] = [48, 62, 79];

  constructor(readonly capacity = 128) {}

  strike(note: number, velocity: number, voice: Voice, hold = true): LivingForm {
    const clampedVelocity = Math.max(0.05, Math.min(1, velocity));
    this.pulse = Math.min(1, this.pulse + 0.16 + clampedVelocity * 0.1);
    const previous = this.previousNote[voice] ?? note;
    const interval = note - previous;
    if (interval !== 0) {
      this.runDirection += (Math.sign(interval) - this.runDirection) * 0.34;
    }
    this.previousNote[voice] = note;
    const tension = Math.min(1, Math.abs(interval % 12) / 11 + clampedVelocity * 0.15);

    const existing = this.forms.find((form) => form.note === note && form.presence > 0.02);
    if (existing) {
      existing.energy = 1;
      existing.velocity = clampedVelocity;
      existing.radius = Math.min(
        0.26,
        Math.max(existing.radius, 0.07 + clampedVelocity * 0.12) + existing.strikes * 0.004,
      );
      existing.strikes += 1;
      existing.held = hold;
      existing.release = 0;
      existing.sinceStrike = 0;
      existing.sustain = Math.max(existing.sustain, hold ? 0.2 : 0.34 + clampedVelocity * 0.3);
      existing.tension = tension;
      existing.presence = 1;
      return existing;
    }

    const form = this.createForm(note, clampedVelocity, voice, hold, tension);
    if (this.forms.length < this.capacity) {
      this.forms.push(form);
      return form;
    }
    let weakest = 0;
    let weakestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this.forms.length; i += 1) {
      const candidate = this.forms[i]!;
      const score = (candidate.held ? 10 : 0) + candidate.presence + candidate.memory;
      if (score < weakestScore) {
        weakestScore = score;
        weakest = i;
      }
    }
    this.forms[weakest] = form;
    return form;
  }

  release(note: number): void {
    for (const form of this.forms) {
      if (form.note === note && form.held) {
        form.held = false;
        form.release = 0;
      }
    }
  }

  /** Safety valve: lost keyups (blur, focus change) must not hold notes forever. */
  releaseAll(): void {
    for (const form of this.forms) {
      if (form.held) {
        form.held = false;
        form.release = 0;
      }
    }
  }

  /** Gentle clear — matter recedes without wiping the canvas to nothing. */
  clear(): void {
    for (const form of this.forms) {
      form.energy *= 0.15;
      form.sustain *= 0.25;
      form.memory *= 0.1;
      if (!form.held) form.release += 1.5;
    }
  }

  /**
   * Advance every lineage. `pedal` (0..1) slows decay; `pedalMemory` scales
   * how generously the pedal is honored.
   */
  update(delta: number, pedal: number, pedalMemory = 0.72): void {
    // Every drop stays on the water for a full seven seconds: the fade is a
    // plateau (near-full presence early) that only rolls off toward the end.
    // The pedal stretches the plateau further still.
    const lifetime = 7 + pedal * pedalMemory * 5;
    for (let i = this.forms.length - 1; i >= 0; i -= 1) {
      const form = this.forms[i]!;
      form.age += delta;
      form.sinceStrike += delta;
      form.energy *= Math.exp(-delta * 2.2);
      if (form.held) {
        form.sustain = Math.min(1.4, form.sustain + delta * (0.62 - form.sustain * 0.3));
        form.memory = Math.min(1, form.memory + delta * pedal * 0.4);
      } else {
        form.release += delta;
        form.sustain *= Math.exp(-delta * 0.18);
        form.memory = Math.max(form.memory * Math.exp(-delta * 0.07), pedal * pedalMemory * 0.6);
      }
      const releaseFade = form.held ? 1 : Math.exp(-Math.pow(form.release / lifetime, 2) * 2.2);
      form.presence = Math.min(
        1,
        (form.energy * 1.15 + form.sustain * 0.85 + form.memory * 0.7) * releaseFade,
      );
      if (!form.held && form.presence < 0.012) {
        const last = this.forms.length - 1;
        this.forms[i] = this.forms[last]!;
        this.forms.pop();
      }
    }
    this.pulse *= Math.exp(-delta * 0.85);
    this.runDirection *= Math.exp(-delta * 0.4);
  }

  /** Currently sounding notes, sorted by pitch — the chord under the hands. */
  heldForms(): LivingForm[] {
    return this.forms.filter((form) => form.held).sort((a, b) => a.note - b.note);
  }

  private createForm(
    note: number,
    velocity: number,
    voice: Voice,
    hold: boolean,
    tension: number,
  ): LivingForm {
    const pitchClass = ((note % 12) + 12) % 12;
    const seed = hash(note * 3.7 + voice * 91.3);
    const band = VOICE_BANDS[voice] ?? 0;
    return {
      id: this.nextId++,
      note,
      pitchClass,
      voice,
      x: pitchToX(note) + (seed - 0.5) * 0.03,
      y: band + (hash(seed * 57.1) - 0.5) * 0.22,
      radius: 0.07 + velocity * 0.12,
      velocity,
      age: 0,
      sinceStrike: 0,
      sustain: hold ? 0.16 : 0.34 + velocity * 0.3,
      release: 0,
      held: hold,
      energy: 1,
      memory: 0.08,
      strikes: 1,
      tension,
      presence: 1,
      seed,
    };
  }
}
