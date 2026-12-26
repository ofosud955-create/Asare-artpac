import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Moon, Settings, Sun, User as UserIcon } from 'lucide-react';
import {
  DEFAULT_PARAMS,
  MATERIAL_MAP,
  MaterialId,
  RenderOutputMode,
  TextureParams,
  ViewportLayout,
} from './lib/materials';
import { useAuth } from './lib/authContext';
import { useSettings } from './lib/settingsContext';
import { SketchCanvas } from './components/SketchCanvas';
import { TextureViewport, TextureViewportHandle } from './components/TextureViewport';
import { ControlDeck } from './components/ControlDeck';
import { CodeWorkbench } from './components/CodeWorkbench';
import { MaterialsGallery } from './components/MaterialsGallery';
import { PipelineGuide } from './components/PipelineGuide';
import { ArtClassView } from './components/ArtClassView';
import { AccountModal } from './components/AccountModal';
import { DeveloperConsole } from './components/DeveloperConsole';
import { SettingsModal } from './components/SettingsModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  CUSTOM_APP_ICON_STORAGE_KEY,
  DEFAULT_APP_ICON_URL,
  IconMakerModal,
} from './components/IconMakerModal';

type AppView = 'studio' | 'materials' | 'code' | 'class' | 'guide' | 'developer';

const STORAGE_KEY = 'graine_params_v1';

function loadSavedParams(): TextureParams {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PARAMS;
    const parsed = JSON.parse(raw) as Partial<TextureParams>;
    if (!parsed.material || !MATERIAL_MAP[parsed.material]) return DEFAULT_PARAMS;
    return {
      ...DEFAULT_PARAMS,
      ...parsed,
      animate: false,
    };
  } catch {
    return DEFAULT_PARAMS;
  }
}

