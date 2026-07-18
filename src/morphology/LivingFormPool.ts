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
    const related = this.forms.find((form) => form.note === note && form.lifecycle !== 'relic');
    if (related) {
      related.energy = Math.min(1, related.energy + velocity * 0.34);
      related.growth = Math.min(1, related.growth + 0.09);
      related.memory = Math.min(1, related.memory + 0.12);
      return related;
    }
    const nearby = this.forms.find(
      (form) => Math.abs(form.note - note) <= 3 && form.force === force,
    );
    if (nearby && this.forms.length > 8) {
      nearby.energy = Math.min(1, nearby.energy + velocity * 0.22);
      nearby.note = note;
      return nearby;
    }
    if (this.forms.length >= 60) {
      const relic = this.forms.reduce((oldest, form) =>
        form.energy < oldest.energy ? form : oldest,
      );
      Object.assign(relic, this.create(note, velocity, force, relic.id));
      return relic;
    }
    const form = this.create(note, velocity, force, this.nextId++);
    this.forms.push(form);
    return form;
  }

  update(delta: number, pedal: number): void {
    for (const form of this.forms) {
      form.age += delta;
      form.growth += (1 - form.growth) * delta * 0.22;
      form.energy *= Math.pow(0.975 + pedal * 0.02, delta * 60);
      form.memory = Math.max(form.memory, pedal * 0.6);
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
    const pitch = (note - 21) / 87;
    const x = -0.66 + pitch * 1.18 + Math.sin(note * 2.13) * 0.08;
    const y =
      force === 0 ? -0.57 + pitch * 0.13 : force === 1 ? -0.16 + pitch * 0.22 : 0.05 + pitch * 0.42;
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
      x,
      y,
      direction: ((note % 12) - 5.5) * 0.055,
      scale: 0.1 + velocity * 0.16,
      age: 0,
      energy: velocity,
      tension: (note % 12) / 11,
      memory: 0.12,
      growth: 0,
      note,
    };
  }
}
