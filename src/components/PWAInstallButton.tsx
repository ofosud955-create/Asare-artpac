import React, { useState } from 'react';
import { Download, MonitorDown, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'toolbar' | 'dock' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'toolbar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2d4a3e]">
          <MonitorDown className="h-3.5 w-3.5" />
          <span>Installed on this device</span>
        </span>
      );
    }
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  // Keep toolbar clean: show prominent button when native prompt is ready or on iOS
  if (variant === 'toolbar' && !isInstallable && !isIOS) {
    return null;
  }

  const buttonClass =
    variant === 'dock'
      ? 'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-black/[0.05] hover:text-[#181a18] whitespace-nowrap'
      : variant === 'settings'
        ? 'inline-flex items-center gap-1.5 rounded-lg bg-[var(--studio-accent)] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap'
        : 'inline-flex items-center gap-1.5 rounded-lg border border-[#d8dbd7] bg-white px-3.5 py-2 text-xs font-semibold text-[#181a18] transition-colors hover:bg-[#f0f1ef] whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="h-3.5 w-3.5" />
        <span>{isIOS && !isInstallable ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a18]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#d8dbd7] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#e8eae7] pb-3">
              <div className="flex items-center gap-2">
                <MonitorDown className="h-4 w-4 text-[var(--studio-accent)]" />
                <h3
                  className="text-base font-semibold text-[#181a18]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Install asare-artpac
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="rounded-md p-1 text-[#595f5a] hover:bg-[#f2f3f1] hover:text-[#181a18]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3 text-xs leading-relaxed text-[#474d48]">
              <p>
                You can install <strong>asare-artpac</strong> directly on your computer or phone
                so it opens in its own app window and works offline for sketching.
              </p>

              <div className="flex flex-col gap-1.5 rounded-lg border border-[#e2e4e1] bg-[#fafbfa] p-3">
                <div className="flex items-center gap-1.5 font-semibold text-[#181a18]">
                  <MonitorDown className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
                  <span>Windows 11 / Edge / Chrome</span>
                </div>
                <p>
                  Open the published website link, click the <strong>Install</strong> icon inside
                  the browser address bar (or menu <strong>Apps → Install this site as an app</strong>).
                </p>
              </div>

              <div className="flex flex-col gap-1.5 rounded-lg border border-[#e2e4e1] bg-[#fafbfa] p-3">
                <div className="flex items-center gap-1.5 font-semibold text-[#181a18]">
                  <Share className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
                  <span>iPhone / iPad (Safari)</span>
                </div>
                <p>
                  Tap the <strong>Share</strong> button in Safari, then choose{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 rounded-lg border border-[#e2e4e1] bg-[#fafbfa] p-3">
                <div className="flex items-center gap-1.5 font-semibold text-[#181a18]">
                  <Smartphone className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
                  <span>Android (Chrome)</span>
                </div>
                <p>
                  Tap the three-dot menu and select <strong>Install app</strong> or{' '}
                  <strong>Add to Home screen</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[var(--studio-accent)] py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline Mode — Sketching works locally</span>
    </div>
  );
};
