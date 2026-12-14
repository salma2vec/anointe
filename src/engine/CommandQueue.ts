export const enum VisualCommandKind {
  NoteOn = 0,
  NoteOff = 1,
  Pedal = 2,
  Onset = 3,
}

const COMMAND_KINDS: readonly VisualCommandKind[] = [
  VisualCommandKind.NoteOn,
  VisualCommandKind.NoteOff,
  VisualCommandKind.Pedal,
  VisualCommandKind.Onset,
];

export interface VisualCommand {
  kind: VisualCommandKind;
  timestamp: number;
  note: number;
  value: number;
  voice: number;
  /** Whether the source will send a matching NoteOff (keys and MIDI do). */
  hold: boolean;
}

/**
 * Single-producer single-consumer command ring on typed arrays. Input events
 * land here from any callback and are drained once per animation frame, so
 * the reflex path never allocates and never blocks.
 */
export class CommandQueue {
  private readonly kind: Uint8Array;
  private readonly timestamp: Float64Array;
  private readonly note: Uint8Array;
  private readonly value: Float32Array;
  private readonly voice: Uint8Array;
  private readonly hold: Uint8Array;
  private read = 0;
  private write = 0;

  constructor(private readonly capacity = 2048) {
    this.kind = new Uint8Array(capacity);
    this.timestamp = new Float64Array(capacity);
    this.note = new Uint8Array(capacity);
    this.value = new Float32Array(capacity);
    this.voice = new Uint8Array(capacity);
    this.hold = new Uint8Array(capacity);
  }

  enqueue(command: VisualCommand): void {
    const index = this.write % this.capacity;
    this.kind[index] = command.kind;
    this.timestamp[index] = command.timestamp;
    this.note[index] = command.note;
    this.value[index] = command.value;
    this.voice[index] = command.voice;
    this.hold[index] = command.hold ? 1 : 0;
    this.write += 1;
    if (this.write - this.read > this.capacity) this.read = this.write - this.capacity;
  }

  drain(consumer: (command: VisualCommand) => void): void {
    while (this.read < this.write) {
      const index = this.read % this.capacity;
      const kind = COMMAND_KINDS[this.kind[index]!];
      if (kind === undefined) throw new Error('Invalid visual command kind');
      consumer({
        kind,
        timestamp: this.timestamp[index]!,
        note: this.note[index]!,
        value: this.value[index]!,
        voice: this.voice[index]!,
        hold: this.hold[index] === 1,
      });
      this.read += 1;
    }
  }
}
