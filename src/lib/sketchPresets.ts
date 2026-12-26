export interface SketchPreset {
  id: string;
  name: string;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

function fillPaper(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export const SKETCH_PRESETS: SketchPreset[] = [
  {
    id: 'contours',
    name: 'Topography',
    draw(ctx, w, h) {
      fillPaper(ctx, w, h);
      ctx.save();
      ctx.strokeStyle = '#1b1d1b';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const cx = w * 0.46;
      const cy = h * 0.52;
      for (let ring = 1; ring <= 9; ring++) {
        ctx.beginPath();
        ctx.lineWidth = Math.max(2.2, 5.8 - ring * 0.35);
        ctx.globalAlpha = 0.88 - ring * 0.04;
        const rx = (w * 0.05) * ring;
        const ry = (h * 0.046) * ring;
        const steps = 96;
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * Math.PI * 2;
          const wobble =
            Math.sin(t * 3 + ring * 0.45) * 0.14 +
            Math.cos(t * 5 - ring * 0.3) * 0.07;
          const x = cx + Math.cos(t) * rx * (1 + wobble) + ring * 3.5;
          const y = cy + Math.sin(t) * ry * (1 - wobble * 0.6);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    },
  },
  {
    id: 'leaf',
    name: 'Botanical Leaf',
    draw(ctx, w, h) {
      fillPaper(ctx, w, h);
      ctx.save();
      ctx.strokeStyle = '#1b1d1b';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer leaf silhouette
      ctx.beginPath();
      ctx.lineWidth = 6;
      ctx.moveTo(w * 0.22, h * 0.8);
      ctx.bezierCurveTo(w * 0.16, h * 0.38, w * 0.44, h * 0.14, w * 0.8, h * 0.18);
      ctx.bezierCurveTo(w * 0.82, h * 0.56, w * 0.56, h * 0.82, w * 0.22, h * 0.8);
      ctx.stroke();

      // Central midrib
      ctx.beginPath();
      ctx.lineWidth = 7;
      ctx.moveTo(w * 0.14, h * 0.88);
      ctx.quadraticCurveTo(w * 0.48, h * 0.52, w * 0.78, h * 0.2);
      ctx.stroke();

      // Branching lateral veins
      const veins = 7;
      for (let i = 1; i <= veins; i++) {
        const t = i / (veins + 1);
        const mx = (1 - t) * (1 - t) * (w * 0.22) + 2 * (1 - t) * t * (w * 0.48) + t * t * (w * 0.78);
        const my = (1 - t) * (1 - t) * (h * 0.8) + 2 * (1 - t) * t * (h * 0.52) + t * t * (h * 0.2);
        const len = Math.sin(t * Math.PI) * w * 0.22;

        ctx.lineWidth = 3.2 - t * 1.1;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.quadraticCurveTo(mx - len * 0.55, my - len * 0.2, mx - len * 0.65, my - len * 0.75);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.quadraticCurveTo(mx + len * 0.3, my + len * 0.55, mx + len * 0.8, my + len * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    },
  },
  {
    id: 'ridge',
    name: 'Mountain Ridge',
    draw(ctx, w, h) {
      fillPaper(ctx, w, h);
      ctx.save();
      ctx.strokeStyle = '#1b1d1b';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const layers = 5;
      for (let l = 0; l < layers; l++) {
        const baseY = h * (0.28 + l * 0.14);
        ctx.beginPath();
        ctx.lineWidth = 4.5 + l * 1.4;
        ctx.globalAlpha = 0.72 + l * 0.06;
        for (let x = 0; x <= w; x += 6) {
          const t = x / w;
          const peak =
            Math.sin(t * Math.PI * (2.2 + l * 0.45) + l * 1.7) * h * 0.085 +
            Math.cos(t * Math.PI * (5.1 + l * 0.8) - l) * h * 0.032 +
            Math.abs(Math.sin(t * Math.PI * 1.4 + l)) * h * 0.04;
          const y = baseY - peak;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Soft shaded slope hatching
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = 0.32;
      for (let i = 0; i < 24; i++) {
        const sx = w * (0.06 + (i / 24) * 0.88);
        const sy = h * (0.48 + Math.sin(i * 0.8) * 0.14);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 26, sy + 52);
        ctx.stroke();
      }
      ctx.restore();
    },
  },
  {
    id: 'knot',
    name: 'Wood Knot',
    draw(ctx, w, h) {
      fillPaper(ctx, w, h);
      ctx.save();
      ctx.strokeStyle = '#1b1d1b';
      ctx.lineCap = 'round';

      const kx = w * 0.52;
      const ky = h * 0.48;

      for (let i = -10; i <= 10; i++) {
        const baseX = w * 0.5 + i * (w * 0.048);
        ctx.beginPath();
        ctx.lineWidth = 3.6 + (Math.abs(i) % 3) * 1.2;
        ctx.globalAlpha = 0.72 + (Math.abs(i) % 2) * 0.18;
        for (let y = 0; y <= h; y += 6) {
          const dx = baseX - kx;
          const dy = y - ky;
          const dist = Math.sqrt(dx * dx + dy * dy * 0.42);
          const push = Math.exp(-(dist * dist) / (w * w * 0.042));
          const x = baseX + Math.sign(dx || 1) * push * w * 0.11 + Math.sin(y * 0.015 + i * 0.4) * 6;
          if (y === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.lineWidth = 3.2;
        ctx.globalAlpha = 0.85;
        ctx.ellipse(kx, ky, r * 12, r * 21, 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    },
  },
  {
    id: 'wave',
    name: 'Swell Lines',
    draw(ctx, w, h) {
      fillPaper(ctx, w, h);
      ctx.save();
      ctx.strokeStyle = '#1b1d1b';
      ctx.lineCap = 'round';

      for (let row = 0; row < 12; row++) {
        const baseY = h * (0.08 + row * 0.078);
        ctx.beginPath();
        ctx.lineWidth = row % 3 === 0 ? 6 : 3.5;
        ctx.globalAlpha = 0.85 - (row % 2) * 0.2;
        for (let x = 0; x <= w; x += 6) {
          const t = x / w;
          const y =
            baseY +
            Math.sin(t * Math.PI * 3 + row * 0.55) * 20 +
            Math.cos(t * Math.PI * 6 - row * 0.3) * 8;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    },
  },
  {
    id: 'stone',
    name: 'River Pebble',
    draw(ctx, w, h) {
      fillPaper(ctx, w, h);
      ctx.save();
      const drawPebble = (cx: number, cy: number, rx: number, ry: number, rot: number, alpha: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const rMod = 1 + Math.sin(a * 3 + rot) * 0.08 + Math.cos(a * 2) * 0.05;
          const x = Math.cos(a) * rx * rMod;
          const y = Math.sin(a) * ry * rMod;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(34, 36, 34, ${alpha * 0.16})`;
        ctx.fill();
        ctx.lineWidth = 6.5;
        ctx.strokeStyle = `rgba(24, 26, 24, ${alpha})`;
        ctx.stroke();
        ctx.restore();
      };

      drawPebble(w * 0.5, h * 0.5, w * 0.28, h * 0.21, -0.22, 0.92);
      drawPebble(w * 0.28, h * 0.3, w * 0.13, h * 0.095, 0.4, 0.78);
      drawPebble(w * 0.74, h * 0.68, w * 0.14, h * 0.1, 0.25, 0.8);
      drawPebble(w * 0.24, h * 0.72, w * 0.09, h * 0.07, -0.5, 0.68);
      drawPebble(w * 0.72, h * 0.26, w * 0.08, h * 0.06, -0.35, 0.68);
      ctx.restore();
    },
  },
];
