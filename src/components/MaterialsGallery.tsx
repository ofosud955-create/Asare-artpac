import React, { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  MATERIALS,
  MaterialId,
  MaterialSpec,
  NoiseAlgorithm,
  TextureParams,
} from '../lib/materials';
import { createProceduralRenderer } from '../lib/shaders';

interface SwatchPreviewProps {
  material: MaterialSpec;
  sketchCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  sketchVersion: number;
  noiseType: NoiseAlgorithm;
  noiseIntensity: number;
  active: boolean;
  onApply: (id: MaterialId) => void;
}

const SwatchCard: React.FC<SwatchPreviewProps> = ({
  material,
  sketchCanvasRef,
  sketchVersion,
  noiseType,
  noiseIntensity,
  active,
  onApply,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const target = canvasRef.current;
    const source = sketchCanvasRef.current;
    if (!target || !source) return;
    const renderer = createProceduralRenderer(target);
    renderer.updateSketch(source);
    const params: TextureParams = {
      material: material.id,
      noiseType,
      noiseIntensity,
      ...material.defaults,
      outputMode: 'texture',
      animate: false,
    };
    renderer.render(params, 0);
    return () => renderer.dispose();
  }, [material, sketchCanvasRef, sketchVersion, noiseType, noiseIntensity]);

  return (
    <button
      type="button"
      onClick={() => onApply(material.id)}
      className={`group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-colors ${
        active ? 'border-[#2d4a3e]' : 'border-[#e2e4e1] hover:border-[#aeb4ad]'
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#e8eae7]">
        <canvas ref={canvasRef} width={384} height={288} className="block h-full w-full" />
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-base font-semibold text-[#181a18]">{material.name}</h3>
          <span className="text-xs text-[#595f5a] whitespace-nowrap">{material.origin}</span>
        </div>

        <p className="text-xs leading-relaxed text-[#555b56]">{material.summary}</p>

        <div className="mt-auto flex items-center justify-between pt-3 text-xs">
          <span className="font-mono text-[11px] text-[#6a706b]">{material.algorithm}</span>
          <span className="inline-flex items-center gap-1 font-medium text-[#2d4a3e] transition-transform group-hover:translate-x-0.5 whitespace-nowrap">
            <span>{active ? 'Active' : 'Apply'}</span>
            <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </button>
  );
};

interface MaterialsGalleryProps {
  sketchCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  sketchVersion: number;
  activeMaterial: MaterialId;
  noiseType: NoiseAlgorithm;
  noiseIntensity: number;
  onApplyMaterial: (id: MaterialId) => void;
}

export const MaterialsGallery: React.FC<MaterialsGalleryProps> = ({
  sketchCanvasRef,
  sketchVersion,
  activeMaterial,
  noiseType,
  noiseIntensity,
  onApplyMaterial,
}) => {
  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 py-8">
      <div className="flex max-w-2xl flex-col gap-1.5">
        <h1
          className="text-2xl font-semibold tracking-tight text-[#181a18] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
        >
          Live Material Library
        </h1>
        <p className="text-sm leading-relaxed text-[#555b56]">
          Each swatch below is rendered live on your current sketch using its own procedural
          noise formula, anisotropy, and surface shading. Select any material to open it in the
          studio.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {MATERIALS.map((mat) => (
          <SwatchCard
            key={mat.id}
            material={mat}
            sketchCanvasRef={sketchCanvasRef}
            sketchVersion={sketchVersion}
            noiseType={noiseType}
            noiseIntensity={noiseIntensity}
            active={mat.id === activeMaterial}
            onApply={onApplyMaterial}
          />
        ))}
      </div>
    </section>
  );
};
