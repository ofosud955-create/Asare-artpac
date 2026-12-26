export type ArtTool =
  | 'pencil'
  | 'fineliner'
  | 'ink'
  | 'charcoal'
  | 'pastel'
  | 'wash'
  | 'blend'
  | 'kneaded'
  | 'eraser';

export type PencilGrade = '2H' | 'HB' | '2B' | '4B' | '6B' | '8B';

export type PaperTooth = 'smooth' | 'cold-press' | 'rough';

export interface PencilGradeSpec {
  id: PencilGrade;
  label: string;
  /** Darkness multiplier (0.28 = light silvery 2H, 0.98 = deep velvety 8B). */
  density: number;
  /** How strongly paper tooth breaks up the stroke (0 = fills valleys, 1 = rides ridges). */
  toothSensitivity: number;
  /** Natural graphite tint when user uses default graphite/sumi. */
  hex: string;
  /** Subtle width spread multiplier. */
  spread: number;
  /** Grain softness (higher = softer, more powdery core). */
  softness: number;
  description: string;
}

export const PENCIL_GRADES: PencilGradeSpec[] = [
  {
    id: '2H',
    label: '2H',
    density: 0.34,
    toothSensitivity: 0.72,
    hex: '#6d726e',
    spread: 0.85,
    softness: 0.25,
    description: 'Hard, crisp silver-gray lines for underdrawing',
  },
  {
    id: 'HB',
    label: 'HB',
    density: 0.56,
    toothSensitivity: 0.65,
    hex: '#484c49',
    spread: 1.0,
    softness: 0.4,
    description: 'Balanced everyday sketching pencil',
  },
  {
    id: '2B',
    label: '2B',
    density: 0.72,
    toothSensitivity: 0.62,
    hex: '#333633',
    spread: 1.12,
    softness: 0.55,
    description: 'Smooth dark graphite for contour and shading',
  },
  {
    id: '4B',
    label: '4B',
    density: 0.84,
    toothSensitivity: 0.68,
    hex: '#252825',
    spread: 1.24,
    softness: 0.7,
    description: 'Soft tonal graphite with rich paper bite',
  },
  {
    id: '6B',
    label: '6B',
    density: 0.93,
    toothSensitivity: 0.74,
    hex: '#1c1e1c',
    spread: 1.38,
    softness: 0.82,
    description: 'Expressive broad shading pencil',
  },
  {
    id: '8B',
    label: '8B',
    density: 0.99,
    toothSensitivity: 0.78,
    hex: '#111211',
    spread: 1.5,
    softness: 0.92,
    description: 'Velvety deep carbon black for dramatic shadows',
  },
];

export const PENCIL_GRADE_MAP: Record<PencilGrade, PencilGradeSpec> = PENCIL_GRADES.reduce(
  (acc, g) => {
    acc[g.id] = g;
    return acc;
  },
  {} as Record<PencilGrade, PencilGradeSpec>,
);

export const PAPER_TOOTH_OPTIONS: { id: PaperTooth; label: string }[] = [
  { id: 'smooth', label: 'Hot-Press' },
  { id: 'cold-press', label: 'Cold-Press' },
  { id: 'rough', label: 'Rough' },
];

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  time: number;
}

export interface StrokeSettings {
  tool: ArtTool;
  color: string;
  size: number;
  opacity: number; // 0..1
  pencilGrade: PencilGrade;
  paperTooth: PaperTooth;
  broadShade: boolean;
  mirror: boolean;
}

