export interface MidiNoteEvent {
  note: number;
  velocity: number;
  channel: number;
  timestamp: number;
}

export class MidiEngine {
  private access?: MIDIAccess;
  async connect(
    onNote: (event: MidiNoteEvent) => void,
    onPedal: (value: number, timestamp: number) => void,
  ): Promise<string[]> {
    if (!navigator.requestMIDIAccess) throw new Error('Web MIDI is not available in this browser.');
    this.access = await navigator.requestMIDIAccess();
    const bind = () => {
      for (const input of this.access!.inputs.values())
        input.onmidimessage = (message) => {
          const data = message.data;
          if (!data) return;
          const status = data[0]!,
            command = status & 0xf0,
            channel = status & 0x0f,
            note = data[1] ?? 0,
            value = data[2] ?? 0,
            timestamp = performance.now();
          if (command === 0x90 && value > 0)
            onNote({ note, velocity: value / 127, channel, timestamp });
          if (command === 0xb0 && note === 64) onPedal(value / 127, timestamp);
        };
    };
    bind();
    this.access.onstatechange = bind;
    return [...this.access.inputs.values()].map((input) => input.name ?? 'MIDI input');
  }
}
