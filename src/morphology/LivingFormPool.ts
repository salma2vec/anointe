export type MorphologyFamily = 'stem' | 'radiolaria' | 'membrane' | 'shell' | 'monolith' | 'diatom';
export type Lifecycle = 'seed' | 'emerging' | 'mature' | 'receding' | 'relic';

export interface LivingForm {
  id: number;
  lineageId: number;
  family: MorphologyFamily;
  lifecycle: Lifecycle;
  force: 0 | 1 | 2;
  x: number;
  y: number;
  direction: number;
  scale: number;
  age: number;
  energy: number;
  tension: number;
  memory: number;
  growth: number;
  note: number;
}

export class LivingFormPool {
  readonly forms: LivingForm[] = [];
  private nextId = 1;

  strike(note: number, velocity: number, force: 0 | 1 | 2): LivingForm {
    // Each register tends one enduring body. Notes alter its metabolism instead of
    // leaving a new object behind, keeping the piece legible through dense passages.
    const related = this.forms.find((form) => form.force === force);
    if (related) {
      const interval = Math.abs(note - related.note);
      related.energy = Math.min(1, related.energy + velocity * 0.18);
      related.growth = Math.min(1, related.growth + 0.018 + velocity * 0.012);
      related.memory = Math.min(1, related.memory + 0.035);
      related.tension += (((interval % 12) / 11) * 0.72 + velocity * 0.28 - related.tension) * 0.22;
      related.direction += (((note - related.note) / 24) * 0.18 - related.direction) * 0.12;
      related.note = note;
      return related;
    }
    const form = this.create(note, velocity, force, this.nextId++);
    this.forms.push(form);
    return form;
  }

  update(delta: number, pedal: number): void {
    for (const form of this.forms) {
      form.age += delta;
      form.growth += (1 - form.growth) * delta * 0.075;
      form.energy *= Math.pow(0.992 + pedal * 0.006, delta * 60);
      form.memory = Math.max(form.memory, pedal * 0.6);
      form.tension += (0.34 - form.tension) * delta * 0.12;
      form.lifecycle =
        form.age < 0.15
          ? 'seed'
          : form.age < 2.5
            ? 'emerging'
            : form.energy > 0.18
              ? 'mature'
              : form.memory > 0.3
                ? 'relic'
                : 'receding';
    }
  }

  private create(note: number, velocity: number, force: 0 | 1 | 2, id: number): LivingForm {
    const pitch = Math.max(0, Math.min(1, (note - 21) / 87));
    const anchors = [
      [-0.34, -0.3],
      [0.02, -0.02],
      [0.32, 0.22],
    ] as const;
    const anchor = anchors[force];
    const families: MorphologyFamily[][] = [
      ['monolith', 'shell'],
      ['membrane', 'shell'],
      ['stem', 'radiolaria', 'diatom'],
    ];
    const familyList = families[force] ?? families[1]!;
    return {
      id,
      lineageId: id,
      family: familyList[note % familyList.length]!,
      lifecycle: 'seed',
      force,
      x: anchor[0] + (pitch - 0.5) * 0.12,
      y: anchor[1] + (pitch - 0.5) * 0.1,
      direction: ((note % 12) - 5.5) * 0.055,
      scale: 0.2 + velocity * 0.1,
      age: 0,
      energy: velocity,
      tension: (note % 12) / 11,
      memory: 0.12,
      growth: 0,
      note,
    };
  }
}
