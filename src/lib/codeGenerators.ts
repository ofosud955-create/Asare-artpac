import { CodeLanguage, MATERIAL_MAP, NOISE_ALGORITHM_MAP, TextureParams } from './materials';
import { FRAGMENT_SHADER_SOURCE } from './shaders';

export interface GeneratedSnippet {
  language: CodeLanguage;
  label: string;
  extension: string;
  runtime: string;
  description: string;
  code: string;
}

function fmt(n: number, digits = 2): string {
  return n.toFixed(digits);
}

export function generateGLSL(params: TextureParams): GeneratedSnippet {
  const mat = MATERIAL_MAP[params.material];
  const noise = NOISE_ALGORITHM_MAP[params.noiseType];
  const header = `// asare-artpac Procedural Shader — ${mat.name} (${noise.label} Noise)
// Preset uniforms baked from your active studio settings:
//   u_material       = ${mat.shaderIndex} (${mat.name})
//   u_noiseType      = ${noise.shaderIndex} (${noise.label})
//   u_noiseIntensity = ${fmt(params.noiseIntensity / 100)}
//   u_influence      = ${fmt(params.influence / 100)}
//   u_scale          = ${fmt(params.scale, 1)}
//   u_warp           = ${fmt(params.warp / 100)}
//   u_relief         = ${fmt(params.relief / 100)}
//   u_octaves        = ${params.octaves}
//   u_lightAngle     = ${fmt((params.lightAngle * Math.PI) / 180, 4)} rad (${params.lightAngle} deg)
//   u_seed           = ${params.seed}.0
`;

  return {
    language: 'glsl',
    label: 'GLSL Shader',
    extension: 'frag',
    runtime: 'WebGL / OpenGL / Shadertoy',
    description: `Real-time fragment shader with ${noise.label} noise (${noise.formula}), Sobel flow tangents, domain-warped fBm, and normal-map lighting.`,
    code: `${header}${FRAGMENT_SHADER_SOURCE.trim()}`,
  };
}