// Fast deterministic hash for seamless tileable paper grain
function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const aa = hash2(x0, y0, seed);
  const ba = hash2(x1, y0, seed);
  const ab = hash2(x0, y1, seed);
  const bb = hash2(x1, y1, seed);

  const xLerp1 = aa + (ba - aa) * u;
  const xLerp2 = ab + (bb - ab) * u;
  return xLerp1 + (xLerp2 - xLerp1) * v;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return { r: r || 0, g: g || 0, b: b || 0 };
  }
  const num = parseInt(cleaned, 16);
  if (Number.isNaN(num)) return { r: 27, g: 29, b: 27 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

const TILE_SIZE = 256;

interface CachedTooth {
  data: Float32Array;
  dataUrl: string;
}

const toothCache = new Map<PaperTooth, CachedTooth>();

/**
 * Generates a tileable 256x256 paper tooth heightfield (0 = deep valley, 1 = high ridge).
 * Used both to modulate pigment deposit realistically and as a subtle optional visual overlay.
 */
export function getPaperTooth(kind: PaperTooth): CachedTooth {
  const existing = toothCache.get(kind);
  if (existing) return existing;

  const data = new Float32Array(TILE_SIZE * TILE_SIZE);
  const off = document.createElement('canvas');
  off.width = TILE_SIZE;
  off.height = TILE_SIZE;
  const ctx = off.getContext('2d');
  const img = ctx ? ctx.createImageData(TILE_SIZE, TILE_SIZE) : null;

  const coarseFreq = kind === 'rough' ? 24 : kind === 'cold-press' ? 32 : 48;
  const midFreq = kind === 'rough' ? 48 : kind === 'cold-press' ? 64 : 88;
  const fineFreq = kind === 'rough' ? 96 : kind === 'cold-press' ? 128 : 160;
  const contrast = kind === 'rough' ? 1.45 : kind === 'cold-press' ? 1.15 : 0.58;
  const seed = kind === 'rough' ? 91 : kind === 'cold-press' ? 47 : 13;

  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const nx = x / TILE_SIZE;
      const ny = y / TILE_SIZE;

      // Multi-octave tileable cotton paper dimples + subtle horizontal weave
      const coarse = tileableValueNoise(nx * coarseFreq, ny * coarseFreq, coarseFreq, seed);
      const mid = tileableValueNoise(nx * midFreq, ny * midFreq, midFreq, seed + 17);
      const fine = tileableValueNoise(nx * fineFreq, ny * fineFreq, fineFreq, seed + 31);
      const fiber = tileableValueNoise(nx * 64, ny * 16, 64, seed + 53);

      let h = coarse * 0.45 + mid * 0.3 + fine * 0.17 + fiber * 0.08;
      // Shape contrast around mid-point so ridges are sharp and valleys catch light
      h = 0.5 + (h - 0.5) * contrast;
      h = Math.max(0, Math.min(1, h));
      data[y * TILE_SIZE + x] = h;

      if (img) {
        const idx = (y * TILE_SIZE + x) * 4;
        // Very subtle warm archival paper shade for visual overlay
        const shade = Math.round(238 + (h - 0.5) * 26);
        img.data[idx] = Math.min(255, shade + 1);
        img.data[idx + 1] = Math.min(255, shade);
        img.data[idx + 2] = Math.max(0, shade - 3);
        img.data[idx + 3] = 255;
      }
    }
  }

  let dataUrl = '';
  if (ctx && img) {
    ctx.putImageData(img, 0, 0);
    dataUrl = off.toDataURL('image/png');
  }

  const entry = { data, dataUrl };
  toothCache.set(kind, entry);
  return entry;
}

