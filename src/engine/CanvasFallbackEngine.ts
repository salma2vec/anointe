import { QualityManager, type RuntimeQuality } from './QualityManager';
import type { EngineStats } from './RealtimeEngine';
import { LivingFormPool, type LivingForm } from '../morphology/LivingFormPool';
import { DISSONANCE, formTint, tintToCss } from '../materials/palette';
import type { InstrumentSettings } from '../ui/store';

/**
 * The material field for browsers without WebGL2. Same living score, drawn in
 * 2D: every note is a rose-curve body (petal count = pitch class), trails come
 * from translucent night washes instead of a feedback buffer, and chords are
 * sagging ligatures between held forms. API-compatible with RealtimeEngine so
 * LiveStudio never needs to know which field it is playing.
 */
export class CanvasFallbackEngine {
  readonly quality = new QualityManager();
  private readonly context: CanvasRenderingContext2D;
  private readonly pool = new LivingFormPool(96);
  private animationFrame = 0;
  private lastTime = performance.now();
  private frozen = false;
  private paused = false;
  private pedal = 0;
  private silence = 0;
  private seedOffset = 0;
  private audio = { low: 0, mid: 0, high: 0, amp: 0 };
  private fpsEma = 60;
  private latencyEma = 0;
  private latencyCallback?: (latency: number) => void;
  private settings: InstrumentSettings = {
    restraint: 0.62,
    negativeSpace: 0.4,
    metal: 0.58,
    blush: 0.48,
    charcoal: 0.54,
    porcelain: 0.62,
    earthSky: 0.55,
    pedalMemory: 0.72,
    mutation: 0.22,
  };

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser cannot create a visual canvas.');
    this.context = context;
    this.resize();
    this.paintGround(1);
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
    this.pool.strike(note, velocity, voice, hold);
    this.silence = 0;
    const latency = Math.max(0, performance.now() - timestamp);
    this.latencyEma += (latency - this.latencyEma) * 0.2;
    this.latencyCallback?.(latency);
  }
  release(note: number): void {
    this.pool.release(note);
  }
  releaseAll(): void {
    this.pool.releaseAll();
  }
  setPedal(value: number): void {
    this.pedal = value;
  }
  updateAudio(low: number, mid: number, high: number, amplitude: number): void {
    this.audio.low += (low - this.audio.low) * 0.16;
    this.audio.mid += (mid - this.audio.mid) * 0.12;
    this.audio.high += (high - this.audio.high) * 0.1;
    this.audio.amp += (amplitude - this.audio.amp) * 0.14;
  }
  setSettings(settings: InstrumentSettings): void {
    this.settings = settings;
  }
  setQuality(level: RuntimeQuality | 'auto'): void {
    /* The 2D field renders at a fixed, already-conservative budget. */
    void level;
  }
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
    this.paintGround(0.55);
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
    this.canvas.width = Math.max(2, Math.floor(this.canvas.clientWidth * ratio));
    this.canvas.height = Math.max(2, Math.floor(this.canvas.clientHeight * ratio));
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.paintGround(1);
  };

  private readonly loop = (now: number): void => {
    this.animationFrame = requestAnimationFrame(this.loop);
    const frameStart = performance.now();
    const delta = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (!this.frozen && !this.paused) {
      this.pool.update(delta, this.pedal, this.settings.pedalMemory);
      this.silence = Math.min(1, this.silence + delta * 0.09);
      this.draw(delta, now / 1000 + this.seedOffset);
    }
    if (delta > 0) this.fpsEma += (1 / Math.max(delta, 1e-3) - this.fpsEma) * 0.05;
    this.quality.sample(performance.now() - frameStart);
  };

  /** Full-strength ground wash — used on resize and gentle clear. */
  private paintGround(alpha: number): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const context = this.context;
    context.globalAlpha = alpha;
    context.fillStyle = '#100d0c';
    context.fillRect(0, 0, width, height);
    const haze = context.createRadialGradient(
      width * 0.5,
      height * 0.44,
      0,
      width * 0.5,
      height * 0.44,
      Math.max(width, height) * 0.7,
    );
    haze.addColorStop(0, '#1d1613');
    haze.addColorStop(0.6, '#151010');
    haze.addColorStop(1, '#0e0b0a');
    context.fillStyle = haze;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
  }

  private draw(delta: number, time: number): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const context = this.context;
    // Translucent night wash — the 2D stand-in for the feedback trail.
    const memory = this.pedal * this.settings.pedalMemory;
    const fade = Math.min(
      0.32,
      Math.max(0.03, (0.16 - memory * 0.12 + this.silence * 0.05) * delta * 60),
    );
    context.fillStyle = `rgba(16,13,12,${fade.toFixed(3)})`;
    context.fillRect(0, 0, width, height);

    const yOffset = (this.settings.earthSky - 0.5) * 0.3;
    const toScreenX = (x: number) => (x * 0.5 + 0.5) * width;
    const toScreenY = (y: number) => (1 - (y + yOffset + 1) * 0.5) * height;

    // Chord ligatures under the forms.
    const held = this.pool.heldForms();
    for (let i = 1; i < held.length; i += 1) {
      const a = held[i - 1]!;
      const b = held[i]!;
      const interval = Math.abs(b.note - a.note);
      const dissonance = DISSONANCE[interval % 12] ?? 0.5;
      const strength =
        Math.min(a.presence, b.presence) * (0.35 + Math.min(a.sustain, b.sustain) * 0.5);
      const ax = toScreenX(a.x);
      const ay = toScreenY(a.y);
      const bx = toScreenX(b.x);
      const by = toScreenY(b.y);
      const sag = (0.04 + (Math.min(interval, 24) / 24) * 0.08) * height;
      context.strokeStyle = tintToCss(
        [0.84 - dissonance * 0.08, 0.83 - dissonance * 0.34, 0.78 - dissonance * 0.44],
        Math.min(0.7, strength),
      );
      context.lineWidth = 1.2;
      context.beginPath();
      context.moveTo(ax, ay);
      context.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + sag, bx, by);
      context.stroke();
    }

    for (const form of this.pool.forms) {
      this.drawForm(form, toScreenX(form.x), toScreenY(form.y), Math.min(width, height), time);
    }

    // Faint grain keeps the surface physical.
    context.globalAlpha = 0.03;
    context.fillStyle = '#d9d3c8';
    for (let i = 0; i < 40; i += 1) {
      const gx = (((Math.sin(i * 12.9898 + time) * 43758.5453) % 1) + 1) % 1;
      const gy = (((Math.sin(i * 78.233 + time * 1.7) * 12543.123) % 1) + 1) % 1;
      context.fillRect(gx * width, gy * height, 1, 1);
    }
    context.globalAlpha = 1;
  }

  /** One note, one rose — petal count is the pitch class made visible. */
  private drawForm(form: LivingForm, x: number, y: number, minDim: number, time: number): void {
    const context = this.context;
    const settings = this.settings;
    const sustain = Math.min(1, form.sustain / 1.4);
    const formScale = 1.3 - Math.max(0, Math.min(1, (settings.negativeSpace - 0.2) / 0.4)) * 0.52;
    const radius =
      form.radius * (1 + sustain * 0.55 + form.energy * 0.14) * formScale * minDim * 0.5;
    if (radius < 0.5 || form.presence < 0.015) return;
    const petals = 3 + form.pitchClass;
    const open = 0.3 + 0.44 * sustain;
    const wobbleAmp = settings.mutation * (0.1 + form.tension * 0.12);
    const tint = formTint(form.voice, form.pitchClass);
    const alpha = Math.min(0.85, form.presence * (0.5 + sustain * 0.4 + form.energy * 0.35));

    // Strike is a glyph, sustain is flesh: held matter melts the crisp rose
    // toward an irregular biomorphic boundary, echoing the WebGL field.
    const flesh = Math.min(
      1,
      Math.max(0, (sustain - 0.45) / 0.5) * (form.held ? 1 : 0.6) +
        this.pedal * settings.pedalMemory * 0.3,
    );
    context.save();
    context.translate(x, y);
    context.beginPath();
    const steps = 40;
    for (let i = 0; i <= steps; i += 1) {
      const theta = (i / steps) * Math.PI * 2;
      const lobe = Math.cos(petals * theta + form.seed * 6.2831 + form.release * 0.9);
      const fleshLobe =
        Math.cos(3 * theta + form.seed * 2.5 + time * 0.2) * 0.16 +
        (Math.sin(theta * 5.3 + form.seed * 40 + time * 0.35) - 0.5) * 0.14;
      const wobble = wobbleAmp * Math.sin(theta * 3 + time * 0.8 + form.seed * 61);
      const glyphEdge = (0.58 + 0.26 * sustain) * (1 - open * 0.5 + open * 0.5 * lobe) + wobble;
      const fleshEdge = (0.62 + 0.3 * sustain) * (0.94 + fleshLobe);
      const edge = glyphEdge * (1 - flesh) + fleshEdge * flesh;
      const px = Math.cos(theta) * radius * edge;
      const py = Math.sin(theta) * radius * edge;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fillStyle = tintToCss(tint, alpha * 0.5);
    context.fill();
    // Base shading: an occluded heart gives the body weight, like the shaded
    // impostor relief in the WebGL field.
    const shade = context.createRadialGradient(0, 0, 0, 0, 0, radius * 0.9);
    shade.addColorStop(0, `rgba(14,11,10,${(0.3 + flesh * 0.12).toFixed(3)})`);
    shade.addColorStop(0.55, 'rgba(14,11,10,0.09)');
    shade.addColorStop(1, 'rgba(14,11,10,0)');
    context.fillStyle = shade;
    context.fill();
    context.strokeStyle = tintToCss(
      [0.84, 0.83, 0.78],
      Math.min(0.8, (0.14 + settings.metal * 0.3) * (0.5 + form.energy) * form.presence),
    );
    context.lineWidth = 1;
    context.stroke();

    // Luminous core — the strike flash.
    const core = context.createRadialGradient(0, 0, 0, 0, 0, radius * 0.5);
    core.addColorStop(0, tintToCss(tint, alpha * (0.4 + form.energy * 0.5)));
    core.addColorStop(1, tintToCss(tint, 0));
    context.fillStyle = core;
    context.beginPath();
    context.arc(0, 0, radius * 0.5, 0, Math.PI * 2);
    context.fill();

    // Release: seeds drift off the petal tips.
    if (form.release > 0.01 && form.release < 2.2) {
      const ring = radius * (0.5 + form.release * 0.42);
      const seedAlpha = Math.exp(-form.release * 1.5) * form.presence;
      context.fillStyle = tintToCss([0.84, 0.83, 0.78], seedAlpha * 0.6);
      for (let i = 0; i < petals; i += 1) {
        const theta = (i / petals) * Math.PI * 2 + form.seed * 9;
        context.fillRect(Math.cos(theta) * ring, Math.sin(theta) * ring, 1.6, 1.6);
      }
    }
    context.restore();
  }
}
