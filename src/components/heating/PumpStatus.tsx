import { useMemo, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import type { PumpSegmentStatus, PumpTimeline } from "@/lib/history";
import { formatDateTime, formatShortDateTime } from "@/lib/format";

interface PumpStatusProps {
  timelines: PumpTimeline[];
  rangeStart: number;
  rangeEnd: number;
  /** Show dates (not just times) on the axis */
  multiDay?: boolean;
}

const AXIS_TICKS = 5;

const statusColor: Record<PumpSegmentStatus, string> = {
  on: "bg-success",
  off: "bg-destructive",
  unknown: "bg-muted",
};

export function PumpStatus({ timelines, rangeStart, rangeEnd, multiDay = false }: PumpStatusProps) {
  const { t } = useTranslation();

  const axisLabels = useMemo(() => {
    const step = (rangeEnd - rangeStart) / (AXIS_TICKS - 1);
    return Array.from({ length: AXIS_TICKS }, (_, i) => format(rangeStart + i * step, multiDay ? "dd.MM." : "HH:mm"));
  }, [rangeStart, rangeEnd, multiDay]);

  // Hovered position as a 0–1 share of the time range, shared by all pump bars
  const [hover, setHover] = useState<number | null>(null);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    setHover(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  };
  const hoverTime = hover === null ? null : rangeStart + hover * (rangeEnd - rangeStart);
  const statusAt = (pump: PumpTimeline, time: number): PumpSegmentStatus =>
    pump.segments.find((seg) => time >= seg.start && time <= seg.end)?.status ?? "unknown";

  const statusLabel = (status: PumpSegmentStatus) =>
    status === "on" ? t("common.on") : status === "off" ? t("common.off") : t("common.noData");

  return (
    <div className="glass-card p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-muted-foreground">{t("pump.pumpActivity")}</h3>
        <span className="text-xs text-muted-foreground">
          {formatDateTime(rangeStart)} – {formatDateTime(rangeEnd)}
        </span>
      </div>

      {timelines.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t("pump.noPumps")}</p>
      ) : (
        <>
          <div className="flex items-center justify-end gap-3 mb-3 text-[10px] text-muted-foreground">
            {(["on", "off", "unknown"] as const).map((status) => (
              <span key={status} className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${statusColor[status]}`} />
                {statusLabel(status)}
              </span>
            ))}
          </div>

          <div
            className="relative space-y-4 cursor-crosshair touch-none"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          >
            {hover !== null && hoverTime !== null && (
              <>
                <div
                  className="pointer-events-none absolute inset-y-0 z-10 w-px bg-foreground/50"
                  style={{ left: `${hover * 100}%` }}
                />
                <div
                  role="status"
                  className="pointer-events-none absolute top-0 z-20 whitespace-nowrap rounded-lg border border-border bg-card px-2 py-1.5 text-[11px] shadow-md"
                  style={hover > 0.5 ? { right: `calc(${(1 - hover) * 100}% + 8px)` } : { left: `calc(${hover * 100}% + 8px)` }}
                >
                  <div className="mb-0.5 font-medium tabular-nums text-foreground">{formatShortDateTime(hoverTime)}</div>
                  {timelines.map((pump) => {
                    const status = statusAt(pump, hoverTime);
                    return (
                      <div key={pump.key} className="flex items-center gap-1.5 text-muted-foreground">
                        <span className={`h-1.5 w-1.5 rounded-full ${statusColor[status]}`} />
                        {t(`pump.names.${pump.key}`)}
                        <span className="ml-auto pl-2 font-semibold text-foreground">{statusLabel(status)}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {timelines.map((pump) => (
              <div key={pump.key}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-foreground">{t(`pump.names.${pump.key}`)}</span>
                  {pump.onRatio !== null && (
                    <span className="text-[10px] text-muted-foreground">
                      {t("pump.onShare", { percent: Math.round(pump.onRatio * 100) })}
                    </span>
                  )}
                </div>

                {/* Timeline bar */}
                <div className="flex h-6 rounded-md overflow-hidden border border-border">
                  {pump.segments.map((segment) => (
                    <div
                      key={segment.start}
                      className={`${statusColor[segment.status]} transition-all`}
                      style={{ flexGrow: segment.end - segment.start, flexBasis: 0 }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Time axis */}
          <div className="mt-1 flex justify-between">
            {axisLabels.map((label, i) => (
              <span key={i} className="flex flex-col items-center text-[10px] tabular-nums text-muted-foreground first:items-start last:items-end">
                <span className="h-1.5 w-px bg-border" />
                {label}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
