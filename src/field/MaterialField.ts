import * as THREE from 'three';
import { PingPongTargets } from './PingPongTargets';

export interface MaterialFieldChannels {
  height: number;
  pigment: number;
  charcoal: number;
  metallicity: number;
  roughness: number;
  memory: number;
  moisture: number;
  oxidation: number;
}
export class MaterialField {
  readonly primary: PingPongTargets;
  readonly secondary: PingPongTargets;
  constructor(resolution = 512) {
    this.primary = new PingPongTargets(resolution, resolution, THREE.HalfFloatType);
    this.secondary = new PingPongTargets(resolution, resolution, THREE.HalfFloatType);
  }
  resize(resolution: number): void {
    this.primary.resize(resolution, resolution);
    this.secondary.resize(resolution, resolution);
  }
  dispose(): void {
    this.primary.dispose();
    this.secondary.dispose();
  }
}
