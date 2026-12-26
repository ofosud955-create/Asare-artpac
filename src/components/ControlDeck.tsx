import React from 'react';
import { Dices, Pause, Play, RotateCcw } from 'lucide-react';
import {
  MATERIAL_MAP,
  MATERIALS,
  MaterialId,
  NOISE_ALGORITHMS,
  NOISE_ALGORITHM_MAP,
  TextureParams,
} from '../lib/materials';

interface ControlDeckProps {
  params: TextureParams;
  onChange: (next: TextureParams) => void;
  onSelectMaterial: (id: MaterialId) => void;
  onOpenCode: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}) => (
  <label className="flex flex-col gap-1">
    <div className="flex items-center justify-between text-xs">
      <span className="font-medium text-[#2d322e]">{label}</span>
      <span className="font-mono tabular-nums text-[#595f5a]">
        {Number.isInteger(step) ? value : value.toFixed(1)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider"
    />
  </label>
);

export const ControlDeck: React.FC<ControlDeckProps> = ({
  params,
  onChange,
  onSelectMaterial,
  onOpenCode,
}) => {
  const mat = MATERIAL_MAP[params.material];
  const noiseSpec = NOISE_ALGORITHM_MAP[params.noiseType];

  const handleRandomSeed = () => {
    onChange({
      ...params,
      seed: Math.floor(Math.random() * 9900) + 100,
    });
  };

  const handleResetMaterial = () => {
    onChange({
      ...params,
      noiseType: 'perlin',
      noiseIntensity: 78,
      ...mat.defaults,
    });
  };

  return (
    <aside className="flex flex-col gap-6 rounded-xl border border-[#e2e4e1] bg-white p-5">
      {/* Material Selection */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#181a18]">Natural Material</h2>
          <button
            type="button"
            onClick={handleResetMaterial}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#595f5a] transition-colors hover:text-[#181a18] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {MATERIALS.map((item) => {
            const active = item.id === params.material;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectMaterial(item.id)}
                className={`flex flex-col items-start gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#2d4a3e] bg-[#f2f5f3]'
                    : 'border-[#e6e8e5] bg-[#fafbfa] hover:border-[#c2c7c1]'
                }`}
              >
                <div className="flex h-3 w-full overflow-hidden rounded-[3px]">
                  <span className="flex-1" style={{ backgroundColor: item.swatches[0] }} />
                  <span className="flex-1" style={{ backgroundColor: item.swatches[1] }} />
                  <span className="flex-1" style={{ backgroundColor: item.swatches[2] }} />
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap ${
                    active ? 'text-[#181a18]' : 'text-[#474d48]'
                  }`}
                >
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs leading-relaxed text-[#595f5a]">{mat.summary}</p>
      </div>

      <hr className="border-[#eceee9]" />

      {/* Noise Algorithm Selection + Primary Scale & Intensity */}
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-[#181a18]">Noise Algorithm</h2>
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#ebebea] p-1">
            {NOISE_ALGORITHMS.map((alg) => (
              <button
                key={alg.id}
                type="button"
                onClick={() => onChange({ ...params, noiseType: alg.id })}
                className={`rounded-md py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  params.noiseType === alg.id
                    ? 'bg-white text-[#181a18] shadow-xs'
                    : 'text-[#555b56] hover:text-[#181a18]'
                }`}
              >
                {alg.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-[#595f5a]">
            {noiseSpec.summary}
          </p>
        </div>

        <SliderRow
          label="Noise Scale"
          value={params.scale}
          min={1.5}
          max={16}
          step={0.1}
          unit="x"
          onChange={(scale) => onChange({ ...params, scale })}
        />

        <SliderRow
          label="Noise Intensity"
          value={params.noiseIntensity}
          min={0}
          max={100}
          unit="%"
          onChange={(noiseIntensity) => onChange({ ...params, noiseIntensity })}
        />

        <SliderRow
          label="Sketch Influence"
          value={params.influence}
          min={0}
          max={100}
          unit="%"
          onChange={(influence) => onChange({ ...params, influence })}
        />

        <SliderRow
          label="Organic Warp"
          value={params.warp}
          min={0}
          max={100}
          unit="%"
          onChange={(warp) => onChange({ ...params, warp })}
        />

        <SliderRow
          label="Relief Depth"
          value={params.relief}
          min={0}
          max={100}
          unit="%"
          onChange={(relief) => onChange({ ...params, relief })}
        />

        <SliderRow
          label="Fractal Octaves"
          value={params.octaves}
          min={1}
          max={6}
          unit=""
          onChange={(octaves) => onChange({ ...params, octaves })}
        />

        <SliderRow
          label="Light Angle"
          value={params.lightAngle}
          min={0}
          max={360}
          unit="°"
          onChange={(lightAngle) => onChange({ ...params, lightAngle })}
        />
      </div>

      <hr className="border-[#eceee9]" />

      {/* Seed & Motion */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#2d322e]">Noise Seed</span>
          <span className="font-mono text-xs tabular-nums text-[#595f5a]">
            #{params.seed}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRandomSeed}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#e2e4e1] bg-white px-2.5 text-xs font-medium text-[#2d322e] transition-colors hover:bg-[#f2f3f1] whitespace-nowrap shrink-0"
          >
            <Dices className="h-3.5 w-3.5" />
            <span>Vary</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...params, animate: !params.animate })}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              params.animate
                ? 'border-[#2d4a3e] bg-[#2d4a3e] text-white'
                : 'border-[#e2e4e1] bg-white text-[#2d322e] hover:bg-[#f2f3f1]'
            }`}
          >
            {params.animate ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Drift</span>
              </>
            )}
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenCode}
        className="w-full rounded-lg border border-[#d4d8d3] bg-[#f6f7f5] px-4 py-2.5 text-xs font-semibold text-[#181a18] transition-colors hover:bg-[#ebeeea] whitespace-nowrap shrink-0"
      >
        Inspect Generated Code
      </button>
    </aside>
  );
};
