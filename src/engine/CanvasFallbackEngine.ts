import { QualityManager } from './QualityManager';
import type { EngineSettings } from './RealtimeEngine';

type SomaticFamily = 'marine-relic' | 'somatic-cell' | 'sky-filament';

interface SomaticForm {
  voice: 0 | 1 | 2;
  family: SomaticFamily;
  seed: number;
  note: number;
  previousNote: number;
  anchorX: number;
  anchorY: number;
  targetX: number;
  targetY: number;
  energy: number;
  memory: number;
  growth: number;
  targetGrowth: number;
  tension: number;
  warmth: number;
  porosity: number;
  complexity: number;
  curvature: number;
  age: number;
  strikes: number;
}

const FAMILY_BY_VOICE: readonly SomaticFamily[] = ['marine-relic', 'somatic-cell', 'sky-filament'];
const ANCHORS: readonly (readonly [number, number])[] = [
  [0.36, 0.7],
  [0.5, 0.49],
  [0.63, 0.42],
];

/** A restrained somatic material field for browsers where WebGL2 is unavailable. */
export class CanvasFallbackEngine {
  private readonly organicCoordinates = new Float32Array(40);
  readonly quality = new QualityManager();
  private readonly context: CanvasRenderingContext2D;
  private readonly forms: Array<SomaticForm | undefined> = [undefined, undefined, undefined];
  private animationFrame = 0;
  private lastTime = performance.now();
  private frozen = false;
  private pedal = 0;
  private audioLow = 0;
  private audioMid = 0;
  private audioHigh = 0;
  private audioAmplitude = 0;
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
  updateAudio(low: number, mid: number, high: number, amplitude: number): void {
    this.audioLow += (low - this.audioLow) * 0.18;
    this.audioMid += (mid - this.audioMid) * 0.12;
    this.audioHigh += (high - this.audioHigh) * 0.08;
    this.audioAmplitude += (amplitude - this.audioAmplitude) * 0.15;
  }

  impulse(note: number, velocity: number, voice: 0 | 1 | 2, timestamp = performance.now()): void {
    if (this.frozen) return;
    let form = this.forms[voice];
    if (!form) {
      form = this.createForm(note, velocity, voice);
      this.forms[voice] = form;
    } else {
      this.deformForm(form, note, velocity);
    }
    this.latencyCallback?.(performance.now() - timestamp);
  }

  clear(): void {
    for (const form of this.forms) {
      if (!form) continue;
      form.energy *= 0.1;
      form.memory *= 0.35;
      form.targetGrowth = Math.max(0.42, form.targetGrowth * 0.78);
      form.complexity *= 0.72;
    }
  }
  capture(type: 'image/png' | 'image/webp' = 'image/png'): string {
    return this.canvas.toDataURL(type, 1);
  }
  dispose(): void {
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener('resize', this.resize);
  }

  private createForm(note: number, velocity: number, voice: 0 | 1 | 2): SomaticForm {
    const anchor = ANCHORS[voice] ?? ANCHORS[1]!;
    const seed = note * 0.731 + voice * 17.117;
    return {
      voice,
      family: FAMILY_BY_VOICE[voice] ?? 'somatic-cell',
      seed,
      note,
      previousNote: note,
      anchorX: anchor[0],
      anchorY: anchor[1],
      targetX: anchor[0],
      targetY: anchor[1],
      energy: Math.max(0.18, velocity),
      memory: 0.28,
      growth: 0.02,
      targetGrowth: 0.62 + velocity * 0.2,
      tension: velocity * 0.46,
      warmth: voice === 1 ? 0.56 : 0.22,
      porosity: 0.18 + this.hash(seed) * 0.16,
      complexity: 0.22,
      curvature: 0.42,
      age: 0,
      strikes: 1,
    };
  }

