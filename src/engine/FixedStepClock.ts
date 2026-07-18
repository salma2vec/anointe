export class FixedStepClock {
  private accumulator = 0;
  constructor(
    private readonly step = 1 / 60,
    private readonly maxCatchUp = 3,
  ) {}

  advance(delta: number, update: (step: number) => void): number {
    this.accumulator += Math.min(delta, 0.1);
    let count = 0;
    while (this.accumulator >= this.step && count < this.maxCatchUp) {
      update(this.step);
      this.accumulator -= this.step;
      count += 1;
    }
    if (count === this.maxCatchUp) this.accumulator = 0;
    return this.accumulator / this.step;
  }
}
