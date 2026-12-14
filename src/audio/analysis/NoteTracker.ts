import type { FrameClock } from './config';
import { frequencyToMidi, type PitchDecision } from './PitchDecision';
import type { OnsetResult } from './OnsetDetector';

export interface TrackedNote {
  id: number;
  note: number;
  frequency: number;
  confidence: number;
  startedAt: number;
}
export interface NoteEvent extends TrackedNote {
  kind: 'on' | 'off';
  eventTime: number;
  availableTime: number;
}
export interface NoteState { active: TrackedNote | null; events: NoteEvent[] }
interface Pending { note: number; frequency: number; confidence: number; since: number; count: number }

/** Bounded causal hysteresis, not offline optimal transcription. */
export class NoteTracker {
  private active: TrackedNote | null = null;
  private pending: Pending | null = null;
  private missing = 0;
  private missingSince = 0;
  private nextId = 1;
  private lastAvailable = -Infinity;

  constructor(private readonly attackFrames = 2, private readonly changeFrames = 3, private readonly releaseFrames = 4) {
    for (const count of [attackFrames, changeFrames, releaseFrames]) if (!Number.isInteger(count) || count < 1 || count > 32) throw new RangeError('Note confirmation counts must be in 1..32');
  }
  reset(): void { this.active = null; this.pending = null; this.missing = 0; this.nextId = 1; this.lastAvailable = -Infinity; }

  update(pitch: PitchDecision, onset: OnsetResult, clock: FrameClock): NoteState {
    if (!Number.isFinite(clock.centerTime) || !Number.isFinite(clock.availableTime) || clock.availableTime < clock.centerTime || clock.availableTime <= this.lastAvailable) throw new RangeError('Note frames require a monotone sample clock');
    if (!Number.isFinite(pitch.confidence) || pitch.confidence < 0 || pitch.confidence > 1 || (pitch.frequency !== null && (!Number.isFinite(pitch.frequency) || pitch.frequency <= 0))) throw new RangeError('Invalid pitch decision');
    if (onset.triggered && (onset.eventTime === null || !Number.isFinite(onset.eventTime) || onset.eventTime > clock.centerTime || onset.availableTime > clock.availableTime)) throw new RangeError('Onset event cannot be available in the future');
    this.lastAvailable = clock.availableTime;
    const events: NoteEvent[] = [];
    const close = (time: number) => {
      if (this.active) events.push({ ...this.active, kind: 'off', eventTime: Math.max(time, this.active.startedAt), availableTime: clock.availableTime });
      this.active = null;
    };
    const open = (pending: Pending) => {
      this.active = { id: this.nextId++, note: pending.note, frequency: pending.frequency, confidence: pending.confidence, startedAt: pending.since };
      events.push({ ...this.active, kind: 'on', eventTime: pending.since, availableTime: clock.availableTime });
      this.pending = null;
    };
    if (pitch.status !== 'pitched' || pitch.frequency === null || pitch.confidence < .6) {
      this.pending = null;
      if (this.missing === 0) this.missingSince = clock.centerTime;
      this.missing += 1;
      if (this.missing >= this.releaseFrames) close(this.missingSince);
    } else {
      this.missing = 0;
      const midi = frequencyToMidi(pitch.frequency), note = Math.round(midi);
      if (this.active && Math.abs(midi - this.active.note) <= .7) {
        this.pending = null;
        this.active.frequency = .7 * this.active.frequency + .3 * pitch.frequency;
        this.active.confidence = pitch.confidence;
        if (onset.triggered && onset.eventTime! - this.active.startedAt >= .1) {
          close(onset.eventTime!);
          open({ note, frequency: pitch.frequency, confidence: pitch.confidence, since: onset.eventTime!, count: 1 });
        }
      } else {
        if (this.pending?.note === note) {
          this.pending.count += 1;
          this.pending.frequency = pitch.frequency; this.pending.confidence = Math.min(this.pending.confidence, pitch.confidence);
        } else this.pending = { note, frequency: pitch.frequency, confidence: pitch.confidence, since: clock.centerTime, count: 1 };
        if (this.pending.count >= (this.active ? this.changeFrames : this.attackFrames)) {
          const pending = this.pending; close(pending.since); open(pending);
        }
      }
    }
    return { active: this.active ? { ...this.active } : null, events };
  }

  finish(endTime: number): NoteEvent[] {
    if (!Number.isFinite(endTime) || endTime < Math.max(0, this.lastAvailable)) throw new RangeError('End time precedes analyzed audio');
    const events: NoteEvent[] = this.active ? [{ ...this.active, kind: 'off', eventTime: Math.max(endTime, this.active.startedAt), availableTime: endTime }] : [];
    this.active = null; this.pending = null; this.missing = 0;
    return events;
  }
}
