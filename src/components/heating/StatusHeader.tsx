import { useEffect, useState } from "react";
import { Wifi, WifiOff, Maximize2, Minimize2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ReferenceDialog } from "./ReferenceDialog";

interface StatusHeaderProps {
  systemName?: string;
  /** True when the latest reading is recent; false when stale or unknown */
  isConnected: boolean;
  /** Tooltip explaining the connection badge */
  connectionHint?: string;
  lastUpdate?: string;
}

function useFullscreen() {
  const supported = typeof document !== "undefined" && !!document.fullscreenEnabled;
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== "undefined" && !!document.fullscreenElement
  );

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggle = () => {
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    action.catch((err) => console.warn("Fullscreen toggle failed:", err));
  };

  return { supported, isFullscreen, toggle };
}

export function StatusHeader({
  systemName = "BioTec-L",
  isConnected,
  connectionHint,
  lastUpdate,
}: StatusHeaderProps) {
  const { t } = useTranslation();
  const fullscreen = useFullscreen();
  const fullscreenLabel = fullscreen.isFullscreen ? t("statusHeader.exitFullscreen") : t("statusHeader.enterFullscreen");

  return (
    <header className="flex items-center justify-between p-3 sm:px-6 bg-card/50 backdrop-blur border-b border-border">
      <div className="flex items-center gap-4">
        <h1 className="text-base sm:text-lg font-semibold text-foreground">{systemName}</h1>
        <div
          title={connectionHint}
          className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs ${isConnected ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
            }`}
        >
          {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          <span>{isConnected ? t("common.connected") : t("common.stale")}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <LanguageSwitcher />
        <ThemeToggle />
        <span className="text-xs text-muted-foreground hidden sm:block">{lastUpdate}</span>
        <ReferenceDialog />
        {fullscreen.supported && (
          <button
            onClick={fullscreen.toggle}
            aria-label={fullscreenLabel}
            title={fullscreenLabel}
            className="p-1.5 rounded hover:bg-secondary transition-colors"
          >
            {fullscreen.isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-muted-foreground" />
            ) : (
              <Maximize2 className="w-4 h-4 text-muted-foreground" />
            )}
          </button>
        )}
      </div>
    </header>
  );
}