  private deformForm(form: SomaticForm, note: number, velocity: number): void {
    const interval = Math.max(-1, Math.min(1, (note - form.note) / 12));
    const anchor = ANCHORS[form.voice] ?? ANCHORS[1]!;
    form.previousNote = form.note;
    form.note = note;
    form.energy = Math.min(1, form.energy + velocity * 0.3);
    form.memory = Math.min(1, form.memory + 0.018 + this.pedal * 0.025);
    form.targetGrowth = Math.min(1.28, form.targetGrowth + 0.0035 + velocity * 0.0025);
    form.tension += (Math.abs(interval) * 0.72 + velocity * 0.28 - form.tension) * 0.22;
    form.warmth += ((form.voice === 1 ? velocity : velocity * 0.32) - form.warmth) * 0.08;
    form.porosity = Math.min(0.78, form.porosity + (velocity > 0.7 ? 0.008 : 0.0015));
    form.complexity = Math.min(1, form.complexity + 0.004 + Math.abs(interval) * 0.006);
    form.curvature += (0.38 + interval * 0.2 - form.curvature) * 0.09;
    form.targetX = Math.max(
      anchor[0] - 0.08,
      Math.min(anchor[0] + 0.08, form.targetX + interval * 0.012),
    );
    form.targetY = Math.max(
      anchor[1] - 0.1,
      Math.min(anchor[1] + 0.08, form.targetY - interval * 0.016),
    );
    form.age = 0;
    form.strikes += 1;
  }

