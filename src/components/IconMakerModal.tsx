import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eraser,
  FlipHorizontal2,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

export const DEFAULT_APP_ICON_URL = '/src/assets/images/asare_artpac_icon_1797744415336.jpg';
export const CUSTOM_APP_ICON_STORAGE_KEY = 'graine_custom_app_icon_v1';

type IconMode = 'draw' | 'sketch' | 'upload';
type IconShape = 'rounded' | 'circle' | 'square';
type SymbolStarter = 'nib' | 'leaf' | 'rings' | 'waves' | 'blank';

const BG_SWATCHES = [
  { label: 'Forest', hex: '#2d4a3e' },
  { label: 'Charcoal', hex: '#181a18' },
  { label: 'Ivory', hex: '#f6f6f5' },
  { label: 'Indigo', hex: '#2a4154' },
  { label: 'Sienna', hex: '#8c4234' },
  { label: 'Ochre', hex: '#9e7234' },
];

const INK_SWATCHES = [
  { label: 'Chalk', hex: '#f6f6f5' },
  { label: 'Sage', hex: '#a8beb1' },
  { label: 'Sumi', hex: '#181a18' },
  { label: 'Gold', hex: '#e2c286' },
  { label: 'Coral', hex: '#e39a86' },
];

interface IconMakerModalProps {
  open: boolean;
  onClose: () => void;
  sketchCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  currentIconUrl: string;
  onApplyIcon: (dataUrl: string) => void;
  onResetIcon: () => void;
}

const CANVAS_SIZE = 256;

