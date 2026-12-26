import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Columns2, Maximize2, MoveHorizontal } from 'lucide-react';
import {
  MATERIAL_MAP,
  NOISE_ALGORITHM_MAP,
  RenderOutputMode,
  TextureParams,
  ViewportLayout,
} from '../lib/materials';
import { createProceduralRenderer, ProceduralRenderer } from '../lib/shaders';
import { useSettings } from '../lib/settingsContext';

export interface TextureViewportHandle {
  exportPNG: () => void;
}

interface TextureViewportProps {
  sketchCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  params: TextureParams;
  sketchVersion: number;
  layout: ViewportLayout;
  onLayoutChange: (layout: ViewportLayout) => void;
  onOutputModeChange: (mode: RenderOutputMode) => void;
}

export const TextureViewport = React.forwardRef<TextureViewportHandle, TextureViewportProps>(
  ({ sketchCanvasRef, params, sketchVersion, layout, onLayoutChange, onOutputModeChange }, ref) => {
    const { settings: appSettings } = useSettings();
    const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const rendererRef = useRef<ProceduralRenderer | null>(null);
    const rafRef = useRef<number | null>(null);
    const startTimeRef = useRef<number>(performance.now());
    const [splitPos, setSplitPos] = useState(50);
    const [isDraggingSplit, setIsDraggingSplit] = useState(false);
    const [engineMode, setEngineMode] = useState<'webgl' | 'canvas2d'>('webgl');
    const [sketchSnapshotUrl, setSketchSnapshotUrl] = useState<string>('');
    const splitContainerRef = useRef<HTMLDivElement | null>(null);

    // Initialize WebGL renderer once
    useEffect(() => {
      const canvas = glCanvasRef.current;
      if (!canvas) return;
      const renderer = createProceduralRenderer(canvas);
      rendererRef.current = renderer;
      setEngineMode(renderer.mode);

      return () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        renderer.dispose();
        rendererRef.current = null;
      };
    }, []);

    // Push updated sketch canvas to GPU texture
    useEffect(() => {
      const source = sketchCanvasRef.current;
      const renderer = rendererRef.current;
      if (!source || !renderer) return;
      renderer.updateSketch(source);
      if (layout === 'split') {
        try {
          setSketchSnapshotUrl(source.toDataURL('image/png'));
        } catch {
          // ignore security restrictions
        }
      }
    }, [sketchVersion, sketchCanvasRef, layout]);

    // Render frame whenever params/sketch change or animate when toggled
    useEffect(() => {
      const renderer = rendererRef.current;
      if (!renderer) return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      const shouldAnimate = params.animate && !prefersReduced && !appSettings.reduceMotion;

      const draw = (now: number) => {
        const elapsed = shouldAnimate ? (now - startTimeRef.current) / 1000 : 0;
        renderer.render(params, elapsed);
        if (shouldAnimate) {
          rafRef.current = requestAnimationFrame(draw);
        }
      };

      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (shouldAnimate) {
        rafRef.current = requestAnimationFrame(draw);
      } else {
        renderer.render(params, 0);
      }

      return () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }, [params, sketchVersion, appSettings.reduceMotion]);

    useImperativeHandle(ref, () => ({
      exportPNG() {
        const canvas = glCanvasRef.current;
        if (!canvas) return;
        const link = document.createElement('a');
        const mat = MATERIAL_MAP[params.material];
        const ext = appSettings.exportFormat === 'jpeg' ? 'jpg' : 'png';
        const mime = appSettings.exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
        link.download = `${appSettings.exportPrefix}-${mat.id}-${params.noiseType}-${params.seed}.${ext}`;
        link.href = canvas.toDataURL(mime, 0.92);
        link.click();
      },
    }));

    const updateSplitFromClientX = (clientX: number) => {
      const box = splitContainerRef.current?.getBoundingClientRect();
      if (!box) return;
      const pct = ((clientX - box.left) / box.width) * 100;
      setSplitPos(Math.max(4, Math.min(96, pct)));
    };

    const outputModes: { id: RenderOutputMode; label: string }[] = [
      { id: 'texture', label: 'Texture' },
      { id: 'normal', label: 'Normals' },
      { id: 'height', label: 'Height' },
      { id: 'flow', label: 'Flow Field' },
    ];

    const layoutButtons: { id: ViewportLayout; label: string; icon: React.ReactNode }[] = [
      { id: 'side-by-side', label: 'Side by side', icon: <Columns2 className="h-3.5 w-3.5" /> },
      { id: 'split', label: 'Split wipe', icon: <MoveHorizontal className="h-3.5 w-3.5" /> },
      { id: 'texture-only', label: 'Expand', icon: <Maximize2 className="h-3.5 w-3.5" /> },
    ];

    const mat = MATERIAL_MAP[params.material];
    const noiseSpec = NOISE_ALGORITHM_MAP[params.noiseType];

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[#595f5a]">
            <span className="font-semibold text-[#181a18]">{mat.name}</span>
            <span aria-hidden="true">·</span>
            <span>{noiseSpec.label} noise</span>
            <span aria-hidden="true">·</span>
            <span>{engineMode === 'webgl' ? 'WebGL GLSL' : 'Canvas 2D'}</span>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#ebebea] p-1">
            {layoutButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onLayoutChange(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  layout === btn.id
                    ? 'bg-white text-[#181a18] shadow-xs'
                    : 'text-[#555b56] hover:text-[#181a18]'
                }`}
              >
                {btn.icon}
                <span className="hidden sm:inline">{btn.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Render Surface */}
        <div
          ref={splitContainerRef}
          className="relative overflow-hidden rounded-xl border border-[#d8dbd7] bg-[#e9ebe8] select-none"
          onPointerMove={(e) => {
            if (isDraggingSplit && layout === 'split') updateSplitFromClientX(e.clientX);
          }}
          onPointerUp={() => setIsDraggingSplit(false)}
          onPointerLeave={() => setIsDraggingSplit(false)}
        >
          <canvas
            ref={glCanvasRef}
            width={768}
            height={576}
            className="block aspect-[4/3] w-full"
          />

          {layout === 'split' && sketchSnapshotUrl && (
            <>
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
              >
                <img
                  src={sketchSnapshotUrl}
                  alt="Original sketch comparison layer"
                  className="h-full w-full object-cover"
                />
              </div>

              <button
                type="button"
                aria-label="Drag to compare sketch and procedural texture"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setIsDraggingSplit(true);
                  updateSplitFromClientX(e.clientX);
                }}
                style={{ left: `${splitPos}%` }}
                className="absolute inset-y-0 w-6 -translate-x-1/2 cursor-ew-resize focus-visible:outline-offset-[-2px]"
              >
                <span className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(0,0,0,0.45)]" />
                <span className="pointer-events-none absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#181a18]/80 text-white shadow-md">
                  <MoveHorizontal className="h-4 w-4" />
                </span>
              </button>

              <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-[#181a18]/75 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                Sketch
              </div>
              <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-[#181a18]/75 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                {mat.name}
              </div>
            </>
          )}
        </div>

        {/* Output mode bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#ebebea] p-1">
            {outputModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOutputModeChange(m.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  params.outputMode === m.id
                    ? 'bg-white text-[#181a18] shadow-xs'
                    : 'text-[#555b56] hover:text-[#181a18]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-[#595f5a] font-mono tabular-nums">
            768 × 576 px
          </span>
        </div>
      </div>
    );
  },
);

TextureViewport.displayName = 'TextureViewport';
