import * as THREE from 'three';
import { CommandQueue, VisualCommandKind, type VisualCommand } from './CommandQueue';
import { FixedStepClock } from './FixedStepClock';
import { QualityManager } from './QualityManager';
import { LivingFormPool } from '../morphology/LivingFormPool';
import { fragmentShader, vertexShader } from '../rendering/shaders/materialField';

export interface EngineSettings {
  restraint: number;
  metal: number;
  blush: number;
  charcoal: number;
  porcelain: number;
}

export class RealtimeEngine {
  readonly commands = new CommandQueue();
  readonly quality = new QualityManager();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly clock = new FixedStepClock();
  private readonly pool = new LivingFormPool();
  private readonly formData: THREE.Vector4[] = Array.from(
    { length: 64 },
    () => new THREE.Vector4(),
  );
  private readonly traitData: THREE.Vector4[] = Array.from(
    { length: 64 },
    () => new THREE.Vector4(),
  );
  private readonly material: THREE.ShaderMaterial;
  private readonly audioTarget = new THREE.Vector4();
  private readonly audioFast = new THREE.Vector4();
  private readonly audioExpressive = new THREE.Vector4();
  private animationFrame = 0;
  private lastTime = performance.now();
  private pedal = 0;
  private silence = 0;
  private frozen = false;
  private disposed = false;
  private latencyCallback?: (latency: number) => void;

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
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      glslVersion: THREE.GLSL3,
      depthTest: false,
      uniforms: {
        uResolution: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uPedal: { value: 0 },
        uSilence: { value: 0 },
        uRestraint: { value: 0.68 },
        uMetal: { value: 0.58 },
        uBlush: { value: 0.42 },
        uCharcoal: { value: 0.54 },
        uPorcelain: { value: 0.62 },
        uAudioFast: { value: this.audioFast },
        uAudioExpressive: { value: this.audioExpressive },
        uCount: { value: 0 },
        uForms: { value: this.formData },
        uTraits: { value: this.traitData },
      },
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.resize();
    window.addEventListener('resize', this.resize);
    this.loop(this.lastTime);
  }

  setSettings(settings: EngineSettings): void {
    this.material.uniforms.uRestraint!.value = settings.restraint;
    this.material.uniforms.uMetal!.value = settings.metal;
    this.material.uniforms.uBlush!.value = settings.blush;
    this.material.uniforms.uCharcoal!.value = settings.charcoal;
    this.material.uniforms.uPorcelain!.value = settings.porcelain;
  }
  onLatency(callback: (latency: number) => void): void {
    this.latencyCallback = callback;
  }
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }
  impulse(note: number, velocity: number, voice: 0 | 1 | 2, timestamp = performance.now()): void {
    if (this.frozen) return;
    this.commands.enqueue({
      kind: VisualCommandKind.NoteOn,
      timestamp,
      note,
      value: velocity,
      voice,
    });
  }
  setPedal(value: number, timestamp = performance.now()): void {
    this.commands.enqueue({ kind: VisualCommandKind.Pedal, timestamp, note: 0, value, voice: 0 });
  }
  updateAudio(low: number, mid: number, high: number, amplitude: number): void {
    this.audioTarget.set(low, mid, high, amplitude);
  }
  clear(): void {
    for (const form of this.pool.forms) {
      form.energy *= 0.22;
      form.memory *= 0.1;
    }
  }
  capture(type: 'image/png' | 'image/webp' = 'image/png'): string {
    return this.canvas.toDataURL(type, 1);
  }
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener('resize', this.resize);
    this.renderer.dispose();
    this.material.dispose();
  }

  private readonly consume = (command: VisualCommand): void => {
    if (command.kind === VisualCommandKind.NoteOn || command.kind === VisualCommandKind.Onset) {
      this.pool.strike(command.note, command.value, Math.min(2, command.voice) as 0 | 1 | 2);
      this.silence = 0;
      this.latencyCallback?.(performance.now() - command.timestamp);
    } else if (command.kind === VisualCommandKind.Pedal) this.pedal = command.value;
  };
  private readonly resize = (): void => {
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight;
    this.renderer.setSize(width, height, false);
    this.material.uniforms.uResolution!.value.set(this.canvas.width, this.canvas.height);
  };
  private readonly loop = (now: number): void => {
    if (this.disposed) return;
    this.animationFrame = requestAnimationFrame(this.loop);
    const frameStart = performance.now(),
      delta = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.commands.drain(this.consume);
    this.clock.advance(delta, (step) => this.pool.update(step, this.pedal));
    const fastAttack = 1 - Math.exp(-delta * 28);
    const fastRelease = 1 - Math.exp(-delta * 5.5);
    const expressiveAttack = 1 - Math.exp(-delta * 4.2);
    const expressiveRelease = 1 - Math.exp(-delta * 1.15);
    for (let channel = 0; channel < 4; channel += 1) {
      const target = this.audioTarget.getComponent(channel);
      const fast = this.audioFast.getComponent(channel);
      const expressive = this.audioExpressive.getComponent(channel);
      this.audioFast.setComponent(
        channel,
        fast + (target - fast) * (target > fast ? fastAttack : fastRelease),
      );
      this.audioExpressive.setComponent(
        channel,
        expressive +
          (target - expressive) * (target > expressive ? expressiveAttack : expressiveRelease),
      );
    }
    this.silence = Math.min(1, this.silence + delta * 0.12);
    const forms = this.pool.forms.slice(0, 64);
    for (let i = 0; i < forms.length; i += 1) {
      const f = forms[i]!;
      this.formData[i]!.set(f.x, f.y, f.scale, f.direction);
      this.traitData[i]!.set(
        f.age,
        f.energy,
        f.force,
        f.family === 'stem' ? 0 : f.family === 'radiolaria' ? 1 : 2,
      );
    }
    this.material.uniforms.uCount!.value = forms.length;
    this.material.uniforms.uTime!.value = now / 1000;
    this.material.uniforms.uPedal!.value = this.pedal;
    this.material.uniforms.uSilence!.value = this.silence;
    this.renderer.render(this.scene, this.camera);
    this.quality.sample(performance.now() - frameStart);
  };
}
