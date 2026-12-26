import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PaperTooth, PencilGrade } from './brushEngine';
import type { ViewportLayout } from './materials';

export type SurfaceTheme = 'paper' | 'warm' | 'slate' | 'dark';
export type ExportFormat = 'png' | 'jpeg';

export interface StudioSettings {
  surfaceTheme: SurfaceTheme;
  accentColor: string;
  reduceMotion: boolean;
  defaultLayout: ViewportLayout;
  defaultPaperTooth: PaperTooth;
  defaultPencilGrade: PencilGrade;
  showBrushCursor: boolean;
  showPaperOverlay: boolean;
  autoSaveParams: boolean;
  exportPrefix: string;
  exportFormat: ExportFormat;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  surfaceTheme: 'paper',
  accentColor: '#0067c0',
  reduceMotion: false,
  defaultLayout: 'side-by-side',
  defaultPaperTooth: 'cold-press',
  defaultPencilGrade: '2B',
  showBrushCursor: true,
  showPaperOverlay: true,
  autoSaveParams: true,
  exportPrefix: 'asare-artpac',
  exportFormat: 'png',
};

export const SURFACE_THEME_OPTIONS: { id: SurfaceTheme; label: string; bg: string }[] = [
  { id: 'paper', label: 'Mica Light', bg: '#f1f5f9' },
  { id: 'warm', label: 'Warm Cream', bg: '#f4efe6' },
  { id: 'slate', label: 'Cool Mist', bg: '#e8eef4' },
  { id: 'dark', label: 'Mica Dark', bg: '#1b2026' },
];

export const ACCENT_COLOR_OPTIONS: { label: string; hex: string }[] = [
  { label: 'Fluent Blue', hex: '#0067c0' },
  { label: 'Forest', hex: '#2d4a3e' },
  { label: 'Indigo', hex: '#2a4154' },
  { label: 'Sienna', hex: '#8c4234' },
  { label: 'Charcoal', hex: '#181a18' },
];

export const SETTINGS_STORAGE_KEY = 'graine_settings_v1';

function sanitizePrefix(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 28) || 'asare-artpac';
}

function loadSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    const validSurface: SurfaceTheme =
      parsed.surfaceTheme === 'warm' ||
      parsed.surfaceTheme === 'slate' ||
      parsed.surfaceTheme === 'dark'
        ? parsed.surfaceTheme
        : 'paper';
    const validFormat: ExportFormat = parsed.exportFormat === 'jpeg' ? 'jpeg' : 'png';
    const validLayout: ViewportLayout =
      parsed.defaultLayout === 'split' || parsed.defaultLayout === 'texture-only'
        ? parsed.defaultLayout
        : 'side-by-side';
    const validTooth: PaperTooth =
      parsed.defaultPaperTooth === 'smooth' || parsed.defaultPaperTooth === 'rough'
        ? parsed.defaultPaperTooth
        : 'cold-press';
    const validGrades: PencilGrade[] = ['2H', 'HB', '2B', '4B', '6B', '8B'];
    const validGrade: PencilGrade = validGrades.includes(parsed.defaultPencilGrade as PencilGrade)
      ? (parsed.defaultPencilGrade as PencilGrade)
      : '2B';
    const validAccent =
      typeof parsed.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor)
        ? parsed.accentColor
        : DEFAULT_SETTINGS.accentColor;

    return {
      surfaceTheme: validSurface,
      accentColor: validAccent,
      reduceMotion: Boolean(parsed.reduceMotion),
      defaultLayout: validLayout,
      defaultPaperTooth: validTooth,
      defaultPencilGrade: validGrade,
      showBrushCursor: parsed.showBrushCursor !== false,
      showPaperOverlay: parsed.showPaperOverlay !== false,
      autoSaveParams: parsed.autoSaveParams !== false,
      exportPrefix: sanitizePrefix(parsed.exportPrefix === 'graine' ? 'asare-artpac' : parsed.exportPrefix || 'asare-artpac'),
      exportFormat: validFormat,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface SettingsContextValue {
  settings: StudioSettings;
  updateSettings: (patch: Partial<StudioSettings>) => void;
  toggleDarkMode: () => void;
  resetSettings: () => void;
  clearLocalStudioData: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StudioSettings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota/storage restrictions
    }
  }, [settings]);

  // Apply live theme surface and accent color variables to root document
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.surface = settings.surfaceTheme;
    root.dataset.reduceMotion = settings.reduceMotion ? 'true' : 'false';
    root.style.setProperty('--studio-accent', settings.accentColor);
    const surfaceBg =
      SURFACE_THEME_OPTIONS.find((t) => t.id === settings.surfaceTheme)?.bg || '#f6f6f5';
    root.style.setProperty('--studio-surface', surfaceBg);
  }, [settings.surfaceTheme, settings.accentColor, settings.reduceMotion]);

  const updateSettings = useCallback((patch: Partial<StudioSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      exportPrefix:
        patch.exportPrefix !== undefined
          ? sanitizePrefix(patch.exportPrefix)
          : prev.exportPrefix,
    }));
  }, []);

  const toggleDarkMode = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      surfaceTheme: prev.surfaceTheme === 'dark' ? 'paper' : 'dark',
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const clearLocalStudioData = useCallback(() => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('graine_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return (
    <SettingsContext.Provider
      value={{ settings, updateSettings, toggleDarkMode, resetSettings, clearLocalStudioData }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used inside SettingsProvider');
  }
  return ctx;
}
