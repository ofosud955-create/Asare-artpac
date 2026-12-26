import React, { useState } from 'react';
import {
  Check,
  Palette,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  ACCENT_COLOR_OPTIONS,
  ExportFormat,
  SURFACE_THEME_OPTIONS,
  useSettings,
} from '../lib/settingsContext';
import { PAPER_TOOTH_OPTIONS, PENCIL_GRADES, PaperTooth, PencilGrade } from '../lib/brushEngine';
import { ViewportLayout } from '../lib/materials';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  isDeveloper: boolean;
  onApplyDefaultLayout: (layout: ViewportLayout) => void;
  onOpenAccount: () => void;
  onOpenIconMaker: () => void;
  onOpenDeveloper: () => void;
  onResetAppIcon: () => void;
}

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between gap-4 py-2">
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold text-[#181a18]">{label}</span>
      <span className="text-[11px] text-[#595f5a]">{description}</span>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-[var(--studio-accent)]' : 'bg-[#d0d4cf]'
      }`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'left-[18px]' : 'left-0.5'
        }`}
      />
    </button>
  </label>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  isDeveloper,
  onApplyDefaultLayout,
  onOpenAccount,
  onOpenIconMaker,
  onOpenDeveloper,
  onResetAppIcon,
}) => {
  const { settings, updateSettings, resetSettings, clearLocalStudioData } = useSettings();
  const [prefixDraft, setPrefixDraft] = useState(settings.exportPrefix);
  const [confirmClear, setConfirmClear] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const handlePrefixBlur = () => {
    updateSettings({ exportPrefix: prefixDraft });
    showFeedback('Export filename prefix updated.');
  };

  const handleResetPrefs = () => {
    resetSettings();
    setPrefixDraft('asare-artpac');
    onApplyDefaultLayout('side-by-side');
    showFeedback('Studio settings restored to defaults.');
  };

  const handleClearAllLocal = () => {
    clearLocalStudioData();
    onResetAppIcon();
    setPrefixDraft('asare-artpac');
    onApplyDefaultLayout('side-by-side');
    setConfirmClear(false);
    showFeedback('Cleared local preferences and cached images.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a18]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#d8dbd7] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e8eae7] px-6 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[var(--studio-accent)]" />
            <h2
              className="text-lg font-semibold text-[#181a18]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              App Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-md p-1.5 text-[#595f5a] hover:bg-[#f2f3f1] hover:text-[#181a18]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
          {/* Appearance */}
          <section className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#595f5a]">
              Appearance
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#181a18]">Studio Surface</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {SURFACE_THEME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updateSettings({ surfaceTheme: t.id })}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        settings.surfaceTheme === t.id
                          ? 'border-[var(--studio-accent)] bg-[#f4f6f4] text-[#181a18]'
                          : 'border-[#e2e4e1] bg-white text-[#595f5a] hover:border-[#c2c7c1]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: t.bg }}
                      />
                      <span>{t.id === 'dark' ? 'Dark' : t.label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#181a18]">Accent Color</span>
                <div className="flex items-center gap-2 py-1">
                  {ACCENT_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => updateSettings({ accentColor: c.hex })}
                      title={c.label}
                      style={{ backgroundColor: c.hex }}
                      className={`h-6 w-6 rounded-full border transition-transform ${
                        settings.accentColor.toLowerCase() === c.hex.toLowerCase()
                          ? 'scale-110 border-[#181a18] ring-2 ring-black/15'
                          : 'border-black/15 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col divide-y divide-[#eceee9] rounded-lg border border-[#e2e4e1] px-3.5">
              <ToggleRow
                label="Reduce motion"
                description="Pause animated texture drift and soften UI transitions"
                checked={settings.reduceMotion}
                onChange={(reduceMotion) => updateSettings({ reduceMotion })}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#181a18]">Default Layout</span>
                  <span className="text-[11px] text-[#595f5a]">
                    How the sketch canvas and texture output open
                  </span>
                </div>
                <select
                  value={settings.defaultLayout}
                  onChange={(e) => {
                    const next = e.target.value as ViewportLayout;
                    updateSettings({ defaultLayout: next });
                    onApplyDefaultLayout(next);
                  }}
                  className="rounded-md border border-[#d8dbd7] bg-[#fafbfa] px-2.5 py-1.5 text-xs text-[#181a18]"
                >
                  <option value="side-by-side">Side by side</option>
                  <option value="split">Split wipe</option>
                  <option value="texture-only">Expanded texture</option>
                </select>
              </div>
            </div>
          </section>

          {/* Sketch & Brush Defaults */}
          <section className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#595f5a]">
              Sketch &amp; Brush
            </h3>

            <div className="flex flex-col divide-y divide-[#eceee9] rounded-lg border border-[#e2e4e1] px-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#181a18]">Default Paper Tooth</span>
                  <span className="text-[11px] text-[#595f5a]">
                    Starting surface grain for pencils and charcoal
                  </span>
                </div>
                <select
                  value={settings.defaultPaperTooth}
                  onChange={(e) =>
                    updateSettings({ defaultPaperTooth: e.target.value as PaperTooth })
                  }
                  className="rounded-md border border-[#d8dbd7] bg-[#fafbfa] px-2.5 py-1.5 text-xs text-[#181a18]"
                >
                  {PAPER_TOOTH_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#181a18]">
                    Default Graphite Grade
                  </span>
                  <span className="text-[11px] text-[#595f5a]">
                    Preferred pencil hardness when starting the studio
                  </span>
                </div>
                <select
                  value={settings.defaultPencilGrade}
                  onChange={(e) =>
                    updateSettings({ defaultPencilGrade: e.target.value as PencilGrade })
                  }
                  className="rounded-md border border-[#d8dbd7] bg-[#fafbfa] px-2.5 py-1.5 text-xs font-mono text-[#181a18]"
                >
                  {PENCIL_GRADES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>

              <ToggleRow
                label="Show brush cursor ring"
                description="Display live brush diameter circle over the canvas"
                checked={settings.showBrushCursor}
                onChange={(showBrushCursor) => updateSettings({ showBrushCursor })}
              />

              <ToggleRow
                label="Show paper grain overlay"
                description="Render subtle cotton-paper texture over the drawing surface"
                checked={settings.showPaperOverlay}
                onChange={(showPaperOverlay) => updateSettings({ showPaperOverlay })}
              />
            </div>
          </section>

          {/* Export & Saving */}
          <section className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#595f5a]">
              Export &amp; Saving
            </h3>

            <div className="flex flex-col divide-y divide-[#eceee9] rounded-lg border border-[#e2e4e1] px-3.5">
              <ToggleRow
                label="Auto-save texture sliders"
                description="Remember your noise algorithm, scale, and material settings"
                checked={settings.autoSaveParams}
                onChange={(autoSaveParams) => updateSettings({ autoSaveParams })}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#181a18]">Export File Format</span>
                  <span className="text-[11px] text-[#595f5a]">
                    Lossless PNG or smaller JPEG downloads
                  </span>
                </div>
                <div className="flex items-center gap-1 rounded-md bg-[#f1f2f0] p-0.5">
                  {(['png', 'jpeg'] as ExportFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => updateSettings({ exportFormat: fmt })}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold uppercase ${
                        settings.exportFormat === fmt
                          ? 'bg-white text-[#181a18] shadow-xs'
                          : 'text-[#595f5a]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#181a18]">Filename Prefix</span>
                  <span className="text-[11px] text-[#595f5a]">
                    Used for sketch and texture exports
                  </span>
                </div>
                <input
                  type="text"
                  value={prefixDraft}
                  onChange={(e) => setPrefixDraft(e.target.value)}
                  onBlur={handlePrefixBlur}
                  maxLength={28}
                  placeholder="asare-artpac"
                  className="w-36 rounded-md border border-[#d8dbd7] bg-[#fafbfa] px-2.5 py-1.5 font-mono text-xs text-[#181a18]"
                />
              </div>
            </div>
          </section>

          {/* Quick Shortcuts */}
          <section className="flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#595f5a]">
              Studio Tools
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAccount();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f2f3f1]"
              >
                <UserIcon className="h-3.5 w-3.5" />
                <span>Account &amp; Profile</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenIconMaker();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3 py-2 text-xs font-medium text-[#181a18] hover:bg-[#f2f3f1]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Custom App Icon</span>
              </button>
              <PWAInstallButton variant="settings" />
              {isDeveloper && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDeveloper();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--studio-accent)] bg-[#f4f6f4] px-3 py-2 text-xs font-semibold text-[var(--studio-accent)] hover:opacity-90"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Developer Console</span>
                </button>
              )}
            </div>
          </section>

          {/* Reset & Local Storage */}
          <section className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eceee9] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetPrefs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3 py-1.5 text-xs font-medium text-[#474d48] hover:bg-[#f2f3f1]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Settings</span>
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6d1d1] bg-white px-3 py-1.5 text-xs font-medium text-[#9f2d2d] hover:bg-[#fdf2f2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Local Data</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearAllLocal}
                    className="rounded-lg bg-[#9f2d2d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#842424]"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="text-xs text-[#595f5a] hover:text-[#181a18]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {feedback && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--studio-accent)]">
                <Check className="h-3.5 w-3.5" />
                <span>{feedback}</span>
              </span>
            )}
          </section>

          <p className="flex items-center gap-1.5 text-[11px] text-[#6a706b]">
            <Palette className="h-3 w-3 shrink-0" />
            <span>Preferences are saved locally in this browser and apply immediately.</span>
          </p>
        </div>
      </div>
    </div>
  );
};