function drawSymbolStarter(
  ctx: CanvasRenderingContext2D,
  starter: SymbolStarter,
  inkColor: string,
  size: number,
) {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = inkColor;
  ctx.fillStyle = inkColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = size / 2;
  const cy = size / 2;

  if (starter === 'nib') {
    // Simple geometric nib + organic echo lines
    ctx.lineWidth = size * 0.045;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.78);
    ctx.quadraticCurveTo(size * 0.3, size * 0.56, size * 0.36, size * 0.34);
    ctx.lineTo(cx - size * 0.09, size * 0.22);
    ctx.lineTo(cx + size * 0.09, size * 0.22);
    ctx.lineTo(size * 0.64, size * 0.34);
    ctx.quadraticCurveTo(size * 0.7, size * 0.56, cx, size * 0.78);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = size * 0.035;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.78);
    ctx.lineTo(cx, size * 0.5);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, size * 0.48, size * 0.042, 0, Math.PI * 2);
    ctx.fill();
  } else if (starter === 'leaf') {
    ctx.lineWidth = size * 0.045;
    ctx.beginPath();
    ctx.moveTo(size * 0.28, size * 0.76);
    ctx.bezierCurveTo(size * 0.24, size * 0.4, size * 0.46, size * 0.2, size * 0.74, size * 0.24);
    ctx.bezierCurveTo(size * 0.76, size * 0.54, size * 0.58, size * 0.76, size * 0.28, size * 0.76);
    ctx.stroke();

    ctx.lineWidth = size * 0.036;
    ctx.beginPath();
    ctx.moveTo(size * 0.24, size * 0.8);
    ctx.quadraticCurveTo(size * 0.5, size * 0.5, size * 0.72, size * 0.26);
    ctx.stroke();
  } else if (starter === 'rings') {
    for (let i = 1; i <= 4; i++) {
      ctx.lineWidth = Math.max(3, size * (0.042 - i * 0.005));
      ctx.globalAlpha = 1 - (i - 1) * 0.14;
      ctx.beginPath();
      const rx = size * (0.08 * i);
      const ry = size * (0.074 * i);
      for (let s = 0; s <= 48; s++) {
        const a = (s / 48) * Math.PI * 2;
        const wobble = 1 + Math.sin(a * 3 + i * 0.6) * 0.09;
        const x = cx + Math.cos(a) * rx * wobble;
        const y = cy + Math.sin(a) * ry * (2 - wobble);
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  } else if (starter === 'waves') {
    for (let row = 0; row < 4; row++) {
      const yBase = size * (0.28 + row * 0.15);
      ctx.lineWidth = size * 0.042;
      ctx.beginPath();
      for (let x = size * 0.18; x <= size * 0.82; x += 4) {
        const t = (x - size * 0.18) / (size * 0.64);
        const y = yBase + Math.sin(t * Math.PI * 2 + row * 0.7) * size * 0.055;
        if (x === size * 0.18) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export const IconMakerModal: React.FC<IconMakerModalProps> = ({
  open,
  onClose,
  sketchCanvasRef,
  currentIconUrl,
  onApplyIcon,
  onResetIcon,
}) => {
  const [mode, setMode] = useState<IconMode>('draw');
  const [bgColor, setBgColor] = useState('#2d4a3e');
  const [inkColor, setInkColor] = useState('#f6f6f5');
  const [brushSize, setBrushSize] = useState(14);
  const [eraser, setEraser] = useState(false);
  const [mirror, setMirror] = useState(true);
  const [shape, setShape] = useState<IconShape>('rounded');
  const [invertSketch, setInvertSketch] = useState(true);
  const [undoCount, setUndoCount] = useState(0);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [uploadedImg, setUploadedImg] = useState<HTMLImageElement | null>(null);

  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const undoRef = useRef<ImageData[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const composeIconDataUrl = useCallback(
    (outputSize = CANVAS_SIZE): string => {
      const out = document.createElement('canvas');
      out.width = outputSize;
      out.height = outputSize;
      const ctx = out.getContext('2d');
      if (!ctx) return '';

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, outputSize, outputSize);

      if (mode === 'draw' && drawCanvasRef.current) {
        ctx.drawImage(drawCanvasRef.current, 0, 0, outputSize, outputSize);
      } else if (mode === 'sketch' && sketchCanvasRef.current) {
        const src = sketchCanvasRef.current;
        const side = Math.min(src.width, src.height);
        const sx = (src.width - side) / 2;
        const sy = (src.height - side) / 2;
        const pad = outputSize * 0.08;
        const target = outputSize - pad * 2;

        if (invertSketch) {
          // Convert dark pencil marks on white paper into crisp tinted ink on bgColor
          const tmp = document.createElement('canvas');
          tmp.width = outputSize;
          tmp.height = outputSize;
          const tctx = tmp.getContext('2d');
          if (tctx) {
            tctx.fillStyle = '#ffffff';
            tctx.fillRect(0, 0, outputSize, outputSize);
            tctx.drawImage(src, sx, sy, side, side, pad, pad, target, target);
            const imgData = tctx.getImageData(0, 0, outputSize, outputSize);
            const d = imgData.data;

            const hex = inkColor.replace('#', '');
            const rInk = parseInt(hex.slice(0, 2), 16) || 246;
            const gInk = parseInt(hex.slice(2, 4), 16) || 246;
            const bInk = parseInt(hex.slice(4, 6), 16) || 245;

            for (let i = 0; i < d.length; i += 4) {
              const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
              const inkAlpha = Math.max(0, Math.min(1, (0.94 - lum) * 1.45));
              d[i] = rInk;
              d[i + 1] = gInk;
              d[i + 2] = bInk;
              d[i + 3] = Math.round(inkAlpha * 255);
            }
            tctx.putImageData(imgData, 0, 0);
            ctx.drawImage(tmp, 0, 0);
          }
        } else {
          ctx.drawImage(src, sx, sy, side, side, pad, pad, target, target);
        }
      } else if (mode === 'upload' && uploadedImg) {
        const side = Math.min(uploadedImg.naturalWidth, uploadedImg.naturalHeight);
        const sx = (uploadedImg.naturalWidth - side) / 2;
        const sy = (uploadedImg.naturalHeight - side) / 2;
        ctx.drawImage(uploadedImg, sx, sy, side, side, 0, 0, outputSize, outputSize);
      }

      return out.toDataURL('image/png');
    },
    [bgColor, inkColor, invertSketch, mode, sketchCanvasRef, uploadedImg],
  );

  const refreshPreview = useCallback(() => {
    setPreviewDataUrl(composeIconDataUrl(CANVAS_SIZE));
  }, [composeIconDataUrl]);

  // Seed starter symbol once when opening the modal
  useEffect(() => {
    if (!open) return;
    setStatusMessage(null);
    const canvas = drawCanvasRef.current;
    if (canvas && undoRef.current.length === 0) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawSymbolStarter(ctx, 'nib', inkColor, canvas.width);
      }
    }
    refreshPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) refreshPreview();
  }, [open, bgColor, inkColor, invertSketch, mode, uploadedImg, refreshPreview]);

  if (!open) return null;

  const pushUndo = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    undoRef.current = [...undoRef.current.slice(-18), ctx.getImageData(0, 0, canvas.width, canvas.height)];
    setUndoCount(undoRef.current.length);
  };

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const paintSeg = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const strokeOne = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = brushSize;
      if (eraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = inkColor;
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    };

    strokeOne(from, to);
    if (mirror) {
      strokeOne(
        { x: canvas.width - from.x, y: from.y },
        { x: canvas.width - to.x, y: to.y },
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pushUndo();
    isDrawingRef.current = true;
    const p = getPos(e);
    lastPtRef.current = p;
    paintSeg(p, { x: p.x + 0.1, y: p.y + 0.1 });
    refreshPreview();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current) return;
    const p = getPos(e);
    paintSeg(lastPtRef.current, p);
    lastPtRef.current = p;
    refreshPreview();
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    refreshPreview();
  };

  const handleUndo = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas || undoRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prev = undoRef.current[undoRef.current.length - 1];
    undoRef.current = undoRef.current.slice(0, -1);
    setUndoCount(undoRef.current.length);
    ctx.putImageData(prev, 0, 0);
    refreshPreview();
  };

  const handleStarter = (starter: SymbolStarter) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushUndo();
    drawSymbolStarter(ctx, starter, inkColor, canvas.width);
    setEraser(false);
    refreshPreview();
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setUploadedImg(img);
        setMode('upload');
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApply = () => {
    const url = composeIconDataUrl(256);
    if (!url) return;
    onApplyIcon(url);
    setStatusMessage('Applied to header and browser tab icon.');
  };

  const handleDownload = () => {
    const url = composeIconDataUrl(512);
    if (!url) return;
    const a = document.createElement('a');
    a.download = 'asare-artpac-app-icon-512.png';
    a.href = url;
    a.click();
    setStatusMessage('Downloaded 512×512 PNG icon.');
  };

  const handleReset = () => {
    onResetIcon();
    setStatusMessage('Restored default asare-artpac icon.');
  };

  const shapeClass =
    shape === 'circle' ? 'rounded-full' : shape === 'rounded' ? 'rounded-2xl' : 'rounded-none';

  const isCustom = currentIconUrl !== DEFAULT_APP_ICON_URL;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a18]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#d8dbd7] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e8eae7] px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#2d4a3e]" />
            <h2
              className="text-lg font-semibold text-[#181a18]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Create Your App Icon
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close icon maker"
            className="rounded-md p-1.5 text-[#595f5a] hover:bg-[#f2f3f1] hover:text-[#181a18]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-[260px_1fr]">
          {/* Left: Interactive Editor Surface */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-[#ebebea] p-1">
              {(
                [
                  { id: 'draw', label: 'Draw' },
                  { id: 'sketch', label: 'My Sketch' },
                  { id: 'upload', label: 'Upload' },
                ] as { id: IconMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    if (m.id === 'upload' && !uploadedImg) {
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    mode === m.id
                      ? 'bg-white text-[#181a18] shadow-xs'
                      : 'text-[#555b56] hover:text-[#181a18]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div
              className={`relative aspect-square w-full overflow-hidden border border-[#d8dbd7] ${shapeClass}`}
              style={{ backgroundColor: bgColor }}
            >
              {mode === 'draw' && mirror && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 border-l border-dashed border-white/35" />
              )}

              {/* Draw mode canvas (kept mounted to preserve artwork across tab switches) */}
              <canvas
                ref={drawCanvasRef}
                width={CANVAS_SIZE}
                height={CANVAS_SIZE}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`block h-full w-full cursor-crosshair touch-none ${
                  mode === 'draw' ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              />

              {/* Live preview for My Sketch / Upload modes */}
              {mode !== 'draw' && previewDataUrl && (
                <img
                  src={previewDataUrl}
                  alt="Custom app icon preview"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              )}
            </div>

            {mode === 'draw' && (
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEraser(false)}
                    className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium ${
                      !eraser
                        ? 'border-[#2d4a3e] bg-[#2d4a3e] text-white'
                        : 'border-[#e2e4e1] bg-white text-[#474d48]'
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEraser(true)}
                    className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium ${
                      eraser
                        ? 'border-[#2d4a3e] bg-[#2d4a3e] text-white'
                        : 'border-[#e2e4e1] bg-white text-[#474d48]'
                    }`}
                    title="Eraser"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMirror((v) => !v)}
                    className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium ${
                      mirror
                        ? 'border-[#2d4a3e] bg-[#2d4a3e]/10 text-[#2d4a3e]'
                        : 'border-[#e2e4e1] bg-white text-[#474d48]'
                    }`}
                    title="Mirror symmetry"
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoCount === 0}
                    className="inline-flex h-8 items-center rounded-md border border-[#e2e4e1] bg-white px-2 text-[#474d48] hover:bg-[#f0f1ef] disabled:opacity-40"
                    title="Undo"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStarter('blank')}
                    className="inline-flex h-8 items-center rounded-md border border-[#e2e4e1] bg-white px-2 text-[#474d48] hover:bg-[#f0f1ef]"
                    title="Clear icon"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {mode === 'sketch' && (
              <label className="flex items-center gap-2 text-xs text-[#474d48]">
                <input
                  type="checkbox"
                  checked={invertSketch}
                  onChange={(e) => setInvertSketch(e.target.checked)}
                  className="accent-[#2d4a3e]"
                />
                <span>Convert dark pencil lines into icon ink</span>
              </label>
            )}

            {mode === 'upload' && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f2f3f1]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadedImg ? 'Choose another image' : 'Choose image file'}</span>
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUpload}
              className="hidden"
            />
          </div>

          {/* Right: Customization & Size Previews */}
          <div className="flex flex-col gap-4">
            {mode === 'draw' && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#181a18]">Symbol Starters</span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'nib', label: 'Nib' },
                      { id: 'leaf', label: 'Leaf' },
                      { id: 'rings', label: 'Rings' },
                      { id: 'waves', label: 'Waves' },
                    ] as { id: SymbolStarter; label: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleStarter(s.id)}
                      className="rounded-md border border-[#e2e4e1] bg-[#fafbfa] px-2.5 py-1 text-xs font-medium text-[#3b403c] hover:border-[#2d4a3e] hover:text-[#181a18]"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#181a18]">Background Color</span>
              <div className="flex flex-wrap items-center gap-2">
                {BG_SWATCHES.map((s) => (
                  <button
                    key={s.hex}
                    type="button"
                    onClick={() => setBgColor(s.hex)}
                    title={s.label}
                    style={{ backgroundColor: s.hex }}
                    className={`h-6 w-6 rounded-full border transition-transform ${
                      bgColor.toLowerCase() === s.hex.toLowerCase()
                        ? 'scale-110 border-[#2d4a3e] ring-2 ring-[#2d4a3e]/30'
                        : 'border-black/15 hover:scale-105'
                    }`}
                  />
                ))}
                <label className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#c2c7c1] bg-white text-[10px] font-bold text-[#474d48]">
                  +
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
              </div>
            </div>

            {mode !== 'upload' && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#181a18]">Ink Color</span>
                <div className="flex flex-wrap items-center gap-2">
                  {INK_SWATCHES.map((s) => (
                    <button
                      key={s.hex}
                      type="button"
                      onClick={() => {
                        setInkColor(s.hex);
                        setEraser(false);
                      }}
                      title={s.label}
                      style={{ backgroundColor: s.hex }}
                      className={`h-6 w-6 rounded-full border transition-transform ${
                        inkColor.toLowerCase() === s.hex.toLowerCase()
                          ? 'scale-110 border-[#2d4a3e] ring-2 ring-[#2d4a3e]/30'
                          : 'border-black/15 hover:scale-105'
                      }`}
                    />
                  ))}
                  <label className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#c2c7c1] bg-white text-[10px] font-bold text-[#474d48]">
                    +
                    <input
                      type="color"
                      value={inkColor}
                      onChange={(e) => {
                        setInkColor(e.target.value);
                        setEraser(false);
                      }}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                </div>
              </div>
            )}

            {mode === 'draw' && (
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#181a18]">
                <span className="flex justify-between">
                  <span>Stroke Thickness</span>
                  <span className="font-mono font-normal text-[#595f5a]">{brushSize}px</span>
                </span>
                <input
                  type="range"
                  min={4}
                  max={36}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="studio-slider"
                />
              </label>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#181a18]">Preview Shape</span>
              <div className="flex items-center gap-1.5">
                {(['rounded', 'circle', 'square'] as IconShape[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setShape(s)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize ${
                      shape === s
                        ? 'border-[#2d4a3e] bg-[#2d4a3e] text-white'
                        : 'border-[#e2e4e1] bg-white text-[#474d48]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Real-scale previews */}
            <div className="flex flex-col gap-2 rounded-lg border border-[#e2e4e1] bg-[#fafbfa] p-3">
              <span className="text-[11px] font-medium text-[#595f5a]">
                Live Preview Across Sizes
              </span>
              <div className="flex items-end gap-4">
                {[56, 36, 24, 16].map((px) => (
                  <div key={px} className="flex flex-col items-center gap-1">
                    <div
                      className={`overflow-hidden border border-black/10 ${shapeClass}`}
                      style={{ width: px, height: px, backgroundColor: bgColor }}
                    >
                      {previewDataUrl && (
                        <img
                          src={previewDataUrl}
                          alt={`${px}px icon preview`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[#6a706b]">{px}</span>
                  </div>
                ))}
              </div>
            </div>

            {statusMessage && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2d4a3e]">
                <Check className="h-3.5 w-3.5" />
                <span>{statusMessage}</span>
              </p>
            )}

            <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleApply}
                className="flex-1 rounded-lg bg-[#2d4a3e] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#223930] whitespace-nowrap"
              >
                Apply as App Icon
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f2f3f1] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>512px PNG</span>
              </button>
              {isCustom && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-medium text-[#595f5a] hover:text-[#181a18] hover:underline underline-offset-4"
                >
                  Reset default
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
