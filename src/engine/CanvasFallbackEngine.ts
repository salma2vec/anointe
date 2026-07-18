import { QualityManager } from './QualityManager';
import type { EngineSettings } from './RealtimeEngine';

interface FallbackForm {
  note: number;
  voice: 0 | 1 | 2;
  x: number;
  y: number;
  energy: number;
  growth: number;
  age: number;
  angle: number;
}

/** A tactile compatibility field for browsers where WebGL2 is blocked or unavailable. */
export class CanvasFallbackEngine {
  readonly quality = new QualityManager();
  private readonly context: CanvasRenderingContext2D;
  private readonly forms: FallbackForm[] = [];
  private animationFrame = 0;
  private lastTime = performance.now();
  private frozen = false;
  private pedal = 0;
  private latencyCallback?: (latency: number) => void;
  private settings: EngineSettings = {
    restraint: 0.68,
    metal: 0.58,
    blush: 0.42,
    charcoal: 0.54,
    porcelain: 0.62,
  };

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser cannot create a visual canvas.');
    this.context = context;
    this.resize();
    window.addEventListener('resize', this.resize);
    this.loop(this.lastTime);
  }

  setSettings(settings: EngineSettings): void {
    this.settings = settings;
  }
  onLatency(callback: (latency: number) => void): void {
    this.latencyCallback = callback;
  }
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }
  setPedal(value: number): void {
    this.pedal = value;
  }
  impulse(note: number, velocity: number, voice: 0 | 1 | 2, timestamp = performance.now()): void {
    if (this.frozen) return;
    const lineage = this.forms.find((form) => form.note === note);
    if (lineage) {
      lineage.energy = Math.min(1, lineage.energy + velocity * 0.38);
      lineage.growth = Math.min(1.35, lineage.growth + 0.12);
      lineage.age = 0;
    } else {
      if (this.forms.length >= 48) this.forms.shift();
      const pitch = (note - 21) / 87;
      this.forms.push({
        note,
        voice,
        x: 0.18 + pitch * 0.62 + Math.sin(note * 1.71) * 0.035,
        y: voice === 0 ? 0.76 : voice === 1 ? 0.56 - pitch * 0.08 : 0.64 - pitch * 0.48,
        energy: Math.max(0.2, velocity),
        growth: 0.04,
        age: 0,
        angle: ((note % 12) - 5.5) * 0.045,
      });
    }
    this.latencyCallback?.(performance.now() - timestamp);
  }
  clear(): void {
    for (const form of this.forms) form.energy *= 0.18;
  }
  capture(type: 'image/png' | 'image/webp' = 'image/png'): string {
    return this.canvas.toDataURL(type, 1);
  }
  dispose(): void {
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener('resize', this.resize);
  }

  private readonly resize = (): void => {
    const ratio = Math.min(devicePixelRatio, 1.5);
    this.canvas.width = Math.floor(this.canvas.clientWidth * ratio);
    this.canvas.height = Math.floor(this.canvas.clientHeight * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  private readonly loop = (now: number): void => {
    this.animationFrame = requestAnimationFrame(this.loop);
    const start = performance.now();
    const delta = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.draw(delta);
    this.quality.sample(performance.now() - start);
  };

  private draw(delta: number): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const context = this.context;
    context.fillStyle = '#171515';
    context.fillRect(0, 0, width, height);

    const atmosphere = context.createRadialGradient(
      width * 0.47,
      height * 0.47,
      0,
      width * 0.47,
      height * 0.47,
      Math.max(width, height) * 0.72,
    );
    atmosphere.addColorStop(0, '#211b1c');
    atmosphere.addColorStop(0.55, '#1c2025');
    atmosphere.addColorStop(1, '#171515');
    context.fillStyle = atmosphere;
    context.fillRect(0, 0, width, height);

    context.save();
    context.translate(width * 0.48, height * 0.82);
    context.scale(1, 0.2);
    context.beginPath();
    context.arc(0, 0, Math.min(width * 0.36, 430), 0, Math.PI * 2);
    context.fillStyle = '#0e0d0d';
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = '#858a8e66';
    context.stroke();
    context.restore();

    for (const form of this.forms) {
      form.age += delta;
      form.growth += (1 - form.growth) * delta * 1.1;
      form.energy *= Math.pow(0.979 + this.pedal * 0.016, delta * 60);
      this.drawForm(form, width, height);
    }
  }

  private drawForm(form: FallbackForm, width: number, height: number): void {
    const context = this.context;
    const x = form.x * width;
    const y = form.y * height;
    const scale = (26 + form.energy * 58) * form.growth;
    const reflex = Math.exp(-form.age * 4.2) * form.energy;
    context.save();
    context.translate(x, y);
    context.rotate(form.angle);

    if (form.voice === 0) {
      context.scale(1.8, 0.66);
      context.beginPath();
      context.arc(0, 0, scale, 0, Math.PI * 2);
      context.fillStyle = `rgba(28, 26, 25, ${0.5 + this.settings.charcoal * 0.38})`;
      context.fill();
      context.lineWidth = 1.5;
      context.strokeStyle = `rgba(168, 167, 163, ${0.12 + reflex * 0.48})`;
      context.stroke();
    } else if (form.voice === 1) {
      context.beginPath();
      context.ellipse(0, 0, scale * 1.25, scale * 0.82, 0, 0, Math.PI * 2);
      context.fillStyle = `rgba(200, 157, 160, ${0.22 + this.settings.blush * 0.45})`;
      context.fill();
      context.lineWidth = 1 + reflex * 4;
      context.strokeStyle = `rgba(215, 199, 191, ${0.28 + this.settings.porcelain * 0.42})`;
      context.stroke();
      context.beginPath();
      context.ellipse(scale * 0.15, 0, scale * 0.44, scale * 0.28, 0, 0, Math.PI * 2);
      context.strokeStyle = '#8e879c88';
      context.stroke();
    } else {
      const reach = scale * (2.3 + form.growth);
      context.beginPath();
      context.moveTo(0, scale * 0.6);
      context.bezierCurveTo(-scale * 0.7, 0, scale * 0.8, -reach * 0.55, 0, -reach);
      context.lineWidth = 1 + form.energy * 2.4;
      context.strokeStyle = `rgba(206, 207, 204, ${0.4 + this.settings.metal * 0.48})`;
      context.stroke();
      context.beginPath();
      context.ellipse(0, -reach, scale * 0.42, scale * 0.25, 0, 0, Math.PI * 2);
      context.fillStyle = `rgba(217, 211, 200, ${0.35 + reflex * 0.5})`;
      context.fill();
      context.strokeStyle = '#cecFCC';
      context.stroke();
    }
    context.restore();
  }
}
