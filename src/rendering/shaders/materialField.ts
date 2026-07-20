/**
 * ANOINTE shader suite — four passes, all in the fairytale gamut.
 *
 * 1. Trail simulation: a ping-pong feedback buffer advected by a gentle wind
 *    field. Melodic run direction and note density steer the wind; the pedal
 *    slows decay so matter remembers; silence dries the pigment.
 * 2. Note forms: one instanced draw. Each instance is a rose-curve body whose
 *    petal count is the pitch class, size the velocity, bloom the key hold.
 * 3. Ligatures: luminous arcs between co-sounding notes — the chord made
 *    visible. Interval dissonance warms the arc from silver toward ember.
 * 4. Composite: warm charcoal ground breathing with the audio bands, the
 *    trail buffer tone-mapped over it, film grain and vignette on top.
 */

const NOISE = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float value = 0.0;
    float weight = 0.55;
    for (int i = 0; i < 3; i++) {
      value += weight * noise3(p);
      p = p * 2.03 + vec3(1.7, 3.1, 2.3);
      weight *= 0.5;
    }
    return value;
  }
`;

export const fullscreenVertexShader = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const trailSimFragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uPrev;
  uniform vec2 uTexel;
  uniform float uDelta;
  uniform float uDecay;
  uniform vec2 uWind;
  uniform float uFlow;
  uniform float uRise;
  uniform float uTime;
  in vec2 vUv;
  out vec4 outColor;
  ${NOISE}
  void main() {
    vec2 uv = vUv;
    // Curl of a noise potential: divergence-free flow, so deposited pigment
    // swirls and folds like ink in still water instead of merely drifting.
    float e = 0.014;
    float nUp = noise3(vec3((uv + vec2(0.0, e)) * 3.0, uTime * 0.045));
    float nDown = noise3(vec3((uv - vec2(0.0, e)) * 3.0, uTime * 0.045));
    float nRight = noise3(vec3((uv + vec2(e, 0.0)) * 3.0, uTime * 0.045));
    float nLeft = noise3(vec3((uv - vec2(e, 0.0)) * 3.0, uTime * 0.045));
    vec2 flow = vec2(nUp - nDown, nLeft - nRight) * (uFlow * 12.0);
    flow.y += (uv.y - 0.42) * uRise;
    flow += uWind;
    vec2 src = uv - flow * uDelta * 60.0;
    vec3 pigment = texture(uPrev, src).rgb * 0.6;
    vec2 t = uTexel * 1.4;
    pigment += texture(uPrev, src + vec2(t.x, 0.0)).rgb * 0.1;
    pigment += texture(uPrev, src - vec2(t.x, 0.0)).rgb * 0.1;
    pigment += texture(uPrev, src + vec2(0.0, t.y)).rgb * 0.1;
    pigment += texture(uPrev, src - vec2(0.0, t.y)).rgb * 0.1;
    pigment = max(pigment - 0.0007, 0.0) * uDecay;
    outColor = vec4(pigment, 1.0);
  }
`;

/**
 * Forms live in a shallow 3D field now — earth voices near, sky voices far —
 * and are billboarded in view space so the camera can drift, tilt, and dolly
 * around the score while every rose still faces the listener.
 */
export const formVertexShader = /* glsl */ `
  in vec3 aCenter;
  in float aRadius;
  in float aAge;
  in vec3 aTint;
  in vec3 aTint2;
  in vec4 aState;
  in vec4 aMisc;
  uniform float uFormScale;
  out vec2 vLocal;
  out float vAge;
  out vec3 vTint;
  out vec3 vTint2;
  out vec4 vState;
  out vec4 vMisc;
  void main() {
    vLocal = position.xy;
    vAge = aAge;
    vTint = aTint;
    vTint2 = aTint2;
    vState = aState;
    vMisc = aMisc;
    // The quad itself dilates as the drop diffuses outward through the water.
    float grow = (1.0 + aState.y * 0.42 + aState.x * 0.14) *
      (0.66 + 0.62 * (1.0 - exp(-aAge * 0.45)));
    vec4 centerView = modelViewMatrix * vec4(aCenter, 1.0);
    centerView.xyz += vec3(position.xy * aRadius * grow * uFormScale, 0.0);
    gl_Position = projectionMatrix * centerView;
  }
`;

