const GLYPHS = [
  '.',
  '·',
  ':',
  ';',
  '*',
  '+',
  'x',
  'o',
  'O',
  '/',
  '\\',
  '|',
  '~',
  '^',
  "'",
  '`',
  '<',
  '>',
  '{',
  '}',
  '[',
  ']',
];
const LEAF_COLORS = ['#b98389', '#c99a82', '#8e879c', '#a8a7a3'];

interface Leaf {
  x: number;
  y: number;
  depth: number;
  speed: number;
  phase: number;
  glyph: string;
  color: string;
}
interface SilverPoint {
  x: number;
  y: number;
  phase: number;
}

export class AsciiWindScene {
  private context: CanvasRenderingContext2D;
  private raf = 0;
  private start = performance.now();
  private pointer = { x: 0.72, y: 0.42 };
  private leaves: Leaf[] = [];
  private points: SilverPoint[] = [];
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas unavailable');
    this.context = context;
    for (let i = 0; i < 28; i += 1)
      this.leaves.push({
        x: Math.random() * 1.3 - 0.15,
        y: Math.random() * 0.82 + 0.04,
        depth: Math.random(),
        speed: 0.000018 + Math.random() * 0.000032,
        phase: Math.random() * 6.28,
        glyph: GLYPHS[Math.floor(Math.random() * GLYPHS.length)]!,
        color: LEAF_COLORS[i % LEAF_COLORS.length]!,
      });
    for (let i = 0; i < 42; i += 1)
      this.points.push({
        x: Math.random() * 2 - 1,
        y: Math.random() * 2 - 1,
        phase: Math.random() * 6.28,
      });
    this.resize();
    addEventListener('resize', this.resize);
    canvas.addEventListener('pointermove', this.move);
    this.frame(this.start);
  }
  dispose(): void {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    this.canvas.removeEventListener('pointermove', this.move);
  }
  private move = (event: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = (event.clientX - rect.left) / rect.width;
    this.pointer.y = (event.clientY - rect.top) / rect.height;
  };
  private resize = () => {
    const dpr = Math.min(devicePixelRatio, 1.5);
    this.canvas.width = Math.floor(innerWidth * dpr);
    this.canvas.height = Math.floor(innerHeight * dpr);
    this.canvas.style.width = `${innerWidth}px`;
    this.canvas.style.height = `${innerHeight}px`;
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  private frame = (now: number) => {
    this.draw(now);
    if (!this.reduced) this.raf = requestAnimationFrame(this.frame);
  };
  private draw(now: number): void {
    const w = innerWidth,
      h = innerHeight,
      t = (now - this.start) / 1000,
      ctx = this.context;
    ctx.fillStyle = '#171515';
    ctx.fillRect(0, 0, w, h);
    const haze = ctx.createRadialGradient(
      w * 0.34,
      h * 0.38,
      0,
      w * 0.34,
      h * 0.38,
      Math.max(w, h) * 0.68,
    );
    haze.addColorStop(0, '#292325');
    haze.addColorStop(0.52, '#1c2025');
    haze.addColorStop(1, '#171515');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#c89da0';
    ctx.fillRect(0, h * 0.61, w, h * 0.09);
    ctx.globalAlpha = 1;
    const appear = Math.min(1, t / 2.8);
    this.drawFigure(ctx, w, h, t, appear);
    this.drawLeaves(ctx, w, h, t, appear);
    this.drawSilver(ctx, w, h, t, appear);
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = '#d9d3c8';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.globalAlpha = 1;
  }
  private drawFigure(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    appear: number,
  ): void {
    const cx = w * (w < 650 ? 0.29 : 0.36),
      cy = h * 0.51,
      scale = Math.min(w, h) / 760;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.globalAlpha = appear;
    ctx.fillStyle = '#0f1012';
    ctx.beginPath();
    ctx.moveTo(-92, 280);
    ctx.quadraticCurveTo(-44, 90, -28, 14);
    ctx.quadraticCurveTo(-62, -72, 0, -148);
    ctx.quadraticCurveTo(52, -172, 74, -124);
    ctx.quadraticCurveTo(96, -62, 54, -14);
    ctx.quadraticCurveTo(94, 75, 138, 280);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c89da0';
    ctx.globalAlpha = 0.38 * appear;
    ctx.beginPath();
    ctx.ellipse(30, -97, 37, 48, -0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#121315';
    ctx.globalAlpha = appear;
    ctx.beginPath();
    ctx.moveTo(-36, -133);
    ctx.quadraticCurveTo(-1, -194, 60, -149);
    ctx.quadraticCurveTo(18, -112, 12, -42);
    ctx.quadraticCurveTo(-20, -79, -36, -133);
    ctx.fill();
    ctx.strokeStyle = '#202a31';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.84 * appear;
    for (let i = 0; i < 38; i += 1) {
      const y = -146 + i * 4.6,
        len = 170 + Math.sin(i * 0.7 + t * 0.32) * 46 + i * 3.4;
      ctx.beginPath();
      ctx.moveTo(-4 - i * 0.65, y);
      ctx.bezierCurveTo(
        -70,
        y - 18 + Math.sin(t * 0.5 + i) * 13,
        -len * 0.63,
        y + Math.sin(t + i) * 22,
        -len,
        y - 8 + i * 0.4,
      );
      ctx.stroke();
    }
    ctx.font = '12px ui-monospace, monospace';
    ctx.fillStyle = '#71818b';
    ctx.globalAlpha = 0.54 * appear;
    for (let i = 0; i < 76; i += 1) {
      const row = i % 19,
        col = Math.floor(i / 19);
      ctx.fillText(
        GLYPHS[(i * 7) % GLYPHS.length]!,
        -35 - col * 53 - row * 7.8,
        -141 + row * 7.2 + Math.sin(t + i) * 3,
      );
    }
    ctx.restore();
  }
  private drawLeaves(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    appear: number,
  ): void {
    ctx.font = `${Math.max(11, Math.min(18, w / 80))}px ui-monospace,monospace`;
    for (const leaf of this.leaves) {
      if (!this.reduced) {
        leaf.x += leaf.speed * 16.6 * (0.45 + leaf.depth);
        if (leaf.x > 1.08) leaf.x = -0.08;
      }
      const x = leaf.x * w,
        y = (leaf.y + Math.sin(t * (0.5 + leaf.depth) + leaf.phase) * 0.035) * h;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t + leaf.phase) * 0.8);
      ctx.globalAlpha = (0.25 + leaf.depth * 0.55) * appear;
      ctx.fillStyle = leaf.color;
      ctx.fillText(leaf.glyph, 0, 0);
      ctx.restore();
    }
  }
  private drawSilver(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    appear: number,
  ): void {
    ctx.fillStyle = '#cecFCC';
    for (const point of this.points) {
      const radius = 28 + Math.abs(Math.sin(point.phase)) * 112;
      const angle = point.phase + t * 0.09;
      const x = this.pointer.x * w + Math.cos(angle) * radius + point.x * 24;
      const y = this.pointer.y * h + Math.sin(angle) * radius + point.y * 18;
      ctx.globalAlpha = (0.1 + 0.3 * (1 - Math.min(1, radius / 170))) * appear;
      ctx.fillRect(x, y, point.phase % 2 > 0.9 ? 2 : 1, 1);
    }
    ctx.globalAlpha = 1;
  }
}
