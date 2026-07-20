import * as THREE from 'three';
import { CommandQueue, VisualCommandKind, type VisualCommand } from './CommandQueue';
import { FixedStepClock } from './FixedStepClock';
import { QualityManager, type RuntimeQuality } from './QualityManager';
import { LivingFormPool, type LivingForm } from '../morphology/LivingFormPool';
import { PingPongTargets } from '../field/PingPongTargets';
import { DISSONANCE, formTint, PALETTES, type InkPalette } from '../materials/palette';
import { createInitialMusicalState } from '../music/MusicalState';
import { mapSynestheticGesture } from '../music/SynestheticMapper';
import type { InstrumentSettings } from '../ui/store';
import {
  arcFragmentShader,
  arcVertexShader,
  compositeFragmentShader,
  formFragmentShader,
  formVertexShader,
  fullscreenVertexShader,
  trailSimFragmentShader,
} from '../rendering/shaders/materialField';

export interface EngineStats {
  fps: number;
  latencyMs: number;
  forms: number;
}

const MAX_FORMS = 128;
const MAX_ARCS = 48;

/** Field-to-world mapping: pitch spans X, bands span Y, voices sit in depth —
 * earth close and heavy, sky far and small. */
const WORLD_X = 2.6;
const WORLD_Y = 1.6;
const VOICE_DEPTH: readonly number[] = [0.4, 0, -0.55];

const QUALITY_PROFILE: Record<RuntimeQuality, { dpr: number; trail: number }> = {
  exhibition: { dpr: 2, trail: 0.75 },
  high: { dpr: 1.75, trail: 0.6 },
  balanced: { dpr: 1.5, trail: 0.5 },
  low: { dpr: 1, trail: 0.35 },
};

const DEFAULT_SETTINGS: InstrumentSettings = {
  restraint: 0.62,
  negativeSpace: 0.4,
  metal: 0.58,
  blush: 0.48,
  charcoal: 0.54,
  porcelain: 0.62,
  earthSky: 0.55,
  pedalMemory: 0.72,
  mutation: 0.22,
  palette: 'fairytale',
};

/**
 * The material field renderer. Three passes on WebGL2:
 * trail feedback (ping-pong, half resolution) → instanced note forms and
 * chord ligatures deposited into the trail → composite to screen with the
 * crisp forms drawn on top. Every uniform is driven by the music: velocity,
 * hold, chords, run direction, pedal, and silence all reach the GPU.
 */
export class RealtimeEngine {
  readonly commands = new CommandQueue();
  readonly quality = new QualityManager();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.Camera();
  /** The listener's eye: a perspective camera the music itself steers. */
  private readonly viewCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
  private readonly clock = new FixedStepClock();
  private readonly pool = new LivingFormPool(MAX_FORMS);
  private readonly trail: PingPongTargets;

  private readonly simScene = new THREE.Scene();
  private readonly depositScene = new THREE.Scene();
  private readonly screenScene = new THREE.Scene();
  private readonly simMaterial: THREE.ShaderMaterial;
  private readonly compositeMaterial: THREE.ShaderMaterial;
  private readonly formTrailMaterial: THREE.ShaderMaterial;
  private readonly formScreenMaterial: THREE.ShaderMaterial;
  private readonly arcTrailMaterial: THREE.ShaderMaterial;
  private readonly arcScreenMaterial: THREE.ShaderMaterial;
  private readonly formGeometry: THREE.InstancedBufferGeometry;
  private readonly arcGeometry: THREE.InstancedBufferGeometry;

  private readonly formCenter = new Float32Array(MAX_FORMS * 3);
  private readonly formRadius = new Float32Array(MAX_FORMS);
  private readonly formAge = new Float32Array(MAX_FORMS);
  private readonly formTint = new Float32Array(MAX_FORMS * 3);
  private readonly formTint2 = new Float32Array(MAX_FORMS * 3);
  private readonly formState = new Float32Array(MAX_FORMS * 4);
  private readonly formMisc = new Float32Array(MAX_FORMS * 4);
  private readonly arcStart = new Float32Array(MAX_ARCS * 3);
  private readonly arcEnd = new Float32Array(MAX_ARCS * 3);
  private readonly arcData = new Float32Array(MAX_ARCS * 4);
  private readonly heldScratch: LivingForm[] = [];

