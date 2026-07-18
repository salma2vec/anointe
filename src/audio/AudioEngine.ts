import { FEATURE_COUNT, FeatureIndex, FeatureRingBuffer } from './FeatureRingBuffer';

export interface AudioFeatureFrame {
  time: number;
  rms: number;
  peak: number;
  centroid: number;
  flux: number;
  low: number;
  mid: number;
  high: number;
  onset: number;
  sharpness: number;
  zcr: number;
  pitch: number;
}

export class AudioEngine {
  private context?: AudioContext;
  private stream?: MediaStream;
  private worklet?: AudioWorkletNode;
  private ring?: FeatureRingBuffer;
  private readonly latest = new Float32Array(FEATURE_COUNT);
  private callback?: (frame: AudioFeatureFrame) => void;
  private stopped = false;

  async startMicrophone(callback: (frame: AudioFeatureFrame) => void): Promise<void> {
    this.callback = callback;
    this.context = new AudioContext({ latencyHint: 'interactive' });
    await this.context.audioWorklet.addModule(
      new URL('./AudioWorkletProcessor.ts', import.meta.url),
    );
    if (this.stopped) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });
    if (this.stopped) {
      this.stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const source = this.context.createMediaStreamSource(this.stream);
    this.worklet = new AudioWorkletNode(this.context, 'anointe-features', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    if (crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined') {
      this.ring = new FeatureRingBuffer();
      this.worklet.port.postMessage({ sab: this.ring.buffer });
    }
    this.worklet.port.onmessage = (event: MessageEvent<Float32Array | number>) => {
      if (typeof event.data === 'number') {
        if (!this.ring?.readLatest(this.latest)) return;
      } else {
        this.latest.set(event.data);
      }
      this.emit();
    };
    const mute = this.context.createGain();
    mute.gain.value = 0;
    source.connect(this.worklet).connect(mute).connect(this.context.destination);
    await this.context.resume();
  }
  async openFile(file: File, callback: (frame: AudioFeatureFrame) => void): Promise<void> {
    this.callback = callback;
    this.context = new AudioContext({ latencyHint: 'interactive' });
    const buffer = await this.context.decodeAudioData(await file.arrayBuffer());
    await this.context.audioWorklet.addModule(
      new URL('./AudioWorkletProcessor.ts', import.meta.url),
    );
    this.worklet = new AudioWorkletNode(this.context, 'anointe-features');
    this.worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
      this.latest.set(event.data);
      this.emit();
    };
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.worklet).connect(this.context.destination);
    source.start();
    await this.context.resume();
  }
  stop(): void {
    this.stopped = true;
    this.stream?.getTracks().forEach((track) => track.stop());
    void this.context?.close();
  }
  private emit(): void {
    this.callback?.({
      time: this.latest[FeatureIndex.Time]!,
      rms: this.latest[FeatureIndex.Rms]!,
      peak: this.latest[FeatureIndex.Peak]!,
      centroid: this.latest[FeatureIndex.Centroid]!,
      flux: this.latest[FeatureIndex.Flux]!,
      low: this.latest[FeatureIndex.Low]!,
      mid: this.latest[FeatureIndex.Mid]!,
      high: this.latest[FeatureIndex.High]!,
      onset: this.latest[FeatureIndex.Onset]!,
      sharpness: this.latest[FeatureIndex.Sharpness]!,
      zcr: this.latest[FeatureIndex.Zcr]!,
      pitch: this.latest[FeatureIndex.Pitch]!,
    });
  }
}
