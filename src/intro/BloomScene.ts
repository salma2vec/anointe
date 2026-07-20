import * as THREE from 'three';

/**
 * The opening tableau: a dusk meadow rendered in three.js. Procedural flowers
 * grow from the ground and slowly unfurl on first load, in front of a blurred,
 * softly dithered landscape. The same scene persists from the intro into the
 * input chooser — the camera simply drifts to a new composition, so the
 * flowers the visitor watched bloom are still there while they choose how the
 * instrument will listen.
 *
 * Everything is generated at runtime — no textures ship with the app — and a
 * reduced-motion visitor sees the meadow already in bloom.
 */

interface FlowerSpecies {
  outer: number;
  inner: number;
  petalLength: number;
  petalWidth: number;
  cup: number;
  base: THREE.Color;
  tip: THREE.Color;
  heart: THREE.Color;
}

interface Flower {
  root: THREE.Group;
  head: THREE.Group;
  petals: { pivot: THREE.Group; closed: number; open: number; stagger: number }[];
  delay: number;
  duration: number;
  phase: number;
  sway: number;
}

const SPECIES: FlowerSpecies[] = [
  {
    outer: 12,
    inner: 8,
    petalLength: 0.46,
    petalWidth: 0.14,
    cup: 0.2,
    base: new THREE.Color('#8a4a50'),
    tip: new THREE.Color('#e7b6b8'),
    heart: new THREE.Color('#c9a36a'),
  },
  {
    outer: 11,
    inner: 7,
    petalLength: 0.4,
    petalWidth: 0.13,
    cup: 0.18,
    base: new THREE.Color('#9a6d35'),
    tip: new THREE.Color('#eed9a8'),
    heart: new THREE.Color('#8a5a3a'),
  },
  {
    outer: 13,
    inner: 9,
    petalLength: 0.42,
    petalWidth: 0.115,
    cup: 0.22,
    base: new THREE.Color('#8d8a76'),
    tip: new THREE.Color('#efe9da'),
    heart: new THREE.Color('#c9a36a'),
  },
  {
    outer: 10,
    inner: 7,
    petalLength: 0.38,
    petalWidth: 0.15,
    cup: 0.16,
    base: new THREE.Color('#5d7260'),
    tip: new THREE.Color('#cfe0cb'),
    heart: new THREE.Color('#e7b6b8'),
  },
];

/** Flower placements: x, z, height, species, lean. The right half of the
 * frame belongs to the words, so the meadow keeps left. */
const PLACEMENTS: readonly [number, number, number, number, number][] = [
  [-2.6, -0.4, 2.3, 0, 0.16],
  [-1.7, 0.5, 1.7, 1, -0.12],
  [-1.35, -0.9, 2.6, 2, 0.08],
  [-0.8, 0.55, 1.4, 3, -0.18],
  [-3.4, 0.7, 1.5, 2, -0.08],
  [-1.5, -1.9, 2.05, 0, 0.14],
  [-2.15, 1.1, 1.15, 3, 0.1],
];

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

