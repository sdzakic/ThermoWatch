import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDistanceToNow } from "date-fns";
import { StatusHeader } from "@/components/heating/StatusHeader";
import { SystemOverview } from "@/components/heating/SystemOverview";
import { TemperatureChart } from "@/components/heating/TemperatureChart";
import { SystemLog } from "@/components/heating/SystemLog";
import { PumpStatus } from "@/components/heating/PumpStatus";
import { useBoilerData } from "@/hooks/useBoilerData";
import { useBoilerHistory } from "@/hooks/useBoilerHistory";
import { useDateLocale } from "@/hooks/useDateLocale";
import { useNow } from "@/hooks/useNow";
import { parseBoilerStatus } from "@/lib/boilerStatus";
import {
  RANGE_MS,
  STALE_AFTER_MS,
  buildPumpTimelines,
  deriveLogEvents,
  type HistoryRange,
} from "@/lib/history";

const Index = () => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const now = useNow(30_000);
  const [timeRange, setTimeRange] = useState<HistoryRange>("24h");

  const { data: boilerDataObj, loading: boilerLoading, error: boilerError, lastUpdate } = useBoilerData();
  const { points: rawPoints, loading: historyLoading, error: historyError } = useBoilerHistory(timeRange);

  // Window for the selected range; clip so stale points from a previous (longer) range never leak in.
  const rangeStart = now - RANGE_MS[timeRange];
  const points = useMemo(() => rawPoints.filter((p) => p.t >= rangeStart), [rawPoints, rangeStart]);
  const rangeEnd = Math.max(now, points.length ? points[points.length - 1].t : now);

  const pumpTimelines = useMemo(
    () => buildPumpTimelines(points, rangeStart, rangeEnd),
    [points, rangeStart, rangeEnd]
  );
  const logEvents = useMemo(() => deriveLogEvents(points), [points]);

  if (boilerLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          <p className="text-muted-foreground">{t("index.loadingBoilerData")}</p>
        </div>
      </div>
    );
  }

  if (boilerError || !boilerDataObj) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <h2 className="text-2xl font-bold text-destructive">{t("common.error")}</h2>
          <p className="text-muted-foreground">{boilerError ? t(`index.${boilerError}`) : t("index.dataFormatError")}</p>
        </div>
      </div>
    );
  }

  // Use the first installation in the payload
  const instData = Object.values(boilerDataObj)[0];
  if (!instData || !instData.params) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-muted-foreground">{t("index.invalidDataFormat")}</p>
      </div>
    );
  }

  const status = parseBoilerStatus(instData.params);

  // Fresh only if our poller ran recently AND the boiler itself reported recently:
  // the portal keeps serving old values when the boiler's WiFi box is offline.
  const lastSeen =
    lastUpdate === null ? null : Math.min(lastUpdate.getTime(), status.lastReport ?? lastUpdate.getTime());
  const isFresh = lastSeen !== null && now - lastSeen <= STALE_AFTER_MS;
  const formattedLastUpdate =
    lastSeen !== null
      ? formatDistanceToNow(lastSeen, { addSuffix: true, locale: dateLocale })
      : t("common.unknown");
  const staleMinutes = Math.round(STALE_AFTER_MS / 60_000);

  return (
    <div className="min-h-screen flex flex-col">
      <StatusHeader
        systemName={instData.installation?.type || "BioTec-L"}
        isConnected={isFresh}
        connectionHint={isFresh ? undefined : t("statusHeader.staleHint", { minutes: staleMinutes })}
        lastUpdate={t("index.updated", { time: formattedLastUpdate })}
      />

      <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
        <div className="max-w-7xl mx-auto space-y-6">
          <SystemOverview status={status} points={points} rangeLabel={t(`chart.range.${timeRange}`)} />

          <TemperatureChart
            points={points}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
            loading={historyLoading}
            error={historyError}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SystemLog events={logEvents} />

            <PumpStatus
              timelines={pumpTimelines}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              multiDay={timeRange === "7d"}
            />
          </div>
        </div>
      </main>
    </div>
  );
};

export default Index;
