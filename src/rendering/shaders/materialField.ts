export const vertexShader = /* glsl */ `
  void main() { gl_Position = vec4(position, 1.0); }
`;

export const fragmentShader = /* glsl */ `
  precision highp float;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uPedal;
  uniform float uSilence;
  uniform float uRestraint;
  uniform float uMetal;
  uniform float uBlush;
  uniform float uCharcoal;
  uniform float uPorcelain;
  uniform vec4 uAudioFast;
  uniform vec4 uAudioExpressive;
  uniform int uCount;
  uniform vec4 uForms[64];
  uniform vec4 uTraits[64];
  out vec4 outColor;

  const float FAR = 5.0;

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
    for (int i = 0; i < 4; i++) {
      value += weight * noise3(p);
      p = p * 2.03 + vec3(1.7, 3.1, 2.3);
      weight *= 0.48;
    }
    return value;
  }

  float ellipsoid(vec3 p, vec3 radius) {
    float k0 = length(p / radius);
    float k1 = length(p / (radius * radius));
    return k0 * (k0 - 1.0) / max(k1, 0.001);
  }

  float smoothUnion(float a, float b, float softness) {
    float h = clamp(0.5 + 0.5 * (b - a) / softness, 0.0, 1.0);
    return mix(b, a, h) - softness * h * (1.0 - h);
  }

  mat2 rotate2(float angle) {
    float c = cos(angle), s = sin(angle);
    return mat2(c, -s, s, c);
  }

  float bodyField(vec3 p, vec4 form, vec4 trait, float index) {
    float age = trait.x;
    float energy = trait.y;
    float force = trait.z;
    float family = trait.w;
    float grown = mix(0.7, 1.0, 1.0 - exp(-age * 0.6));
    float breath = sin(uTime * (0.17 + force * 0.025) + index * 2.2) *
      (0.008 + uAudioExpressive.x * 0.035);
    float pressure = energy * 0.045 + uPedal * 0.018;
    float scale = form.z * grown * (1.0 + breath + pressure);
    vec3 q = p - vec3(form.xy * vec2(1.25, 1.05), 0.0);
    q.xy = rotate2(form.w * 0.65 + force * 0.16) * q.xy;

    float warp = (noise3(q * 2.7 + vec3(index * 7.0)) - 0.48) *
      (mix(0.025, 0.055, energy) + uAudioExpressive.y * 0.018) *
      (1.0 - uRestraint * 0.35);
    q += vec3(
      sin(q.y * 5.0 + index) * warp,
      sin(q.z * 4.0 - index) * warp * 0.7,
      sin(q.x * 5.5 + force) * warp
    );

    vec3 mainRadius = force < 0.5
      ? vec3(scale * 1.7, scale * 0.72, scale * 0.84)
      : force < 1.5
        ? vec3(scale * 1.28, scale * 1.0, scale * 0.86)
        : vec3(scale * 0.72, scale * 1.5, scale * 0.68);
    float field = ellipsoid(q, mainRadius);

    // Two subordinate lobes make each register one articulated body, not a new object.
    vec3 lobeA = q - vec3(scale * (0.74 + 0.1 * sin(index)), scale * 0.14, -scale * 0.12);
    vec3 lobeB = q + vec3(scale * 0.54, scale * (0.26 + force * 0.08), scale * 0.08);
    float a = ellipsoid(lobeA, mainRadius * vec3(0.55, 0.62, 0.62));
    float b = ellipsoid(lobeB, mainRadius * vec3(0.48, 0.52, 0.57));
    field = smoothUnion(field, a, scale * 0.34);
    field = smoothUnion(field, b, scale * 0.29);

    if (force > 1.5) {
      vec3 distal = q - vec3(scale * 0.18, scale * 1.18, 0.0);
      float bud = ellipsoid(distal, vec3(scale * 0.42, scale * 0.5, scale * 0.34));
      field = smoothUnion(field, bud, scale * 0.18);
    }

    float pores = sin(q.x * 38.0 + noise3(q * 13.0) * 5.0) *
      sin(q.y * 31.0 - q.z * 19.0);
    float ridges = abs(noise3(q * 11.0 + family * 3.0) - 0.5);
    field += pores * 0.0024 + (ridges - 0.16) * 0.009;
    return field;
  }

  float mapScene(vec3 p) {
    float field = FAR;
    for (int i = 0; i < 3; i++) {
      if (i >= uCount) break;
      float body = bodyField(p, uForms[i], uTraits[i], float(i));
      field = i == 0 ? body : smoothUnion(field, body, 0.075 + uPedal * 0.035);
    }
    return field;
  }

  vec3 normalAt(vec3 p) {
    vec2 e = vec2(0.0018, 0.0);
    return normalize(vec3(
      mapScene(p + e.xyy) - mapScene(p - e.xyy),
      mapScene(p + e.yxy) - mapScene(p - e.yxy),
      mapScene(p + e.yyx) - mapScene(p - e.yyx)
    ));
  }

  float ambientOcclusion(vec3 p, vec3 n) {
    float occlusion = 0.0;
    float weight = 1.0;
    for (int i = 1; i <= 3; i++) {
      float distanceAlongNormal = 0.035 * float(i);
      occlusion += (distanceAlongNormal - mapScene(p + n * distanceAlongNormal)) * weight;
      weight *= 0.55;
    }
    return clamp(1.0 - occlusion * 4.2, 0.22, 1.0);
  }

  vec3 materialColor(vec3 p, vec3 n, float ao) {
    vec3 charcoal = vec3(0.045, 0.056, 0.069);
    vec3 porcelain = vec3(0.77, 0.73, 0.68);
    vec3 blush = vec3(0.57, 0.34, 0.37);
    vec3 celadon = vec3(0.39, 0.49, 0.45);
    vec3 tarnish = vec3(0.49, 0.53, 0.54);

    float tissue = smoothstep(-0.42, 0.44, p.y + fbm(p * 2.0) * 0.25);
    float mineral = smoothstep(0.2, 0.84, fbm(p * 3.1 + vec3(4.0)));
    vec3 base = mix(charcoal, porcelain, 0.42 + uPorcelain * 0.32);
    base = mix(base, blush, tissue * uBlush * 0.48);
    base = mix(base, celadon, mineral * 0.42);
    base = mix(base, tarnish, uMetal * smoothstep(0.45, 0.9, mineral) * 0.35);

    vec3 key = normalize(vec3(-0.52, 0.68, 0.74));
    vec3 rim = normalize(vec3(0.72, -0.18, 0.66));
    float diffuse = max(dot(n, key), 0.0);
    float wrap = clamp((dot(n, key) + 0.48) / 1.48, 0.0, 1.0);
    float rimLight = pow(max(dot(n, rim), 0.0), 2.8);
    float backScatter = pow(max(dot(-n, key), 0.0), 3.0) * uBlush;
    float skin = fbm(p * 22.0) * 0.08;
    vec3 lit = base * (0.2 + wrap * 0.72) * ao;
    float highCatch = uAudioFast.z * smoothstep(0.52, 0.9, fbm(p * 8.0 + vec3(7.0)));
    lit += vec3(0.73, 0.77, 0.76) * rimLight *
      (0.12 + uMetal * 0.16 + highCatch * 0.16);
    lit += blush * backScatter * 0.11;
    lit += base * diffuse * 0.12 + skin * base;
    return lit;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - uResolution.xy) / min(uResolution.x, uResolution.y);
    vec3 backgroundTop = vec3(0.055, 0.075, 0.095);
    vec3 backgroundBottom = vec3(0.018, 0.024, 0.031);
    vec3 color = mix(backgroundBottom, backgroundTop, smoothstep(-1.0, 0.8, uv.y));
    float haze = noise3(vec3(uv * 1.3, uTime * 0.007));
    color += vec3(0.018, 0.022, 0.027) * haze;

    if (uCount > 0) {
      vec3 rayOrigin = vec3(uv, 2.65);
      vec3 rayDirection = vec3(0.0, 0.0, -1.0);
      float travel = 0.0;
      bool hit = false;
      for (int step = 0; step < 56; step++) {
        vec3 point = rayOrigin + rayDirection * travel;
        float distanceToSurface = mapScene(point);
        if (distanceToSurface < 0.0015) { hit = true; break; }
        travel += max(distanceToSurface * 0.78, 0.002);
        if (travel > FAR) break;
      }
      if (hit) {
        vec3 point = rayOrigin + rayDirection * travel;
        vec3 normal = normalAt(point);
        float ao = ambientOcclusion(point, normal);
        color = materialColor(point, normal, ao);
        float depthFog = smoothstep(3.2, 1.8, travel);
        color = mix(backgroundBottom, color, depthFog);
      }
    }

    float vignette = smoothstep(1.55, 0.32, length(uv * vec2(0.76, 1.0)));
    color *= 0.64 + vignette * 0.42;
    color = pow(max(color, 0.0), vec3(0.92));
    outColor = vec4(color, 1.0);
  }
`;
