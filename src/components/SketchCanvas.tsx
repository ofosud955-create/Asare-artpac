import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Blend,
  Brush,
  Download,
  Droplets,
  Eraser,
  Feather,
  FlipHorizontal2,
  Highlighter,
  PenTool,
  Pencil,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { SKETCH_PRESETS } from '../lib/sketchPresets';
import { useSettings } from '../lib/settingsContext';
import {
  ArtTool,
  PAPER_TOOTH_OPTIONS,
  PENCIL_GRADE_MAP,
  PENCIL_GRADES,
  PaperTooth,
  PencilGrade,
  StrokePoint,
  StrokeSettings,
  getPaperTooth,
  renderBrushPreview,
  renderBrushSegment,
} from '../lib/brushEngine';

const PIGMENT_SWATCHES = [
  { name: 'Sumi', hex: '#1b1d1b' },
  { name: 'Graphite', hex: '#484c49' },
  { name: 'Sepia', hex: '#5f4332' },
  { name: 'Sanguine', hex: '#8c4234' },
  { name: 'Ochre', hex: '#a87938' },
  { name: 'Moss', hex: '#3b5940' },
  { name: 'Indigo', hex: '#2a4154' },
];

const GRAPHITE_HEX_SET = new Set([
  '#1b1d1b',
  '#484c49',
  ...PENCIL_GRADES.map((g) => g.hex.toLowerCase()),
]);

interface SketchCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  activePresetId: string;
  onPresetSelect: (presetId: string) => void;
  onSketchChange: () => void;
  width?: number;
  height?: number;
}

const TOOL_ITEMS: { id: ArtTool; label: string; title: string; icon: React.ReactNode }[] = [
  { id: 'pencil', label: 'Pencil', title: 'Graphite pencil (2H–8B with paper tooth)', icon: <Pencil className="h-3.5 w-3.5" /> },
  { id: 'fineliner', label: 'Fine', title: 'Crisp drafting fineliner pen', icon: <PenTool className="h-3.5 w-3.5" /> },
  { id: 'ink', label: 'Ink', title: 'Calligraphic sumi brush ink', icon: <Brush className="h-3.5 w-3.5" /> },
  { id: 'charcoal', label: 'Charcoal', title: 'Dry vine charcoal with ridge grain', icon: <Feather className="h-3.5 w-3.5" /> },
  { id: 'pastel', label: 'Chalk', title: 'Textured conté & soft chalk pastel', icon: <Highlighter className="h-3.5 w-3.5" /> },
  { id: 'wash', label: 'Wash', title: 'Layered ink wash with soft wet edge', icon: <Droplets className="h-3.5 w-3.5" /> },
  { id: 'blend', label: 'Blend', title: 'Tortillon smudge blender', icon: <Blend className="h-3.5 w-3.5" /> },
  { id: 'kneaded', label: 'Knead', title: 'Soft kneaded lift-off eraser', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'eraser', label: 'Erase', title: 'Hard precision eraser', icon: <Eraser className="h-3.5 w-3.5" /> },
];