function sampleTooth(tooth: Float32Array, x: number, y: number): number {
  const xi = ((Math.floor(x) % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
  const yi = ((Math.floor(y) % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
  return tooth[yi * TILE_SIZE + xi];
}

// Reusable scratch canvas for blend/smudge sampling so we don't allocate per frame
let smudgeCanvas: HTMLCanvasElement | null = null;
let smudgeCtx: CanvasRenderingContext2D | null = null;

function ensureSmudgeCanvas(size: number): CanvasRenderingContext2D | null {
  const s = Math.max(4, Math.ceil(size));
  if (!smudgeCanvas) {
    smudgeCanvas = document.createElement('canvas');
  }
  if (smudgeCanvas.width < s || smudgeCanvas.height < s) {
    smudgeCanvas.width = Math.max(smudgeCanvas.width, s);
    smudgeCanvas.height = Math.max(smudgeCanvas.height, s);
    smudgeCtx = smudgeCanvas.getContext('2d');
  }
  if (!smudgeCtx) {
    smudgeCtx = smudgeCanvas.getContext('2d');
  }
  return smudgeCtx;
}

/**
 * Computes natural stroke factor combining real stylus pressure and speed-based dynamics.
 */
function computeDynamics(
  from: StrokePoint,
  to: StrokePoint,
  tool: ArtTool,
): { pressure: number; speed: number; angle: number; tiltMag: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const dt = Math.max(4, to.time - from.time);
  const speed = dist / dt; // px per ms (typical slow ~0.15, fast ~2.0+)
  const angle = dist > 0.01 ? Math.atan2(dy, dx) : 0;

  // Stylus tilt magnitude (0 = upright, 1 = flat side-shading)
  const tiltMag = Math.min(1, Math.hypot(to.tiltX || 0, to.tiltY || 0) / 60);

  // Detect real stylus pressure vs default mouse 0.5
  const hasStylusPressure = to.pressure > 0 && Math.abs(to.pressure - 0.5) > 0.015;
  let pressure = hasStylusPressure ? to.pressure : 0.72;

  if (!hasStylusPressure) {
    if (tool === 'ink' || tool === 'fineliner') {
      // Faster strokes naturally taper thinner like real pen nibs
      const velFactor = Math.max(0.42, Math.min(1.08, 1.04 - speed * 0.28));
      pressure = velFactor;
    } else if (tool === 'pencil' || tool === 'charcoal' || tool === 'pastel') {
      const velFactor = Math.max(0.55, Math.min(1.05, 0.98 - speed * 0.18));
      pressure = velFactor;
    } else {
      pressure = 0.85;
    }
  }

  return {
    pressure: Math.max(0.18, Math.min(1.25, pressure)),
    speed,
    angle,
    tiltMag,
  };
}

/**
 * Stamps a realistic paper-tooth modulated pigment dab (used by Pencil, Charcoal, Pastel).
 */
function drawGrainedSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  settings: StrokeSettings,
) {
  const { tool, size, opacity, pencilGrade, paperTooth, broadShade } = settings;
  const tooth = getPaperTooth(paperTooth).data;
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const dyn = computeDynamics(from, to, tool);

  const isPencil = tool === 'pencil';
  const isCharcoal = tool === 'charcoal';
  const isPastel = tool === 'pastel';

  const grade = PENCIL_GRADE_MAP[pencilGrade];
  const rgb = hexToRgb(settings.color);

  // Tilt / broad side-shading widens stroke into an elliptical flat tip
  const effectiveTilt = broadShade ? Math.max(0.72, dyn.tiltMag) : dyn.tiltMag;
  const widthScale = isPencil
    ? grade.spread * (1 + effectiveTilt * 1.65)
    : isCharcoal
      ? 1.5 + effectiveTilt * 1.2
      : 1.7 + effectiveTilt * 1.1;

  const baseRadius = Math.max(
    1.1,
    size * 0.5 * widthScale * (0.45 + dyn.pressure * 0.72),
  );

  const stepDist = Math.max(0.7, Math.min(2.6, baseRadius * (isPencil ? 0.28 : 0.34)));
  const steps = Math.max(1, Math.ceil(dist / stepDist));

  // Build perpendicular axis for flat/chisel side-shading grain
  const perpX = -Math.sin(dyn.angle);
  const perpY = Math.cos(dyn.angle);

  ctx.save();
  // Create tiny ImageData stamp region? No — individual micro-dabs modulated by paper tooth
  // give authentic crisp graphite peaks at full 60fps for normal sketch sizes!
  const toothSens = isPencil
    ? grade.toothSensitivity
    : isCharcoal
      ? 0.88
      : 0.82;

  const density = isPencil
    ? grade.density * opacity * (0.42 + dyn.pressure * 0.62)
    : isCharcoal
      ? opacity * (0.46 + dyn.pressure * 0.55)
      : opacity * (0.5 + dyn.pressure * 0.48);

  // Number of graphite/charcoal micro-grains per step scales smoothly with radius
  const grainsPerStep = isPencil
    ? Math.round(Math.max(4, Math.min(26, baseRadius * (1.8 + effectiveTilt * 1.4))))
    : isCharcoal
      ? Math.round(Math.max(8, Math.min(34, baseRadius * 2.4)))
      : Math.round(Math.max(7, Math.min(28, baseRadius * 1.9)));

  const fillBase = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
  ctx.fillStyle = fillBase;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = from.x + (to.x - from.x) * t;
    const cy = from.y + (to.y - from.y) * t;

    // Slight tonal core line for pencil when upright so crisp linework stays sharp
    if (isPencil && effectiveTilt < 0.45 && size <= 18) {
      const th = sampleTooth(tooth, cx, cy);
      const coreThreshold = (1 - toothSens * 0.55) * (1 - dyn.pressure * 0.65);
      if (th >= coreThreshold * 0.6) {
        const coreAlpha = Math.max(0.05, Math.min(0.62, density * (0.28 + th * 0.34)));
        ctx.globalAlpha = coreAlpha;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(0.65, baseRadius * 0.36), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let g = 0; g < grainsPerStep; g++) {
      // Elliptical distribution: wider across stroke when shading broadly or using charcoal/pastel
      const u1 = Math.random() - 0.5;
      const u2 = Math.random() - 0.5;
      // Box-ish bell curve for denser core & soft feathered edge
      const across = (u1 + (Math.random() - 0.5)) * baseRadius * (isPencil && effectiveTilt < 0.4 ? 1.05 : 1.35);
      const along = (u2 + (Math.random() - 0.5)) * baseRadius * (isCharcoal ? 0.52 : 0.72);

      const gx = cx + perpX * across + Math.cos(dyn.angle) * along;
      const gy = cy + perpY * across + Math.sin(dyn.angle) * along;

      const radialNorm = Math.min(
        1,
        Math.hypot(across / (baseRadius * 1.15), along / (baseRadius * 0.85)),
      );
      if (radialNorm > 1) continue;

      const th = sampleTooth(tooth, gx, gy);

      // Paper tooth bite: harder pencils and light pressure only catch high ridges!
      const coverage = Math.min(1, dyn.pressure * density * (1 - radialNorm * 0.58));
      const ridgeCut = toothSens * (1 - coverage * 0.88);
      if (th < ridgeCut) continue;

      const bite = Math.min(1, (th - ridgeCut) / Math.max(0.12, 1 - ridgeCut));
      const speckAlpha = Math.min(
        isPencil ? 0.78 : isCharcoal ? 0.64 : 0.56,
        density *
          bite *
          (1 - radialNorm * 0.48) *
          (isPencil ? 0.24 + grade.softness * 0.16 : isCharcoal ? 0.28 : 0.34),
      );

      if (speckAlpha <= 0.015) continue;

      ctx.globalAlpha = speckAlpha;
      const speckR = isPencil
        ? Math.max(0.45, (0.55 + Math.random() * 0.75) * (0.65 + grade.softness * 0.45) * Math.min(2.1, baseRadius * 0.16 + 0.6))
        : isCharcoal
          ? Math.max(0.7, (0.7 + Math.random() * 1.35) * Math.min(2.8, baseRadius * 0.16 + 0.7))
          : Math.max(0.75, (0.85 + Math.random() * 1.2) * Math.min(2.5, baseRadius * 0.14 + 0.8));

      if (isCharcoal || isPastel) {
        // Slightly elongated grain marks aligned with stroke direction look like chalk dragging over paper
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(dyn.angle + (Math.random() - 0.5) * 0.35);
        ctx.fillRect(-speckR * 1.1, -speckR * 0.55, speckR * 2.2, speckR * 1.1);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(gx, gy, speckR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * Calligraphic / Sumi brush ink and technical fineliner with smooth variable width tapering.
 */
function drawInkSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  settings: StrokeSettings,
) {
  const { tool, color, size, opacity } = settings;
  const isFineliner = tool === 'fineliner';
  const dyn = computeDynamics(from, to, tool);
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(dist / 1.2));

  // Subtle calligraphic angle variation for brush ink
  const nibAngle = -Math.PI / 5;
  const angleFactor = isFineliner ? 1 : 0.62 + 0.38 * Math.abs(Math.sin(dyn.angle - nibAngle));

  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = isFineliner ? Math.min(1, opacity * 0.96) : Math.min(1, opacity * 0.94);

  const wFrom = isFineliner
    ? Math.max(0.8, size * 0.28 * (0.78 + from.pressure * 0.3))
    : Math.max(1.0, size * angleFactor * (0.3 + from.pressure * 0.85));
  const wTo = isFineliner
    ? Math.max(0.8, size * 0.28 * (0.78 + dyn.pressure * 0.3))
    : Math.max(1.0, size * angleFactor * (0.3 + dyn.pressure * 0.85));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const r = ((wFrom + (wTo - wFrom) * t) * 0.5);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Watercolor/Ink wash with soft wet bloom and subtle pigment granulation edge.
 */
function drawWashSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  settings: StrokeSettings,
) {
  const { color, size, opacity, paperTooth } = settings;
  const rgb = hexToRgb(color);
  const tooth = getPaperTooth(paperTooth).data;
  const dyn = computeDynamics(from, to, 'wash');
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const rad = Math.max(8, size * 1.45 * (0.65 + dyn.pressure * 0.55));
  const steps = Math.max(1, Math.ceil(dist / Math.max(3, rad * 0.22)));

  ctx.save();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const th = sampleTooth(tooth, x, y);

    // Subtle dark wet-edge ring characteristic of real ink wash on cotton paper
    const grad = ctx.createRadialGradient(x, y, rad * 0.08, x, y, rad);
    const coreA = Math.min(0.18, opacity * 0.08 * (0.75 + th * 0.5));
    const edgeA = Math.min(0.22, opacity * 0.11 * (0.8 + (1 - th) * 0.4));
    grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${coreA.toFixed(3)})`);
    grad.addColorStop(0.76, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(coreA * 0.72).toFixed(3)})`);
    grad.addColorStop(0.92, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${edgeA.toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Tortillon / paper stump blender: samples nearby canvas pixels and smears them softly along the stroke.
 */
function drawBlendSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  settings: StrokeSettings,
) {
  const { size, opacity } = settings;
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  if (dist < 0.2) return;

  const rad = Math.max(5, Math.round(size * 0.9));
  const diam = rad * 2;
  const sCtx = ensureSmudgeCanvas(diam);
  if (!sCtx || !smudgeCanvas) return;

  const steps = Math.max(1, Math.ceil(dist / Math.max(2, rad * 0.24)));
  const strength = Math.max(0.08, Math.min(0.55, opacity * 0.42));

  ctx.save();
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const tNext = (i + 1) / steps;
    const sx = from.x + (to.x - from.x) * t;
    const sy = from.y + (to.y - from.y) * t;
    const dx = from.x + (to.x - from.x) * tNext;
    const dy = from.y + (to.y - from.y) * tNext;

    const srcX = Math.max(0, Math.min(ctx.canvas.width - diam, Math.round(sx - rad)));
    const srcY = Math.max(0, Math.min(ctx.canvas.height - diam, Math.round(sy - rad)));

    sCtx.clearRect(0, 0, diam, diam);
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.drawImage(ctx.canvas, srcX, srcY, diam, diam, 0, 0, diam, diam);

    // Mask to a soft feathered circle so smudging has zero box edges
    sCtx.globalCompositeOperation = 'destination-in';
    const mask = sCtx.createRadialGradient(rad, rad, rad * 0.05, rad, rad, rad);
    mask.addColorStop(0, `rgba(0,0,0,${strength})`);
    mask.addColorStop(0.6, `rgba(0,0,0,${strength * 0.52})`);
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = mask;
    sCtx.fillRect(0, 0, diam, diam);

    ctx.drawImage(smudgeCanvas, 0, 0, diam, diam, dx - rad, dy - rad, diam, diam);
  }
  ctx.restore();
}

/**
 * Kneaded eraser gently lifts graphite back toward paper white with paper tooth softness,
 * while hard eraser clears crisply.
 */
function drawEraserSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  settings: StrokeSettings,
) {
  const { tool, size, opacity, paperTooth } = settings;
  const dist = Math.hypot(to.x - from.x, to.y - from.y);

  ctx.save();
  if (tool === 'kneaded') {
    const tooth = getPaperTooth(paperTooth).data;
    const rad = Math.max(6, size * 1.15);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, rad * 0.25)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const th = sampleTooth(tooth, x, y);
      const lift = Math.max(0.06, Math.min(0.45, opacity * (0.14 + th * 0.2)));
      const grad = ctx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
      grad.addColorStop(0, `rgba(255, 255, 255, ${lift.toFixed(3)})`);
      grad.addColorStop(0.7, `rgba(255, 255, 255, ${(lift * 0.45).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = Math.max(0.25, Math.min(1, opacity));
    ctx.lineWidth = Math.max(2, size * 1.85);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderBrushSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  settings: StrokeSettings,
) {
  switch (settings.tool) {
    case 'pencil':
    case 'charcoal':
    case 'pastel':
      drawGrainedSegment(ctx, from, to, settings);
      break;
    case 'ink':
    case 'fineliner':
      drawInkSegment(ctx, from, to, settings);
      break;
    case 'wash':
      drawWashSegment(ctx, from, to, settings);
      break;
    case 'blend':
      drawBlendSegment(ctx, from, to, settings);
      break;
    case 'kneaded':
    case 'eraser':
      drawEraserSegment(ctx, from, to, settings);
      break;
  }
}

/**
 * Renders a crisp real-time nib stroke preview onto a tiny swatch canvas
 * so artists can see their exact graphite grade, paper tooth, and brush feel.
 */
export function renderBrushPreview(
  canvas: HTMLCanvasElement,
  settings: StrokeSettings,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#fbfbf9';
  ctx.fillRect(0, 0, w, h);

  // Subtle paper background hint for eraser & blender visibility
  if (settings.tool === 'blend' || settings.tool === 'kneaded' || settings.tool === 'eraser') {
    ctx.save();
    ctx.fillStyle = '#2d312d';
    ctx.globalAlpha = 0.42;
    for (let x = 8; x < w - 8; x += 2) {
      const bandH = h * 0.48;
      ctx.fillRect(x, (h - bandH) / 2, 1.5, bandH);
    }
    ctx.restore();
  }

  const samples = 26;
  const previewSettings: StrokeSettings = {
    ...settings,
    size: Math.min(20, Math.max(4, settings.size * 0.8)),
    mirror: false,
  };

  let prev: StrokePoint | null = null;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = 14 + t * (w - 28);
    const y = h * 0.5 + Math.sin(t * Math.PI * 2) * (h * 0.22);
    // Taper naturally at start and end of preview stroke
    const p = 0.25 + Math.sin(t * Math.PI) * 0.82;
    const cur: StrokePoint = {
      x,
      y,
      pressure: p,
      tiltX: previewSettings.broadShade ? 40 : 0,
      tiltY: 0,
      time: i * 16,
    };
    if (prev) {
      renderBrushSegment(ctx, prev, cur, previewSettings);
    }
    prev = cur;
  }
}
