/** Iterative radix-2 complex FFT, with reusable workspace and zero-padded linear correlation. */
export class RealSpectrum {
  readonly real: Float64Array;
  readonly imaginary: Float64Array;
  private readonly reversed: Uint32Array;
  private readonly cosine: Float64Array;
  private readonly sine: Float64Array;

  constructor(readonly size: number) {
    if (!Number.isInteger(size) || size < 2 || size > 16384 || (size & (size - 1)) !== 0) throw new RangeError('FFT size must be a power of two in 2..16384');
    this.real = new Float64Array(size);
    this.imaginary = new Float64Array(size);
    this.reversed = new Uint32Array(size);
    this.cosine = new Float64Array(size / 2);
    this.sine = new Float64Array(size / 2);
    const bits = Math.log2(size);
    for (let i = 0; i < size; i += 1) {
      let value = i, reverse = 0;
      for (let j = 0; j < bits; j += 1) { reverse = (reverse << 1) | (value & 1); value >>>= 1; }
      this.reversed[i] = reverse;
    }
    for (let i = 0; i < size / 2; i += 1) {
      this.cosine[i] = Math.cos(2 * Math.PI * i / size);
      this.sine[i] = Math.sin(2 * Math.PI * i / size);
    }
  }

  transform(inverse = false): void {
    const { size, real, imaginary } = this;
    for (let i = 0; i < size; i += 1) {
      const j = this.reversed[i]!;
      if (j > i) {
        [real[i], real[j]] = [real[j]!, real[i]!];
        [imaginary[i], imaginary[j]] = [imaginary[j]!, imaginary[i]!];
      }
    }
    for (let length = 2; length <= size; length *= 2) {
      const half = length / 2, stride = size / length;
      for (let base = 0; base < size; base += length) {
        for (let offset = 0; offset < half; offset += 1) {
          const a = base + offset, b = a + half;
          const cosine = this.cosine[offset * stride]!, sine = this.sine[offset * stride]! * (inverse ? 1 : -1);
          const re = real[b]! * cosine - imaginary[b]! * sine;
          const im = real[b]! * sine + imaginary[b]! * cosine;
          real[b] = real[a]! - re; imaginary[b] = imaginary[a]! - im;
          real[a] = real[a]! + re; imaginary[a] = imaginary[a]! + im;
        }
      }
    }
    if (inverse) for (let i = 0; i < size; i += 1) { real[i] = real[i]! / size; imaginary[i] = imaginary[i]! / size; }
  }
}
