export type MaterialId =
  | 'stone'
  | 'bark'
  | 'sand'
  | 'paper'
  | 'moss'
  | 'water';

export type RenderOutputMode =
  | 'texture'
  | 'normal'
  | 'height'
  | 'flow';

export type ViewportLayout =
  | 'side-by-side'
  | 'split'
  | 'texture-only';

export type SketchTool = 'brush' | 'charcoal' | 'eraser';

export type NoiseAlgorithm = 'perlin' | 'simplex' | 'value' | 'worley';

export type CodeLanguage = 'glsl' | 'javascript' | 'svg' | 'python' | 'css';

export interface NoiseAlgorithmSpec {
  id: NoiseAlgorithm;
  shaderIndex: number;
  label: string;
  formula: string;
  summary: string;
}

export const NOISE_ALGORITHMS: NoiseAlgorithmSpec[] = [
  {
    id: 'perlin',
    shaderIndex: 0,
    label: 'Perlin',
    formula: 'fade(t) = 6t⁵ - 15t⁴ + 10t³',
    summary: 'Classic gradient lattice noise with smooth directional lobes ideal for organic stone, wood, and paper grain.',
  },
  {
    id: 'simplex',
    shaderIndex: 1,
    label: 'Simplex',
    formula: 's = (x + y) · (√3 - 1) / 2',
    summary: 'Triangular-grid gradient noise with isotropic swirls and zero axis-aligned artifacts.',
  },
  {
    id: 'value',
    shaderIndex: 2,
    label: 'Value',
    formula: 'lerp(rand(i), rand(i+1), smoothstep(f))',
    summary: 'Interpolated scalar lattice noise creating soft cloudy washes and gentle organic variation.',
  },
  {
    id: 'worley',
    shaderIndex: 3,
    label: 'Worley',
    formula: 'd(p) = min‖p - feature(i)‖',
    summary: 'Cellular distance noise forming natural pits, moss tufts, water caustics, and cracked strata.',
  },
];

export const NOISE_ALGORITHM_MAP: Record<NoiseAlgorithm, NoiseAlgorithmSpec> =
  NOISE_ALGORITHMS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<NoiseAlgorithm, NoiseAlgorithmSpec>,
  );

export interface TextureParams {
  material: MaterialId;
  noiseType: NoiseAlgorithm;
  noiseIntensity: number; // 0..100
  influence: number;      // 0..100
  scale: number;          // 1.5..16
  warp: number;           // 0..100
  relief: number;         // 0..100
  octaves: number;        // 1..6
  lightAngle: number;     // 0..360 deg
  seed: number;           // 1..9999
  outputMode: RenderOutputMode;
  animate: boolean;
}

export interface MaterialSpec {
  id: MaterialId;
  shaderIndex: number;
  name: string;
  origin: string;
  summary: string;
  algorithm: string;
  swatches: [string, string, string];
  defaults: Omit<TextureParams, 'material' | 'outputMode' | 'animate' | 'noiseType' | 'noiseIntensity'>;
  svgColorMatrix: string;
  svgBaseFreq: string;
}

