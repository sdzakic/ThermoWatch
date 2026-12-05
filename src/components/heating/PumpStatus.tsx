import { useMemo } from "react";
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

          <div className="space-y-4">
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
                      title={`${statusLabel(segment.status)}: ${formatShortDateTime(segment.start)} – ${formatShortDateTime(segment.end)}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Time axis */}
          <div className="flex justify-between mt-2 text-[10px] text-muted-foreground">
            {axisLabels.map((label, i) => (
              <span key={i}>{label}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
