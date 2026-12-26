import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  CodeLanguage,
  MATERIAL_MAP,
  NOISE_ALGORITHM_MAP,
  TextureParams,
} from '../lib/materials';
import { generateAllSnippets } from '../lib/codeGenerators';

interface CodeWorkbenchProps {
  params: TextureParams;
  onBackToStudio: () => void;
}

export const CodeWorkbench: React.FC<CodeWorkbenchProps> = ({ params, onBackToStudio }) => {
  const [activeLang, setActiveLang] = useState<CodeLanguage>('glsl');
  const [copiedLang, setCopiedLang] = useState<CodeLanguage | null>(null);

  const snippets = useMemo(() => generateAllSnippets(params), [params]);
  const active = snippets.find((s) => s.language === activeLang) || snippets[0];
  const mat = MATERIAL_MAP[params.material];
  const noiseSpec = NOISE_ALGORITHM_MAP[params.noiseType];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      setCopiedLang(active.language);
      setTimeout(() => setCopiedLang((prev) => (prev === active.language ? null : prev)), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = active.code;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedLang(active.language);
      setTimeout(() => setCopiedLang((prev) => (prev === active.language ? null : prev)), 1800);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([active.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `asare-artpac-${mat.id}-${params.noiseType}-${params.seed}.${active.extension}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lineCount = active.code.split('\n').length;

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-2xl flex-col gap-1.5">
          <h1
            className="text-2xl font-semibold tracking-tight text-[#181a18] sm:text-3xl"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Live Procedural Code
          </h1>
          <p className="text-sm leading-relaxed text-[#555b56]">
            Every slider in the studio compiles directly into working source code below. Copy or
            download the implementation for your preferred programming language.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToStudio}
          className="rounded-lg border border-[#d8dbd7] bg-white px-4 py-2 text-xs font-medium text-[#181a18] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0"
        >
          Back to Studio
        </button>
      </div>

      {/* Live parameter summary strip */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-[#e2e4e1] py-3 text-xs text-[#555b56]">
        <span className="font-semibold text-[#181a18]">{mat.name}</span>
        <span aria-hidden="true">·</span>
        <span>{noiseSpec.label} Noise</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Scale {params.scale.toFixed(1)}x</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Intensity {params.noiseIntensity}%</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Influence {params.influence}%</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Warp {params.warp}%</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Relief {params.relief}%</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Octaves {params.octaves}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Light {params.lightAngle}°</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">Seed #{params.seed}</span>
      </div>

      {/* Language switcher & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#ebebea] p-1">
          {snippets.map((snippet) => (
            <button
              key={snippet.language}
              type="button"
              onClick={() => setActiveLang(snippet.language)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeLang === snippet.language
                  ? 'bg-white text-[#181a18] shadow-xs'
                  : 'text-[#555b56] hover:text-[#181a18]'
              }`}
            >
              {snippet.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3.5 py-2 text-xs font-medium text-[#181a18] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0"
          >
            {copiedLang === active.language ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#2d4a3e]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2d4a3e] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#223930] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .{active.extension}</span>
          </button>
        </div>
      </div>

      {/* Code Panel */}
      <div className="overflow-hidden rounded-xl border border-[#242825] bg-[#161816] text-[#e6e9e6]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#272b28] px-4 py-3 text-xs text-[#9ca39e]">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[#e6e9e6]">
              asare-artpac-{mat.id}.{active.extension}
            </span>
            <span aria-hidden="true">·</span>
            <span>{active.runtime}</span>
          </div>
          <span className="font-mono tabular-nums">{lineCount} lines</span>
        </div>

        <p className="border-b border-[#232724] bg-[#1b1e1b] px-4 py-2.5 text-xs leading-relaxed text-[#b2b8b3]">
          {active.description}
        </p>

        <div className="max-h-[540px] overflow-auto p-5">
          <pre
            className="text-[12.5px] leading-[1.65] text-[#e6e9e6]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            <code>{active.code}</code>
          </pre>
        </div>
      </div>
    </section>
  );
};