export function generateJavaScript(params: TextureParams): GeneratedSnippet {
  const mat = MATERIAL_MAP[params.material];
  const noise = NOISE_ALGORITHM_MAP[params.noiseType];
  const code = `// Standalone Canvas 2D Procedural Texture Generator — ${mat.name} (${noise.label} Noise)
// Converts any sketch <canvas> or <img> into an organic texture with zero libraries.

export function sketchToTexture(sketchSource, targetCanvas, opts = {}) {
  const config = {
    noiseType: '${params.noiseType}', // 'perlin' | 'simplex' | 'value' | 'worley'
    scale: ${fmt(params.scale, 1)},
    intensity: ${fmt(params.noiseIntensity / 100)},
    octaves: ${params.octaves},
    influence: ${fmt(params.influence / 100)},
    warp: ${fmt(params.warp / 100)},
    relief: ${fmt(params.relief / 100)},
    lightAngle: ${params.lightAngle},
    seed: ${params.seed},
    palette: ${JSON.stringify(mat.swatches)},
    ...opts,
  };

  const w = targetCanvas.width;
  const h = targetCanvas.height;
  const ctx = targetCanvas.getContext('2d');

  // Read sketch luminance
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const sctx = scratch.getContext('2d');
  sctx.fillStyle = '#ffffff';
  sctx.fillRect(0, 0, w, h);
  sctx.drawImage(sketchSource, 0, 0, w, h);
  const src = sctx.getImageData(0, 0, w, h).data;

  const hash = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + config.seed * 0.173) * 43758.5453123;
    return s - Math.floor(s);
  };

  // Ken Perlin quintic fade curve: 6t^5 - 15t^4 + 10t^3
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

  const gradDot = (ix, iy, dx, dy) => {
    const angle = hash(ix, iy) * Math.PI * 2;
    return Math.cos(angle) * dx + Math.sin(angle) * dy;
  };

  const perlinNoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fade(fx), uy = fade(fy);
    const a = gradDot(ix, iy, fx, fy);
    const b = gradDot(ix + 1, iy, fx - 1, fy);
    const c = gradDot(ix, iy + 1, fx, fy - 1);
    const d = gradDot(ix + 1, iy + 1, fx - 1, fy - 1);
    const n = a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    return Math.max(0, Math.min(1, n * 0.72 + 0.5));
  };

  const valueNoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  const worleyNoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    let md = 1;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const ox = hash(ix + i, iy + j);
        const oy = hash(ix + i + 31.7, iy + j + 17.3);
        const dx = i + ox - fx, dy = j + oy - fy;
        md = Math.min(md, dx * dx + dy * dy);
      }
    }
    return 1 - Math.min(1, Math.sqrt(md));
  };

  const simplexNoise = (x, y) => {
    const K1 = 0.366025404; // (sqrt(3) - 1) / 2
    const K2 = 0.211324865; // (3 - sqrt(3)) / 6
    const s = (x + y) * K1;
    const ix = Math.floor(x + s), iy = Math.floor(y + s);
    const t = (ix + iy) * K2;
    const ax = x - ix + t, ay = y - iy + t;
    const ox = ax > ay ? 1 : 0, oy = ax > ay ? 0 : 1;
    const bx = ax - ox + K2, by = ay - oy + K2;
    const cx = ax - 1 + 2 * K2, cy = ay - 1 + 2 * K2;
    const contrib = (dx, dy, gx, gy) => {
      const m = Math.max(0.5 - dx * dx - dy * dy, 0);
      return m * m * m * m * gradDot(gx, gy, dx, dy);
    };
    const total = contrib(ax, ay, ix, iy) + contrib(bx, by, ix + ox, iy + oy) + contrib(cx, cy, ix + 1, iy + 1);
    return Math.max(0, Math.min(1, total * 70 * 0.5 + 0.5));
  };

  const baseNoise = (x, y) => {
    if (config.noiseType === 'simplex') return simplexNoise(x, y);
    if (config.noiseType === 'value') return valueNoise(x, y);
    if (config.noiseType === 'worley') return worleyNoise(x, y);
    return perlinNoise(x, y);
  };

  const fbm = (x, y) => {
    let val = 0, amp = 0.5, norm = 0;
    for (let i = 0; i < config.octaves; i++) {
      val += amp * baseNoise(x, y);
      norm += amp;
      const nx = x * 0.8 - y * 0.6;
      const ny = x * 0.6 + y * 0.8;
      x = nx * 2.04 + 17.1;
      y = ny * 2.04 + 31.7;
      amp *= 0.5;
    }
    return norm > 0 ? val / norm : 0.5;
  };

  const inkAt = (x, y) => {
    const cx = Math.max(0, Math.min(w - 1, x | 0));
    const cy = Math.max(0, Math.min(h - 1, y | 0));
    const i = (cy * w + cx) * 4;
    const lum = (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
    return 1 - lum;
  };

  const hex = (c) => [
    parseInt(c.slice(1, 3), 16),
    parseInt(c.slice(3, 5), 16),
    parseInt(c.slice(5, 7), 16),
  ];
  const [c0, c1, c2] = config.palette.map(hex);
  const lx = Math.cos((config.lightAngle * Math.PI) / 180);
  const ly = Math.sin((config.lightAngle * Math.PI) / 180);
  const lz = 0.72;
  const lLen = Math.hypot(lx, ly, lz);

  const height = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x / w - 0.5) * config.scale;
      const v = (y / h - 0.5) * config.scale;
      const gx = inkAt(x + 2, y) - inkAt(x - 2, y);
      const gy = inkAt(x, y + 2) - inkAt(x, y - 2);
      const qx = fbm(u, v) - 0.5;
      const qy = fbm(u + 5.2, v + 1.3) - 0.5;
      const wx = u + (-gy * config.influence * 0.9) + qx * config.warp * 1.4 * config.intensity;
      const wy = v + (gx * config.influence * 0.9) + qy * config.warp * 1.4 * config.intensity;
      const ink = inkAt(x, y);
      const n = fbm(wx, wy);
      const mixed = 0.7 * (1 - config.intensity) + n * config.intensity;
      height[y * w + x] = mixed - ink * config.influence * 0.34;
    }
  }

  const out = ctx.createImageData(w, h);
  const bump = 1.5 + config.relief * 12 * (0.2 + 0.8 * config.intensity);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const hC = height[i];
      const hX = height[y * w + Math.min(w - 1, x + 1)];
      const hY = height[Math.min(h - 1, y + 1) * w + x];
      const nx = (hC - hX) * bump;
      const ny = (hC - hY) * bump;
      const nLen = Math.hypot(nx, ny, 1);
      const diff = Math.max(0, (nx * lx + ny * ly + lz) / (nLen * lLen));
      const t = Math.max(0, Math.min(1, hC));
      const r = t < 0.5 ? c0[0] + (c1[0] - c0[0]) * t * 2 : c1[0] + (c2[0] - c1[0]) * (t - 0.5) * 2;
      const g = t < 0.5 ? c0[1] + (c1[1] - c0[1]) * t * 2 : c1[1] + (c2[1] - c1[1]) * (t - 0.5) * 2;
      const b = t < 0.5 ? c0[2] + (c1[2] - c0[2]) * t * 2 : c1[2] + (c2[2] - c1[2]) * (t - 0.5) * 2;
      const shade = 0.45 + 0.7 * diff;
      const p = i * 4;
      out.data[p] = Math.min(255, r * shade);
      out.data[p + 1] = Math.min(255, g * shade);
      out.data[p + 2] = Math.min(255, b * shade);
      out.data[p + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}
`;

  return {
    language: 'javascript',
    label: 'JavaScript',
    extension: 'js',
    runtime: 'Browser Canvas 2D',
    description: `Dependency-free ES module implementing Perlin, Simplex, Value, and Worley noise with tunable scale (${params.scale.toFixed(1)}x) and intensity (${params.noiseIntensity}%).`,
    code,
  };
}

