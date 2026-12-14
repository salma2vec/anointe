import { StreamingAnalyzer } from './analysis/StreamingAnalyzer';
import { FeatureRingBuffer, FEATURE_VERSION, FEATURE_COUNT } from './FeatureRingBuffer';
import { encodeFeatures } from './FeatureCodec';

class AnointeFeatureProcessor extends AudioWorkletProcessor {
  private readonly analyzer = new StreamingAnalyzer(sampleRate);
  private readonly features = new Float64Array(FEATURE_COUNT);
  private mono = new Float32Array(128);
  private ring: FeatureRingBuffer | null = null;
  private expectedSample: number | null = null;
  private epoch = 0;
  private invalidSamples = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<{ sab?: SharedArrayBuffer; version?: number }>) => {
      if (event.data.sab && event.data.version === FEATURE_VERSION) {
        try { this.ring = new FeatureRingBuffer(event.data.sab); }
        catch { this.port.postMessage({ type: 'error', message: 'Shared feature transport layout mismatch' }); }
      }
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    for (const output of outputs) {
      for (let channelIndex = 0; channelIndex < output.length; channelIndex += 1) {
        const source = inputs[0]?.[channelIndex] ?? inputs[0]?.[0], target = output[channelIndex]!;
        target.fill(0);
        if (source) for (let i = 0; i < Math.min(target.length, source.length); i += 1) target[i] = Number.isFinite(source[i]!) ? source[i]! : 0;
      }
    }
    const channels = inputs[0] ?? [];
    const length = channels[0]?.length ?? outputs[0]?.[0]?.length ?? 128;
    if (this.mono.length !== length) this.mono = new Float32Array(length);
    this.mono.fill(0);
    for (const channel of channels) for (let i = 0; i < Math.min(length, channel.length); i += 1) {
      const value = channel[i]!;
      if (Number.isFinite(value) && Math.abs(value) <= 1e6) this.mono[i] = this.mono[i]! + value / channels.length;
      else this.invalidSamples += 1;
    }
    if (this.expectedSample === null || currentFrame !== this.expectedSample) { this.analyzer.reset(currentFrame); this.epoch += 1; }
    this.expectedSample = currentFrame + length;
    this.analyzer.push(this.mono, (frame) => {
      encodeFeatures(frame, sampleRate, this.epoch, this.invalidSamples, this.features);
      if (this.ring) {
        this.ring.write(this.features);
        this.port.postMessage({ type: 'available', version: FEATURE_VERSION });
      } else this.port.postMessage({ type: 'frame', version: FEATURE_VERSION, frame: this.features });
    });
    return true;
  }
}
registerProcessor('anointe-features', AnointeFeatureProcessor);
