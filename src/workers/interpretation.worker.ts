import { VoiceSeparator } from '../music/VoiceSeparator';
import type { ActiveNote } from '../music/MusicalState';

const separator = new VoiceSeparator();
const active: ActiveNote[] = [];
self.onmessage = (
  event: MessageEvent<{
    type: 'note';
    note: number;
    velocity: number;
    timestamp: number;
    channel: number;
  }>,
) => {
  if (event.data.type === 'note') {
    const note: ActiveNote = {
      note: event.data.note,
      velocity: event.data.velocity,
      startedAt: event.data.timestamp,
      channel: event.data.channel,
    };
    active.push(note);
    if (active.length > 16) active.shift();
    const voice = separator.classify(note, active);
    self.postMessage({ type: 'classification', timestamp: event.data.timestamp, voice });
  }
};