export function generateSVGFilter(params: TextureParams): GeneratedSnippet {
  const mat = MATERIAL_MAP[params.material];
  const warpPx = Math.round((6 + (params.warp / 100) * 34) * (params.noiseIntensity / 100));
  const surfaceScale = fmt((1 + (params.relief / 100) * 6) * (0.2 + 0.8 * (params.noiseIntensity / 100)), 1);
  const scaleFactor = params.scale / 5.5;
  const [fx, fy] = mat.svgBaseFreq.split(' ').map((v) => fmt(parseFloat(v) * scaleFactor, 3));
  const noiseKind = params.noiseType === 'worley' ? 'turbulence' : 'fractalNoise';

  const code = `<!-- Declarative SVG Filter — ${mat.name} (${NOISE_ALGORITHM_MAP[params.noiseType].label} mode) -->
<!-- Apply with: filter="url(#asare-artpac-texture)" on any sketch image or path -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <defs>
    <filter id="asare-artpac-texture" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
      <!-- 1. Multi-octave procedural noise (scale: ${params.scale.toFixed(1)}x, intensity: ${params.noiseIntensity}%) -->
      <feTurbulence
        type="${noiseKind}"
        baseFrequency="${fx} ${fy}"
        numOctaves="${params.octaves}"
        seed="${params.seed}"
        result="noise"
      />

      <!-- 2. Organic displacement warping scaled by noise intensity -->
      <feDisplacementMap
        in="SourceGraphic"
        in2="noise"
        scale="${warpPx}"
        xChannelSelector="R"
        yChannelSelector="G"
        result="warpedSketch"
      />

      <!-- 3. Directional bump lighting -->
      <feDiffuseLighting
        in="noise"
        surfaceScale="${surfaceScale}"
        lighting-color="#ffffff"
        result="relief"
      >
        <feDistantLight azimuth="${params.lightAngle}" elevation="44" />
      </feDiffuseLighting>

      <!-- 4. Natural pigment mapping -->
      <feColorMatrix
        in="relief"
        type="matrix"
        values="${mat.svgColorMatrix}"
        result="coloredMaterial"
      />

      <!-- 5. Blend sketch contours into the natural material -->
      <feBlend in="coloredMaterial" in2="warpedSketch" mode="multiply" />
    </filter>
  </defs>

  <g filter="url(#asare-artpac-texture)">
    <rect width="800" height="600" fill="#ffffff" />
    <path
      d="M 120 340 Q 290 120 460 320 T 700 240"
      fill="none"
      stroke="#1a1c1a"
      stroke-width="10"
      stroke-linecap="round"
    />
  </g>
</svg>
`;

  return {
    language: 'svg',
    label: 'SVG Filter',
    extension: 'svg',
    runtime: 'Vector / Browser DOM',
    description: 'Pure declarative vector filter pipeline combining feTurbulence, feDisplacementMap, and feDiffuseLighting.',
    code,
  };
}