/**
 * aState = (energy, sustain 0..1, release seconds, presence)
 * aMisc  = (seed, axis, tension, held)
 * aAge   = seconds since the strike
 *
 * Every note is a drop of ink falling into still water. The strike lands as
 * a tight, saturated core; from it an annular front expands with age — the
 * vortex ring — while the water shears the pigment into spiral curls, washes
 * of turbulence trail inside the front, and a buoyant plume streams upward
 * off the drop. Nothing is radially symmetric: the front is measured in
 * spiral-sheared, domain-warped space and biased to one side, so it billows
 * and fingers like the real thing, and it KEEPS diffusing after the finger
 * lifts. Two palette tints marble through the washes, dense pigment absorbs
 * toward saturation at the front, and the density field's own gradient gives
 * the ink its dimensional, wet-lit surface.
 */
export const formFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uMetal;
  uniform float uMutation;
  uniform float uPedal;
  uniform float uGain;
  uniform vec3 uHighlight;
  in vec2 vLocal;
  in float vAge;
  in vec3 vTint;
  in vec3 vTint2;
  in vec4 vState;
  in vec4 vMisc;
  out vec4 outColor;
  ${NOISE}
  void main() {
    float r = length(vLocal);
    if (r > 1.0) discard;
    float energy = vState.x;
    float sustain = vState.y;
    float release = vState.z;
    float presence = vState.w;
    float seed = vMisc.x;
    float axis = vMisc.y;
    float tension = vMisc.z;
    float held = vMisc.w;
    float age = vAge;

    // Held notes and the pedal keep feeding the drop.
    float spread = clamp(
      smoothstep(0.35, 0.95, sustain) * (0.55 + 0.45 * held) + uPedal * 0.3 * presence,
      0.0, 1.0);

    // Pitch class leans the drop along its own axis.
    vec2 ca = vec2(cos(axis), sin(axis));
    vec2 p = vec2(dot(vLocal, ca), dot(vLocal, vec2(-ca.y, ca.x)));
    p *= vec2(1.0 - 0.16 * tension, 1.0 + 0.16 * tension);

    // The water drags the ink into spiral curls as the drop ages.
    float curlDir = fract(seed * 7.31) > 0.5 ? 1.0 : -1.0;
    float swirl = curlDir * (0.7 + tension * 0.9 + uMutation * 0.5) *
      (1.0 - exp(-age * 0.4)) * (0.35 + r);
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec2 q = mat2(cs, -sn, sn, cs) * p;

    // The blob outline is random BY CONSTRUCTION: every direction owns a
    // stable random radius, sampled on the direction shell and recontrasted
    // hard, so the resting shape is a lumpy blot — never a circle.
    vec2 dir = r > 1e-4 ? vLocal / r : vec2(0.0, 1.0);
    float lump = fbm(vec3(dir * (1.3 + fract(seed * 3.17)) + seed * 43.0,
      seed * 9.0 + age * 0.025));
    float shape = clamp(1.0 + (lump - 0.48) * 3.4 * (0.42 + spread * 0.12), 0.45, 1.45);

    // Billowing: recontrasted domain warp before any distance is measured.
    vec2 billow = (vec2(
      fbm(vec3(q * 2.4 + seed * 19.0, uTime * 0.04 + age * 0.05)),
      fbm(vec3(q * 2.4 - seed * 11.0, uTime * 0.04 + age * 0.05 + 5.0))) - 0.5) * 2.4;
    vec2 w = q + billow * (0.2 + spread * 0.12 + min(age * 0.02, 0.12));
    float wr = length(w);

    // The vortex front expands quickly, then slows; it thickens as it goes.
    float waveR = (0.18 + 0.37 * (1.0 - exp(-age * 0.45))) * (0.8 + sustain * 0.35) * shape;
    float frontWidth = max(6.5 - spread * 2.0 - min(age * 0.4, 2.4), 3.2);
    float front = exp(-pow((wr - waveR) * frontWidth, 2.0));
    // One-sided bias: real drops billow harder on one flank.
    front *= 0.55 + 0.75 * clamp(billow.x * 0.5 + 0.5, 0.0, 1.0);

    // Turbulent washes trail inside the front.
    float turb = fbm(vec3(w * 3.2 + seed * 31.0, uTime * 0.05 + age * 0.04));
    float wash = smoothstep(waveR * 1.02, waveR * 0.15, wr) * (0.35 + 0.65 * turb);

    // A buoyant plume streams upward off the drop, developing after impact.
    float plume = exp(-pow(p.x * (5.0 - spread * 1.5), 2.0)) *
      smoothstep(-0.05, 0.4, p.y) * (1.0 - smoothstep(waveR * 0.9, waveR * 1.9, p.y)) *
      (0.35 + 0.65 * turb);
    plume *= smoothstep(0.25, 1.4, age);

    float ink = front * (0.8 + energy * 0.5) + wash * 0.75 + plume * 0.6;
    ink *= 1.0 - smoothstep(0.9, 1.0, r);

    float body = smoothstep(0.07, 0.3, ink);
    float thickness = smoothstep(0.3, 0.8, ink);
    float flash = energy * energy;

    // Marbled pigment: the note's tint and its fifth's swirl in the washes;
    // dense ink at the front absorbs toward deep saturation.
    vec3 pigment = mix(vTint, vTint2, smoothstep(0.3, 0.7, turb));
    float vein = smoothstep(0.4, 0.46, turb) * smoothstep(0.56, 0.5, turb);
    pigment = mix(pigment, pigment * 0.34, vein * 0.7);
    pigment = mix(pigment, pigment * 1.28 + uHighlight * 0.07,
      smoothstep(0.74, 0.92, turb) * 0.5);
    pigment = mix(pigment, pigment * pigment * 1.55, min(front + thickness, 1.0) * 0.55);

    // The density field's gradient is the wet surface.
    vec2 inkGrad = vec2(dFdx(ink), dFdy(ink));
    vec3 normal = normalize(vec3(inkGrad * 5.0, 1.0));
    vec3 keyLight = normalize(vec3(-0.5, 0.62, 0.6));
    float wrap = clamp((dot(normal, keyLight) + 0.48) / 1.48, 0.0, 1.0);
    float gleam = pow(max(dot(normal, normalize(keyLight + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);

    vec3 lit = pigment * (0.36 + wrap * 0.78);
    lit += uHighlight * gleam * (0.14 + uMetal * 0.3) * (0.4 + flash * 0.7) * thickness;
    lit += pigment * exp(-wr * wr * 9.0) * energy * 0.5;
    // Released ink dries toward its stain, but keeps its shape.
    lit = mix(lit, lit * vec3(0.94, 0.9, 0.86), min(release * 0.18, 0.5));

    vec3 col = lit * body;
    float alpha = clamp(body * 0.92 + ink * 0.3, 0.0, 1.0) * presence;
    outColor = vec4(col * presence * uGain, alpha);
  }
`;

export const arcVertexShader = /* glsl */ `
  in vec3 aStart;
  in vec3 aEnd;
  in vec4 aArc;
  uniform float uWidth;
  out vec2 vLine;
  out vec4 vArc;
  void main() {
    float along = position.x * 0.5 + 0.5;
    vec3 a = (modelViewMatrix * vec4(aStart, 1.0)).xyz;
    vec3 b = (modelViewMatrix * vec4(aEnd, 1.0)).xyz;
    vec3 p = mix(a, b, along);
    vec3 dir = normalize(b - a + vec3(1e-4, 0.0, 0.0));
    vec3 across = normalize(cross(dir, vec3(0.0, 0.0, 1.0)) + vec3(0.0, 1e-4, 0.0));
    p += across * (position.y * uWidth);
    p.y -= sin(3.14159 * along) * aArc.w;
    vLine = vec2(along, position.y);
    vArc = aArc;
    gl_Position = projectionMatrix * vec4(p, 1.0);
  }
`;

/** aArc = (strength, dissonance 0..1, phase, sag) */
export const arcFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uGain;
  uniform vec3 uInkA;
  uniform vec3 uInkB;
  in vec2 vLine;
  in vec4 vArc;
  out vec4 outColor;
  void main() {
    float across = vLine.y;
    float along = vLine.x;
    float strength = vArc.x;
    float dissonance = vArc.y;
    float phase = vArc.z;
    float line = exp(-across * across * 7.0);
    float shimmer = 0.72 + 0.28 * sin(along * 22.0 - uTime * 2.6 + phase * 6.2831);
    float endFade = smoothstep(0.0, 0.10, along) * smoothstep(1.0, 0.90, along);
    vec3 col = mix(uInkA, uInkB, dissonance) * line * shimmer * endFade * strength;
    outColor = vec4(col * uGain, line * strength * endFade);
  }
`;

export const compositeFragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uTrail;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform vec4 uAudio;
  uniform float uSilence;
  uniform float uRestraint;
  uniform float uMetal;
  uniform float uBlush;
  uniform float uCharcoal;
  uniform float uPorcelain;
  uniform vec4 uGesture;
  uniform float uVignette;
  uniform vec2 uCamDrift;
  uniform vec3 uHazeA;
  uniform vec3 uHazeB;
  uniform vec3 uHazeC;
  in vec2 vUv;
  out vec4 outColor;
  ${NOISE}
  void main() {
    vec2 uv = vUv;
    vec2 centered = uv * 2.0 - 1.0;
    vec2 drifted = uv + uCamDrift * vec2(0.4, 0.3);
    vec3 deep = vec3(0.052, 0.043, 0.038) * (1.0 - uCharcoal * 0.35);
    vec3 upper = vec3(0.086, 0.068, 0.058);
    vec3 bg = mix(deep, upper, smoothstep(-1.1, 1.0, centered.y));
    float emberHaze = fbm(vec3(drifted * 1.6, uTime * 0.015));
    bg += uHazeA * emberHaze * (0.30 + uAudio.x * 0.9);
    bg += uHazeB * fbm(vec3(drifted * 2.3 + 7.0, uTime * 0.011)) *
      (0.18 + uAudio.y * 0.7);
    bg += uHazeC * (0.12 + uAudio.z * 0.55) * smoothstep(0.2, 0.9, uv.y) *
      (0.5 + uPorcelain * 0.7);
    vec3 trail = texture(uTrail, uv).rgb;
    float exposure = mix(1.35, 0.6, uRestraint);
    trail = 1.0 - exp(-trail * exposure);
    float luma = dot(trail, vec3(0.299, 0.587, 0.114));
    vec3 dried = mix(trail, luma * vec3(0.62, 0.58, 0.52), 0.7);
    trail = mix(trail, dried, uSilence * 0.8);
    trail *= 1.0 - uSilence * 0.28;
    trail = mix(trail, trail * vec3(1.09, 0.97, 0.92), uGesture.x * uBlush);
    trail *= 0.85 + uGesture.y * 0.4 + uPorcelain * 0.1 + uMetal * 0.05;
    vec3 color = bg + trail;
    float grain = hash31(vec3(uv * uResolution, mod(uTime, 64.0)));
    color += (grain - 0.5) * (0.015 + uGesture.z * 0.02);
    // A whisper of scanline keeps the studio in the same CRT world as the opening.
    color *= 1.0 - 0.02 * (0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159));
    float vig = smoothstep(1.65, uVignette, length(centered * vec2(0.82, 1.0)));
    color *= 0.58 + vig * 0.5;
    color = pow(max(color, 0.0), vec3(0.94));
    outColor = vec4(color, 1.0);
  }
`;