  private readonly resize = (): void => {
    const ratio = Math.min(devicePixelRatio, 1.5);
    this.canvas.width = Math.floor(this.canvas.clientWidth * ratio);
    this.canvas.height = Math.floor(this.canvas.clientHeight * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  private readonly loop = (now: number): void => {
    this.animationFrame = requestAnimationFrame(this.loop);
    const frameStart = performance.now();
    const delta = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.draw(delta, now * 0.001);
    this.quality.sample(performance.now() - frameStart);
  };

  private draw(delta: number, time: number): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const context = this.context;
    context.fillStyle = '#101923';
    context.fillRect(0, 0, width, height);

    const atmosphere = context.createRadialGradient(
      width * 0.48,
      height * 0.46,
      0,
      width * 0.48,
      height * 0.46,
      Math.max(width, height) * 0.72,
    );
    atmosphere.addColorStop(0, '#20232a');
    atmosphere.addColorStop(0.56, '#151d26');
    atmosphere.addColorStop(1, '#0d151e');
    context.fillStyle = atmosphere;
    context.fillRect(0, 0, width, height);
    for (let voice = 0; voice < this.forms.length; voice += 1) {
      const form = this.forms[voice];
      if (!form) continue;
      form.age += delta;
      form.growth += (form.targetGrowth - form.growth) * delta * 0.58;
      form.anchorX += (form.targetX - form.anchorX) * delta * 0.42;
      form.anchorY += (form.targetY - form.anchorY) * delta * 0.42;
      form.energy = Math.max(0.045, form.energy * Math.pow(0.974 + this.pedal * 0.019, delta * 60));
      form.memory = Math.max(0.2, form.memory - delta * 0.0018 * (1 - this.pedal));
      this.drawForm(form, width, height, time);
    }
    this.drawGrain(width, height);
  }

  private drawForm(form: SomaticForm, width: number, height: number, time: number): void {
    const context = this.context;
    const base = Math.min(width, height);
    const voiceScale = form.voice === 0 ? 0.17 : form.voice === 1 ? 0.205 : 0.125;
    const scale = base * voiceScale * form.growth;
    const reflex =
      Math.exp(-form.age * 5.2) * form.energy + this.audioHigh * 0.08 + this.audioAmplitude * 0.04;
    const breath =
      1 +
      Math.sin(time * 0.28 + form.seed) *
        (0.006 + this.audioLow * 0.024) *
        (1 - Math.min(0.7, form.age / 8));
    context.save();
    context.translate(form.anchorX * width, form.anchorY * height);
    context.scale(breath + this.audioMid * 0.006, breath - this.audioMid * 0.004);
    if (form.family === 'marine-relic') this.drawMarineRelic(form, scale, reflex);
    else if (form.family === 'somatic-cell') this.drawSomaticCell(form, scale, reflex);
    else this.drawSkyFilament(form, scale, reflex);
    context.restore();
  }

  private drawSomaticCell(form: SomaticForm, scale: number, reflex: number): void {
    const context = this.context;
    context.save();
    context.rotate((form.curvature - 0.5) * 0.32);
    const wash = context.createRadialGradient(
      -scale * 0.24,
      -scale * 0.2,
      scale * 0.06,
      0,
      0,
      scale * 1.18,
    );
    wash.addColorStop(0, `rgba(201,154,130,${0.18 + form.warmth * 0.14})`);
    wash.addColorStop(0.52, `rgba(200,157,160,${0.22 + this.settings.blush * 0.2})`);
    wash.addColorStop(1, 'rgba(142,135,156,0.08)');
    this.traceOrganic(form.seed, scale * 1.24, scale * 0.82, 7, 0.22, 0.14);
    context.fillStyle = wash;
    context.fill();
    context.strokeStyle = `rgba(215,199,191,${0.16 + this.settings.porcelain * 0.12 + reflex * 0.06})`;
    context.lineWidth = 0.8;
    context.stroke();

    context.save();
    context.translate(scale * 0.06, scale * 0.015);
    this.traceOrganic(form.seed + 4.3, scale * 0.91, scale * 0.57, 6, 0.16, -0.08);
    context.fillStyle = 'rgba(184,131,137,0.12)';
    context.fill();
    context.restore();

    const vacuoles = 2 + Math.floor(form.complexity * 2.2);
    for (let index = 0; index < vacuoles; index += 1) {
      const angle = form.seed * 0.2 + index * 2.24;
      const radius = scale * (0.23 + this.hash(form.seed + index) * 0.08);
      context.save();
      context.translate(Math.cos(angle) * scale * 0.43, Math.sin(angle) * scale * 0.24);
      this.traceOrganic(form.seed + index * 9.1, radius, radius * 0.68, 5, 0.2, angle);
      context.fillStyle = index === 0 ? 'rgba(23,21,21,0.54)' : 'rgba(217,211,200,0.1)';
      context.fill();
      context.strokeStyle = index === 0 ? 'rgba(168,167,163,0.44)' : 'rgba(215,199,191,0.3)';
      context.lineWidth = 1;
      context.stroke();
      context.restore();
    }

    context.restore();
  }

  private drawMarineRelic(form: SomaticForm, scale: number, reflex: number): void {
    const context = this.context;
    context.save();
    context.rotate(-0.12 + (form.curvature - 0.5) * 0.2);
    context.beginPath();
    context.moveTo(-scale * 1.18, scale * 0.2);
    context.bezierCurveTo(
      -scale * 0.96,
      -scale * 0.54,
      -scale * 0.4,
      -scale * 0.82,
      scale * 0.06,
      -scale * 0.66,
    );
    context.bezierCurveTo(
      scale * 0.52,
      -scale * 0.56,
      scale * 1.04,
      -scale * 0.12,
      scale * 1.12,
      scale * 0.28,
    );
    context.bezierCurveTo(
      scale * 0.72,
      scale * 0.72,
      scale * 0.08,
      scale * 0.78,
      -scale * 0.44,
      scale * 0.6,
    );
    context.bezierCurveTo(
      -scale * 0.84,
      scale * 0.52,
      -scale * 1.05,
      scale * 0.4,
      -scale * 1.18,
      scale * 0.2,
    );
    context.closePath();
    const mineral = context.createLinearGradient(-scale, -scale * 0.5, scale, scale * 0.55);
    mineral.addColorStop(0, `rgba(28,32,37,${0.86 + this.settings.charcoal * 0.1})`);
    mineral.addColorStop(0.46, 'rgba(88,91,94,0.58)');
    mineral.addColorStop(1, 'rgba(62,68,72,0.72)');
    context.fillStyle = mineral;
    context.fill();
    context.strokeStyle = `rgba(168,167,163,${0.12 + this.settings.metal * 0.1 + reflex * 0.05})`;
    context.lineWidth = 0.8;
    context.stroke();

    const apertures = 1 + Math.floor(form.porosity * 3);
    for (let aperture = 0; aperture < apertures; aperture += 1) {
      context.save();
      context.translate(scale * (0.05 + aperture * 0.28), scale * (-0.12 + aperture * 0.14));
      this.traceOrganic(form.seed + aperture * 7.7, scale * 0.11, scale * 0.08, 5, 0.18, aperture);
      context.fillStyle = 'rgba(9,13,18,0.68)';
      context.fill();
      context.strokeStyle = 'rgba(206,207,204,0.25)';
      context.lineWidth = 0.8;
      context.stroke();
      context.restore();
    }

    context.restore();
  }

  private drawSkyFilament(form: SomaticForm, scale: number, reflex: number): void {
    const context = this.context;
    context.save();
    context.rotate((form.curvature - 0.5) * 0.45);
    const glaze = context.createRadialGradient(
      -scale * 0.22,
      -scale * 0.5,
      scale * 0.06,
      0,
      0,
      scale * 1.65,
    );
    glaze.addColorStop(0, `rgba(215,211,200,${0.38 + reflex * 0.08})`);
    glaze.addColorStop(0.5, 'rgba(158,174,164,0.34)');
    glaze.addColorStop(1, 'rgba(69,85,110,0.12)');
    this.traceOrganic(form.seed, scale * 0.66, scale * 1.08, 5, 0.18, form.tension);
    context.fillStyle = glaze;
    context.fill();

    context.save();
    context.translate(scale * 0.28, -scale * 0.58);
    this.traceOrganic(form.seed + 8.4, scale * 0.42, scale * 0.4, 6, 0.16, -0.3);
    context.fillStyle = 'rgba(206,207,204,0.2)';
    context.fill();
    context.restore();

    context.save();
    context.translate(-scale * 0.24, scale * 0.5);
    this.traceOrganic(form.seed + 12.7, scale * 0.34, scale * 0.36, 4, 0.14, 0.5);
    context.fillStyle = 'rgba(142,135,156,0.18)';
    context.fill();
    context.restore();
    context.restore();
  }

  private traceOrganic(
    seed: number,
    radiusX: number,
    radiusY: number,
    lobes: number,
    irregularity: number,
    phase: number,
  ): void {
    const context = this.context;
    const points = 20;
    const coordinates = this.organicCoordinates;
    for (let index = 0; index < points; index += 1) {
      const angle = (index / points) * Math.PI * 2;
      const lobe = Math.sin(angle * lobes + phase) * irregularity;
      const noise = (this.hash(seed + index * 1.37) - 0.5) * irregularity * 0.45;
      const radius = 1 + lobe + noise;
      coordinates[index * 2] = Math.cos(angle) * radiusX * radius;
      coordinates[index * 2 + 1] = Math.sin(angle) * radiusY * radius;
    }
    context.beginPath();
    const lastX = coordinates[(points - 1) * 2]!;
    const lastY = coordinates[(points - 1) * 2 + 1]!;
    const firstX = coordinates[0]!;
    const firstY = coordinates[1]!;
    context.moveTo((lastX + firstX) * 0.5, (lastY + firstY) * 0.5);
    for (let index = 0; index < points; index += 1) {
      const currentX = coordinates[index * 2]!;
      const currentY = coordinates[index * 2 + 1]!;
      const nextIndex = (index + 1) % points;
      const nextX = coordinates[nextIndex * 2]!;
      const nextY = coordinates[nextIndex * 2 + 1]!;
      context.quadraticCurveTo(
        currentX,
        currentY,
        (currentX + nextX) * 0.5,
        (currentY + nextY) * 0.5,
      );
    }
    context.closePath();
  }

  private drawGrain(width: number, height: number): void {
    const context = this.context;
    context.save();
    context.globalAlpha = 0.035;
    context.fillStyle = '#d9d3c8';
    for (let index = 0; index < 72; index += 1) {
      context.fillRect(this.hash(index * 7.19) * width, this.hash(index * 13.73) * height, 1, 1);
    }
    context.restore();
  }

  private hash(value: number): number {
    return Math.abs(Math.sin(value * 12.9898) * 43758.5453) % 1;
  }
}
