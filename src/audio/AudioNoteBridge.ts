import type { AudioFeatureFrame } from './AudioEngine';

/** Reconcile held visual notes with the complete analyzed state after loss or source reset. */
export class AudioNoteBridge {
  private held: { id: number; note: number } | null = null;
  private epoch: number | null = null;
  private dropped = 0;
  constructor(private readonly strike: (note: number, velocity: number, time: number, held: boolean) => void, private readonly release: (note: number) => void) {}
  clear(): void { if (this.held) this.release(this.held.note); this.held = null; this.epoch = null; this.dropped = 0; }
  consume(frame: Pick<AudioFeatureFrame, 'analysis' | 'epoch' | 'droppedFrames' | 'rms'>, now: number, gain: number): void {
    if (!Number.isFinite(gain) || gain <= 0) { this.clear(); return; }
    if (this.epoch !== frame.epoch || frame.droppedFrames !== this.dropped) this.clear();
    this.epoch = frame.epoch; this.dropped = frame.droppedFrames;
    const velocity = Math.max(.05, Math.min(1, frame.rms * Math.max(0, gain) * 4));
    for (const event of frame.analysis.notes.events) {
      if (event.kind === 'off' && event.id === this.held?.id) { this.release(this.held.note); this.held = null; }
      if (event.kind === 'on' && event.id !== this.held?.id) {
        if (this.held) this.release(this.held.note);
        this.strike(event.note, velocity, now, true); this.held = { id: event.id, note: event.note };
      }
    }
    const active = frame.analysis.notes.active;
    if (this.held && active?.id !== this.held.id) { this.release(this.held.note); this.held = null; }
    if (active && !this.held) { this.strike(active.note, velocity, now, true); this.held = { id: active.id, note: active.note }; }
  }
}
