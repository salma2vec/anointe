export type SpatialForce = 'sky' | 'human' | 'earth';

export interface TriadicSpatialState {
  sky: number;
  human: number;
  earth: number;
  dominantForce: SpatialForce;
  intervalTension: number;
  asymmetry: number;
  verticalReach: number;
  groundingMass: number;
}

export class TriadicComposer {
  private readonly state: TriadicSpatialState = {
    sky: 0.42,
    human: 0.35,
    earth: 0.23,
    dominantForce: 'sky',
    intervalTension: 0.5,
    asymmetry: 0.67,
    verticalReach: 0.64,
    groundingMass: 0.28,
  };

  update(earth: number, human: number, sky: number): TriadicSpatialState {
    const total = Math.max(0.001, earth + human + sky);
    this.state.earth += (earth / total - this.state.earth) * 0.06;
    this.state.human += (human / total - this.state.human) * 0.06;
    this.state.sky += (sky / total - this.state.sky) * 0.06;
    const values: [SpatialForce, number][] = [
      ['earth', this.state.earth],
      ['human', this.state.human],
      ['sky', this.state.sky],
    ];
    values.sort((a, b) => b[1] - a[1]);
    this.state.dominantForce = values[0]?.[0] ?? 'sky';
    this.state.intervalTension = Math.abs(this.state.sky - this.state.earth);
    this.state.verticalReach = 0.45 + this.state.sky * 0.5;
    this.state.groundingMass = 0.12 + this.state.earth * 0.72;
    return this.state;
  }
}
