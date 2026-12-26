import { MATERIAL_MAP, NOISE_ALGORITHM_MAP, TextureParams } from './materials';

export const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
varying vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_sketch;
uniform vec2 u_resolution;
uniform int u_material;
uniform int u_noiseType;
uniform float u_noiseIntensity;
uniform float u_influence;
uniform float u_scale;
uniform float u_warp;
uniform float u_relief;
uniform int u_octaves;
uniform float u_lightAngle;
uniform float u_seed;
uniform float u_time;
uniform int u_outputMode;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21) + u_seed * 0.173);
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  float n = sin(dot(p + u_seed * 0.031, vec2(127.1, 311.7)));
  return fract(vec2(262144.0, 32768.0) * n);
}

// Unit gradient vector for classic Perlin noise
vec2 grad2(vec2 cell) {
  float angle = hash21(cell) * 6.28318530718;
  return vec2(cos(angle), sin(angle));
}

// Ken Perlin's improved quintic fade curve: 6t^5 - 15t^4 + 10t^3
vec2 quinticFade(vec2 t) {
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

// 1. Classic 2D Perlin gradient noise normalized to [0, 1]
float perlinNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = quinticFade(f);

  float a = dot(grad2(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
  float b = dot(grad2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(grad2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(grad2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));

  float n = mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  return clamp(n * 0.72 + 0.5, 0.0, 1.0);
}

// 2. 2D Simplex gradient noise normalized to [0, 1]
float simplexNoise(vec2 p) {
  const float K1 = 0.366025404; // (sqrt(3) - 1) / 2
  const float K2 = 0.211324865; // (3 - sqrt(3)) / 6

  vec2 i = floor(p + (p.x + p.y) * K1);
  vec2 a = p - i + (i.x + i.y) * K2;
  vec2 o = (a.x > a.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec2 b = a - o + K2;
  vec2 c = a - 1.0 + 2.0 * K2;

  vec3 h = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
  vec3 h4 = h * h * h * h;
  vec3 n = h4 * vec3(
    dot(a, grad2(i)),
    dot(b, grad2(i + o)),
    dot(c, grad2(i + 1.0))
  );

  return clamp(dot(n, vec3(70.0)) * 0.5 + 0.5, 0.0, 1.0);
}

// 3. Smooth lattice Value noise normalized to [0, 1]
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// 4. Cellular Worley Euclidean distance noise normalized to [0, 1]
float worley(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float md = 1.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.42 * sin(u_time * 0.35 + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      md = min(md, d);
    }
  }
  return clamp(sqrt(md), 0.0, 1.0);
}

// Selectable primary procedural noise algorithm
float baseNoise(vec2 p) {
  if (u_noiseType == 0) return perlinNoise(p);
  if (u_noiseType == 1) return simplexNoise(p);
  if (u_noiseType == 2) return valueNoise(p);
  return 1.0 - worley(p);
}

float fbm(vec2 p, int octs) {
  float value = 0.0;
  float amplitude = 0.5;
  float norm = 0.0;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);

  for (int i = 0; i < 6; i++) {
    if (i >= octs) break;
    value += amplitude * baseNoise(p);
    norm += amplitude;
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    amplitude *= 0.5;
  }
  return norm > 0.0 ? value / norm : 0.5;
}

float ridgedFbm(vec2 p, int octs) {
  float value = 0.0;
  float amplitude = 0.52;
  float norm = 0.0;
  mat2 rot = mat2(0.82, -0.57, 0.57, 0.82);

  for (int i = 0; i < 6; i++) {
    if (i >= octs) break;
    float n = baseNoise(p);
    n = 1.0 - abs(n * 2.0 - 1.0);
    value += amplitude * n * n;
    norm += amplitude;
    p = rot * p * 2.1 + vec2(9.2, 13.4);
    amplitude *= 0.48;
  }
  return norm > 0.0 ? value / norm : 0.5;
}

// Extract ink darkness from the sketch canvas (0 = white paper, 1 = dark stroke)
float sampleInk(vec2 uv) {
  vec3 c = texture2D(u_sketch, clamp(uv, 0.0, 1.0)).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  return clamp(1.0 - lum, 0.0, 1.0);
}

// Multi-radius smoothed ink field for soft organic distance falloff
float sampleBroadInk(vec2 uv, float radius) {
  vec2 px = radius / u_resolution;
  float s = sampleInk(uv) * 0.24;
  s += sampleInk(uv + vec2(px.x, 0.0)) * 0.11;
  s += sampleInk(uv - vec2(px.x, 0.0)) * 0.11;
  s += sampleInk(uv + vec2(0.0, px.y)) * 0.11;
  s += sampleInk(uv - vec2(0.0, px.y)) * 0.11;
  s += sampleInk(uv + px * 0.7) * 0.08;
  s += sampleInk(uv - px * 0.7) * 0.08;
  s += sampleInk(uv + vec2(px.x, -px.y) * 0.7) * 0.08;
  s += sampleInk(uv + vec2(-px.x, px.y) * 0.7) * 0.08;
  return s;
}

vec2 sampleGradient(vec2 uv, float radius) {
  vec2 px = radius / u_resolution;
  float tl = sampleInk(uv + vec2(-px.x, -px.y));
  float t  = sampleInk(uv + vec2(0.0, -px.y));
  float tr = sampleInk(uv + vec2(px.x, -px.y));
  float l  = sampleInk(uv + vec2(-px.x, 0.0));
  float r  = sampleInk(uv + vec2(px.x, 0.0));
  float bl = sampleInk(uv + vec2(-px.x, px.y));
  float b  = sampleInk(uv + vec2(0.0, px.y));
  float br = sampleInk(uv + vec2(px.x, px.y));

  float gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
  float gy = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);
  return vec2(gx, gy);
}

// Evaluates scalar surface height and auxiliary mask for material coloring
vec2 computeHeightAndDetail(vec2 uv, float ink, float broadInk, float farInk, vec2 grad) {
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5) * u_scale;
  vec2 drift = vec2(u_time * 0.08, -u_time * 0.045);

  float inf = u_influence;
  float nInt = u_noiseIntensity;
  float wAmt = u_warp * 1.45 * (0.25 + 0.75 * nInt);
  vec2 tangent = vec2(-grad.y, grad.x);

  // Domain warp driven by chosen noise algorithm + sketch gradient flow
  vec2 q = vec2(
    fbm(p + drift + vec2(0.0, 0.0), max(u_octaves - 1, 1)),
    fbm(p - drift * 0.6 + vec2(5.2, 1.3), max(u_octaves - 1, 1))
  );
  vec2 flowOffset = tangent * inf * 0.9 + (q - 0.5) * wAmt;
  vec2 wp = p + flowOffset;

  float h = 0.5;
  float aux = 0.0;

  if (u_material == 0) {
    // River Stone: stratified rock warped by contour + Worley cavities
    float base = fbm(wp + drift * 0.2, u_octaves);
    float ridge = ridgedFbm(wp * 0.85 + q * 0.9, u_octaves);
    float pits = worley(wp * 2.25 + q * 0.4);
    float strata = sin((wp.y * 4.2 + base * 5.2 + farInk * 4.5 * inf)) * 0.5 + 0.5;
    float specks = baseNoise(wp * 9.5);
    h = base * 0.42 + ridge * 0.28 + strata * 0.16 + smoothstep(0.0, 0.62, pits) * 0.18;
    h += (specks - 0.5) * 0.08;
    h = mix(0.68 - broadInk * inf * 0.42, h - broadInk * inf * 0.34, nInt);
    aux = clamp((strata * 0.55 + (1.0 - pits) * 0.45 + specks * 0.2) * nInt, 0.0, 1.0);
  } else if (u_material == 1) {
    // Aged Bark: anisotropic fibers stretched along sketch tangents
    float ang = atan(tangent.y, tangent.x + 0.0001) * inf * 0.45;
    float ca = cos(ang), sa = sin(ang);
    vec2 ap = mat2(ca, -sa, sa, ca) * p;
    vec2 stretched = vec2(ap.x * 2.35, ap.y * 0.52) + vec2(q.x * wAmt * 0.65, q.y * wAmt * 0.25);
    float furrow = ridgedFbm(stretched + drift * 0.15, u_octaves);
    float micro = fbm(stretched * vec2(2.6, 1.1), max(u_octaves - 1, 2));
    float crossSplit = baseNoise(vec2(ap.x * 1.4, ap.y * 5.8) + q * 0.8);
    float rawH = furrow * 0.66 + micro * 0.24 - smoothstep(0.68, 0.92, crossSplit) * 0.22;
    h = mix(0.65 - ink * inf * 0.48, rawH + (broadInk - ink * 0.65) * inf * 0.38, nInt);
    aux = clamp(smoothstep(0.55, 0.88, micro) * (1.0 - ink * 0.4) * nInt, 0.0, 1.0);
  } else if (u_material == 2) {
    // Wind Sand: sweeping ripples bent around sketch contours + quartz micro-grain
    float phase = wp.y * 5.2 + wp.x * 1.2 + fbm(p * 0.65 + drift * 0.25, 3) * 3.8 * nInt + farInk * 6.0 * inf;
    float ripple = sin(phase);
    ripple = 0.5 + 0.5 * (ripple + 0.22 * sin(phase * 2.0 + 1.1));
    float duneSlope = fbm(wp * 0.65, max(u_octaves - 1, 2));
    float grain = hash21(floor(v_uv * u_resolution * 0.65));
    float micro = baseNoise(wp * 10.5);
    float rawH = ripple * 0.56 + duneSlope * 0.28 + micro * 0.08 + grain * 0.03;
    h = mix(0.72 - ink * inf * 0.36, rawH + (broadInk * 0.35 - ink * 0.25) * inf, nInt);
    aux = clamp((grain * 0.6 + smoothstep(0.75, 1.0, ripple) * 0.4) * nInt, 0.0, 1.0);
  } else if (u_material == 3) {
    // Cotton Paper & Charcoal: woven pulp fibers + capillary ink pooling
    vec2 fp = p * 2.4;
    float fiberA = baseNoise(vec2(fp.x * 7.5, fp.y * 1.6) + q * 0.45);
    float fiberB = baseNoise(vec2(fp.x * 1.6, fp.y * 7.5) - q * 0.45);
    float tooth = fbm(fp * 2.2, u_octaves);
    float bleed = clamp(ink * 0.85 + broadInk * 0.55 + farInk * 0.25, 0.0, 1.0);
    float edgeRing = smoothstep(0.08, 0.34, broadInk) * (1.0 - smoothstep(0.38, 0.82, ink));
    float granulation = fbm(wp * 4.0 + vec2(3.1, 7.2), u_octaves);
    float rawH = tooth * 0.48 + (fiberA + fiberB) * 0.26 - bleed * inf * 0.14;
    h = mix(0.84 - ink * inf * 0.18, rawH, nInt);
    aux = clamp(bleed * inf * (0.72 + granulation * 0.55 * nInt) + edgeRing * inf * 0.36 * nInt, 0.0, 1.0);
  } else if (u_material == 4) {
    // Forest Moss: multi-scale velvety cellular tufts
    float tuftA = 1.0 - worley(wp * 2.8 + q * 0.65);
    float tuftB = 1.0 - worley(wp * 5.6 - q * 0.4);
    float cushion = fbm(wp * 1.15 + drift * 0.12, u_octaves);
    float microFuzz = baseNoise(wp * 14.0);
    float rawH = tuftA * 0.42 + tuftB * 0.24 + cushion * 0.34 + microFuzz * 0.1;
    h = mix(0.58 - ink * inf * 0.34, rawH + (farInk * 0.28 + broadInk * 0.22 - ink * 0.18) * inf, nInt);
    aux = clamp((cushion * 0.6 + tuftA * 0.5 + microFuzz * 0.15) * nInt, 0.0, 1.0);
  } else {
    // Water Ripples: interference rings radiating from sketch strokes + caustics
    float distRing = sin((farInk * 28.0 * inf + length(p) * 3.2 - u_time * 1.65) + q.x * 4.0 * nInt);
    float waveA = sin(wp.x * 4.2 + wp.y * 2.8 + u_time * 1.15 + q.y * 3.5);
    float caustic = pow(1.0 - worley(wp * 2.1 + drift * 1.4), 2.2);
    float sheen = fbm(wp * 1.5 - drift * 0.9, u_octaves);
    float rawH = 0.5 + distRing * 0.18 * (0.25 + farInk * 1.2) + waveA * 0.14 + caustic * 0.28 + (sheen - 0.5) * 0.22;
    h = mix(0.62 - ink * inf * 0.28, rawH - ink * inf * 0.12, nInt);
    aux = clamp((caustic * 0.95 + smoothstep(0.55, 1.0, distRing) * 0.35) * nInt, 0.0, 1.0);
  }

  return vec2(h, aux);
}

