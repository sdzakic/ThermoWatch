import { useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LogEvent, LogEventKind } from "@/lib/history";
import { formatDateTime } from "@/lib/format";
import { describeState } from "@/lib/codes";

interface SystemLogProps {
  events: LogEvent[];
  maxEntries?: number;
}

type LogFilter = "all" | LogEventKind;

export function SystemLog({ events, maxEntries = 6 }: SystemLogProps) {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState<LogFilter>("all");
  const [showAll, setShowAll] = useState(false);

  const filtered = filter === "all" ? events : events.filter((e) => e.kind === filter);
  const displayEntries = showAll ? filtered : filtered.slice(0, maxEntries);

  const describe = (event: LogEvent) => {
    if (event.kind !== "state") return t("log.codeActive", { register: event.code, value: event.value });
    const meaning = describeState(event.to, i18n.language);
    if (event.variant === "stateChanged") return meaning ?? t("log.stateChanged", { from: event.from, to: event.to });
    const headline = t(`log.${event.variant}`, { from: event.from, to: event.to });
    return meaning ? `${headline} · ${meaning}` : headline;
  };

  const getIcon = (event: LogEvent) =>
    event.kind === "code" ? (
      <AlertTriangle className="w-4 h-4 text-heating" />
    ) : (
      <Info className="w-4 h-4 text-primary" />
    );

  const getRowClass = (event: LogEvent) =>
    event.kind === "code" && event.end === null ? "bg-heating/10 border-l-2 border-heating" : "";

  return (
    <div className="glass-card p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-muted-foreground">{t("log.systemEvents")}</h3>
        <div className="flex items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as LogFilter)}
            aria-label={t("log.filter")}
            className="text-xs bg-secondary/50 border-none rounded px-2 py-1 text-foreground"
          >
            <option value="all">{t("log.allEvents")}</option>
            <option value="code">{t("log.serviceCodes")}</option>
            <option value="state">{t("log.stateChanges")}</option>
          </select>
        </div>
      </div>

      {displayEntries.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t("log.noEvents")}</p>
      ) : (
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 px-3 text-muted-foreground font-medium">{t("log.code")}</th>
                <th className="text-left py-2 px-3 text-muted-foreground font-medium">{t("log.description")}</th>
                <th className="text-left py-2 px-3 text-muted-foreground font-medium hidden sm:table-cell">{t("log.start")}</th>
                <th className="text-left py-2 px-3 text-muted-foreground font-medium hidden sm:table-cell">{t("log.end")}</th>
              </tr>
            </thead>
            <tbody>
              {displayEntries.map((event) => (
                <tr
                  key={event.id}
                  className={`border-b border-border/50 hover:bg-secondary/30 transition-colors ${getRowClass(event)}`}
                >
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-2">
                      {getIcon(event)}
                      <span className="font-mono text-foreground">{event.code}</span>
                    </div>
                  </td>
                  <td className="py-2 px-3 text-foreground">{describe(event)}</td>
                  <td className="py-2 px-3 text-muted-foreground hidden sm:table-cell font-mono">
                    {event.startedBeforeRange ? "≤ " : ""}
                    {formatDateTime(event.start)}
                  </td>
                  <td className="py-2 px-3 text-muted-foreground hidden sm:table-cell font-mono">
                    {event.end !== null ? formatDateTime(event.end) : t("common.ongoing")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > maxEntries && (
        <div className="mt-3 text-center">
          <button onClick={() => setShowAll(!showAll)} className="text-xs text-primary hover:underline">
            {showAll ? t("log.showLess") : t("log.viewAll", { count: filtered.length })}
          </button>
        </div>
      )}
    </div>
  );
}
