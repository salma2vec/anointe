import { FEATURE_COUNT, FEATURE_VERSION, FeatureIndex, FeatureRingBuffer } from './FeatureRingBuffer';
import { decodeFeatures } from './FeatureCodec';
import type { AnalysisFrame } from './analysis/StreamingAnalyzer';
import workletUrl from './AudioWorkletProcessor.ts?worker&url';

export interface AudioFeatureFrame {
  time: number; rms: number; peak: number; centroid: number; flux: number;
  low: number; mid: number; high: number; onset: number; sharpness: number; zcr: number; pitch: number;
  analysis: AnalysisFrame; sampleRate: number; epoch: number; droppedFrames: number; invalidSamples: number;
  transport: 'shared' | 'message'; receivedAtMs: number; receivedAudioTime: number;
}
export interface AudioEngineOptions {
  transport?: 'auto' | 'message';
  onEnded?: () => void;
  onError?: (message: string) => void;
}

export class AudioEngine {
  private context?: AudioContext;
  private stream?: MediaStream;
  private worklet?: AudioWorkletNode;
  private source?: AudioNode;
  private playback?: AudioBufferSourceNode;
  private oscillator?: OscillatorNode;
  private monitor?: GainNode;
  private ring?: FeatureRingBuffer;
  private readonly latest = new Float64Array(FEATURE_COUNT);
  private callback?: (frame: AudioFeatureFrame) => void;
  private stopped = false;
  private started = false;
  private droppedFrames = 0;

