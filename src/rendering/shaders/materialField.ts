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
    vec2 flow = vec2(
      noise3(vec3(uv * 3.2, uTime * 0.05)) - 0.5,
      noise3(vec3(uv * 3.2 + 19.7, uTime * 0.05)) - 0.5
    ) * uFlow;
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
  in vec3 aTint;
  in vec4 aState;
  in vec4 aMisc;
  uniform float uFormScale;
  out vec2 vLocal;
  out vec3 vTint;
  out vec4 vState;
  out vec4 vMisc;
  void main() {
    vLocal = position.xy;
    vTint = aTint;
    vState = aState;
    vMisc = aMisc;
    float grow = 1.0 + aState.y * 0.42 + aState.x * 0.14 + aState.z * 0.2;
    vec4 centerView = modelViewMatrix * vec4(aCenter, 1.0);
    centerView.xyz += vec3(position.xy * aRadius * grow * uFormScale, 0.0);
    gl_Position = projectionMatrix * centerView;
  }
`;

/**
 * aState = (energy, sustain 0..1, release seconds, presence)
 * aMisc  = (seed, petals, tension, held)
 *
 * The strike is a glyph; the sustain is flesh. A quick note reads as a crisp
 * rose whose lobe count is its pitch class. Held under the hand (or kept by
 * the pedal), the boundary melts toward a noise-warped biomorphic body, and
 * the whole surface is shaded as an impostor: a cupped, petal-ridged relief
 * whose analytic normal receives the old raymarched material treatment —
 * wrap light, occluded crevices, silver rim, backscatter through the tissue,
 * fbm skin — so the matter has weight again without a single ray marched.
 */
export const formFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uMetal;
  uniform float uMutation;
  uniform float uPedal;
  uniform float uGain;
  in vec2 vLocal;
  in vec3 vTint;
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
    float petals = vMisc.y;
    float tension = vMisc.z;
    float held = vMisc.w;
    float theta = atan(vLocal.y, vLocal.x);
    float phase = seed * 6.2831 + release * 0.9;

    // Time under the hand, or the pedal's memory, turns glyph into flesh.
    float flesh = clamp(
      smoothstep(0.45, 0.95, sustain) * (0.55 + 0.45 * held) + uPedal * 0.3 * presence,
      0.0, 1.0);

    float breath = held > 0.5 ? sin(uTime * 2.1 + seed * 37.0) * 0.03 * sustain : 0.0;
    float wobble = uMutation * (0.10 + tension * 0.12) *
      sin(theta * 3.0 + uTime * 0.8 + seed * 61.0);
    float open = 0.30 + 0.44 * sustain;
    float lobe = cos(petals * theta + phase);
    float glyphEdge = (0.58 + 0.26 * sustain + breath) *
      (1.0 - open * 0.5 + open * 0.5 * lobe) + wobble;
    float fleshWarp = fbm(vec3(vLocal * 2.6 + seed * 13.0, uTime * 0.1));
    float fleshEdge = (0.62 + 0.3 * sustain + breath) *
      (0.94 + 0.16 * cos(3.0 * theta + phase * 0.4 + uTime * 0.2) + (fleshWarp - 0.5) * 0.5);
    float edge = mix(glyphEdge, fleshEdge, flesh);
    float d = r - edge;
    float body = smoothstep(0.05, -0.06, d);
    float rim = exp(-abs(d) * 26.0);
    float flash = energy * energy;

    // Impostor relief: cupped dome with petal ridges; grooves smooth away as
    // the form turns fleshy. The analytic gradient is the surface normal.
    float rn = clamp(r / max(edge, 1e-3), 0.0, 1.0);
    float dome = sqrt(max(1.0 - rn * rn, 0.0));
    float ridge = mix(0.5 + 0.5 * lobe, 0.72, flesh * 0.75);
    vec2 dir = r > 1e-4 ? vLocal / r : vec2(0.0, 1.0);
    vec2 tang = vec2(-dir.y, dir.x);
    float dHr = (-rn / max(dome, 0.14)) * (0.72 + 0.28 * ridge);
    float dHt = dome * 0.2 * (-0.5) * petals * sin(petals * theta + phase) *
      (1.0 - flesh * 0.75);
    vec2 grad = dHr * dir + (dHt / max(r, 0.1)) * tang;
    vec3 normal = normalize(vec3(-grad * 0.62, 1.0));
    float pores = noise3(vec3(vLocal * 9.0 + seed * 31.0, uTime * 0.04)) - 0.5;
    normal = normalize(vec3(normal.xy + pores * (0.14 + flesh * 0.3), normal.z));

    // The old material treatment, on the impostor normal.
    vec3 keyLight = normalize(vec3(-0.5, 0.62, 0.6));
    vec3 rimLightDir = normalize(vec3(0.66, -0.25, 0.35));
    float wrap = clamp((dot(normal, keyLight) + 0.48) / 1.48, 0.0, 1.0);
    float rimLight = pow(max(dot(normal, rimLightDir), 0.0), 2.8);
    float back = pow(max(dot(-normal, keyLight), 0.0), 3.0);
    float occlusion = (0.62 + 0.38 * ridge) * (0.6 + 0.4 * smoothstep(0.0, 0.5, rn));
    float skin = fbm(vec3(vLocal * 7.0 + seed * 17.0, uTime * 0.02)) * 0.12;

    vec3 silver = vec3(0.84, 0.83, 0.78);
    vec3 base = vTint * (0.74 + 0.26 * ridge);
    base = mix(base, base * vec3(1.07, 0.93, 0.9), flesh * 0.6);
    vec3 lit = base * (0.26 + wrap * 0.9) * occlusion;
    lit += silver * rimLight * (0.08 + uMetal * 0.26) * (0.45 + flash * 0.65);
    lit += vTint * back * (0.22 + flesh * 0.3);
    lit += base * skin;
    float core = exp(-r * r * 8.5) * (0.18 + energy * 0.5);
    lit += vTint * core;

    float seeds = 0.0;
    if (release > 0.01) {
      float ring = 0.5 + release * 0.42;
      float sparks = 0.5 + 0.5 * cos(theta * petals + seed * 9.0);
      seeds = exp(-abs(r - ring) * 16.0) * sparks * exp(-release * 1.5);
    }

    vec3 col = lit * body
      + silver * rim * (0.05 + uMetal * 0.16) * (0.4 + flash)
      + silver * seeds * 0.5;
    float alpha = clamp(body * 0.92 + rim * 0.4 + core * 0.7 + seeds * 0.6, 0.0, 1.0) * presence;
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
    vec3 silver = vec3(0.84, 0.83, 0.78);
    vec3 ember = vec3(0.79, 0.47, 0.33);
    vec3 col = mix(silver, ember, dissonance) * line * shimmer * endFade * strength;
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
    bg += vec3(0.045, 0.028, 0.020) * emberHaze * (0.30 + uAudio.x * 0.9);
    bg += vec3(0.020, 0.030, 0.024) * fbm(vec3(drifted * 2.3 + 7.0, uTime * 0.011)) *
      (0.18 + uAudio.y * 0.7);
    bg += vec3(0.030, 0.030, 0.026) * (0.12 + uAudio.z * 0.55) * smoothstep(0.2, 0.9, uv.y) *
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