export function generatePython(params: TextureParams): GeneratedSnippet {
  const mat = MATERIAL_MAP[params.material];
  const noise = NOISE_ALGORITHM_MAP[params.noiseType];
  const hexToFloat = (hex: string) => {
    const r = (parseInt(hex.slice(1, 3), 16) / 255).toFixed(3);
    const g = (parseInt(hex.slice(3, 5), 16) / 255).toFixed(3);
    const b = (parseInt(hex.slice(5, 7), 16) / 255).toFixed(3);
    return `[${r}, ${g}, ${b}]`;
  };

  const code = `# Procedural Sketch-to-Texture Generator — ${mat.name} (${noise.label} Noise)
# Requires: pip install numpy pillow
import numpy as np
from PIL import Image

SEED = ${params.seed}
NOISE_TYPE = "${params.noiseType}"
SCALE = ${fmt(params.scale, 1)}
INTENSITY = ${fmt(params.noiseIntensity / 100)}
OCTAVES = ${params.octaves}
INFLUENCE = ${fmt(params.influence / 100)}
WARP = ${fmt(params.warp / 100)}
RELIEF = ${fmt(params.relief / 100)}
LIGHT_ANGLE = np.deg2rad(${params.lightAngle})

PALETTE = np.array([
    ${hexToFloat(mat.swatches[0])},
    ${hexToFloat(mat.swatches[1])},
    ${hexToFloat(mat.swatches[2])},
], dtype=np.float32)


def hash21(x: np.ndarray, y: np.ndarray, seed: int) -> np.ndarray:
    return np.mod(np.sin(x * 127.1 + y * 311.7 + seed * 0.173) * 43758.5453, 1.0)


def grad_dot(ix: np.ndarray, iy: np.ndarray, dx: np.ndarray, dy: np.ndarray, seed: int) -> np.ndarray:
    angle = hash21(ix, iy, seed) * (2.0 * np.pi)
    return np.cos(angle) * dx + np.sin(angle) * dy


def perlin_noise(x: np.ndarray, y: np.ndarray, seed: int) -> np.ndarray:
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    ux = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
    uy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)

    a = grad_dot(ix, iy, fx, fy, seed)
    b = grad_dot(ix + 1, iy, fx - 1, fy, seed)
    c = grad_dot(ix, iy + 1, fx, fy - 1, seed)
    d = grad_dot(ix + 1, iy + 1, fx - 1, fy - 1, seed)
    n = (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy
    return np.clip(n * 0.72 + 0.5, 0.0, 1.0)


def fbm(x: np.ndarray, y: np.ndarray, octaves: int, seed: int) -> np.ndarray:
    total = np.zeros_like(x, dtype=np.float32)
    amp, freq, norm = 0.5, 1.0, 0.0
    for i in range(octaves):
        total += amp * perlin_noise(x * freq, y * freq, seed + i * 19)
        norm += amp
        freq *= 2.03
        amp *= 0.5
    return total / max(norm, 1e-6)


def convert_sketch(input_path: str, output_path: str) -> None:
    gray = np.asarray(Image.open(input_path).convert("L"), dtype=np.float32) / 255.0
    ink = 1.0 - gray
    h, w = ink.shape

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (xx / w - 0.5) * SCALE
    v = (yy / h - 0.5) * SCALE

    gy, gx = np.gradient(ink)
    qx = fbm(u, v, max(OCTAVES - 1, 1), SEED) - 0.5
    qy = fbm(u + 5.2, v + 1.3, max(OCTAVES - 1, 1), SEED + 7) - 0.5

    wu = u + (-gy * INFLUENCE * 4.5) + qx * WARP * 1.4 * INTENSITY
    wv = v + (gx * INFLUENCE * 4.5) + qy * WARP * 1.4 * INTENSITY

    raw_noise = fbm(wu, wv, OCTAVES, SEED)
    height = (0.72 * (1.0 - INTENSITY) + raw_noise * INTENSITY) - ink * INFLUENCE * 0.32
    dy, dx = np.gradient(height)
    bump = 1.5 + RELIEF * 14.0 * (0.2 + 0.8 * INTENSITY)
    nx, ny, nz = -dx * bump, -dy * bump, np.ones_like(height)
    n_len = np.sqrt(nx * nx + ny * ny + nz * nz)

    light = np.array([np.cos(LIGHT_ANGLE), np.sin(LIGHT_ANGLE), 0.72], dtype=np.float32)
    light /= np.linalg.norm(light)
    diffuse = np.clip((nx * light[0] + ny * light[1] + nz * light[2]) / n_len, 0.0, 1.0)

    t = np.clip(height, 0.0, 1.0)[..., None]
    albedo = np.where(
        t < 0.5,
        PALETTE[0] + (PALETTE[1] - PALETTE[0]) * (t * 2.0),
        PALETTE[1] + (PALETTE[2] - PALETTE[1]) * ((t - 0.5) * 2.0),
    )

    rgb = np.clip(albedo * (0.44 + 0.72 * diffuse[..., None]), 0.0, 1.0)
    Image.fromarray((rgb * 255).astype(np.uint8)).save(output_path)


if __name__ == "__main__":
    convert_sketch("sketch.png", "natural_texture.png")
`;

  return {
    language: 'python',
    label: 'Python',
    extension: 'py',
    runtime: 'NumPy + Pillow',
    description: `Vectorized NumPy Perlin gradient noise pipeline tuned to scale ${params.scale.toFixed(1)}x and intensity ${params.noiseIntensity}%.`,
    code,
  };
}

