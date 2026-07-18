export type RuntimeQuality = 'exhibition' | 'high' | 'balanced' | 'low';

export class QualityManager {
  private samples = new Float32Array(120);
  private index = 0;
  private slowFrames = 0;
  quality: RuntimeQuality = 'balanced';

  sample(frameMs: number): RuntimeQuality {
    this.samples[this.index++ % this.samples.length] = frameMs;
    this.slowFrames = frameMs > 19 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 45) {
      this.quality =
        this.quality === 'exhibition' ? 'high' : this.quality === 'high' ? 'balanced' : 'low';
      this.slowFrames = 0;
    }
    return this.quality;
  }

  get averageFrameMs(): number {
    let sum = 0;
    for (let i = 0; i < this.samples.length; i += 1) sum += this.samples[i]!;
    return sum / this.samples.length;
  }
}