vec3 materialAlbedo(int mat, float h, float aux, float ink, float broadInk, vec3 normal) {
  float inf = u_influence;

  if (mat == 0) {
    vec3 darkSlate = vec3(0.24, 0.25, 0.24);
    vec3 midStone  = vec3(0.54, 0.55, 0.52);
    vec3 paleQuartz = vec3(0.81, 0.82, 0.78);
    vec3 warmIron  = vec3(0.56, 0.50, 0.43);
    vec3 col = mix(darkSlate, midStone, smoothstep(0.22, 0.62, h));
    col = mix(col, paleQuartz, smoothstep(0.62, 0.95, h));
    col = mix(col, warmIron, smoothstep(0.62, 0.95, aux) * 0.28);
    col = mix(col, darkSlate * 0.68, clamp(ink * inf * 0.75 + broadInk * inf * 0.22, 0.0, 0.82));
    return col;
  }

  if (mat == 1) {
    vec3 fissure = vec3(0.14, 0.10, 0.08);
    vec3 heartwood = vec3(0.36, 0.27, 0.20);
    vec3 dryBark = vec3(0.56, 0.47, 0.38);
    vec3 lichen = vec3(0.63, 0.66, 0.54);
    vec3 col = mix(fissure, heartwood, smoothstep(0.18, 0.56, h));
    col = mix(col, dryBark, smoothstep(0.56, 0.92, h));
    col = mix(col, lichen, smoothstep(0.64, 0.92, aux) * 0.38);
    col = mix(col, fissure * 0.78, clamp(ink * inf * 0.7, 0.0, 0.75));
    return col;
  }

  if (mat == 2) {
    vec3 shadowSand = vec3(0.58, 0.48, 0.35);
    vec3 midSand    = vec3(0.79, 0.71, 0.57);
    vec3 crestSand  = vec3(0.94, 0.90, 0.80);
    vec3 col = mix(shadowSand, midSand, smoothstep(0.2, 0.58, h));
    col = mix(col, crestSand, smoothstep(0.58, 0.92, h));
    col += vec3(0.06, 0.055, 0.04) * smoothstep(0.78, 1.0, aux);
    col = mix(col, shadowSand * 0.68, clamp(ink * inf * 0.55, 0.0, 0.6));
    return col;
  }

  if (mat == 3) {
    vec3 paperLight = vec3(0.95, 0.935, 0.895);
    vec3 paperTooth = vec3(0.87, 0.855, 0.805);
    vec3 washMid    = vec3(0.45, 0.46, 0.44);
    vec3 charcoal   = vec3(0.11, 0.12, 0.12);
    vec3 col = mix(paperTooth, paperLight, smoothstep(0.28, 0.78, h));
    col = mix(col, washMid, smoothstep(0.12, 0.58, aux) * 0.68);
    col = mix(col, charcoal, smoothstep(0.48, 0.92, aux) * 0.9);
    return col;
  }

  if (mat == 4) {
    vec3 humus = vec3(0.11, 0.13, 0.09);
    vec3 deepMoss = vec3(0.20, 0.31, 0.18);
    vec3 oliveMoss = vec3(0.37, 0.49, 0.27);
    vec3 sunlitTip = vec3(0.60, 0.68, 0.40);
    vec3 col = mix(humus, deepMoss, smoothstep(0.15, 0.48, h));
    col = mix(col, oliveMoss, smoothstep(0.48, 0.74, h));
    col = mix(col, sunlitTip, smoothstep(0.74, 0.96, h) * (0.6 + aux * 0.4));
    col = mix(col, humus * 0.75, clamp(ink * inf * 0.5, 0.0, 0.55));
    return col;
  }

  vec3 deepWater = vec3(0.08, 0.22, 0.27);
  vec3 midWater  = vec3(0.21, 0.44, 0.49);
  vec3 shallow   = vec3(0.46, 0.68, 0.71);
  vec3 causticHi = vec3(0.84, 0.93, 0.93);
  float fresnel = pow(1.0 - max(normal.z, 0.0), 2.4);
  vec3 col = mix(deepWater, midWater, smoothstep(0.2, 0.6, h));
  col = mix(col, shallow, smoothstep(0.6, 0.95, h));
  col = mix(col, causticHi, clamp(aux * 0.58 + fresnel * 0.45, 0.0, 0.92));
  col = mix(col, deepWater * 0.72, clamp(ink * inf * 0.48, 0.0, 0.5));
  return col;
}

