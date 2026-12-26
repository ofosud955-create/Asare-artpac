import React, { useEffect, useRef } from 'react';
import {
  MATERIAL_MAP,
  NOISE_ALGORITHM_MAP,
  RenderOutputMode,
  TextureParams,
} from '../lib/materials';
import { createProceduralRenderer } from '../lib/shaders';

interface StageCardProps {
  index: string;
  title: string;
  formula: string;
  description: string;
  sketchCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  params: TextureParams;
  mode: RenderOutputMode | 'sketch';
  sketchVersion: number;
  onInspectInStudio: (mode: RenderOutputMode) => void;
}

const StageCard: React.FC<StageCardProps> = ({
  index,
  title,
  formula,
  description,
  sketchCanvasRef,
  params,
  mode,
  sketchVersion,
  onInspectInStudio,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const target = canvasRef.current;
    const source = sketchCanvasRef.current;
    if (!target || !source) return;

    if (mode === 'sketch') {
      const ctx = target.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, target.width, target.height);
      ctx.drawImage(source, 0, 0, target.width, target.height);
      return;
    }

    const renderer = createProceduralRenderer(target);
    renderer.updateSketch(source);
    renderer.render({ ...params, outputMode: mode, animate: false }, 0);
    return () => renderer.dispose();
  }, [sketchCanvasRef, params, mode, sketchVersion]);

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-[#e2e4e1] bg-white">
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#e8eae7] bg-[#eff0ee]">
        <canvas ref={canvasRef} width={384} height={288} className="block h-full w-full" />
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-base font-semibold text-[#181a18]">
            {index}. {title}
          </h3>
        </div>

        <p className="text-xs leading-relaxed text-[#555b56]">{description}</p>

        <div className="mt-auto pt-3">
          <code
            className="block overflow-x-auto rounded-md bg-[#f4f5f3] px-2.5 py-2 text-[11px] text-[#2d322e]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formula}
          </code>

          {mode !== 'sketch' && (
            <button
              type="button"
              onClick={() => onInspectInStudio(mode)}
              className="mt-3 text-xs font-medium text-[#2d4a3e] underline-offset-4 hover:underline"
            >
              View full size in Studio
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface PipelineGuideProps {
  sketchCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  params: TextureParams;
  sketchVersion: number;
  onInspectMode: (mode: RenderOutputMode) => void;
}

export const PipelineGuide: React.FC<PipelineGuideProps> = ({
  sketchCanvasRef,
  params,
  sketchVersion,
  onInspectMode,
}) => {
  const mat = MATERIAL_MAP[params.material];
  const noiseSpec = NOISE_ALGORITHM_MAP[params.noiseType];

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 py-8">
      <div className="flex max-w-2xl flex-col gap-1.5">
        <h1
          className="text-2xl font-semibold tracking-tight text-[#181a18] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
        >
          How Code Turns Lines into Nature
        </h1>
        <p className="text-sm leading-relaxed text-[#555b56]">
          Below is your current sketch passing through the four mathematical stages using{' '}
          {noiseSpec.label} noise ({params.scale.toFixed(1)}x scale, {params.noiseIntensity}%
          intensity) to synthesize {mat.name.toLowerCase()} in real time.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <StageCard
          index="01"
          title="Luminance Extraction"
          formula="ink = clamp(1.0 - dot(rgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0)"
          description="The shader reads every pixel of your sketch canvas and converts brightness into an ink density field. Multi-radius sampling creates soft distance falloff so noise settles around strokes instead of cutting abruptly."
          sketchCanvasRef={sketchCanvasRef}
          params={params}
          mode="sketch"
          sketchVersion={sketchVersion}
          onInspectInStudio={onInspectMode}
        />

        <StageCard
          index="02"
          title="Directional Flow Field"
          formula="tangent = vec2(-grad.y, grad.x)  // perpendicular to Sobel edge"
          description="A Sobel kernel measures slope across your drawn lines. Rotating that gradient by 90 degrees produces tangent flow vectors that steer bark fibers, strata bands, and dune ripples smoothly around your contours."
          sketchCanvasRef={sketchCanvasRef}
          params={params}
          mode="flow"
          sketchVersion={sketchVersion}
          onInspectInStudio={onInspectMode}
        />

        <StageCard
          index="03"
          title={`Domain-Warped ${noiseSpec.label} Noise`}
          formula={`${noiseSpec.formula}  ·  mix(base, fbm(p), ${((params.noiseIntensity / 100)).toFixed(2)})`}
          description={`Multiple octaves of ${noiseSpec.label} noise are blended at intensity ${params.noiseIntensity}% and scale ${params.scale.toFixed(1)}x, bent by secondary noise and your sketch flow field to form organic geological variation.`}
          sketchCanvasRef={sketchCanvasRef}
          params={params}
          mode="height"
          sketchVersion={sketchVersion}
          onInspectInStudio={onInspectMode}
        />

        <StageCard
          index="04"
          title="Normals & Relief Lighting"
          formula="normal = normalize(vec3((h - hx) * bump, (h - hy) * bump, 1.0))"
          description="Neighboring height differences become surface normal vectors. Taking the dot product with a directional light vector adds crisp ridge highlights, crevice shadows, and natural surface depth."
          sketchCanvasRef={sketchCanvasRef}
          params={params}
          mode="normal"
          sketchVersion={sketchVersion}
          onInspectInStudio={onInspectMode}
        />
      </div>
    </section>
  );
};
