import type { ActiveNote, VisualVoice } from './MusicalState';

export class VoiceSeparator {
  private lastMelodyNote = 72;

  classify(note: ActiveNote, activeNotes: readonly ActiveNote[]): VisualVoice {
    if (note.note < 48) return 'earth-accompaniment';
    if (note.note > 84 && note.velocity < 0.72) return 'ornament';
    const top = activeNotes.reduce(
      (highest, candidate) => Math.max(highest, candidate.note),
      note.note,
    );
    const continuity = Math.abs(note.note - this.lastMelodyNote) <= 7;
    if (note.note >= 65 && (note.note >= top || continuity)) {
      this.lastMelodyNote = note.note;
      return 'sky-melody';
    }
    return 'human-harmony';
  }
}