void main() {
  vec2 uv = v_uv;
  float ink = sampleInk(uv);
  float broadInk = sampleBroadInk(uv, 7.0);
  float farInk = sampleBroadInk(uv, 26.0);
  vec2 grad = sampleGradient(uv, 4.5);

  if (u_outputMode == 3) {
    vec2 tangent = normalize(vec2(-grad.y, grad.x) + vec2(0.0001));
    float mag = clamp(length(grad) * 0.55, 0.0, 1.0);
    vec3 flowColor = mix(vec3(0.92, 0.93, 0.92), vec3(tangent * 0.5 + 0.5, 0.62), 0.28 + mag * 0.72);
    gl_FragColor = vec4(flowColor, 1.0);
    return;
  }

  vec2 hd = computeHeightAndDetail(uv, ink, broadInk, farInk, grad);
  float h = hd.x;
  float aux = hd.y;

  if (u_outputMode == 2) {
    float hv = clamp(h, 0.0, 1.0);
    gl_FragColor = vec4(vec3(hv), 1.0);
    return;
  }

  vec2 eps = vec2(1.5 / u_resolution.x, 1.5 / u_resolution.y);
  float hx = computeHeightAndDetail(
    uv + vec2(eps.x, 0.0),
    sampleInk(uv + vec2(eps.x, 0.0)),
    sampleBroadInk(uv + vec2(eps.x, 0.0), 7.0),
    sampleBroadInk(uv + vec2(eps.x, 0.0), 26.0),
    sampleGradient(uv + vec2(eps.x, 0.0), 4.5)
  ).x;
  float hy = computeHeightAndDetail(
    uv + vec2(0.0, eps.y),
    sampleInk(uv + vec2(0.0, eps.y)),
    sampleBroadInk(uv + vec2(0.0, eps.y), 7.0),
    sampleBroadInk(uv + vec2(0.0, eps.y), 26.0),
    sampleGradient(uv + vec2(0.0, eps.y), 4.5)
  ).x;

  float bumpStrength = 1.5 + u_relief * 14.0 * (0.2 + 0.8 * u_noiseIntensity);
  vec3 normal = normalize(vec3((h - hx) * bumpStrength, (h - hy) * bumpStrength, 1.0));

  if (u_outputMode == 1) {
    gl_FragColor = vec4(normal * 0.5 + 0.5, 1.0);
    return;
  }

  vec3 lightDir = normalize(vec3(cos(u_lightAngle), sin(u_lightAngle), 0.72));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);

  float diff = max(dot(normal, lightDir), 0.0);
  float specPower = (u_material == 5) ? 46.0 : (u_material == 2 ? 22.0 : 18.0);
  float specStrength = (u_material == 5) ? 0.42 : (u_material == 2 ? 0.16 : (u_material == 0 ? 0.11 : 0.04));
  float spec = pow(max(dot(normal, halfVec), 0.0), specPower) * specStrength;

  float ao = clamp(0.62 + h * 0.44 - ink * u_influence * 0.12, 0.42, 1.0);
  vec3 albedo = materialAlbedo(u_material, h, aux, ink, broadInk, normal);

  vec3 color = albedo * (0.44 + 0.72 * diff) * ao + vec3(spec);
  color = clamp(color, 0.0, 1.0);

  gl_FragColor = vec4(color, 1.0);
}
`;

export interface ProceduralRenderer {
  updateSketch: (source: HTMLCanvasElement) => void;
  render: (params: TextureParams, timeSeconds: number) => void;
  dispose: () => void;
  mode: 'webgl' | 'canvas2d';
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create WebGL shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Shader compilation error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createCanvas2DFallback(targetCanvas: HTMLCanvasElement): ProceduralRenderer {
  let sketchCanvas: HTMLCanvasElement | null = null;
  const ctx = targetCanvas.getContext('2d');

  const hash = (x: number, y: number, seed: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 19.3) * 43758.5453123;
    return s - Math.floor(s);
  };

  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

  const gradDot = (ix: number, iy: number, dx: number, dy: number, seed: number) => {
    const a = hash(ix, iy, seed) * Math.PI * 2;
    return Math.cos(a) * dx + Math.sin(a) * dy;
  };

  const perlin2D = (x: number, y: number, seed: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fade(fx);
    const uy = fade(fy);
    const a = gradDot(ix, iy, fx, fy, seed);
    const b = gradDot(ix + 1, iy, fx - 1, fy, seed);
    const c = gradDot(ix, iy + 1, fx, fy - 1, seed);
    const d = gradDot(ix + 1, iy + 1, fx - 1, fy - 1, seed);
    const n = a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    return Math.max(0, Math.min(1, n * 0.72 + 0.5));
  };

  const value2D = (x: number, y: number, seed: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, seed);
    const b = hash(ix + 1, iy, seed);
    const c = hash(ix, iy + 1, seed);
    const d = hash(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  const worley2D = (x: number, y: number, seed: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    let md = 1;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const ox = hash(ix + i, iy + j, seed);
        const oy = hash(ix + i, iy + j, seed + 47.3);
        const dx = i + ox - fx;
        const dy = j + oy - fy;
        md = Math.min(md, dx * dx + dy * dy);
      }
    }
    return 1 - Math.min(1, Math.sqrt(md));
  };

  const sampleNoise = (type: TextureParams['noiseType'], x: number, y: number, seed: number) => {
    if (type === 'value') return value2D(x, y, seed);
    if (type === 'worley') return worley2D(x, y, seed);
    return perlin2D(x, y, seed);
  };

  return {
    mode: 'canvas2d',
    updateSketch(source) {
      sketchCanvas = source;
    },
    render(params, timeSeconds) {
      if (!ctx) return;
      const w = targetCanvas.width;
      const h = targetCanvas.height;
      const out = ctx.createImageData(w, h);
      const temp = document.createElement('canvas');
      temp.width = w;
      temp.height = h;
      const tctx = temp.getContext('2d');
      let sketchData: Uint8ClampedArray | null = null;
      if (tctx && sketchCanvas) {
        tctx.fillStyle = '#ffffff';
        tctx.fillRect(0, 0, w, h);
        tctx.drawImage(sketchCanvas, 0, 0, w, h);
        sketchData = tctx.getImageData(0, 0, w, h).data;
      }

      const spec = MATERIAL_MAP[params.material];
      const hexToRgb = (hex: string): [number, number, number] => [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16),
      ];
      const c0 = hexToRgb(spec.swatches[0]);
      const c1 = hexToRgb(spec.swatches[1]);
      const c2 = hexToRgb(spec.swatches[2]);
      const inf = params.influence / 100;
      const nInt = params.noiseIntensity / 100;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const nx = (x / w) * params.scale;
          const ny = (y / h) * params.scale;
          let n = 0;
          let amp = 0.5;
          let norm = 0;
          let freq = 1;
          for (let o = 0; o < params.octaves; o++) {
            n +=
              amp *
              sampleNoise(
                params.noiseType,
                nx * freq + timeSeconds * 0.08,
                ny * freq,
                params.seed + o * 17,
              );
            norm += amp;
            freq *= 2;
            amp *= 0.5;
          }
          n = norm > 0 ? n / norm : 0.5;
          const lum = sketchData
            ? (sketchData[idx] * 0.299 + sketchData[idx + 1] * 0.587 + sketchData[idx + 2] * 0.114) / 255
            : 1;
          const ink = 1 - lum;
          const blended = 0.72 * (1 - nInt) + n * nInt;
          const t = Math.max(0, Math.min(1, blended - ink * inf * 0.45));
          const r = t < 0.5 ? c0[0] + (c1[0] - c0[0]) * (t * 2) : c1[0] + (c2[0] - c1[0]) * ((t - 0.5) * 2);
          const g = t < 0.5 ? c0[1] + (c1[1] - c0[1]) * (t * 2) : c1[1] + (c2[1] - c1[1]) * ((t - 0.5) * 2);
          const b = t < 0.5 ? c0[2] + (c1[2] - c0[2]) * (t * 2) : c1[2] + (c2[2] - c1[2]) * ((t - 0.5) * 2);
          out.data[idx] = r;
          out.data[idx + 1] = g;
          out.data[idx + 2] = b;
          out.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(out, 0, 0);
    },
    dispose() {
      sketchCanvas = null;
    },
  };
}

export function createProceduralRenderer(canvas: HTMLCanvasElement): ProceduralRenderer {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: true });
  if (!gl) {
    return createCanvas2DFallback(canvas);
  }

  let program: WebGLProgram;
  try {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
    program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Program link failed');
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  } catch {
    return createCanvas2DFallback(canvas);
  }

  gl.useProgram(program);

  const posBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([255, 255, 255, 255]),
  );

  const locs = {
    sketch: gl.getUniformLocation(program, 'u_sketch'),
    resolution: gl.getUniformLocation(program, 'u_resolution'),
    material: gl.getUniformLocation(program, 'u_material'),
    noiseType: gl.getUniformLocation(program, 'u_noiseType'),
    noiseIntensity: gl.getUniformLocation(program, 'u_noiseIntensity'),
    influence: gl.getUniformLocation(program, 'u_influence'),
    scale: gl.getUniformLocation(program, 'u_scale'),
    warp: gl.getUniformLocation(program, 'u_warp'),
    relief: gl.getUniformLocation(program, 'u_relief'),
    octaves: gl.getUniformLocation(program, 'u_octaves'),
    lightAngle: gl.getUniformLocation(program, 'u_lightAngle'),
    seed: gl.getUniformLocation(program, 'u_seed'),
    time: gl.getUniformLocation(program, 'u_time'),
    outputMode: gl.getUniformLocation(program, 'u_outputMode'),
  };

  const outputModeIndex = (mode: TextureParams['outputMode']) => {
    switch (mode) {
      case 'normal':
        return 1;
      case 'height':
        return 2;
      case 'flow':
        return 3;
      default:
        return 0;
    }
  };

  return {
    mode: 'webgl',
    updateSketch(source) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },
    render(params, timeSeconds) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(locs.sketch, 0);
      gl.uniform2f(locs.resolution, canvas.width, canvas.height);
      gl.uniform1i(locs.material, MATERIAL_MAP[params.material].shaderIndex);
      gl.uniform1i(locs.noiseType, NOISE_ALGORITHM_MAP[params.noiseType].shaderIndex);
      gl.uniform1f(locs.noiseIntensity, params.noiseIntensity / 100);
      gl.uniform1f(locs.influence, params.influence / 100);
      gl.uniform1f(locs.scale, params.scale);
      gl.uniform1f(locs.warp, params.warp / 100);
      gl.uniform1f(locs.relief, params.relief / 100);
      gl.uniform1i(locs.octaves, params.octaves);
      gl.uniform1f(locs.lightAngle, (params.lightAngle * Math.PI) / 180);
      gl.uniform1f(locs.seed, params.seed);
      gl.uniform1f(locs.time, timeSeconds);
      gl.uniform1i(locs.outputMode, outputModeIndex(params.outputMode));
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(posBuffer);
      gl.deleteProgram(program);
    },
  };
}