  constructor(private readonly options: AudioEngineOptions = {}) {}
  private begin(callback: (frame: AudioFeatureFrame) => void): AudioContext {
    if (this.started || this.stopped) throw new Error('AudioEngine is single-use; create a new source session');
    this.started = true; this.callback = callback;
    const context = new AudioContext({ latencyHint: 'interactive' }); this.context = context;
    // Resume is requested while the initiating user gesture is still active.
    void context.resume().catch((error: unknown) => this.fail(error));
    return context;
  }
  private createWorklet(context: AudioContext, mono = false): AudioWorkletNode {
    this.worklet = new AudioWorkletNode(context, 'anointe-features', mono ? { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] } : undefined);
    this.worklet.onprocessorerror = () => this.fail(new Error('Audio analysis stopped; this source or sample rate could not be processed'));
    if (this.options.transport !== 'message' && crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined') {
      this.ring = new FeatureRingBuffer();
      this.worklet.port.postMessage({ sab: this.ring.buffer, version: FEATURE_VERSION });
    }
    this.attachTransport(); return this.worklet;
  }

  async startMicrophone(callback: (frame: AudioFeatureFrame) => void): Promise<void> {
    const context = this.begin(callback);
    try {
      await context.audioWorklet.addModule(workletUrl); if (this.stopped) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      if (this.stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
      this.stream = stream; this.source = context.createMediaStreamSource(stream);
      const worklet = this.createWorklet(context, true), mute = context.createGain(); mute.gain.value = 0;
      this.monitor = mute; this.source.connect(worklet).connect(mute).connect(context.destination);
      await context.resume();
    } catch (error) { if (!this.stopped) { this.stop(); throw error; } }
  }

  async openFile(file: File, callback: (frame: AudioFeatureFrame) => void): Promise<void> {
    const context = this.begin(callback);
    try {
      const bytes = await file.arrayBuffer(); if (this.stopped) return;
      const buffer = await context.decodeAudioData(bytes); if (this.stopped) return;
      await context.audioWorklet.addModule(workletUrl); if (this.stopped) return;
      const worklet = this.createWorklet(context), source = context.createBufferSource();
      this.source = source; this.playback = source; source.buffer = buffer;
      source.onended = () => { if (!this.stopped) { this.stop(); this.options.onEnded?.(); } };
      source.connect(worklet).connect(context.destination); source.start(); await context.resume();
    } catch (error) { if (!this.stopped) { this.stop(); throw error; } }
  }

  async startReference(frequency: number, callback: (frame: AudioFeatureFrame) => void): Promise<void> {
    if (!Number.isFinite(frequency) || frequency < 65 || frequency > 1200) throw new RangeError('Reference tone must be in 65..1200 Hz');
    const context = this.begin(callback);
    try {
      await context.audioWorklet.addModule(workletUrl); if (this.stopped) return;
      const worklet = this.createWorklet(context, true), oscillator = context.createOscillator(), level = context.createGain(), monitor = context.createGain();
      oscillator.frequency.value = frequency; oscillator.type = 'sine'; level.gain.value = .25; monitor.gain.value = 0;
      this.source = oscillator; this.oscillator = oscillator; this.monitor = monitor;
      oscillator.connect(level).connect(worklet).connect(monitor).connect(context.destination);
      oscillator.start(); await context.resume();
    } catch (error) { if (!this.stopped) { this.stop(); throw error; } }
  }
  setReferenceFrequency(frequency: number): void {
    if (!Number.isFinite(frequency) || frequency < 65 || frequency > 1200) throw new RangeError('Reference tone must be in 65..1200 Hz');
    if (!this.oscillator || !this.context || this.stopped) return;
    this.oscillator.frequency.setValueAtTime(frequency, this.context.currentTime);
  }
  setReferenceAudible(enabled: boolean): void {
    if (this.oscillator && this.monitor && this.context && !this.stopped) this.monitor.gain.setTargetAtTime(enabled ? .3 : 0, this.context.currentTime, .02);
  }
  stop(): void {
    if (this.stopped) return;
    this.stopped = true; this.callback = undefined;
    if (this.playback) { this.playback.onended = null; try { this.playback.stop(); } catch { /* An ended source may already be stopped. */ } }
    if (this.oscillator) { try { this.oscillator.stop(); } catch { /* Already stopped. */ } }
    this.stream?.getTracks().forEach((track) => track.stop());
    this.source?.disconnect(); this.worklet?.disconnect(); this.monitor?.disconnect();
    if (this.worklet) { this.worklet.port.onmessage = null; this.worklet.port.close(); }
    void this.context?.close().catch(() => undefined);
  }
  private fail(error: unknown): void {
    if (this.stopped) return;
    this.stop(); this.options.onError?.(error instanceof Error ? error.message : String(error));
  }
  private attachTransport(): void {
    if (!this.worklet) return;
    this.worklet.port.onmessage = (event: MessageEvent<{ type: string; version?: number; frame?: Float64Array; message?: string }>) => {
      if (this.stopped) return;
      if (event.data.type === 'error') { this.fail(new Error(event.data.message ?? 'Audio analysis failed')); return; }
      if (event.data.version !== FEATURE_VERSION) return;
      try {
        if (event.data.type === 'available' && this.ring) {
          for (let i = 0; i < 128; i += 1) {
            const result = this.ring.readNext(this.latest); this.droppedFrames += result.dropped;
            if (!result.read) break; this.emit();
          }
        } else if (event.data.type === 'frame' && event.data.frame?.length === FEATURE_COUNT) { this.latest.set(event.data.frame); this.emit(); }
      } catch (error) { this.fail(error); }
    };
  }
  private emit(): void {
    const decoded = decodeFeatures(this.latest);
    this.callback?.({ ...decoded, droppedFrames: this.droppedFrames, transport: this.ring ? 'shared' : 'message', receivedAtMs: performance.now(), receivedAudioTime: this.context?.currentTime ?? decoded.analysis.clock.availableTime,
      time: this.latest[FeatureIndex.Time]!, rms: this.latest[FeatureIndex.Rms]!, peak: this.latest[FeatureIndex.Peak]!, centroid: this.latest[FeatureIndex.Centroid]!, flux: this.latest[FeatureIndex.Flux]!, low: this.latest[FeatureIndex.Low]!, mid: this.latest[FeatureIndex.Mid]!, high: this.latest[FeatureIndex.High]!, onset: this.latest[FeatureIndex.Onset]!, sharpness: this.latest[FeatureIndex.Sharpness]!, zcr: this.latest[FeatureIndex.Zcr]!, pitch: this.latest[FeatureIndex.Pitch]!,
    });
  }
}
