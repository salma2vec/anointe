import { QualityManager } from './QualityManager';
import type { EngineSettings } from './RealtimeEngine';

type FallbackFamily =
  | 'charcoal-relief'
  | 'shell-plate'
  | 'folded-membrane'
  | 'chased-ribbon'
  | 'silver-stem'
  | 'radiolaria';

interface FallbackForm {
  id: number;
  note: number;
  voice: 0 | 1 | 2;
  family: FallbackFamily;
  x: number;
  y: number;
  energy: number;
  growth: number;
  targetGrowth: number;
  age: number;
  angle: number;
  memory: number;
  strikes: number;
  seed: number;
  historyX: Float32Array;
  historyY: Float32Array;
}

const FAMILIES: readonly (readonly FallbackFamily[])[] = [
  ['charcoal-relief', 'shell-plate'],
  ['folded-membrane', 'chased-ribbon'],
  ['silver-stem', 'radiolaria'],
];

/** A persistent, procedural material field for browsers where WebGL2 is unavailable. */
export class CanvasFallbackEngine {
  readonly quality = new QualityManager();
  private readonly context: CanvasRenderingContext2D;
  private readonly forms: FallbackForm[] = [];
  private animationFrame = 0;
  private lastTime = performance.now();
  private nextId = 1;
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
    const sameVoice = this.forms.filter((form) => form.voice === voice);
    let lineage = sameVoice.reduce<FallbackForm | undefined>((nearest, form) => {
      if (!nearest) return form;
      return Math.abs(form.note - note) < Math.abs(nearest.note - note) ? form : nearest;
    }, undefined);

