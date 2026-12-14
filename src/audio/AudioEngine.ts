import { FEATURE_COUNT, FEATURE_VERSION, FeatureIndex, FeatureRingBuffer } from './FeatureRingBuffer';
import { decodeFeatures } from './FeatureCodec';
import type { AnalysisFrame } from './analysis/StreamingAnalyzer';
import workletUrl from './AudioWorkletProcessor.ts?worker&url';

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
  analysis: AnalysisFrame;
  sampleRate: number;
  epoch: number;
  droppedFrames: number;
  invalidSamples: number;
}

export class AudioEngine {
  private context?: AudioContext;
  private stream?: MediaStream;
  private worklet?: AudioWorkletNode;
  private ring?: FeatureRingBuffer;
  private readonly latest = new Float64Array(FEATURE_COUNT);
  private callback?: (frame: AudioFeatureFrame) => void;
  private stopped = false;
  private droppedFrames = 0;

  async startMicrophone(callback: (frame: AudioFeatureFrame) => void): Promise<void> {
    this.callback = callback;
    this.context = new AudioContext({ latencyHint: 'interactive' });
    await this.context.audioWorklet.addModule(workletUrl);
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
      this.worklet.port.postMessage({ sab: this.ring.buffer, version: FEATURE_VERSION });
    }
    this.attachTransport();
    const mute = this.context.createGain();
    mute.gain.value = 0;
    source.connect(this.worklet).connect(mute).connect(this.context.destination);
    await this.context.resume();
  }
  async openFile(file: File, callback: (frame: AudioFeatureFrame) => void): Promise<void> {
    this.callback = callback;
    this.context = new AudioContext({ latencyHint: 'interactive' });
    const buffer = await this.context.decodeAudioData(await file.arrayBuffer());
    await this.context.audioWorklet.addModule(workletUrl);
    this.worklet = new AudioWorkletNode(this.context, 'anointe-features');
    this.attachTransport();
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
  private attachTransport(): void {
    if (!this.worklet) return;
    this.worklet.port.onmessage = (event: MessageEvent<{ type: string; version?: number; frame?: Float64Array }>) => {
      if (this.stopped || event.data.version !== FEATURE_VERSION) return;
      if (event.data.type === 'available' && this.ring) {
        for (let i = 0; i < 128; i += 1) {
          const result = this.ring.readNext(this.latest);
          this.droppedFrames += result.dropped;
          if (!result.read) break;
          this.emit();
        }
      } else if (event.data.type === 'frame' && event.data.frame?.length === FEATURE_COUNT) {
        this.latest.set(event.data.frame); this.emit();
      }
    };
  }
  private emit(): void {
    const decoded = decodeFeatures(this.latest);
    this.callback?.({
      ...decoded,
      droppedFrames: this.droppedFrames,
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
