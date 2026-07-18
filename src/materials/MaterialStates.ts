export interface MaterialState {
  roughness: number;
  metallicity: number;
  translucency: number;
  oxidation: number;
  moisture: number;
  grain: number;
  relief: number;
}
export const embossedAluminum: MaterialState = {
  roughness: 0.46,
  metallicity: 0.7,
  translucency: 0,
  oxidation: 0.18,
  moisture: 0,
  grain: 0.72,
  relief: 0.42,
};
export const chasedSilver: MaterialState = {
  roughness: 0.28,
  metallicity: 0.88,
  translucency: 0,
  oxidation: 0.32,
  moisture: 0,
  grain: 0.44,
  relief: 0.28,
};
export const porcelain: MaterialState = {
  roughness: 0.22,
  metallicity: 0,
  translucency: 0.22,
  oxidation: 0,
  moisture: 0.12,
  grain: 0.08,
  relief: 0.35,
};
export const charcoal: MaterialState = {
  roughness: 0.94,
  metallicity: 0,
  translucency: 0,
  oxidation: 0,
  moisture: 0.08,
  grain: 0.92,
  relief: 0.18,
};
export const pigment: MaterialState = {
  roughness: 0.72,
  metallicity: 0,
  translucency: 0.08,
  oxidation: 0,
  moisture: 0.65,
  grain: 0.63,
  relief: 0.03,
};
export const tissue: MaterialState = {
  roughness: 0.38,
  metallicity: 0,
  translucency: 0.62,
  oxidation: 0,
  moisture: 0.34,
  grain: 0.18,
  relief: 0.26,
};