    if (lineage && (Math.abs(lineage.note - note) <= 14 || sameVoice.length >= 2)) {
      this.extendLineage(lineage, note, velocity);
      if (lineage.strikes % 24 === 0 && this.forms.length < 12) {
        lineage = this.createForm(note + (voice === 2 ? 5 : -3), velocity * 0.72, voice, lineage);
        this.forms.push(lineage);
      }
    } else {
      if (this.forms.length >= 12) {
        lineage = this.forms.reduce((quietest, form) =>
          form.energy + form.memory < quietest.energy + quietest.memory ? form : quietest,
        );
        this.recycleForm(lineage, note, velocity, voice);
      } else {
        lineage = this.createForm(note, velocity, voice);
        this.forms.push(lineage);
      }
    }
    this.latencyCallback?.(performance.now() - timestamp);
  }

  clear(): void {
    for (const form of this.forms) {
      form.energy *= 0.12;
      form.memory *= 0.4;
      form.targetGrowth = Math.max(0.34, form.targetGrowth * 0.72);
    }
  }
  capture(type: 'image/png' | 'image/webp' = 'image/png'): string {
    return this.canvas.toDataURL(type, 1);
  }
  dispose(): void {
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener('resize', this.resize);
  }

  private createForm(
    note: number,
    velocity: number,
    voice: 0 | 1 | 2,
    parent?: FallbackForm,
  ): FallbackForm {
    const seed = parent ? parent.seed + parent.strikes * 0.173 : note * 0.731 + this.nextId * 1.913;
    const pitch = Math.max(0, Math.min(1, (note - 21) / 87));
    const families = FAMILIES[voice] ?? FAMILIES[1]!;
    const historyX = new Float32Array(10);
    const historyY = new Float32Array(10);
    const x = parent
      ? parent.x + Math.cos(seed) * 0.075
      : 0.24 + pitch * 0.48 + Math.sin(seed) * 0.045;
    const y = parent
      ? parent.y + Math.sin(seed * 1.7) * 0.065
      : voice === 0
        ? 0.7 + pitch * 0.05
        : voice === 1
          ? 0.52 - pitch * 0.12
          : 0.63 - pitch * 0.5;
    historyX.fill(x);
    historyY.fill(y);
    return {
      id: this.nextId++,
      note,
      voice,
      family: families[Math.abs(Math.round(seed * 10)) % families.length]!,
      x,
      y,
      energy: Math.max(0.18, velocity),
      growth: 0.025,
      targetGrowth: 0.62 + velocity * 0.36,
      age: 0,
      angle: ((note % 12) - 5.5) * 0.055 + Math.sin(seed) * 0.08,
      memory: 0.2,
      strikes: 1,
      seed,
      historyX,
      historyY,
    };
  }

  private recycleForm(form: FallbackForm, note: number, velocity: number, voice: 0 | 1 | 2): void {
    const replacement = this.createForm(note, velocity, voice);
    Object.assign(form, replacement, { id: form.id });
  }

  private extendLineage(form: FallbackForm, note: number, velocity: number): void {
    const pitchDelta = (note - form.note) / 87;
    for (let index = 0; index < form.historyX.length - 1; index += 1) {
      form.historyX[index] = form.historyX[index + 1]!;
      form.historyY[index] = form.historyY[index + 1]!;
    }
    form.x = Math.max(0.14, Math.min(0.82, form.x + pitchDelta * 0.52));
    form.y = Math.max(0.16, Math.min(0.76, form.y - pitchDelta * (form.voice === 2 ? 0.9 : 0.38)));
    form.historyX[form.historyX.length - 1] = form.x;
    form.historyY[form.historyY.length - 1] = form.y;
    form.note = note;
    form.energy = Math.min(1, form.energy + velocity * 0.32);
    form.targetGrowth = Math.min(1.65, form.targetGrowth + 0.018 + velocity * 0.012);
    form.memory = Math.min(1, form.memory + 0.045 + this.pedal * 0.025);
    form.angle += pitchDelta * 0.75;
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
    context.fillStyle = '#101923';
    context.fillRect(0, 0, width, height);

    const atmosphere = context.createRadialGradient(
      width * 0.45,
      height * 0.47,
      0,
      width * 0.45,
      height * 0.47,
      Math.max(width, height) * 0.74,
    );
    atmosphere.addColorStop(0, '#1c2027');
    atmosphere.addColorStop(0.58, '#131b24');
    atmosphere.addColorStop(1, '#0d151e');
    context.fillStyle = atmosphere;
    context.fillRect(0, 0, width, height);
    this.drawBasin(width, height);

    for (const form of this.forms) {
      form.age += delta;
      form.growth += (form.targetGrowth - form.growth) * delta * 0.72;
      form.energy = Math.max(0.055, form.energy * Math.pow(0.976 + this.pedal * 0.018, delta * 60));
      form.memory = Math.max(0.16, form.memory - delta * 0.003 * (1 - this.pedal));
      this.drawHistory(form, width, height);
      this.drawForm(form, width, height);
    }
    this.drawGrain(width, height);
  }

  private drawBasin(width: number, height: number): void {
    const context = this.context;
    const center = width * 0.43;
    const y = height * 0.82;
    const radius = Math.min(width * 0.31, 440);
    context.save();
    context.beginPath();
    context.moveTo(center - radius, y - 5);
    context.bezierCurveTo(
      center - radius * 0.68,
      y - 58,
      center + radius * 0.58,
      y - 51,
      center + radius,
      y - 1,
    );
    context.bezierCurveTo(
      center + radius * 0.62,
      y + 40,
      center - radius * 0.74,
      y + 45,
      center - radius,
      y - 5,
    );
    context.fillStyle = '#090d12';
    context.fill();
    context.lineWidth = 1;
    context.strokeStyle = '#65707a66';
    context.stroke();
    context.beginPath();
    context.moveTo(center - radius * 0.82, y - 9);
    context.bezierCurveTo(
      center - radius * 0.3,
      y - 35,
      center + radius * 0.4,
      y - 35,
      center + radius * 0.78,
      y - 5,
    );
    context.strokeStyle = '#a8a7a329';
    context.stroke();
    context.restore();
  }

  private drawHistory(form: FallbackForm, width: number, height: number): void {
    if (form.strikes < 2) return;
    const context = this.context;
    context.save();
    context.beginPath();
    context.moveTo(form.historyX[0]! * width, form.historyY[0]! * height);
    for (let index = 1; index < form.historyX.length; index += 1) {
      const previousX = form.historyX[index - 1]! * width;
      const previousY = form.historyY[index - 1]! * height;
      const x = form.historyX[index]! * width;
      const y = form.historyY[index]! * height;
      context.quadraticCurveTo(previousX, previousY, (previousX + x) * 0.5, (previousY + y) * 0.5);
    }
    context.lineWidth = form.voice === 2 ? 1.2 : 2.5 + form.memory * 2;
    context.strokeStyle =
      form.voice === 0 ? '#78818838' : form.voice === 1 ? '#c89da046' : '#cecfcc82';
    context.stroke();
    context.restore();
  }

  private drawForm(form: FallbackForm, width: number, height: number): void {
    const context = this.context;
    const scale = (42 + form.memory * 54) * form.growth;
    const reflex = Math.exp(-form.age * 4.4) * form.energy;
    context.save();
    context.translate(form.x * width, form.y * height);
    context.rotate(form.angle);
    switch (form.family) {
      case 'charcoal-relief':
        this.drawCharcoal(form, scale, reflex);
        break;
      case 'shell-plate':
        this.drawShell(form, scale, reflex);
        break;
      case 'folded-membrane':
        this.drawMembrane(form, scale, reflex);
        break;
      case 'chased-ribbon':
        this.drawRibbon(form, scale, reflex);
        break;
      case 'silver-stem':
        this.drawStem(form, scale, reflex);
        break;
      case 'radiolaria':
        this.drawRadiolaria(form, scale, reflex);
        break;
    }
    context.restore();
  }

  private drawCharcoal(form: FallbackForm, scale: number, reflex: number): void {
    const context = this.context;
    context.beginPath();
    for (let index = 0; index < 11; index += 1) {
      const angle = (index / 11) * Math.PI * 2;
      const irregularity = 0.72 + this.hash(form.seed + index) * 0.42;
      const x = Math.cos(angle) * scale * irregularity * 1.3;
      const y = Math.sin(angle) * scale * irregularity * 0.58;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fillStyle = `rgba(20, 21, 22, ${0.72 + this.settings.charcoal * 0.22})`;
    context.fill();
    context.strokeStyle = `rgba(133, 138, 142, ${0.18 + reflex * 0.52})`;
    context.lineWidth = 1 + reflex * 2.5;
    context.stroke();
    for (let index = 0; index < 5; index += 1) {
      context.beginPath();
      context.moveTo(-scale * 0.85, scale * (-0.28 + index * 0.13));
      context.bezierCurveTo(
        -scale * 0.2,
        scale * (0.2 - index * 0.06),
        scale * 0.25,
        scale * (-0.2 + index * 0.08),
        scale * 0.76,
        scale * (index - 2) * 0.06,
      );
      context.strokeStyle = '#a8a7a31f';
      context.lineWidth = 1;
      context.stroke();
    }
  }

  private drawShell(form: FallbackForm, scale: number, reflex: number): void {
    const context = this.context;
    context.beginPath();
    context.moveTo(-scale, scale * 0.2);
    context.bezierCurveTo(
      -scale * 0.7,
      -scale * 0.92,
      scale * 0.5,
      -scale * 0.7,
      scale * 0.92,
      -scale * 0.08,
    );
    context.bezierCurveTo(
      scale * 0.66,
      scale * 0.7,
      -scale * 0.28,
      scale * 0.95,
      -scale,
      scale * 0.2,
    );
    context.fillStyle = `rgba(93, 97, 102, ${0.36 + this.settings.metal * 0.24})`;
    context.fill();
    context.strokeStyle = `rgba(206, 207, 204, ${0.34 + reflex * 0.55})`;
    context.lineWidth = 1.2 + reflex * 2.4;
    context.stroke();
    for (let chamber = 1; chamber < 6; chamber += 1) {
      context.beginPath();
      context.moveTo(-scale * 0.83 + chamber * scale * 0.25, scale * 0.5);
      context.quadraticCurveTo(
        -scale * 0.56 + chamber * scale * 0.19,
        -scale * 0.35,
        scale * 0.72,
        -scale * 0.13,
      );
      context.strokeStyle = '#c7c7c338';
      context.lineWidth = 1;
      context.stroke();
    }
  }

  private drawMembrane(form: FallbackForm, scale: number, reflex: number): void {
    const context = this.context;
    context.beginPath();
    context.moveTo(-scale * 1.12, scale * 0.08);
    context.bezierCurveTo(
      -scale * 0.96,
      -scale * 0.82,
      -scale * 0.18,
      -scale * 0.46,
      scale * 0.03,
      -scale * 0.88,
    );
    context.bezierCurveTo(
      scale * 0.5,
      -scale * 0.46,
      scale * 1.14,
      -scale * 0.28,
      scale * 0.9,
      scale * 0.35,
    );
    context.bezierCurveTo(
      scale * 0.42,
      scale * 0.97,
      -scale * 0.28,
      scale * 0.54,
      -scale * 1.12,
      scale * 0.08,
    );
    context.fillStyle = `rgba(183, 127, 136, ${0.22 + this.settings.blush * 0.24})`;
    context.fill();
    context.strokeStyle = `rgba(215, 199, 191, ${0.42 + this.settings.porcelain * 0.28 + reflex * 0.24})`;
    context.lineWidth = 1.2 + reflex * 2.8;
    context.stroke();
    context.beginPath();
    context.moveTo(-scale * 0.62, scale * 0.02);
    context.bezierCurveTo(
      -scale * 0.18,
      -scale * 0.42,
      scale * 0.2,
      scale * 0.46,
      scale * 0.62,
      -scale * 0.08,
    );
    context.strokeStyle = '#8e879c99';
    context.lineWidth = 1.3;
    context.stroke();
    context.beginPath();
    context.moveTo(scale * 0.1, -scale * 0.24);
    context.quadraticCurveTo(scale * 0.26, 0, scale * 0.08, scale * 0.26);
    context.strokeStyle = '#171515b8';
    context.lineWidth = Math.max(2, scale * 0.055);
    context.stroke();
  }

  private drawRibbon(form: FallbackForm, scale: number, reflex: number): void {
    const context = this.context;
    context.beginPath();
    context.moveTo(-scale * 1.25, scale * 0.32);
    context.bezierCurveTo(
      -scale * 0.48,
      -scale * 0.9,
      scale * 0.2,
      scale * 0.74,
      scale * 1.18,
      -scale * 0.35,
    );
    context.bezierCurveTo(
      scale * 0.42,
      scale * 1.02,
      -scale * 0.34,
      -scale * 0.46,
      -scale * 1.25,
      scale * 0.32,
    );
    context.fillStyle = `rgba(200, 157, 160, ${0.16 + this.settings.blush * 0.22})`;
    context.fill();
    context.strokeStyle = `rgba(206, 207, 204, ${0.32 + this.settings.metal * 0.36 + reflex * 0.2})`;
    context.lineWidth = 1.1 + reflex * 2;
    context.stroke();
    context.beginPath();
    context.moveTo(-scale * 1.02, scale * 0.22);
    context.bezierCurveTo(
      -scale * 0.4,
      -scale * 0.62,
      scale * 0.28,
      scale * 0.54,
      scale * 0.92,
      -scale * 0.28,
    );
    context.strokeStyle = '#cecFCC85';
    context.lineWidth = 1;
    context.stroke();
  }

  private drawStem(form: FallbackForm, scale: number, reflex: number): void {
    const context = this.context;
    const reach = scale * 2.7;
    context.beginPath();
    context.moveTo(-scale * 0.12, scale * 0.72);
    context.bezierCurveTo(
      -scale * 0.82,
      scale * 0.02,
      scale * 0.72,
      -reach * 0.58,
      scale * 0.08,
      -reach,
    );
    context.strokeStyle = `rgba(206, 207, 204, ${0.5 + this.settings.metal * 0.35})`;
    context.lineWidth = 1.2 + form.memory * 1.6 + reflex * 2;
    context.stroke();
    context.beginPath();
    context.moveTo(-scale * 0.18, -reach * 0.46);
    context.quadraticCurveTo(-scale * 0.7, -reach * 0.6, -scale * 0.84, -reach * 0.78);
    context.moveTo(scale * 0.2, -reach * 0.68);
    context.quadraticCurveTo(scale * 0.68, -reach * 0.72, scale * 0.76, -reach * 0.88);
    context.strokeStyle = '#9eaea482';
    context.lineWidth = 1;
    context.stroke();
    this.drawAngularBloom(scale * 0.08, -reach, scale * 0.46, reflex);
  }

  private drawRadiolaria(form: FallbackForm, scale: number, reflex: number): void {
    const context = this.context;
    const arms = 9;
    context.beginPath();
    for (let arm = 0; arm < arms; arm += 1) {
      const angle = (arm / arms) * Math.PI * 2 + form.seed;
      const inner = scale * (0.18 + this.hash(form.seed + arm) * 0.16);
      const outer = scale * (0.72 + this.hash(form.seed * 2 + arm) * 0.56);
      context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      context.quadraticCurveTo(
        Math.cos(angle + 0.16) * outer * 0.65,
        Math.sin(angle + 0.16) * outer * 0.65,
        Math.cos(angle) * outer,
        Math.sin(angle) * outer,
      );
    }
    context.strokeStyle = `rgba(206, 207, 204, ${0.38 + this.settings.metal * 0.4 + reflex * 0.18})`;
    context.lineWidth = 1 + reflex * 1.4;
    context.stroke();
    this.drawAngularBloom(0, 0, scale * 0.5, reflex);
  }

  private drawAngularBloom(x: number, y: number, radius: number, reflex: number): void {
    const context = this.context;
    context.save();
    context.translate(x, y);
    context.beginPath();
    for (let petal = 0; petal < 7; petal += 1) {
      const angle = (petal / 7) * Math.PI * 2;
      const next = ((petal + 0.5) / 7) * Math.PI * 2;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius * 0.72;
      if (petal === 0) context.moveTo(px, py);
      else
        context.quadraticCurveTo(
          Math.cos(next) * radius * 0.48,
          Math.sin(next) * radius * 0.34,
          px,
          py,
        );
    }
    context.closePath();
    context.fillStyle = `rgba(217, 211, 200, ${0.28 + reflex * 0.28})`;
    context.fill();
    context.strokeStyle = '#cecFCCaa';
    context.lineWidth = 1;
    context.stroke();
    context.restore();
  }

  private drawGrain(width: number, height: number): void {
    const context = this.context;
    context.save();
    context.globalAlpha = 0.045;
    context.fillStyle = '#d9d3c8';
    for (let index = 0; index < 90; index += 1) {
      const x = this.hash(index * 7.19) * width;
      const y = this.hash(index * 13.73) * height;
      context.fillRect(x, y, 1, 1);
    }
    context.restore();
  }

  private hash(value: number): number {
    return Math.abs(Math.sin(value * 12.9898) * 43758.5453) % 1;
  }
}
