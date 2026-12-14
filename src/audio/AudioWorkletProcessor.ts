const FEATURE_COUNT = 12;
const WINDOW = 1024;

class AnointeFeatureProcessor extends AudioWorkletProcessor {
  private readonly window = new Float32Array(WINDOW);
  private readonly features = new Float32Array(FEATURE_COUNT);
  private write = 0;
  private previousRms = 0;
  private lowState = 0;
  private midState = 0;
  private noiseFloor = 0.002;
  private frames = 0;
  private sabValues: Float32Array | null = null;
  private sabSequences: Int32Array | null = null;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<{ sab?: SharedArrayBuffer }>) => {
      if (event.data.sab) {
        this.sabSequences = new Int32Array(event.data.sab, 0, 2);
        this.sabValues = new Float32Array(event.data.sab, 8);
      }
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    // The file path must remain audible. The microphone path mutes downstream.
    for (const output of outputs) {
      for (let channelIndex = 0; channelIndex < output.length; channelIndex += 1) {
        const source = inputs[0]?.[channelIndex] ?? inputs[0]?.[0];
        const target = output[channelIndex]!;
        target.fill(0);
        if (source) target.set(source.subarray(0, target.length));
      }
    }
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    let sum = 0,
      peak = 0,
      zcr = 0,
      low = 0,
      mid = 0,
      high = 0,
      previous = 0;
    for (let i = 0; i < channel.length; i += 1) {
      const sample = channel[i]!;
      this.window[this.write++ % WINDOW] = sample;
      const absolute = Math.abs(sample);
      sum += sample * sample;
      if (absolute > peak) peak = absolute;
      if (sample >= 0 !== previous >= 0) zcr += 1;
      this.lowState += (sample - this.lowState) * 0.04;
      this.midState += (sample - this.midState) * 0.18;
      low += Math.abs(this.lowState);
      mid += Math.abs(this.midState - this.lowState);
      high += Math.abs(sample - this.midState);
      previous = sample;
    }
    const rms = Math.sqrt(sum / channel.length);
    if (rms < this.noiseFloor * 2) this.noiseFloor = this.noiseFloor * 0.995 + rms * 0.005;
    const flux = Math.max(0, rms - this.previousRms);
    const onset = Math.max(0, Math.min(1, (flux - this.noiseFloor * 0.5) * 32));
    this.previousRms = rms;
    this.features[0] = currentTime;
    this.features[1] = rms;
    this.features[2] = peak;
    this.features[3] = Math.min(1, (zcr / channel.length) * 4);
    this.features[4] = Math.min(1, flux * 20);
    this.features[5] = Math.min(1, (low / channel.length) * 4.2);
    this.features[6] = Math.min(1, (mid / channel.length) * 3.2);
    this.features[7] = Math.min(1, (high / channel.length) * 2.4);
    this.features[8] = onset;
    this.features[9] = Math.min(1, (peak / (rms + 0.0001)) * 0.2);
    this.features[10] = zcr / channel.length;
    this.features[11] = Math.min(1, ((zcr / channel.length) * sampleRate * 0.5) / 2000);
    this.frames += 1;
    if (this.frames % 2 === 0) this.publish();
    return true;
  }

  private publish(): void {
    if (this.sabValues && this.sabSequences) {
      const sequence = Atomics.add(this.sabSequences, 0, 1);
      const slot = sequence % 128;
      this.sabValues.set(this.features, slot * FEATURE_COUNT);
      Atomics.store(this.sabSequences, 1, sequence + 1);
      // Wake the consumer immediately. The feature payload remains in the shared ring.
      this.port.postMessage(0);
    } else {
      this.port.postMessage(this.features);
    }
  }
}
registerProcessor('anointe-features', AnointeFeatureProcessor);
