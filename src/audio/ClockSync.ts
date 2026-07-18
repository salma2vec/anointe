export class ClockSync {
  private offset = 0;
  calibrate(context: AudioContext): void {
    this.offset = performance.now() / 1000 - context.currentTime;
  }
  toPerformanceTime(audioTime: number): number {
    return (audioTime + this.offset) * 1000;
  }
}