const hash = (value: number): number => {
  const s = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A curved, cupped petal with baked base→tip vertex colors. */
function petalGeometry(
  length: number,
  width: number,
  cup: number,
  base: THREE.Color,
  tip: THREE.Color,
): THREE.BufferGeometry {
  const segU = 14;
  const segV = 6;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  for (let iu = 0; iu <= segU; iu += 1) {
    const u = iu / segU;
    // Rounded tip: a soft power keeps the silhouette a petal, not a spike.
    const profile = Math.pow(Math.sin(Math.PI * u), 0.72) * (1 - 0.18 * u);
    for (let iv = 0; iv <= segV; iv += 1) {
      const v = (iv / segV) * 2 - 1;
      const x = v * width * profile;
      const y = u * length;
      const z =
        cup * (1 - v * v * 0.6) * Math.sin(Math.PI * u * 0.95) -
        length * 0.3 * Math.pow(u, 2.6) +
        cup * 0.2 * v * v * u;
      positions.push(x, y, z);
      color.copy(base).lerp(tip, easeOutCubic(u) * 0.92 + Math.abs(v) * 0.08);
      colors.push(color.r, color.g, color.b);
    }
  }
  const row = segV + 1;
  for (let iu = 0; iu < segU; iu += 1) {
    for (let iv = 0; iv < segV; iv += 1) {
      const a = iu * row + iv;
      indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A gently arched leaf blade. */
function leafGeometry(length: number, width: number): THREE.BufferGeometry {
  return petalGeometry(length, width, 0.1, new THREE.Color('#2e3a2c'), new THREE.Color('#5d7260'));
}

/**
 * The dusk landscape, painted onto a canvas: gradient sky, moon, layered
 * hills, mist — then blurred, then run through a 4x4 Bayer dither so the
 * backdrop carries a quiet CRT-era grain without any runtime cost.
 */
function landscapeTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 640;
  const paint = document.createElement('canvas');
  paint.width = width;
  paint.height = height;
  const ctx = paint.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#14100f');
  sky.addColorStop(0.42, '#241a18');
  sky.addColorStop(0.62, '#4a2f2a');
  sky.addColorStop(0.74, '#6b4038');
  sky.addColorStop(0.82, '#3a2a24');
  sky.addColorStop(1, '#151110');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  // Faraway light — a low moon caught in haze, on the meadow's side.
  const moon = ctx.createRadialGradient(
    width * 0.26,
    height * 0.4,
    5,
    width * 0.26,
    height * 0.4,
    150,
  );
  moon.addColorStop(0, 'rgba(231,214,188,0.95)');
  moon.addColorStop(0.1, 'rgba(220,196,168,0.42)');
  moon.addColorStop(1, 'rgba(220,196,168,0)');
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, width, height);
  // Layered hills, far to near.
  const layers: [number, string, number][] = [
    [0.66, '#2a211d', 26],
    [0.74, '#221a17', 34],
    [0.84, '#191311', 44],
    [0.94, '#13100e', 52],
  ];
  for (const [level, tone, amplitude] of layers) {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 8) {
      const y =
        height * level +
        Math.sin(x * 0.006 + level * 40) * amplitude +
        Math.sin(x * 0.017 + level * 90) * amplitude * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }
  // Mist along the far ridge.
  const mist = ctx.createLinearGradient(0, height * 0.6, 0, height * 0.8);
  mist.addColorStop(0, 'rgba(201,143,148,0)');
  mist.addColorStop(0.5, 'rgba(201,143,148,0.1)');
  mist.addColorStop(1, 'rgba(201,143,148,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, height * 0.55, width, height * 0.3);

  // Bake the blur, then dither.
  const final = document.createElement('canvas');
  final.width = width;
  final.height = height;
  const out = final.getContext('2d')!;
  out.filter = 'blur(14px)';
  out.drawImage(paint, -20, -20, width + 40, height + 40);
  out.filter = 'none';
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const image = out.getImageData(0, 0, width, height);
  const data = image.data;
  const levels = 15;
  const step = 255 / levels;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const threshold = ((bayer[(y % 4) * 4 + (x % 4)] ?? 8) / 16 - 0.5) * step;
      for (let channel = 0; channel < 3; channel += 1) {
        const value = data[index + channel] ?? 0;
        data[index + channel] = Math.max(
          0,
          Math.min(255, Math.round((value + threshold) / step) * step),
        );
      }
    }
  }
  out.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(final);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft radial sprite for pollen motes. */
function moteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(233,214,180,0.9)');
  glow.addColorStop(0.35, 'rgba(224,196,160,0.32)');
  glow.addColorStop(1, 'rgba(224,196,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export class BloomScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  private readonly flowers: Flower[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly pollen: THREE.Points;
  private readonly pollenBase: Float32Array;
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private stage: 'intro' | 'input' = 'intro';
  private stageBlend = 0;
  private pointer = { x: 0, y: 0 };
  private pointerEased = { x: 0, y: 0 };
  private raf = 0;
  private start = performance.now();
  private last = performance.now();
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.fog = new THREE.Fog(new THREE.Color('#151110'), 7, 20);

    // Backdrop plane, far enough for a whisper of parallax.
    const backdropTexture = landscapeTexture();
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 28),
      new THREE.MeshBasicMaterial({ map: backdropTexture, fog: false }),
    );
    backdrop.position.set(0, 1.4, -16);
    this.scene.add(backdrop);
    this.disposables.push(backdrop.geometry, backdrop.material, backdropTexture);

    // Ground: a dark, soft-edged disc that seats the meadow.
    const groundCanvas = document.createElement('canvas');
    groundCanvas.width = 256;
    groundCanvas.height = 256;
    const groundCtx = groundCanvas.getContext('2d')!;
    const groundGlow = groundCtx.createRadialGradient(128, 128, 10, 128, 128, 128);
    groundGlow.addColorStop(0, '#171210');
    groundGlow.addColorStop(0.6, '#110e0d');
    groundGlow.addColorStop(1, 'rgba(16,13,12,0)');
    groundCtx.fillStyle = groundGlow;
    groundCtx.fillRect(0, 0, 256, 256);
    const groundTexture = new THREE.CanvasTexture(groundCanvas);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(9, 40),
      new THREE.MeshBasicMaterial({ map: groundTexture, transparent: true, depthWrite: false }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2.25;
    this.scene.add(ground);
    this.disposables.push(ground.geometry, ground.material, groundTexture);

    // Light like the last hour of dusk.
    const hemisphere = new THREE.HemisphereLight('#5a4640', '#171311', 0.85);
    const key = new THREE.DirectionalLight('#e8c39a', 1.5);
    key.position.set(3.5, 4.5, 4);
    const rim = new THREE.DirectionalLight('#9eae9d', 0.55);
    rim.position.set(-4, 2.5, -3);
    this.scene.add(hemisphere, key, rim);

    this.buildMeadow();

    // Pollen drifting through the light.
    const count = 70;
    this.pollenBase = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      this.pollenBase[i * 3] = (hash(i * 3.1) - 0.5) * 9;
      this.pollenBase[i * 3 + 1] = -2 + hash(i * 7.7) * 4.4;
      this.pollenBase[i * 3 + 2] = -3 + hash(i * 5.3) * 5;
    }
    const pollenGeometry = new THREE.BufferGeometry();
    pollenGeometry.setAttribute('position', new THREE.BufferAttribute(this.pollenBase.slice(), 3));
    const pollenTexture = moteTexture();
    const pollenMaterial = new THREE.PointsMaterial({
      size: 0.055,
      map: pollenTexture,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.pollen = new THREE.Points(pollenGeometry, pollenMaterial);
    this.scene.add(this.pollen);
    this.disposables.push(pollenGeometry, pollenMaterial, pollenTexture);

    this.resize();
    addEventListener('resize', this.resize);
    addEventListener('pointermove', this.move);
    this.last = performance.now();
    this.frame(this.last);
  }

  setStage(stage: 'intro' | 'input'): void {
    this.stage = stage;
    if (this.reduced) this.stageBlend = stage === 'input' ? 1 : 0;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    removeEventListener('pointermove', this.move);
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
  }

  private buildMeadow(): void {
    const stemMaterial = new THREE.MeshStandardMaterial({ color: '#33402f', roughness: 0.85 });
    const leafMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    this.disposables.push(stemMaterial, leafMaterial);
    for (let i = 0; i < PLACEMENTS.length; i += 1) {
      const [x, z, height, speciesIndex, lean] = PLACEMENTS[i]!;
      this.flowers.push(
        this.buildFlower(
          new THREE.Vector3(x, -2.25, z),
          height,
          SPECIES[speciesIndex]!,
          lean,
          i,
          stemMaterial,
          leafMaterial,
        ),
      );
    }
    // A few bare grass blades between the flowers.
    for (let i = 0; i < 10; i += 1) {
      const bx = -3.8 + hash(i * 13.7) * 3.4;
      const bz = -1.2 + hash(i * 9.1) * 2.4;
      const bh = 0.5 + hash(i * 4.3) * 0.9;
      const blade = new THREE.Mesh(leafGeometry(bh, 0.03 + hash(i) * 0.02), leafMaterial);
      blade.position.set(bx, -2.25, bz);
      blade.rotation.set(0.2 - hash(i * 2.2) * 0.4, hash(i * 6.6) * Math.PI * 2, 0);
      this.scene.add(blade);
      this.disposables.push(blade.geometry);
    }
  }

  private buildFlower(
    position: THREE.Vector3,
    height: number,
    species: FlowerSpecies,
    lean: number,
    index: number,
    stemMaterial: THREE.MeshStandardMaterial,
    leafMaterial: THREE.MeshStandardMaterial,
  ): Flower {
    const root = new THREE.Group();
    root.position.copy(position);
    this.scene.add(root);

    const tip = new THREE.Vector3(lean * height, height, lean * -0.4);
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(lean * 0.25, height * 0.4, 0.05),
      new THREE.Vector3(lean * 0.7, height * 0.78, -0.04),
      tip,
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 18, 0.022, 6), stemMaterial);
    root.add(stem);
    this.disposables.push(stem.geometry);

    for (let l = 0; l < 2; l += 1) {
      const leaf = new THREE.Mesh(
        leafGeometry(0.45 + hash(index * 3 + l) * 0.3, 0.09),
        leafMaterial,
      );
      const at = stemCurve.getPoint(0.24 + l * 0.24);
      leaf.position.copy(at);
      leaf.rotation.set(0.5 + hash(index + l * 7) * 0.4, hash(index * 5 + l) * Math.PI * 2, 0.4);
      root.add(leaf);
      this.disposables.push(leaf.geometry);
    }

    const head = new THREE.Group();
    head.position.copy(tip);
    // Heads tip forward toward the viewer so every bloom reads as a bowl of
    // petals, never a silhouette star.
    head.rotation.set(0.6 + hash(index * 1.7) * 0.35, (hash(index * 2.9) - 0.5) * 1.1, 0);
    root.add(head);

    // Heart of the flower: a small mound and a ring of anthers.
    const heartMaterial = new THREE.MeshStandardMaterial({
      color: species.heart,
      roughness: 0.5,
      emissive: species.heart,
      emissiveIntensity: 0.25,
    });
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), heartMaterial);
    heart.scale.y = 0.7;
    head.add(heart);
    this.disposables.push(heart.geometry, heartMaterial);
    const antherMaterial = new THREE.MeshStandardMaterial({
      color: '#e6cf9a',
      roughness: 0.4,
      emissive: '#c9a36a',
      emissiveIntensity: 0.5,
    });
    const anthers = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.016, 6, 6),
      antherMaterial,
      10,
    );
    const matrix = new THREE.Matrix4();
    for (let a = 0; a < 10; a += 1) {
      const angle = (a / 10) * Math.PI * 2;
      matrix.setPosition(Math.cos(angle) * 0.07, 0.045 + hash(a) * 0.02, Math.sin(angle) * 0.07);
      anthers.setMatrixAt(a, matrix);
    }
    head.add(anthers);
    this.disposables.push(anthers.geometry, antherMaterial);

    const petalMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.55,
      side: THREE.DoubleSide,
      emissive: species.tip,
      emissiveIntensity: 0.06,
    });
    this.disposables.push(petalMaterial);
    const petals: Flower['petals'] = [];
    const whorls: [number, number, number, number][] = [
      [species.outer, 1, -0.82, 0],
      [species.inner, 0.66, -1.08, Math.PI / species.inner],
    ];
    for (const [petalCount, scale, openAngle, offset] of whorls) {
      const geometry = petalGeometry(
        species.petalLength * scale,
        species.petalWidth * scale,
        species.cup * scale,
        species.base,
        species.tip,
      );
      this.disposables.push(geometry);
      for (let p = 0; p < petalCount; p += 1) {
        const pivot = new THREE.Group();
        pivot.rotation.y = (p / petalCount) * Math.PI * 2 + offset;
        const petal = new THREE.Mesh(geometry, petalMaterial);
        petal.rotation.z = (hash(index * 17 + p * 2.7) - 0.5) * 0.16;
        petal.rotation.y = (hash(index * 23 + p * 5.1) - 0.5) * 0.1;
        const holder = new THREE.Group();
        holder.add(petal);
        holder.position.y = 0.012;
        pivot.add(holder);
        head.add(pivot);
        petals.push({
          pivot: holder,
          closed: -1.38,
          open: openAngle + (hash(index * 31 + p) - 0.5) * 0.12,
          stagger: p * 0.016 + hash(p * 3.3) * 0.05,
        });
        holder.rotation.x = -1.38;
      }
    }
    return {
      root,
      head,
      petals,
      delay: 0.9 + index * 0.55,
      duration: 3.6 + hash(index * 8.8) * 1.4,
      phase: hash(index * 4.4) * Math.PI * 2,
      sway: 0.35 + hash(index * 6.1) * 0.4,
    };
  }

  private readonly move = (event: PointerEvent): void => {
    this.pointer.x = (event.clientX / innerWidth) * 2 - 1;
    this.pointer.y = (event.clientY / innerHeight) * 2 - 1;
  };

  private readonly resize = (): void => {
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const delta = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const t = (now - this.start) / 1000;

    // Stage drift: the chooser pulls back and lets the meadow settle low.
    const targetBlend = this.stage === 'input' ? 1 : 0;
    this.stageBlend += (targetBlend - this.stageBlend) * (1 - Math.exp(-delta * 2.2));
    if (!this.reduced) {
      this.pointerEased.x += (this.pointer.x - this.pointerEased.x) * (1 - Math.exp(-delta * 3));
      this.pointerEased.y += (this.pointer.y - this.pointerEased.y) * (1 - Math.exp(-delta * 3));
    }
    const blend = easeOutCubic(this.stageBlend);
    const camX = 0.5 - blend * 0.55 + this.pointerEased.x * 0.22;
    const camY = -0.15 + blend * 0.85 + this.pointerEased.y * -0.14;
    const camZ = 6.4 + blend * 2.2;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(-1 - blend * 1.15, -0.75 - blend * 0.6, 0);

    const timeScale = this.reduced ? 0 : 1;
    for (const flower of this.flowers) {
      const openness = this.reduced ? 1 : easeOutCubic((t - flower.delay) / flower.duration);
      const growth = this.reduced ? 1 : easeOutCubic((t - flower.delay * 0.55) / 2.2);
      flower.root.scale.setScalar(Math.max(0.001, growth));
      flower.root.rotation.z = Math.sin(t * flower.sway * timeScale + flower.phase) * 0.022;
      flower.root.rotation.x = Math.cos(t * flower.sway * 0.7 * timeScale + flower.phase) * 0.014;
      const breathe = Math.sin(t * 0.6 * timeScale + flower.phase) * 0.018;
      for (const petal of flower.petals) {
        const local = easeOutCubic(
          (t - flower.delay - petal.stagger * flower.duration) / flower.duration,
        );
        const open = this.reduced ? 1 : Math.min(openness, local);
        petal.pivot.rotation.x = petal.closed + (petal.open - petal.closed) * open + breathe * open;
      }
    }

    if (!this.reduced) {
      const positions = this.pollen.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i += 1) {
        const baseX = this.pollenBase[i * 3]!;
        const baseY = this.pollenBase[i * 3 + 1]!;
        const baseZ = this.pollenBase[i * 3 + 2]!;
        const wander = t * (0.05 + hash(i) * 0.05);
        positions.setXYZ(
          i,
          baseX + Math.sin(wander + i) * 0.5,
          -2 + ((((baseY + 2 + t * (0.045 + hash(i * 2.2) * 0.05)) % 4.4) + 4.4) % 4.4),
          baseZ + Math.cos(wander * 0.8 + i * 2) * 0.4,
        );
      }
      positions.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
  };
}