export const SketchCanvas: React.FC<SketchCanvasProps> = ({
  canvasRef,
  activePresetId,
  onPresetSelect,
  onSketchChange,
  width = 768,
  height = 576,
}) => {
  const { settings: appSettings } = useSettings();
  const [tool, setTool] = useState<ArtTool>('pencil');
  const [pencilGrade, setPencilGrade] = useState<PencilGrade>(appSettings.defaultPencilGrade);
  const [paperTooth, setPaperTooth] = useState<PaperTooth>(appSettings.defaultPaperTooth);
  const [broadShade, setBroadShade] = useState(false);
  const [color, setColor] = useState(PENCIL_GRADE_MAP[appSettings.defaultPencilGrade].hex);
  const [brushSize, setBrushSize] = useState(14);
  const [opacity, setOpacity] = useState(88);
  const [mirror, setMirror] = useState(false);
  const [undoDepth, setUndoDepth] = useState(0);
  const [redoDepth, setRedoDepth] = useState(0);
  const [cursor, setCursor] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<StrokePoint | null>(null);
  const midPointRef = useRef<{ x: number; y: number } | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const settings = useMemo<StrokeSettings>(
    () => ({
      tool,
      color,
      size: brushSize,
      opacity: Math.max(0.06, Math.min(1, opacity / 100)),
      pencilGrade,
      paperTooth,
      broadShade,
      mirror,
    }),
    [tool, color, brushSize, opacity, pencilGrade, paperTooth, broadShade, mirror],
  );

  // Seamless paper tooth visual overlay (purely decorative; keeps WebGL input luminance clean)
  const paperOverlayUrl = useMemo(() => {
    if (typeof document === 'undefined') return '';
    return getPaperTooth(paperTooth).dataUrl;
  }, [paperTooth]);

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStackRef.current = [...undoStackRef.current.slice(-24), snap];
    redoStackRef.current = [];
    setUndoDepth(undoStackRef.current.length);
    setRedoDepth(0);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const preset = SKETCH_PRESETS.find((p) => p.id === activePresetId) || SKETCH_PRESETS[0];
    preset.draw(ctx, canvas.width, canvas.height);
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoDepth(0);
    setRedoDepth(0);
    onSketchChange();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render live nib preview swatch whenever tool settings change
  useEffect(() => {
    const pCanvas = previewCanvasRef.current;
    if (!pCanvas) return;
    renderBrushPreview(pCanvas, settings);
  }, [settings]);

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || undoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const prev = undoStackRef.current[undoStackRef.current.length - 1];
    undoStackRef.current = undoStackRef.current.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current.slice(-24), current];
    setUndoDepth(undoStackRef.current.length);
    setRedoDepth(redoStackRef.current.length);
    ctx.putImageData(prev, 0, 0);
    onSketchChange();
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    if (!canvas || redoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const next = redoStackRef.current[redoStackRef.current.length - 1];
    redoStackRef.current = redoStackRef.current.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current.slice(-24), current];
    setUndoDepth(undoStackRef.current.length);
    setRedoDepth(redoStackRef.current.length);
    ctx.putImageData(next, 0, 0);
    onSketchChange();
  };

  // Keyboard shortcuts for sketching flow: [ / ] resize, Cmd/Ctrl+Z undo, Cmd/Ctrl+Shift+Z redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '[') {
        setBrushSize((s) => Math.max(2, s - 2));
      } else if (e.key === ']') {
        setBrushSize((s) => Math.min(64, s + 2));
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toStrokePoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      pressure: e.pressure ?? 0.5,
      tiltX: e.tiltX ?? 0,
      tiltY: e.tiltY ?? 0,
      time: performance.now(),
    };
  };

  const updateCursorOverlay = (e: React.PointerEvent<HTMLCanvasElement>, visible: boolean) => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const rect = wrapper.getBoundingClientRect();
    setCursor({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible,
    });
  };

  const drawWithMirror = (from: StrokePoint, to: StrokePoint) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderBrushSegment(ctx, from, to, settings);
    if (mirror) {
      renderBrushSegment(
        ctx,
        { ...from, x: canvas.width - from.x, tiltX: -from.tiltX },
        { ...to, x: canvas.width - to.x, tiltX: -to.tiltX },
        settings,
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pushSnapshot();
    isDrawingRef.current = true;
    const pt = toStrokePoint(e);
    lastPointRef.current = pt;
    midPointRef.current = { x: pt.x, y: pt.y };
    updateCursorOverlay(e, true);
    drawWithMirror(pt, { ...pt, x: pt.x + 0.25, y: pt.y + 0.25, time: pt.time + 16 });
    onSketchChange();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    updateCursorOverlay(e, true);
    if (!isDrawingRef.current || !lastPointRef.current) return;

    const pt = toStrokePoint(e);
    const prev = lastPointRef.current;
    const prevMid = midPointRef.current || { x: prev.x, y: prev.y };
    const nextMid = { x: (prev.x + pt.x) * 0.5, y: (prev.y + pt.y) * 0.5 };

    // Smooth curve subdivision via quadratic midpoint interpolation
    const curveDist = Math.hypot(nextMid.x - prevMid.x, nextMid.y - prevMid.y);
    const segs = Math.max(1, Math.min(8, Math.ceil(curveDist / 5)));
    let curFrom: StrokePoint = { ...prev, x: prevMid.x, y: prevMid.y };

    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const omt = 1 - t;
      const qx = omt * omt * prevMid.x + 2 * omt * t * prev.x + t * t * nextMid.x;
      const qy = omt * omt * prevMid.y + 2 * omt * t * prev.y + t * t * nextMid.y;
      const curTo: StrokePoint = {
        x: qx,
        y: qy,
        pressure: prev.pressure + (pt.pressure - prev.pressure) * t,
        tiltX: prev.tiltX + (pt.tiltX - prev.tiltX) * t,
        tiltY: prev.tiltY + (pt.tiltY - prev.tiltY) * t,
        time: prev.time + (pt.time - prev.time) * t,
      };
      drawWithMirror(curFrom, curTo);
      curFrom = curTo;
    }

    lastPointRef.current = pt;
    midPointRef.current = nextMid;
    onSketchChange();
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    midPointRef.current = null;
    onSketchChange();
  };

  const handleSelectGrade = (gradeId: PencilGrade) => {
    setPencilGrade(gradeId);
    setTool('pencil');
    // If user was on neutral graphite/sumi, gently update tint to match the real graphite grade
    if (GRAPHITE_HEX_SET.has(color.toLowerCase())) {
      setColor(PENCIL_GRADE_MAP[gradeId].hex);
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushSnapshot();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    onPresetSelect('blank');
    onSketchChange();
  };

  const handleDownloadSketch = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ext = appSettings.exportFormat === 'jpeg' ? 'jpg' : 'png';
    const mime = appSettings.exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
    const a = document.createElement('a');
    a.download = `${appSettings.exportPrefix}-sketch-${activePresetId}.${ext}`;
    a.href = canvas.toDataURL(mime, 0.92);
    a.click();
  };

  const handleSelectPreset = (presetId: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushSnapshot();
    const preset = SKETCH_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    preset.draw(ctx, canvas.width, canvas.height);
    onPresetSelect(presetId);
    onSketchChange();
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        pushSnapshot();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = (canvas.width - dw) / 2;
        const dy = (canvas.height - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);
        onPresetSelect('custom');
        onSketchChange();
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Approximate visual cursor diameter scaled to displayed CSS width
  const visualCursorSize = useMemo(() => {
    const wrapperW = wrapperRef.current?.clientWidth || width;
    const scale = wrapperW / width;
    const gradeSpread =
      tool === 'pencil'
        ? PENCIL_GRADE_MAP[pencilGrade].spread * (broadShade ? 2.1 : 1)
        : tool === 'charcoal' || tool === 'pastel'
          ? 1.55
          : tool === 'wash'
            ? 2.2
            : tool === 'eraser'
              ? 1.8
              : tool === 'kneaded'
                ? 2.0
                : tool === 'blend'
                  ? 1.7
                  : tool === 'fineliner'
                    ? 0.45
                    : 1;
    return Math.max(6, Math.min(92, brushSize * gradeSpread * scale));
  }, [brushSize, tool, pencilGrade, broadShade, width, cursor.visible]);

  const activeGradeSpec = PENCIL_GRADE_MAP[pencilGrade];

  return (
    <div className="flex flex-col gap-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[#595f5a]">
          <span className="font-semibold text-[#181a18]">Sketch &amp; Art Canvas</span>
          <span aria-hidden="true">·</span>
          <span>Graphite, ink, charcoal &amp; blender</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoDepth === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e2e4e1] bg-white px-2 text-xs font-medium text-[#3b403c] transition-colors hover:bg-[#f0f1ef] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
            title="Undo stroke (Ctrl/Cmd+Z)"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoDepth === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e2e4e1] bg-white px-2 text-xs font-medium text-[#3b403c] transition-colors hover:bg-[#f0f1ef] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
            title="Redo stroke (Ctrl/Cmd+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e2e4e1] bg-white px-2.5 text-xs font-medium text-[#3b403c] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0"
            title="Blank canvas"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Blank</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSketch}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e2e4e1] bg-white px-2 text-xs font-medium text-[#3b403c] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0"
            title="Download sketch PNG"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e2e4e1] bg-white px-2.5 text-xs font-medium text-[#3b403c] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />
        </div>
      </div>

      {/* Drawing Surface */}
      <div
        ref={wrapperRef}
        className="relative overflow-hidden rounded-xl border border-[#d8dbd7] bg-white"
      >
        {/* Subtle decorative paper grain overlay so canvas feels like real archival stock */}
        {appSettings.showPaperOverlay && paperOverlayUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mix-blend-multiply"
            style={{
              backgroundImage: `url(${paperOverlayUrl})`,
              backgroundSize: '256px 256px',
              opacity: paperTooth === 'rough' ? 0.34 : paperTooth === 'cold-press' ? 0.22 : 0.08,
            }}
          />
        )}

        {mirror && (
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 border-l border-dashed border-[#2d4a3e]/45" />
        )}

        {/* Live Brush Cursor Ring */}
        {appSettings.showBrushCursor && cursor.visible && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute rounded-full border border-[#181a18]/55 ring-1 ring-white/75"
              style={{
                width: visualCursorSize,
                height: broadShade && tool === 'pencil' ? visualCursorSize * 0.56 : visualCursorSize,
                left: cursor.x,
                top: cursor.y,
                transform: 'translate(-50%, -50%)',
              }}
            />
            {mirror && wrapperRef.current && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-full border border-[#2d4a3e]/50"
                style={{
                  width: visualCursorSize,
                  height: broadShade && tool === 'pencil' ? visualCursorSize * 0.56 : visualCursorSize,
                  left: wrapperRef.current.clientWidth - cursor.x,
                  top: cursor.y,
                  transform: 'translate(-50%, -50%)',
                }}
              />
            )}
          </>
        )}

        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerEnter={(e) => updateCursorOverlay(e, true)}
          onPointerLeave={() => setCursor((c) => ({ ...c, visible: false }))}
          className={`block aspect-[4/3] w-full touch-none bg-white ${
            appSettings.showBrushCursor ? 'cursor-none' : 'cursor-crosshair'
          }`}
        />
      </div>

      {/* Media Toolbar (Pencil, Fine, Ink, Charcoal, Chalk, Wash, Blend, Knead, Erase) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-0.5 overflow-x-auto rounded-lg bg-[#ebebea] p-1">
          {TOOL_ITEMS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              title={t.title}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tool === t.id
                  ? 'bg-white text-[#181a18] shadow-xs'
                  : 'text-[#555b56] hover:text-[#181a18]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setMirror((m) => !m)}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            mirror
              ? 'border-[#2d4a3e] bg-[#2d4a3e] text-white'
              : 'border-[#e2e4e1] bg-white text-[#474d48] hover:text-[#181a18]'
          }`}
          title="Mirror symmetry for botanical and geometric art"
        >
          <FlipHorizontal2 className="h-3.5 w-3.5" />
          <span>Symmetry</span>
        </button>
      </div>

      {/* Pencil Grade / Paper Tooth / Live Nib Preview Deck */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#e2e4e1] bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {tool === 'pencil' ? (
            <>
              <div className="flex items-center gap-0.5 rounded-md bg-[#f1f2f0] p-0.5" role="group" aria-label="Graphite pencil grade">
                {PENCIL_GRADES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleSelectGrade(g.id)}
                    title={g.description}
                    className={`rounded px-2 py-1 text-[11px] font-mono font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      pencilGrade === g.id
                        ? 'bg-[#2d4a3e] text-white'
                        : 'text-[#4e544f] hover:text-[#181a18]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setBroadShade((v) => !v)}
                title="Tilt pencil sideways for broad textured shading"
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  broadShade
                    ? 'border-[#2d4a3e] bg-[#2d4a3e]/10 text-[#2d4a3e]'
                    : 'border-[#e2e4e1] bg-white text-[#595f5a] hover:text-[#181a18]'
                }`}
              >
                Side-Shade
              </button>
            </>
          ) : (
            <span className="text-[11px] text-[#595f5a]">
              {TOOL_ITEMS.find((t) => t.id === tool)?.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-0.5 rounded-md bg-[#f1f2f0] p-0.5" role="group" aria-label="Paper tooth texture">
            {PAPER_TOOTH_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaperTooth(opt.id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  paperTooth === opt.id
                    ? 'bg-white text-[#181a18] shadow-xs'
                    : 'text-[#595f5a] hover:text-[#181a18]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Live Nib Preview Swatch */}
          <canvas
            ref={previewCanvasRef}
            width={92}
            height={28}
            title={
              tool === 'pencil'
                ? `${activeGradeSpec.label} graphite on ${paperTooth} paper`
                : `Live ${tool} stroke preview`
            }
            className="h-7 w-[92px] rounded border border-[#dcdfdb] bg-[#fbfbf9]"
          />
        </div>
      </div>

      {/* Pigments + Size & Opacity */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {PIGMENT_SWATCHES.map((swatch) => (
            <button
              key={swatch.hex}
              type="button"
              onClick={() => {
                setColor(swatch.hex);
                if (tool === 'eraser' || tool === 'kneaded' || tool === 'blend') setTool('pencil');
              }}
              aria-label={`Color ${swatch.name}`}
              title={swatch.name}
              style={{ backgroundColor: swatch.hex }}
              className={`h-5 w-5 rounded-full border transition-transform ${
                color.toLowerCase() === swatch.hex.toLowerCase() &&
                tool !== 'eraser' &&
                tool !== 'kneaded' &&
                tool !== 'blend'
                  ? 'scale-110 border-[#2d4a3e] ring-2 ring-[#2d4a3e]/30'
                  : 'border-black/15 hover:scale-105'
              }`}
            />
          ))}
          <label
            className="relative flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#c2c7c1] bg-white text-[10px] font-bold text-[#474d48]"
            title="Custom pigment color"
          >
            +
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                if (tool === 'eraser' || tool === 'kneaded' || tool === 'blend') setTool('pencil');
              }}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>

        <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[200px]">
          <label className="flex flex-1 items-center gap-2 text-xs text-[#595f5a] min-w-[110px]">
            <span className="shrink-0">Size</span>
            <input
              type="range"
              min={2}
              max={64}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="studio-slider"
            />
            <span className="w-7 text-right font-mono tabular-nums text-[#181a18]">
              {brushSize}
            </span>
          </label>

          <label className="flex flex-1 items-center gap-2 text-xs text-[#595f5a] min-w-[110px]">
            <span className="shrink-0">Flow</span>
            <input
              type="range"
              min={10}
              max={100}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="studio-slider"
            />
            <span className="w-8 text-right font-mono tabular-nums text-[#181a18]">
              {opacity}%
            </span>
          </label>
        </div>
      </div>

      {/* Preset strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {SKETCH_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => handleSelectPreset(preset.id)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activePresetId === preset.id
                ? 'border-[#2d4a3e] bg-[#2d4a3e] text-white'
                : 'border-[#e2e4e1] bg-white text-[#474d48] hover:border-[#b9beb8] hover:text-[#181a18]'
            }`}
          >
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  );
};
