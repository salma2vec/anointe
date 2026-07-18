import * as THREE from 'three';

export class PingPongTargets {
  private targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private index = 0;
  constructor(width: number, height: number, type: THREE.TextureDataType = THREE.HalfFloatType) {
    const options: THREE.RenderTargetOptions = {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.targets = [
      new THREE.WebGLRenderTarget(width, height, options),
      new THREE.WebGLRenderTarget(width, height, options),
    ];
  }
  get read(): THREE.WebGLRenderTarget {
    return this.targets[this.index]!;
  }
  get write(): THREE.WebGLRenderTarget {
    return this.targets[1 - this.index]!;
  }
  swap(): void {
    this.index = 1 - this.index;
  }
  resize(width: number, height: number): void {
    this.targets[0].setSize(width, height);
    this.targets[1].setSize(width, height);
  }
  dispose(): void {
    this.targets[0].dispose();
    this.targets[1].dispose();
  }
}