export function generateCSS(params: TextureParams): GeneratedSnippet {
  const mat = MATERIAL_MAP[params.material];
  const scaleFactor = params.scale / 5.5;
  const [fx, fy] = mat.svgBaseFreq.split(' ').map((v) => fmt(parseFloat(v) * scaleFactor, 3));
  const noiseKind = params.noiseType === 'worley' ? 'turbulence' : 'fractalNoise';
  const noiseOpacity = fmt((params.noiseIntensity / 100) * 0.85);
  const noiseSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='${noiseKind}' baseFrequency='${fx} ${fy}' numOctaves='${params.octaves}' seed='${params.seed}'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='${noiseOpacity}'/></svg>`;
  const encoded = encodeURIComponent(noiseSvg);
  const contrast = (1 + (params.relief / 100) * 0.45 * (params.noiseIntensity / 100)).toFixed(2);
  const angle = params.lightAngle;

  const code = `/* CSS Procedural Surface Overlay — ${mat.name} */
/* Scale: ${params.scale.toFixed(1)}x · Noise Intensity: ${params.noiseIntensity}% */

.natural-sketch-surface {
  position: relative;
  overflow: hidden;
  background:
    linear-gradient(${angle}deg, ${mat.swatches[0]} 0%, ${mat.swatches[1]} 52%, ${mat.swatches[2]} 100%);
  filter: contrast(${contrast});
}

.natural-sketch-surface > img.sketch-input {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  object-fit: cover;
  mix-blend-mode: multiply;
  opacity: ${fmt(0.45 + (params.influence / 100) * 0.55)};
}

.natural-sketch-surface::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background-image: url("data:image/svg+xml,${encoded}");
  background-size: 240px 240px;
  mix-blend-mode: overlay;
  opacity: ${noiseOpacity};
}
`;

  return {
    language: 'css',
    label: 'CSS',
    extension: 'css',
    runtime: 'Pure HTML / CSS',
    description: 'Lightweight stylesheet layer using an inline SVG noise data URI modulated by your intensity and scale sliders.',
    code,
  };
}

export function generateAllSnippets(params: TextureParams): GeneratedSnippet[] {
  return [
    generateGLSL(params),
    generateJavaScript(params),
    generateSVGFilter(params),
    generatePython(params),
    generateCSS(params),
  ];
}