export const MATERIALS: MaterialSpec[] = [
  {
    id: 'stone',
    shaderIndex: 0,
    name: 'River Stone',
    origin: 'Sedimentary Granite',
    summary: 'Layered strata bend around your drawn contours, punctuated by cellular mineral pits and weathered quartz flecks.',
    algorithm: 'Warped fBm + Worley cavities',
    swatches: ['#4a4d4a', '#8c8f88', '#d2d3cb'],
    defaults: {
      influence: 78,
      scale: 5.5,
      warp: 62,
      relief: 74,
      octaves: 5,
      lightAngle: 42,
      seed: 104,
    },
    svgColorMatrix: '0.58 0 0 0 0.20  0.59 0 0 0 0.21  0.55 0 0 0 0.19  0 0 0 1 0',
    svgBaseFreq: '0.032 0.048',
  },
  {
    id: 'bark',
    shaderIndex: 1,
    name: 'Aged Bark',
    origin: 'Oak & Cedar Ridge',
    summary: 'Anisotropic grain ridges stretch along stroke tangents with deep furrowed fissures and pale lichen accents.',
    algorithm: 'Tangent-aligned ridge noise',
    swatches: ['#2f241d', '#68503f', '#a79e88'],
    defaults: {
      influence: 84,
      scale: 6.8,
      warp: 48,
      relief: 86,
      octaves: 6,
      lightAngle: 28,
      seed: 317,
    },
    svgColorMatrix: '0.52 0 0 0 0.14  0.39 0 0 0 0.10  0.30 0 0 0 0.08  0 0 0 1 0',
    svgBaseFreq: '0.095 0.018',
  },
  {
    id: 'sand',
    shaderIndex: 2,
    name: 'Wind Sand',
    origin: 'Coastal Dune Ripples',
    summary: 'Directional wave ripples curve smoothly over sketch slopes, dusted with high-frequency quartz micro-grain.',
    algorithm: 'Phase-modulated sine + micro-noise',
    swatches: ['#9b8362', '#cbb796', '#efe5cf'],
    defaults: {
      influence: 72,
      scale: 7.4,
      warp: 44,
      relief: 68,
      octaves: 4,
      lightAngle: 18,
      seed: 512,
    },
    svgColorMatrix: '0.86 0 0 0 0.08  0.76 0 0 0 0.06  0.58 0 0 0 0.05  0 0 0 1 0',
    svgBaseFreq: '0.015 0.085',
  },
  {
    id: 'paper',
    shaderIndex: 3,
    name: 'Cotton Paper',
    origin: 'Cold-Press Wash',
    summary: 'Cross-woven cotton pulp fibers catch pigment while drawn strokes bleed outward via capillary granulation.',
    algorithm: 'Cross-fiber noise + edge bleed',
    swatches: ['#262928', '#8f9188', '#f2efe7'],
    defaults: {
      influence: 88,
      scale: 8.2,
      warp: 36,
      relief: 46,
      octaves: 5,
      lightAngle: 64,
      seed: 729,
    },
    svgColorMatrix: '0.92 0 0 0 0.04  0.90 0 0 0 0.04  0.86 0 0 0 0.03  0 0 0 1 0',
    svgBaseFreq: '0.14 0.14',
  },
  {
    id: 'moss',
    shaderIndex: 4,
    name: 'Forest Moss',
    origin: 'Bryophyte Cushion',
    summary: 'Velvety cellular tufts cluster along shadowed ink valleys, lifting into sunlit olive and deep damp humus.',
    algorithm: 'Multi-scale Worley + fBm carpet',
    swatches: ['#1f2d21', '#46633d', '#8da36a'],
    defaults: {
      influence: 80,
      scale: 6.2,
      warp: 54,
      relief: 78,
      octaves: 6,
      lightAngle: 52,
      seed: 881,
    },
    svgColorMatrix: '0.32 0 0 0 0.08  0.48 0 0 0 0.14  0.28 0 0 0 0.06  0 0 0 1 0',
    svgBaseFreq: '0.065 0.065',
  },
  {
    id: 'water',
    shaderIndex: 5,
    name: 'Water Ripples',
    origin: 'Tidal Caustics',
    summary: 'Concentric ripples radiate from every sketch boundary, refracting crisp caustic filaments and Fresnel sheen.',
    algorithm: 'Contour interference + caustics',
    swatches: ['#1b3b44', '#3f7680', '#cbe3e4'],
    defaults: {
      influence: 82,
      scale: 5.0,
      warp: 58,
      relief: 72,
      octaves: 4,
      lightAngle: 36,
      seed: 406,
    },
    svgColorMatrix: '0.25 0 0 0 0.08  0.52 0 0 0 0.16  0.58 0 0 0 0.20  0 0 0 1 0',
    svgBaseFreq: '0.028 0.052',
  },
];

export const MATERIAL_MAP: Record<MaterialId, MaterialSpec> = MATERIALS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MaterialId, MaterialSpec>,
);

export const DEFAULT_PARAMS: TextureParams = {
  material: 'stone',
  noiseType: 'perlin',
  noiseIntensity: 78,
  ...MATERIAL_MAP.stone.defaults,
  outputMode: 'texture',
  animate: false,
};
