import * as THREE from 'three';

/**
 * Small living emblems beside each input choice, all cut from the fairytale
 * world: a bellflower that listens, a row of sprouting keys, a year-ring disc,
 * a firefly circling a reed. Every animation is built from periodic functions
 * so the loops are seamless; all instances share one animation ticker.
 */
export type EmblemKind = 'microphone' | 'midi' | 'audio' | 'silent';

interface EmblemInstance {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update: (t: number) => void;
  disposables: { dispose(): void }[];
}

const instances = new Set<EmblemInstance>();
let raf = 0;
const start = performance.now();

const tick = (): void => {
  raf = requestAnimationFrame(tick);
  const t = (performance.now() - start) / 1000;
  for (const instance of instances) {
    instance.update(t);
    instance.renderer.render(instance.scene, instance.camera);
  }
};

const glowTexture = (() => {
  let cached: THREE.CanvasTexture | null = null;
  return (): THREE.CanvasTexture => {
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(240,220,170,1)');
    glow.addColorStop(0.3, 'rgba(230,200,140,0.4)');
    glow.addColorStop(1, 'rgba(230,200,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    cached = new THREE.CanvasTexture(canvas);
    return cached;
  };
})();

/** Mount an emblem on a canvas. Returns a dispose function. */
export function createEmblem(canvas: HTMLCanvasElement, kind: EmblemKind): () => void {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.style.display = 'none';
    return () => undefined;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const size = canvas.clientWidth || 72;
  renderer.setSize(size, size, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  camera.position.set(0, 0.32, 2.7);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight('#5a4640', '#171311', 1.1));
  const key = new THREE.DirectionalLight('#e8c39a', 1.7);
  key.position.set(2, 3, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#9eae9d', 0.7);
  rim.position.set(-2.5, 1, -2);
  scene.add(rim);

  const disposables: EmblemInstance['disposables'] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const standard = (options: THREE.MeshStandardMaterialParameters) =>
    track(new THREE.MeshStandardMaterial(options));

  let update: (t: number) => void;
  if (kind === 'microphone') {
    // A bellflower turned toward the listener, breathing ripples of sound in.
    const group = new THREE.Group();
    const bellPoints: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i += 1) {
      const u = i / 12;
      bellPoints.push(new THREE.Vector2(0.04 + Math.pow(u, 1.6) * 0.42, u * 0.72));
    }
    const bell = new THREE.Mesh(
      track(new THREE.LatheGeometry(bellPoints, 20)),
      standard({
        color: '#c98f94',
        roughness: 0.55,
        side: THREE.DoubleSide,
        emissive: '#5d3038',
        emissiveIntensity: 0.3,
      }),
    );
    bell.rotation.z = Math.PI;
    bell.rotation.x = -0.6;
    bell.position.y = 0.32;
    group.add(bell);
    const heart = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.08, 10, 10)),
      standard({ color: '#e6cf9a', emissive: '#c9a36a', emissiveIntensity: 0.8, roughness: 0.4 }),
    );
    heart.position.set(0, 0.18, 0.16);
    group.add(heart);
    const stem = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.02, 0.03, 0.9, 6)),
      standard({ color: '#33402f', roughness: 0.85 }),
    );
    stem.position.y = -0.45;
    group.add(stem);
    const rippleMaterials: THREE.MeshBasicMaterial[] = [];
    const rippleMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i += 1) {
      const material = track(
        new THREE.MeshBasicMaterial({ color: '#d7d3c8', transparent: true, opacity: 0 }),
      );
      const ripple = new THREE.Mesh(track(new THREE.TorusGeometry(0.5, 0.012, 8, 40)), material);
      ripple.rotation.x = -0.6 + Math.PI / 2;
      ripple.position.set(0, 0.55, 0.35);
      rippleMaterials.push(material);
      rippleMeshes.push(ripple);
      group.add(ripple);
    }
    group.position.y = -0.14;
    group.scale.setScalar(1.15);
    scene.add(group);
    update = (t) => {
      group.rotation.y = Math.sin(t * 0.7) * 0.24;
      group.rotation.z = Math.sin(t * 0.5 + 1) * 0.05;
      for (let i = 0; i < 3; i += 1) {
        const phase = (((t * 0.45 + i / 3) % 1) + 1) % 1;
        const scale = 1.5 - phase;
        rippleMeshes[i]!.scale.setScalar(Math.max(0.2, scale));
        rippleMaterials[i]!.opacity = Math.sin(phase * Math.PI) * 0.4;
      }
    };
  } else if (kind === 'midi') {
    // Seven key-sprouts playing a slow arpeggio that never resolves.
    const group = new THREE.Group();
    const keys: THREE.Mesh[] = [];
    const keyGeometry = track(new THREE.BoxGeometry(0.17, 0.52, 0.2));
    for (let i = 0; i < 7; i += 1) {
      const raised = i === 1 || i === 3 || i === 5;
      const key = new THREE.Mesh(
        keyGeometry,
        standard({
          color: raised ? '#2a2320' : '#e5ddcc',
          roughness: raised ? 0.7 : 0.45,
          emissive: raised ? '#c9a36a' : '#8a6a52',
          emissiveIntensity: 0.08,
        }),
      );
      key.position.set(-0.63 + i * 0.21, raised ? 0.16 : 0, raised ? -0.1 : 0);
      keys.push(key);
      group.add(key);
    }
    group.rotation.set(0.5, -0.45, 0.06);
    group.scale.setScalar(1.3);
    scene.add(group);
    update = (t) => {
      group.rotation.y = -0.45 + Math.sin(t * 0.4) * 0.1;
      for (let i = 0; i < keys.length; i += 1) {
        const dip = Math.pow(Math.max(0, Math.sin(t * 1.8 - i * 0.85)), 6);
        const base = i === 1 || i === 3 || i === 5 ? 0.16 : 0;
        keys[i]!.position.y = base - dip * 0.12;
        const material = keys[i]!.material as THREE.MeshStandardMaterial;
        material.emissiveIntensity = 0.08 + dip * 0.9;
      }
    };
  } else if (kind === 'audio') {
    // A year-ring disc — a recording made of seasons — slowly revolving.
    const group = new THREE.Group();
    const disc = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 40)),
      standard({ color: '#6b4a32', roughness: 0.75 }),
    );
    group.add(disc);
    for (let i = 0; i < 4; i += 1) {
      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.14 + i * 0.135, 0.012, 6, 48)),
        standard({
          color: i % 2 === 0 ? '#9eae9d' : '#a8795b',
          roughness: 0.6,
          emissive: i % 2 === 0 ? '#3a473b' : '#4a3020',
          emissiveIntensity: 0.35,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.045;
      disc.add(ring);
    }
    const hub = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.06, 10, 10)),
      standard({ color: '#e6cf9a', emissive: '#c9a36a', emissiveIntensity: 0.7 }),
    );
    hub.position.y = 0.06;
    disc.add(hub);
    const stylus = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.014, 0.014, 0.74, 6)),
      standard({ color: '#33402f', roughness: 0.8 }),
    );
    stylus.position.set(0.42, 0.28, 0.1);
    stylus.rotation.z = 1.05;
    group.add(stylus);
    group.rotation.set(0.62, 0, -0.04);
    group.scale.setScalar(1.2);
    scene.add(group);
    update = (t) => {
      disc.rotation.y = t * 0.55;
      group.position.y = Math.sin(t * 0.8) * 0.03;
      stylus.rotation.z = 1.05 + Math.sin(t * 0.8 + 1) * 0.04;
    };
  } else {
    // A firefly keeping a silent reed company.
    const group = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05, -0.75, 0),
      new THREE.Vector3(0.04, -0.2, 0.02),
      new THREE.Vector3(-0.06, 0.35, -0.02),
      new THREE.Vector3(0.1, 0.72, 0),
    ]);
    const reed = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, 16, 0.036, 6)),
      standard({ color: '#4a5a44', roughness: 0.8, emissive: '#243020', emissiveIntensity: 0.4 }),
    );
    group.add(reed);
    const seedHead = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.07, 10, 10)),
      standard({ color: '#c98f94', roughness: 0.6, emissive: '#5d3038', emissiveIntensity: 0.3 }),
    );
    seedHead.scale.y = 1.7;
    seedHead.position.set(0.1, 0.78, 0);
    group.add(seedHead);
    const fireflyMaterial = standard({
      color: '#f0dcaa',
      emissive: '#e0b76a',
      emissiveIntensity: 1.6,
      roughness: 0.3,
    });
    const firefly = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 10, 10)), fireflyMaterial);
    const haloMaterial = track(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const halo = new THREE.Sprite(haloMaterial);
    halo.scale.setScalar(0.42);
    firefly.add(halo);
    group.add(firefly);
    group.scale.setScalar(1.25);
    scene.add(group);
    update = (t) => {
      group.rotation.z = Math.sin(t * 0.6) * 0.05;
      firefly.position.set(
        0.42 * Math.sin(t * 0.9),
        0.1 + 0.3 * Math.sin(t * 1.8 + 1.2),
        0.3 * Math.cos(t * 0.9),
      );
      const pulse = 1.1 + 0.7 * Math.sin(t * 3.6);
      fireflyMaterial.emissiveIntensity = pulse;
      halo.scale.setScalar(0.36 + 0.1 * Math.sin(t * 3.6));
    };
  }

  const instance: EmblemInstance = { renderer, scene, camera, update, disposables };
  instances.add(instance);
  if (instances.size === 1) tick();
  return () => {
    instances.delete(instance);
    if (instances.size === 0) cancelAnimationFrame(raf);
    for (const item of disposables) item.dispose();
    renderer.dispose();
  };
}