  private readonly audioTarget = new THREE.Vector4();
  private readonly audioFast = new THREE.Vector4();
  private readonly audioExpressive = new THREE.Vector4();
  private readonly musical = createInitialMusicalState();

  private settings: InstrumentSettings = { ...DEFAULT_SETTINGS };
  private palette: InkPalette = PALETTES.fairytale;
  private qualityOverride: RuntimeQuality | null = null;
  private appliedQuality: RuntimeQuality | null = null;
  private animationFrame = 0;
  private lastTime = performance.now();
  private pedal = 0;
  private silence = 0;
  private lastStrikeAt = performance.now();
  private gapEma = 0.6;
  private holdEma = 0.25;
  private clearDamp = 1;
  private seedOffset = 0;
  private frozen = false;
  private paused = false;
  private disposed = false;
  private fpsEma = 60;
  private latencyEma = 0;
  private latencyCallback?: (latency: number) => void;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Where the register weight sits, -1 earth to 1 sky — tilts the camera. */
  private registerLean = 0;
  private camYaw = 0;
  private camPitch = 0.05;
  private camDolly = 5.7;
  private camRoll = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!context) throw new Error('ANOINTE requires WebGL2.');
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.trail = new PingPongTargets(2, 2, THREE.HalfFloatType);

    const quad = new THREE.PlaneGeometry(2, 2);
    this.simMaterial = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: trailSimFragmentShader,
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPrev: { value: null },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uDelta: { value: 1 / 60 },
        uDecay: { value: 0.94 },
        uWind: { value: new THREE.Vector2() },
        uFlow: { value: 0.02 },
        uRise: { value: 0 },
        uTime: { value: 0 },
      },
    });
    const simMesh = new THREE.Mesh(quad, this.simMaterial);
    simMesh.frustumCulled = false;
    this.simScene.add(simMesh);

    this.compositeMaterial = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: compositeFragmentShader,
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTrail: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uAudio: { value: this.audioExpressive },
        uSilence: { value: 0 },
        uRestraint: { value: this.settings.restraint },
        uMetal: { value: this.settings.metal },
        uBlush: { value: this.settings.blush },
        uCharcoal: { value: this.settings.charcoal },
        uPorcelain: { value: this.settings.porcelain },
        uGesture: { value: new THREE.Vector4(0.4, 0.4, 0.2, 0.4) },
        uVignette: { value: 0.42 },
        uCamDrift: { value: new THREE.Vector2() },
        uHazeA: { value: new THREE.Color(0.045, 0.028, 0.02) },
        uHazeB: { value: new THREE.Color(0.02, 0.03, 0.024) },
        uHazeC: { value: new THREE.Color(0.03, 0.03, 0.026) },
      },
    });
    const compositeMesh = new THREE.Mesh(quad, this.compositeMaterial);
    compositeMesh.frustumCulled = false;
    compositeMesh.renderOrder = 0;
    this.screenScene.add(compositeMesh);

    this.formGeometry = this.createFormGeometry(quad);
    this.arcGeometry = this.createArcGeometry(quad);
    const formUniforms = () => ({
      uFormScale: { value: 1.8 },
      uTime: { value: 0 },
      uMetal: { value: this.settings.metal },
      uMutation: { value: this.settings.mutation },
      uPedal: { value: 0 },
      uGain: { value: 1 },
      uHighlight: { value: new THREE.Color(0.84, 0.83, 0.78) },
    });
    const arcUniforms = () => ({
      uWidth: { value: 0.028 },
      uTime: { value: 0 },
      uGain: { value: 1 },
      uInkA: { value: new THREE.Color(0.84, 0.83, 0.78) },
      uInkB: { value: new THREE.Color(0.79, 0.47, 0.33) },
    });
    const additive = {
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    } as const;
    this.formTrailMaterial = new THREE.ShaderMaterial({
      ...additive,
      vertexShader: formVertexShader,
      fragmentShader: formFragmentShader,
      uniforms: formUniforms(),
    });
    this.formScreenMaterial = new THREE.ShaderMaterial({
      ...additive,
      vertexShader: formVertexShader,
      fragmentShader: formFragmentShader,
      uniforms: formUniforms(),
    });
    this.arcTrailMaterial = new THREE.ShaderMaterial({
      ...additive,
      vertexShader: arcVertexShader,
      fragmentShader: arcFragmentShader,
      uniforms: arcUniforms(),
    });
    this.arcScreenMaterial = new THREE.ShaderMaterial({
      ...additive,
      vertexShader: arcVertexShader,
      fragmentShader: arcFragmentShader,
      uniforms: arcUniforms(),
    });
    this.formTrailMaterial.uniforms.uGain!.value = 0.42;
    this.arcTrailMaterial.uniforms.uGain!.value = 0.3;

    const formTrailMesh = new THREE.Mesh(this.formGeometry, this.formTrailMaterial);
    const arcTrailMesh = new THREE.Mesh(this.arcGeometry, this.arcTrailMaterial);
    const formScreenMesh = new THREE.Mesh(this.formGeometry, this.formScreenMaterial);
    const arcScreenMesh = new THREE.Mesh(this.arcGeometry, this.arcScreenMaterial);
    for (const mesh of [formTrailMesh, arcTrailMesh, formScreenMesh, arcScreenMesh]) {
      mesh.frustumCulled = false;
    }
    arcScreenMesh.renderOrder = 1;
    formScreenMesh.renderOrder = 2;
    this.depositScene.add(formTrailMesh, arcTrailMesh);
    this.screenScene.add(formScreenMesh, arcScreenMesh);

    this.applyQuality('balanced');
    this.resize();
    this.updateCamera(0, 1 / 60);
    window.addEventListener('resize', this.resize);
    this.loop(this.lastTime);
  }

  impulse(
    note: number,
    velocity: number,
    voice: 0 | 1 | 2,
    timestamp = performance.now(),
    hold = true,
  ): void {
    if (this.frozen || this.paused) return;
    this.commands.enqueue({
      kind: VisualCommandKind.NoteOn,
      timestamp,
      note,
      value: velocity,
      voice,
      hold,
    });
  }
  release(note: number, timestamp = performance.now()): void {
    this.commands.enqueue({
      kind: VisualCommandKind.NoteOff,
      timestamp,
      note,
      value: 0,
      voice: 0,
      hold: false,
    });
  }
  /** Release every held note — the answer to a lost keyup. */
  releaseAll(): void {
    // Apply anything still queued first, so a strike enqueued microseconds
    // before a blur cannot land after the wipe and bloom unattended.
    this.commands.drain(this.consume);
    this.pool.releaseAll();
  }
  setPedal(value: number, timestamp = performance.now()): void {
    this.commands.enqueue({
      kind: VisualCommandKind.Pedal,
      timestamp,
      note: 0,
      value,
      voice: 0,
      hold: false,
    });
  }
  updateAudio(low: number, mid: number, high: number, amplitude: number): void {
    this.audioTarget.set(low, mid, high, amplitude);
  }
  setSettings(settings: InstrumentSettings): void {
    this.settings = settings;
    this.palette = PALETTES[settings.palette] ?? PALETTES.fairytale;
  }
  setQuality(level: RuntimeQuality | 'auto'): void {
    this.qualityOverride = level === 'auto' ? null : level;
  }
  /** The deterministic seed phases every noise field, so a seed is a place. */
  setSeed(seed: number): void {
    this.seedOffset = (seed % 1000) * 0.37;
  }
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }
  setPaused(paused: boolean): void {
    this.paused = paused;
  }
  onLatency(callback: (latency: number) => void): void {
    this.latencyCallback = callback;
  }
  get stats(): EngineStats {
    return { fps: this.fpsEma, latencyMs: this.latencyEma, forms: this.pool.forms.length };
  }
  clear(): void {
    this.pool.clear();
    this.clearDamp = 0.55;
  }
  capture(type: 'image/png' | 'image/webp' = 'image/png'): string {
    this.renderFrame(performance.now(), 0);
    return this.canvas.toDataURL(type, 1);
  }
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener('resize', this.resize);
    this.trail.dispose();
    this.formGeometry.dispose();
    this.arcGeometry.dispose();
    for (const material of [
      this.simMaterial,
      this.compositeMaterial,
      this.formTrailMaterial,
      this.formScreenMaterial,
      this.arcTrailMaterial,
      this.arcScreenMaterial,
    ]) {
      material.dispose();
    }
    this.renderer.dispose();
  }

  private createFormGeometry(quad: THREE.PlaneGeometry): THREE.InstancedBufferGeometry {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    const add = (name: string, array: Float32Array, size: number) => {
      const attribute = new THREE.InstancedBufferAttribute(array, size);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
    };
    add('aCenter', this.formCenter, 3);
    add('aRadius', this.formRadius, 1);
    add('aAge', this.formAge, 1);
    add('aTint', this.formTint, 3);
    add('aTint2', this.formTint2, 3);
    add('aState', this.formState, 4);
    add('aMisc', this.formMisc, 4);
    geometry.instanceCount = 0;
    return geometry;
  }
  private createArcGeometry(quad: THREE.PlaneGeometry): THREE.InstancedBufferGeometry {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    const add = (name: string, array: Float32Array, size: number) => {
      const attribute = new THREE.InstancedBufferAttribute(array, size);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
    };
    add('aStart', this.arcStart, 3);
    add('aEnd', this.arcEnd, 3);
    add('aArc', this.arcData, 4);
    geometry.instanceCount = 0;
    return geometry;
  }

  private readonly consume = (command: VisualCommand): void => {
    if (command.kind === VisualCommandKind.NoteOn || command.kind === VisualCommandKind.Onset) {
      this.pool.strike(
        command.note,
        command.value,
        Math.min(2, command.voice) as 0 | 1 | 2,
        command.hold,
      );
      const gap = Math.min(2, Math.max(0, (command.timestamp - this.lastStrikeAt) / 1000));
      this.gapEma += (gap - this.gapEma) * 0.25;
      this.lastStrikeAt = command.timestamp;
      this.silence = 0;
      const latency = Math.max(0, performance.now() - command.timestamp);
      this.latencyEma += (latency - this.latencyEma) * 0.2;
      this.latencyCallback?.(latency);
    } else if (command.kind === VisualCommandKind.NoteOff) {
      for (const form of this.pool.forms) {
        if (form.note === command.note && form.held) {
          this.holdEma += (Math.min(3, form.sinceStrike) - this.holdEma) * 0.3;
        }
      }
      this.pool.release(command.note);
    } else if (command.kind === VisualCommandKind.Pedal) {
      this.pedal = command.value;
    }
  };

  private readonly resize = (): void => {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    // Re-read devicePixelRatio: dragging the window between displays changes
    // it without a quality-tier change.
    const profileDpr = QUALITY_PROFILE[this.appliedQuality ?? 'balanced'].dpr;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, profileDpr));
    this.renderer.setSize(width, height, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.compositeMaterial.uniforms.uResolution!.value.set(size.x, size.y);
    const profile = QUALITY_PROFILE[this.appliedQuality ?? 'balanced'];
    const trailWidth = Math.max(2, Math.round(size.x * profile.trail));
    const trailHeight = Math.max(2, Math.round(size.y * profile.trail));
    this.trail.resize(trailWidth, trailHeight);
    this.simMaterial.uniforms.uTexel!.value.set(1 / trailWidth, 1 / trailHeight);
    this.viewCamera.aspect = width / height;
    this.viewCamera.updateProjectionMatrix();
  };

  private applyQuality(quality: RuntimeQuality): void {
    if (this.appliedQuality === quality) return;
    this.appliedQuality = quality;
    const profile = QUALITY_PROFILE[quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, profile.dpr));
    this.resize();
  }

  private readonly loop = (now: number): void => {
    if (this.disposed) return;
    this.animationFrame = requestAnimationFrame(this.loop);
    const frameStart = performance.now();
    const delta = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.renderFrame(now, delta);
    this.quality.sample(performance.now() - frameStart);
    this.applyQuality(this.qualityOverride ?? this.quality.quality);
  };

  private renderFrame(now: number, delta: number): void {
    const halted = this.frozen || this.paused;
    // Always drain: impulse() refuses NoteOns while halted, so during a hold
    // this only applies NoteOffs and pedal state. Skipping the drain would let
    // the ring overflow on a long freeze and silently evict NoteOffs, leaving
    // notes held forever after release.
    this.commands.drain(this.consume);
    if (!halted) {
      this.clock.advance(delta, (step) =>
        this.pool.update(step, this.pedal, this.settings.pedalMemory),
      );
      this.silence = Math.min(1, this.silence + delta * 0.09);
      this.clearDamp = Math.min(1, this.clearDamp + delta * 0.8);
    }
    this.smoothAudio(delta);
    if (!halted) {
      // A held field keeps its exact tableau: attributes and camera stay put.
      this.updateMusicalGesture();
      this.updateCamera(now / 1000, delta);
      this.packForms(now);
      this.packArcs();
    }
    this.pushUniforms(now, delta);

    if (!halted && delta > 0) {
      this.simMaterial.uniforms.uPrev!.value = this.trail.read.texture;
      this.renderer.setRenderTarget(this.trail.write);
      this.renderer.render(this.simScene, this.camera);
      const auto = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.render(this.depositScene, this.viewCamera);
      this.renderer.autoClear = auto;
      this.trail.swap();
    }
    this.compositeMaterial.uniforms.uTrail!.value = this.trail.read.texture;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.screenScene, this.viewCamera);
    if (delta > 0) this.fpsEma += (1 / Math.max(delta, 1e-3) - this.fpsEma) * 0.05;
  }

  /**
   * The music steers the eye: melodic runs pan, register weight tilts, note
   * density leans in, and an idle breath keeps the frame alive in silence.
   * Everything is smoothed hard so the motion reads as drift, never as jitter.
   */
  private updateCamera(t: number, delta: number): void {
    const idle = this.reducedMotion ? 0 : 1;
    const respond = this.reducedMotion ? 0.35 : 1;
    const targetYaw = this.pool.runDirection * 0.16 * respond + Math.sin(t * 0.11) * 0.035 * idle;
    const targetPitch =
      0.05 + this.registerLean * 0.09 * respond + Math.cos(t * 0.083) * 0.022 * idle;
    const targetDolly = 5.7 - this.pool.pulse * 0.85 * respond + Math.sin(t * 0.067) * 0.14 * idle;
    const targetRoll = this.pool.runDirection * 0.045 * respond;
    const ease = 1 - Math.exp(-delta * 1.3);
    this.camYaw += (targetYaw - this.camYaw) * ease;
    this.camPitch += (targetPitch - this.camPitch) * ease;
    this.camDolly += (targetDolly - this.camDolly) * ease;
    this.camRoll += (targetRoll - this.camRoll) * ease;
    this.viewCamera.position
      .set(
        Math.sin(this.camYaw) * Math.cos(this.camPitch),
        Math.sin(this.camPitch),
        Math.cos(this.camYaw) * Math.cos(this.camPitch),
      )
      .multiplyScalar(this.camDolly);
    this.viewCamera.lookAt(0, 0, 0);
    this.viewCamera.rotateZ(this.camRoll);
  }

  private smoothAudio(delta: number): void {
    const fastAttack = 1 - Math.exp(-delta * 28);
    const fastRelease = 1 - Math.exp(-delta * 5.5);
    const slowAttack = 1 - Math.exp(-delta * 4.2);
    const slowRelease = 1 - Math.exp(-delta * 1.15);
    for (let channel = 0; channel < 4; channel += 1) {
      const target = this.audioTarget.getComponent(channel);
      const fast = this.audioFast.getComponent(channel);
      const slow = this.audioExpressive.getComponent(channel);
      this.audioFast.setComponent(
        channel,
        fast + (target - fast) * (target > fast ? fastAttack : fastRelease),
      );
      this.audioExpressive.setComponent(
        channel,
        slow + (target - slow) * (target > slow ? slowAttack : slowRelease),
      );
    }
  }

  /** Feed the musical state and translate it into the shader gesture. */
  private updateMusicalGesture(): void {
    const held = this.collectHeld();
    let bass = this.audioExpressive.x;
    let middle = this.audioExpressive.y;
    let treble = this.audioExpressive.z;
    let dissonanceSum = 0;
    for (let i = 0; i < held.length; i += 1) {
      const form = held[i]!;
      if (form.voice === 0) bass = Math.max(bass, form.presence);
      else if (form.voice === 1) middle = Math.max(middle, form.presence);
      else treble = Math.max(treble, form.presence);
      if (i > 0) {
        const interval = Math.abs(form.note - held[i - 1]!.note) % 12;
        dissonanceSum += DISSONANCE[interval] ?? 0.5;
      }
    }
    const roughness = held.length > 1 ? dissonanceSum / (held.length - 1) : 0;
    const musical = this.musical;
    musical.bassEnergy = bass;
    musical.middleEnergy = middle;
    musical.trebleEnergy = treble;
    musical.amplitude = Math.max(this.audioExpressive.w, this.pool.pulse);
    musical.transient =
      Math.max(0, this.audioFast.w - this.audioExpressive.w) + this.pool.pulse * 0.4;
    musical.spectralCentroid = treble;
    musical.spectralFlux = Math.max(0, this.audioFast.w - this.audioExpressive.w);
    musical.harmonicity = held.length > 1 ? 1 - roughness : 0.5;
    musical.roughness = roughness;
    musical.chordDensity = held.length;
    musical.pedal = this.pedal;
    musical.legato = Math.max(0, Math.min(1, (this.holdEma / Math.max(this.gapEma, 0.08)) * 0.5));
    musical.staccato = Math.max(0, Math.min(1, 1 - this.holdEma * 2.4));
    musical.phraseTension = this.pool.pulse;
    musical.silenceDuration = this.silence;
    const gesture = mapSynestheticGesture(musical);
    (this.compositeMaterial.uniforms.uGesture!.value as THREE.Vector4).set(
      gesture.warmth,
      gesture.luminosity,
      gesture.brittleness,
      gesture.viscosity,
    );
    this.registerLean += (Math.max(-1, Math.min(1, treble - bass)) - this.registerLean) * 0.05;
  }

  private collectHeld(): LivingForm[] {
    this.heldScratch.length = 0;
    for (const form of this.pool.forms) {
      if (form.held) this.heldScratch.push(form);
    }
    this.heldScratch.sort((a, b) => a.note - b.note);
    return this.heldScratch;
  }

  private packForms(now: number): void {
    const yOffset = (this.settings.earthSky - 0.5) * 0.3;
    const forms = this.pool.forms;
    const count = Math.min(forms.length, MAX_FORMS);
    for (let i = 0; i < count; i += 1) {
      const form = forms[i]!;
      const drift = Math.sin(now * 0.0001 + form.seed * 40) * 0.012;
      this.formCenter[i * 3] = form.x * WORLD_X;
      this.formCenter[i * 3 + 1] =
        (form.y + yOffset + drift + form.release * 0.02 * (form.voice === 0 ? -1 : 1)) * WORLD_Y;
      this.formCenter[i * 3 + 2] = (VOICE_DEPTH[form.voice] ?? 0) + (form.seed - 0.5) * 0.35;
      this.formRadius[i] = form.radius;
      this.formAge[i] = Math.min(form.sinceStrike, 12);
      // The marble partner is the note's fifth — two related colors per blot.
      const tint = formTint(this.palette, form.voice, form.pitchClass);
      const partner = formTint(this.palette, form.voice, (form.pitchClass + 7) % 12);
      this.formTint[i * 3] = tint[0];
      this.formTint[i * 3 + 1] = tint[1];
      this.formTint[i * 3 + 2] = tint[2];
      this.formTint2[i * 3] = partner[0];
      this.formTint2[i * 3 + 1] = partner[1];
      this.formTint2[i * 3 + 2] = partner[2];
      this.formState[i * 4] = form.energy;
      this.formState[i * 4 + 1] = Math.min(1, form.sustain / 1.4);
      this.formState[i * 4 + 2] = Math.min(6, form.release);
      this.formState[i * 4 + 3] = form.presence;
      this.formMisc[i * 4] = form.seed;
      // Each pitch class leans its blot along a characteristic axis.
      this.formMisc[i * 4 + 1] = form.pitchClass * (Math.PI / 6) + form.seed * 0.8;
      this.formMisc[i * 4 + 2] = form.tension;
      this.formMisc[i * 4 + 3] = form.held ? 1 : 0;
    }
    this.formGeometry.instanceCount = count;
    const geometry = this.formGeometry;
    (geometry.getAttribute('aCenter') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geometry.getAttribute('aRadius') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geometry.getAttribute('aAge') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geometry.getAttribute('aTint') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geometry.getAttribute('aTint2') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geometry.getAttribute('aState') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geometry.getAttribute('aMisc') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }

  private packArcs(): void {
    const held = this.heldScratch;
    const yOffset = (this.settings.earthSky - 0.5) * 0.3;
    let count = 0;
    for (let i = 1; i < held.length && count < MAX_ARCS; i += 1) {
      const a = held[i - 1]!;
      const b = held[i]!;
      const interval = Math.abs(b.note - a.note);
      this.arcStart[count * 3] = a.x * WORLD_X;
      this.arcStart[count * 3 + 1] = (a.y + yOffset) * WORLD_Y;
      this.arcStart[count * 3 + 2] = (VOICE_DEPTH[a.voice] ?? 0) + (a.seed - 0.5) * 0.35;
      this.arcEnd[count * 3] = b.x * WORLD_X;
      this.arcEnd[count * 3 + 1] = (b.y + yOffset) * WORLD_Y;
      this.arcEnd[count * 3 + 2] = (VOICE_DEPTH[b.voice] ?? 0) + (b.seed - 0.5) * 0.35;
      const strength =
        Math.min(a.presence, b.presence) * (0.4 + Math.min(a.sustain, b.sustain) * 0.55);
      this.arcData[count * 4] = strength;
      this.arcData[count * 4 + 1] = DISSONANCE[interval % 12] ?? 0.5;
      this.arcData[count * 4 + 2] = (a.seed + b.seed) % 1;
      this.arcData[count * 4 + 3] = (0.045 + (Math.min(interval, 24) / 24) * 0.09) * 1.7;
      count += 1;
    }
    this.arcGeometry.instanceCount = count;
    (this.arcGeometry.getAttribute('aStart') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.arcGeometry.getAttribute('aEnd') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.arcGeometry.getAttribute('aArc') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }

  private pushUniforms(now: number, delta: number): void {
    const seconds = now / 1000 + this.seedOffset;
    const settings = this.settings;
    const pedalHold = this.pedal * settings.pedalMemory;
    // Water holds the ink: pigment swirls stay legible well past four
    // seconds, and the pedal stretches the memory further still.
    let decayBase = 0.988 + pedalHold * 0.008 - this.silence * 0.02;
    decayBase *= this.clearDamp;
    this.simMaterial.uniforms.uDecay!.value = Math.pow(
      Math.max(0.5, Math.min(0.996, decayBase)),
      Math.max(delta, 1e-3) * 60,
    );
    this.simMaterial.uniforms.uDelta!.value = Math.max(delta, 1e-3);
    this.simMaterial.uniforms.uTime!.value = seconds;
    const gestureViscosity = (this.compositeMaterial.uniforms.uGesture!.value as THREE.Vector4).w;
    this.simMaterial.uniforms.uFlow!.value = 0.008 + (1 - gestureViscosity) * 0.014;
    this.simMaterial.uniforms.uRise!.value = (settings.earthSky - 0.5) * 0.024;
    (this.simMaterial.uniforms.uWind!.value as THREE.Vector2).set(
      this.pool.runDirection * (0.003 + this.pool.pulse * 0.02),
      this.pool.pulse * 0.003,
    );

    this.compositeMaterial.uniforms.uTime!.value = seconds;
    this.compositeMaterial.uniforms.uSilence!.value = Math.max(0, this.silence - 0.35) * 1.4;
    this.compositeMaterial.uniforms.uRestraint!.value = settings.restraint;
    this.compositeMaterial.uniforms.uMetal!.value = settings.metal;
    this.compositeMaterial.uniforms.uBlush!.value = settings.blush;
    this.compositeMaterial.uniforms.uCharcoal!.value = settings.charcoal;
    this.compositeMaterial.uniforms.uPorcelain!.value = settings.porcelain;
    this.compositeMaterial.uniforms.uVignette!.value = 0.62 - settings.negativeSpace * 0.55;
    (this.compositeMaterial.uniforms.uCamDrift!.value as THREE.Vector2).set(
      this.camYaw,
      this.camPitch - 0.05,
    );

    const formScale =
      (1.3 - Math.max(0, Math.min(1, (settings.negativeSpace - 0.2) / 0.4)) * 0.52) * 1.9;
    // Deposits are per-frame additive: compensate for refresh rate so a 120Hz
    // display does not burn pigment twice as fast as a 60Hz one.
    const depositScale = Math.max(0.25, Math.min(2, delta * 60));
    const trailGain = 0.12 * (1 - settings.restraint * 0.45) * depositScale;
    this.formTrailMaterial.uniforms.uGain!.value = trailGain;
    this.arcTrailMaterial.uniforms.uGain!.value = trailGain * 0.7;
    this.formScreenMaterial.uniforms.uGain!.value = 0.5;
    this.arcScreenMaterial.uniforms.uGain!.value = 0.9;
    const palette = this.palette;
    for (const material of [this.formTrailMaterial, this.formScreenMaterial]) {
      material.uniforms.uTime!.value = seconds;
      material.uniforms.uMetal!.value = settings.metal;
      material.uniforms.uMutation!.value = settings.mutation;
      material.uniforms.uPedal!.value = this.pedal * settings.pedalMemory;
      material.uniforms.uFormScale!.value = formScale;
      (material.uniforms.uHighlight!.value as THREE.Color).setRGB(...palette.highlight);
    }
    for (const material of [this.arcTrailMaterial, this.arcScreenMaterial]) {
      material.uniforms.uTime!.value = seconds;
      (material.uniforms.uInkA!.value as THREE.Color).setRGB(...palette.highlight);
      (material.uniforms.uInkB!.value as THREE.Color).setRGB(...palette.tension);
    }
    (this.compositeMaterial.uniforms.uHazeA!.value as THREE.Color).setRGB(...palette.haze[0]);
    (this.compositeMaterial.uniforms.uHazeB!.value as THREE.Color).setRGB(...palette.haze[1]);
    (this.compositeMaterial.uniforms.uHazeC!.value as THREE.Color).setRGB(...palette.haze[2]);
  }
}