export default function App() {
  const { user, profile, avatarSrc, isDeveloper } = useAuth();
  const { settings: appSettings, toggleDarkMode } = useSettings();
  const [view, setView] = useState<AppView>('studio');
  const [params, setParams] = useState<TextureParams>(loadSavedParams);
  const [activePresetId, setActivePresetId] = useState('contours');
  const [layout, setLayout] = useState<ViewportLayout>(appSettings.defaultLayout);
  const [sketchVersion, setSketchVersion] = useState(0);
  const [accountOpen, setAccountOpen] = useState(false);
  const [iconMakerOpen, setIconMakerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appIconUrl, setAppIconUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(CUSTOM_APP_ICON_STORAGE_KEY) || DEFAULT_APP_ICON_URL;
    } catch {
      return DEFAULT_APP_ICON_URL;
    }
  });

  const sketchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<TextureViewportHandle | null>(null);

  useEffect(() => {
    if (!appSettings.autoSaveParams) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
    } catch {
      // ignore storage errors
    }
  }, [params, appSettings.autoSaveParams]);

  // Keep browser tab favicon and mobile touch icon synced with user's custom icon
  useEffect(() => {
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const touchLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (iconLink) {
      iconLink.href = appIconUrl;
      iconLink.type = appIconUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
    }
    if (touchLink) {
      touchLink.href = appIconUrl;
    }
  }, [appIconUrl]);

  const handleApplyCustomIcon = useCallback((dataUrl: string) => {
    setAppIconUrl(dataUrl);
    try {
      localStorage.setItem(CUSTOM_APP_ICON_STORAGE_KEY, dataUrl);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const handleResetCustomIcon = useCallback(() => {
    setAppIconUrl(DEFAULT_APP_ICON_URL);
    try {
      localStorage.removeItem(CUSTOM_APP_ICON_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleSketchChange = useCallback(() => {
    setSketchVersion((v) => v + 1);
  }, []);

  const handleSelectMaterial = useCallback((id: MaterialId) => {
    const spec = MATERIAL_MAP[id];
    setParams((prev) => ({
      ...prev,
      material: id,
      ...spec.defaults,
    }));
  }, []);

  const handleApplyFromGallery = useCallback(
    (id: MaterialId) => {
      handleSelectMaterial(id);
      setView('studio');
    },
    [handleSelectMaterial],
  );

  const handleInspectMode = useCallback((mode: RenderOutputMode) => {
    setParams((prev) => ({ ...prev, outputMode: mode }));
    setView('studio');
  }, []);

  const handleLoadRecipeRef = useCallback((material: MaterialId, seed?: number) => {
    const spec = MATERIAL_MAP[material];
    setParams((prev) => ({
      ...prev,
      material,
      ...spec.defaults,
      seed: typeof seed === 'number' ? seed : spec.defaults.seed,
      outputMode: 'texture',
    }));
    setView('studio');
  }, []);

  const handleLoadSavedTexture = useCallback((next: Partial<TextureParams>) => {
    setParams((prev) => ({
      ...prev,
      ...next,
      outputMode: 'texture',
    }));
    setView('studio');
  }, []);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'studio', label: 'Studio' },
    { id: 'materials', label: 'Materials' },
    { id: 'code', label: 'Code' },
    { id: 'class', label: 'Class' },
    { id: 'guide', label: 'Guide' },
  ];

  const accountLabel = user
    ? (profile?.displayName || user.displayName || 'Account').split(' ')[0]
    : 'Sign In';

  return (
    <div className="flex min-h-screen flex-col text-[#181a18] transition-colors">
      {/* Top Bar Contract: Windows 11 Acrylic titlebar with 3 zones separated by gap-8 */}
      <header className="win11-acrylic-bar sticky top-0 z-30 border-b transition-colors">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6">
          <button
            type="button"
            onClick={() => setView('studio')}
            className="inline-flex items-center gap-3 text-lg font-semibold tracking-tight text-[#181a18] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-[var(--studio-accent)] ring-1 ring-black/10 shadow-sm">
              <img
                src={appIconUrl}
                alt="asare-artpac app icon"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </span>
            <span>asare-artpac</span>
          </button>

          <nav className="flex items-center gap-1 overflow-x-auto text-[13px] font-medium text-[#595f5a]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative rounded-md px-3.5 py-2 transition-colors whitespace-nowrap shrink-0 ${
                  view === item.id
                    ? 'bg-black/[0.045] text-[#181a18] font-semibold after:absolute after:bottom-0.5 after:left-1/2 after:h-[3px] after:w-5 after:-translate-x-1/2 after:rounded-full after:bg-[var(--studio-accent)]'
                    : 'hover:bg-black/[0.035] hover:text-[#181a18]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={appSettings.surfaceTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={appSettings.surfaceTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d4d8d3] bg-white text-[#3b403c] transition-colors hover:bg-[#efeeec] hover:text-[#181a18] shrink-0"
            >
              {appSettings.surfaceTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings"
              title="Settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d4d8d3] bg-white text-[#3b403c] transition-colors hover:bg-[#efeeec] hover:text-[#181a18] shrink-0"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                user
                  ? 'border border-[#d4d8d3] bg-white text-[#181a18] hover:bg-[#efeeec]'
                  : 'bg-[var(--studio-accent)] text-white hover:opacity-90 py-2 px-4'
              }`}
            >
              {user && avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={accountLabel}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 rounded-full border border-[#d8dbd7] object-cover"
                />
              ) : (
                <UserIcon className="h-3.5 w-3.5" />
              )}
              <span className="max-w-[110px] truncate">{accountLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Keep Studio mounted (visually hidden when browsing other views) so the live sketch canvas never resets */}
        <section
          className={
            view === 'studio'
              ? 'mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-6 py-6 lg:py-8'
              : 'hidden'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h1
                className="text-2xl font-semibold tracking-tight text-[#181a18] sm:text-3xl"
                style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
              >
                Create art, sketch, and turn lines into natural textures
              </h1>
              <p className="text-xs text-[#595f5a]">
                Perlin, Simplex, Value &amp; Worley noise · GLSL, JavaScript, SVG, Python &amp; CSS
              </p>
            </div>

            <div className="flex items-center gap-2">
              <PWAInstallButton variant="toolbar" />
              <button
                type="button"
                onClick={() => setView('class')}
                className="rounded-lg border border-[#d8dbd7] bg-white px-3.5 py-2 text-xs font-medium text-[#181a18] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0"
              >
                Art Class Chat
              </button>
              <button
                type="button"
                onClick={() => viewportRef.current?.exportPNG()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--studio-accent)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export {appSettings.exportFormat.toUpperCase()}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_312px]">
            {/* Interactive Canvas + Procedural Output Stage */}
            <div
              className={
                layout === 'side-by-side'
                  ? 'grid grid-cols-1 items-start gap-5 lg:grid-cols-2'
                  : 'grid grid-cols-1 items-start gap-5'
              }
            >
              <div className={layout === 'side-by-side' ? 'block' : 'hidden'}>
                <SketchCanvas
                  canvasRef={sketchCanvasRef}
                  activePresetId={activePresetId}
                  onPresetSelect={setActivePresetId}
                  onSketchChange={handleSketchChange}
                />
              </div>

              <TextureViewport
                ref={viewportRef}
                sketchCanvasRef={sketchCanvasRef}
                params={params}
                sketchVersion={sketchVersion}
                layout={layout}
                onLayoutChange={setLayout}
                onOutputModeChange={(outputMode) =>
                  setParams((prev) => ({ ...prev, outputMode }))
                }
              />
            </div>

            {/* Right Control Deck */}
            <ControlDeck
              params={params}
              onChange={setParams}
              onSelectMaterial={handleSelectMaterial}
              onOpenCode={() => setView('code')}
            />
          </div>
        </section>

        {view === 'materials' && (
          <MaterialsGallery
            sketchCanvasRef={sketchCanvasRef}
            sketchVersion={sketchVersion}
            activeMaterial={params.material}
            noiseType={params.noiseType}
            noiseIntensity={params.noiseIntensity}
            onApplyMaterial={handleApplyFromGallery}
          />
        )}

        {view === 'code' && (
          <CodeWorkbench
            params={params}
            onBackToStudio={() => setView('studio')}
          />
        )}

        {view === 'class' && (
          <ArtClassView
            currentParams={params}
            onLoadRecipeRef={handleLoadRecipeRef}
            onOpenAccount={() => setAccountOpen(true)}
          />
        )}

        {view === 'guide' && (
          <PipelineGuide
            sketchCanvasRef={sketchCanvasRef}
            params={params}
            sketchVersion={sketchVersion}
            onInspectMode={handleInspectMode}
          />
        )}

        {view === 'developer' && <DeveloperConsole />}
      </main>

      <footer className="px-6 pb-4 pt-6">
        <div className="win11-dock mx-auto flex max-w-fit flex-wrap items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs text-[#595f5a]">
          <span className="hidden items-center gap-2 px-2 pr-3 font-medium text-[#181a18] sm:inline-flex border-r border-black/10">
            <img
              src={appIconUrl}
              alt="asare-artpac icon"
              referrerPolicy="no-referrer"
              className="h-6 w-6 rounded-md object-cover ring-1 ring-black/10"
            />
            <span>asare-artpac</span>
          </span>
          <button
            type="button"
            onClick={() => setView('code')}
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-black/[0.05] hover:text-[#181a18]"
          >
            Source
          </button>
          <button
            type="button"
            onClick={() => setView('class')}
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-black/[0.05] hover:text-[#181a18]"
          >
            Art Class
          </button>
          <button
            type="button"
            onClick={() => setIconMakerOpen(true)}
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-black/[0.05] hover:text-[#181a18]"
          >
            App Icon
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-black/[0.05] hover:text-[#181a18]"
          >
            Settings
          </button>
          <PWAInstallButton variant="dock" />
          <button
            type="button"
            onClick={() => setView('developer')}
            className={`rounded-lg px-2.5 py-1.5 transition-colors hover:bg-black/[0.05] hover:text-[#181a18] ${
              isDeveloper ? 'font-semibold text-[var(--studio-accent)]' : ''
            }`}
          >
            Developer
          </button>
          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-black/[0.05] hover:text-[#181a18]"
          >
            {user ? 'My Account' : 'Sign In'}
          </button>
        </div>
      </footer>

      <OfflineIndicator />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        currentParams={params}
        sketchCanvasRef={sketchCanvasRef}
        onLoadTexture={handleLoadSavedTexture}
        onOpenDeveloper={() => setView('developer')}
        onOpenIconMaker={() => setIconMakerOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <IconMakerModal
        open={iconMakerOpen}
        onClose={() => setIconMakerOpen(false)}
        sketchCanvasRef={sketchCanvasRef}
        currentIconUrl={appIconUrl}
        onApplyIcon={handleApplyCustomIcon}
        onResetIcon={handleResetCustomIcon}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        isDeveloper={isDeveloper}
        onApplyDefaultLayout={setLayout}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenIconMaker={() => setIconMakerOpen(true)}
        onOpenDeveloper={() => setView('developer')}
        onResetAppIcon={handleResetCustomIcon}
      />
    </div>
  );
}
